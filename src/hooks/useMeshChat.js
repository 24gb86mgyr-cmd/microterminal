import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import useDevice from "@/hooks/useDevice";
import useMeshLink from "@/hooks/useMeshLink";
import {
  buildSendCommand,
  clampText,
  meshSettingsOf,
  parseMeshOutput,
  protocolOf,
  upsertChannel,
  upsertNode,
} from "@/lib/mesh";

const LOG_KEY = "nh-mesh-log";
const PREF_KEY = "nh-mesh-proto";
const LOG_LIMIT = 300;
const DRAIN_MS = 12000;
const PRIMARY = { index: 0, name: "Primary" };

function readLog() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOG_KEY);
    const rows = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows.filter((row) => row && row.id && row.text) : [];
  } catch {
    return [];
  }
}

function readPref() {
  if (typeof window === "undefined") return "meshtastic";
  const saved = window.localStorage.getItem(PREF_KEY);
  return saved === "meshcore" ? "meshcore" : "meshtastic";
}

function inboundMessage(event, proto) {
  const key = event.kind === "ch" ? `ch:${event.target}` : `dm:${event.from}`;
  return {
    id: `${proto}:${event.id}`,
    proto,
    key,
    kind: event.kind,
    target: event.target,
    from: event.from,
    name: event.name || event.from,
    text: event.text,
    at: new Date().toISOString(),
    dir: "in",
    state: "received",
    rssi: event.rssi,
    hops: event.hops,
  };
}

// The chat itself: protocol, conversations and history. Inbound frames arrive on
// USB as they are printed, or are drained from the board's queue when the C5
// bridge is the only transport. Every message carries its own identity so a
// replay on either path lands once.
export default function useMeshChat() {
  const { device } = useDevice();
  const link = useMeshLink(device);

  const [protocol, setProtocolState] = useState(readPref);
  const [channels, setChannels] = useState([]);
  const [nodes, setNodes] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [selectedKey, setSelectedKey] = useState("ch:0");
  const [unread, setUnread] = useState({});
  const [sending, setSending] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [lastSync, setLastSync] = useState(null);
  const [savedSettings, setSavedSettings] = useState(null);
  const [saving, setSaving] = useState(false);

  const seen = useRef(new Set());
  const [messages, setMessages] = useState(() => {
    const rows = readLog();
    rows.forEach((row) => seen.current.add(row.id));
    return rows;
  });

  const selectedRef = useRef(selectedKey);
  selectedRef.current = selectedKey;

  const queryRef = useRef(link.query);
  queryRef.current = link.query;

  const transportRef = useRef(link.transport);
  transportRef.current = link.transport;

  useEffect(() => {
    try {
      window.localStorage.setItem(LOG_KEY, JSON.stringify(messages));
    } catch {
      /* storage blocked — the session still shows every message */
    }
  }, [messages]);

  const addMessages = useCallback((incoming) => {
    const fresh = incoming.filter((row) => row && row.id && !seen.current.has(row.id));
    if (!fresh.length) return;
    fresh.forEach((row) => seen.current.add(row.id));
    setMessages((prev) => [...prev, ...fresh].slice(-LOG_LIMIT));
    setUnread((prev) => {
      const next = { ...prev };
      fresh.forEach((row) => {
        if (row.dir === "in" && row.key !== selectedRef.current) {
          next[row.key] = (next[row.key] || 0) + 1;
        }
      });
      return next;
    });
  }, []);

  const absorb = useCallback(
    (raw, proto, { reset = false } = {}) => {
      const events = parseMeshOutput(raw);
      if (!events.length) return;
      if (reset) {
        setChannels([]);
        setNodes([]);
      }
      const inbound = [];
      events.forEach((event) => {
        if (event.type === "status") setReadiness(event.status);
        else if (event.type === "chan") setChannels((prev) => upsertChannel(prev, event.channel));
        else if (event.type === "node") setNodes((prev) => upsertNode(prev, event.node));
        else if (event.type === "err") setError(event.reason);
        else if (event.type === "rx") inbound.push(inboundMessage(event.message, proto));
      });
      if (inbound.length) addMessages(inbound);
    },
    [addMessages]
  );

  const refresh = useCallback(async () => {
    if (transportRef.current === "offline") {
      setReadiness(null);
      return;
    }
    setSyncing(true);
    setError("");
    try {
      const res = await queryRef.current(`MESH SYNC ${protocol}`, {
        timeout: transportRef.current === "usb" ? 6000 : 16000,
      });
      if (res.output) absorb(res.output, protocol, { reset: true });
      if (!res.ok && !res.output) {
        setReadiness(null);
        setError(res.error);
      }
      setLastSync(new Date().toISOString());
    } finally {
      setSyncing(false);
    }
  }, [absorb, protocol]);

  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  // A protocol switch starts a clean set of channels and nodes: the two meshes
  // have nothing in common, so nothing is carried across.
  useEffect(() => {
    setChannels([]);
    setNodes([]);
    setReadiness(null);
    refreshRef.current();
  }, [protocol, link.transport]);

  // USB: whatever the board prints is the receive path.
  const cursor = useRef(0);
  useEffect(() => {
    const lines = link.serial.lines || [];
    if (link.transport !== "usb") {
      cursor.current = lines.length;
      return;
    }
    if (lines.length < cursor.current) cursor.current = 0;
    const fresh = lines.slice(cursor.current);
    cursor.current = lines.length;
    if (fresh.length) absorb(fresh.join("\n"), protocol);
  }, [link.serial.lines, link.transport, protocol, absorb]);

  // Relay: the board queues what it heard and hands it over on one drain.
  useEffect(() => {
    if (link.transport !== "relay") return undefined;
    let alive = true;
    let busy = false;

    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const res = await queryRef.current("MESH DRAIN", { timeout: 14000 });
        if (alive && res.output) absorb(res.output, protocol);
      } catch (err) {
        if (alive) setError(err?.message || "Could not read inbound frames.");
      } finally {
        busy = false;
      }
    };

    const timer = setInterval(tick, DRAIN_MS);
    tick();
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [link.transport, protocol, absorb]);

  const conversations = useMemo(() => {
    const channelRows = (channels.length ? channels : [PRIMARY]).map((channel) => ({
      kind: "ch",
      target: String(channel.index),
      key: `ch:${channel.index}`,
      name: channel.name || `Channel ${channel.index}`,
      meta: `CH ${channel.index}`,
    }));

    const peers = new Map();
    nodes.forEach((node) => peers.set(node.id, node));
    messages
      .filter((row) => row.proto === protocol && row.kind === "dm" && row.from)
      .forEach((row) => {
        if (!peers.has(row.from)) peers.set(row.from, { id: row.from, name: row.name });
      });

    const nodeRows = Array.from(peers.values()).map((node) => ({
      kind: "dm",
      target: node.id,
      key: `dm:${node.id}`,
      name: node.name || node.id,
      meta:
        [
          node.rssi !== null && node.rssi !== undefined ? `${node.rssi} dBm` : null,
          node.hops !== null && node.hops !== undefined ? `${node.hops} hop${node.hops === 1 ? "" : "s"}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || "no signal yet",
    }));

    return { channels: channelRows, nodes: nodeRows };
  }, [channels, nodes, messages, protocol]);

  const selected = useMemo(() => {
    const all = [...conversations.channels, ...conversations.nodes];
    return all.find((row) => row.key === selectedKey) || conversations.channels[0];
  }, [conversations, selectedKey]);

  const thread = useMemo(
    () => messages.filter((row) => row.proto === protocol && row.key === selected?.key),
    [messages, protocol, selected]
  );

  const select = useCallback((key) => {
    setSelectedKey(key);
    setUnread((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const protocolRef = useRef(protocol);
  protocolRef.current = protocol;

  const setProtocol = useCallback((next) => {
    if (protocolRef.current === next) return;
    setProtocolState(next);
    try {
      window.localStorage.setItem(PREF_KEY, next);
    } catch {
      /* preference is only a convenience */
    }
    setSelectedKey("ch:0");
    setUnread({});
  }, []);

  const send = useCallback(
    async (text) => {
      if (!selected) return;
      const clean = clampText(protocol, text);
      if (!clean) return;

      const local = {
        id: `desk-${Date.now()}`,
        proto: protocol,
        key: selected.key,
        kind: selected.kind,
        target: selected.target,
        from: "desk",
        name: "Desk",
        text: clean,
        at: new Date().toISOString(),
        dir: "out",
        state: "sending",
      };

      seen.current.add(local.id);
      setMessages((prev) => [...prev, local].slice(-LOG_LIMIT));
      setSending(true);
      setError("");

      const res = await queryRef.current(buildSendCommand(selected, clean), { timeout: 16000 });
      absorb(res.output, protocol);

      const events = parseMeshOutput(res.output);
      const ack = events.find((event) => event.type === "ack");
      const failure = events.find((event) => event.type === "err");
      const state = failure
        ? "failed"
        : ack
          ? ack.state === "delivered"
            ? "delivered"
            : "accepted"
          : res.ok
            ? "unconfirmed"
            : "failed";

      setMessages((prev) =>
        prev.map((row) =>
          row.id === local.id
            ? { ...row, state, note: failure ? failure.reason : res.ok ? "" : res.error }
            : row
        )
      );
      if (failure) setError(failure.reason);
      else if (!res.ok) setError(res.error);
      setSending(false);
    },
    [absorb, protocol, selected]
  );

  const clearThread = useCallback(() => {
    const key = selectedRef.current;
    setMessages((prev) => {
      const kept = prev.filter((row) => !(row.proto === protocol && row.key === key));
      seen.current = new Set(kept.map((row) => row.id));
      return kept;
    });
  }, [protocol]);

  // Provisioning: stored on the device record so the firmware export bakes the
  // same values the desk shows. The board is asked for its own copy separately.
  const settings = useMemo(() => savedSettings || meshSettingsOf(device), [savedSettings, device]);

  const saveSettings = useCallback(
    async (next) => {
      if (!device) throw new Error("No device record yet — create one on the Device page first.");
      setSaving(true);
      try {
        await base44.entities.Device.update(device.id, { mesh: next });
        setSavedSettings(meshSettingsOf({ mesh: next }));
      } finally {
        setSaving(false);
      }
    },
    [device]
  );

  const probe = useCallback(async (line) => {
    const res = await queryRef.current(line, { timeout: 8000 });
    return res.output || res.error || "";
  }, []);

  return {
    protocol,
    setProtocol,
    info: protocolOf(protocol),
    settings,
    saveSettings,
    saving,
    probe,
    transport: link.transport,
    serial: link.serial,
    readiness,
    conversations,
    selected,
    select,
    unread,
    thread,
    send,
    sending,
    refresh,
    syncing,
    error,
    clearThread,
    lastSync,
  };
}