import { useCallback, useEffect, useRef, useState } from "react";
import {
  BROADCAST,
  decodeFromRadio,
  encodeTextPacket,
  encodeWantConfig,
  packetText,
} from "@/lib/meshtastic";

const POLL_MS = 3000;
const TIMEOUT_MS = 5000;
const DRAIN_MAX = 24;

// Accepts "192.168.1.42", "meshtastic.local", "10.0.0.50:8080" or a full URL.
export function normalizeHost(value) {
  let host = String(value || "").trim().replace(/\/+$/, "");
  if (!host) return "";
  if (!/^https?:\/\//i.test(host)) host = `http://${host}`;
  return host;
}

function readError(err) {
  if (err?.name === "AbortError") return "The node did not answer within 5 s. Check its Wi-Fi and the address.";
  if (err instanceof TypeError) {
    return "The node could not be reached from this browser — wrong address, different network, or its HTTP API is off.";
  }
  return err?.message || "The node call failed.";
}

async function call(url, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = performance.now();
  try {
    const res = await fetch(url, { ...init, cache: "no-store", signal: controller.signal });
    return { res, ms: Math.round(performance.now() - started) };
  } finally {
    clearTimeout(timer);
  }
}

// The real Meshtastic HTTP API: drain FromRadio one message at a time, decode
// it, and PUT ToRadio for anything sent. Every call is timed, because
// "responsive" is a number this panel shows rather than a claim.
export default function useMeshtasticHttp() {
  const [host, setHost] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [myNodeNum, setMyNodeNum] = useState(null);
  const [nodes, setNodes] = useState({});
  const [messages, setMessages] = useState([]);
  const [latency, setLatency] = useState(null);
  const [polls, setPolls] = useState(0);
  const [frames, setFrames] = useState(0);
  const [configured, setConfigured] = useState(false);
  const [sending, setSending] = useState(false);

  const baseRef = useRef("");
  const seenRef = useRef(new Set());

  const apply = useCallback((frame) => {
    if (!frame) return;
    if (frame.kind === "my_info") {
      setMyNodeNum(frame.myNodeNum || null);
      return;
    }
    if (frame.kind === "node_info" && frame.node?.num) {
      const node = frame.node;
      setNodes((prev) => ({ ...prev, [node.num]: { ...(prev[node.num] || {}), ...node } }));
      return;
    }
    if (frame.kind === "config_complete") {
      setConfigured(true);
      return;
    }
    if (frame.kind !== "packet") return;

    const packet = frame.packet;
    const body = packetText(packet);
    if (!body) return;
    const key = packet.id || `${packet.from}-${body.slice(0, 16)}`;
    if (seenRef.current.has(key)) return;
    seenRef.current.add(key);
    if (seenRef.current.size > 400) seenRef.current = new Set([key]);

    setMessages((prev) => [
      ...prev.slice(-79),
      {
        key,
        from: packet.from,
        to: packet.to,
        text: body,
        at: packet.rxTime ? new Date(packet.rxTime * 1000).toISOString() : new Date().toISOString(),
        snr: packet.snr,
        hops: packet.hopLimit,
        channel: packet.channel,
        viaMqtt: packet.viaMqtt,
      },
    ]);
  }, []);

  // One GET returns exactly one FromRadio message (all=false default).
  const pullOne = useCallback(async () => {
    const { res, ms } = await call(`${baseRef.current}/api/v1/fromradio`, { method: "GET" });
    setLatency(ms);
    setPolls((n) => n + 1);
    if (res.status === 204) return null;
    if (!res.ok) throw new Error(`The node answered HTTP ${res.status} on /api/v1/fromradio.`);
    const buffer = new Uint8Array(await res.arrayBuffer());
    if (!buffer.length) return null;
    return decodeFromRadio(buffer);
  }, []);

  const drain = useCallback(async () => {
    let count = 0;
    for (let i = 0; i < DRAIN_MAX; i += 1) {
      const frame = await pullOne();
      if (!frame) break;
      apply(frame);
      count += 1;
    }
    if (count) setFrames((n) => n + count);
    return count;
  }, [apply, pullOne]);

  const connect = useCallback(
    async (rawHost) => {
      const base = normalizeHost(rawHost ?? host);
      if (!base) {
        setError("Enter the node's address — 192.168.1.42 or meshtastic.local.");
        return;
      }
      baseRef.current = base;
      setStatus("probing");
      setError("");
      setConfigured(false);
      try {
        await pullOne(); // proves the address answers before asking for the config dump
        const { res } = await call(`${base}/api/v1/toradio`, {
          method: "PUT",
          headers: { "Content-Type": "application/x-protobuf" },
          body: encodeWantConfig(Math.floor(Math.random() * 0xffffffff)),
        });
        if (!res.ok) throw new Error(`The node refused the config request (HTTP ${res.status}).`);
        await drain();
        setStatus("live");
      } catch (err) {
        setStatus("error");
        setError(readError(err));
      }
    },
    [drain, host, pullOne]
  );

  const disconnect = useCallback(() => {
    baseRef.current = "";
    setStatus("idle");
    setLatency(null);
  }, []);

  // Poll only while live, so a dead node stops costing requests.
  useEffect(() => {
    if (status !== "live") return undefined;
    const id = setInterval(() => {
      drain().catch((err) => {
        setStatus("error");
        setError(readError(err));
      });
    }, POLL_MS);
    return () => clearInterval(id);
  }, [status, drain]);

  const sendText = useCallback(
    async (body) => {
      const clean = String(body || "").trim();
      if (!clean) return;
      if (!baseRef.current) throw new Error("Connect a node first.");
      setSending(true);
      setError("");
      try {
        const frame = encodeTextPacket({
          body: clean,
          to: BROADCAST,
          channel: 0,
          id: Math.floor(Math.random() * 0xffffffff),
        });
        const { res } = await call(`${baseRef.current}/api/v1/toradio`, {
          method: "PUT",
          headers: { "Content-Type": "application/x-protobuf" },
          body: frame,
        });
        if (!res.ok) throw new Error(`The node refused the message (HTTP ${res.status}).`);
        await drain(); // the node echoes what it sent; this is the receipt
      } catch (err) {
        setError(readError(err));
        throw err;
      } finally {
        setSending(false);
      }
    },
    [drain]
  );

  return {
    host,
    setHost,
    status,
    error,
    myNodeNum,
    nodes: Object.values(nodes).sort((a, b) => (b.lastHeard || 0) - (a.lastHeard || 0)),
    messages,
    latency,
    polls,
    frames,
    configured,
    sending,
    connect,
    disconnect,
    sendText,
  };
}