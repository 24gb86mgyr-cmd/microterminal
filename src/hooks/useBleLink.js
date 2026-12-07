import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { BLE_CMD, BLE_FRAME, BLE_SERVICE, decodeFrame, encodeHeadline, encodeRow } from "@/lib/bleTransport";

const clock = () => new Date().toLocaleTimeString("en-US", { hour12: false });

// The desk's end of the direct link: Web Bluetooth straight to the board, with
// the tape pushed as one frame per row. No Wi-Fi, no bridge, no server call on
// the device side — the browser is the only network hop.
export default function useBleLink({ deviceKey, symbols, refreshSeconds = 15 }) {
  const supported = typeof navigator !== "undefined" && Boolean(navigator.bluetooth);

  const [status, setStatus] = useState("idle");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [frames, setFrames] = useState([]);
  const [rows, setRows] = useState({});
  const [headline, setHeadline] = useState(null);
  const [sent, setSent] = useState(0);
  const [streaming, setStreaming] = useState(false);
  const [busy, setBusy] = useState(false);

  const deviceRef = useRef(null);
  const cmdRef = useRef(null);

  const say = useCallback((text, tone = "info") => {
    setFrames((prev) => [...prev.slice(-40), { id: `${Date.now()}-${Math.random()}`, at: clock(), text, tone }]);
  }, []);

  const onFrame = useCallback(
    (event) => {
      const parsed = decodeFrame(new TextDecoder().decode(event.target.value));
      if (!parsed) return;
      if (parsed.kind === "row") {
        setRows((prev) => ({ ...prev, [parsed.symbol]: parsed }));
        say(`${parsed.symbol} ${parsed.price.toFixed(2)} ${parsed.pct >= 0 ? "+" : ""}${parsed.pct}%`, "up");
      } else if (parsed.kind === "headline") {
        setHeadline(parsed);
        say(`news · ${parsed.text.slice(0, 48)}`, "muted");
      } else {
        say(parsed.text, "muted");
      }
    },
    [say]
  );

  async function connect() {
    if (!supported) {
      setError("This browser has no Web Bluetooth — use Chrome or Edge on a desktop or Android.");
      return;
    }
    setStatus("connecting");
    setError("");
    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: "NH-TAPE" }],
        optionalServices: [BLE_SERVICE],
      });
      device.addEventListener("gattserverdisconnected", () => {
        cmdRef.current = null;
        deviceRef.current = null;
        setStatus("idle");
        setStreaming(false);
        say("peer disconnected", "down");
      });

      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(BLE_SERVICE);
      const frameCh = await service.getCharacteristic(BLE_FRAME);
      const cmdCh = await service.getCharacteristic(BLE_CMD);
      await frameCh.startNotifications();
      frameCh.addEventListener("characteristicvaluechanged", onFrame);

      deviceRef.current = device;
      cmdRef.current = cmdCh;
      setName(device.name || "NH-TAPE");
      setStatus("connected");
      say("linked · notifications on", "up");
    } catch (err) {
      setStatus("error");
      setError(
        err?.name === "NotFoundError" ? "No device chosen." : err?.message || "The BLE link could not be opened."
      );
    }
  }

  function disconnect() {
    setStreaming(false);
    try {
      deviceRef.current?.gatt?.disconnect();
    } catch {
      /* already gone */
    }
    deviceRef.current = null;
    cmdRef.current = null;
    setStatus("idle");
    say("link closed", "muted");
  }

  const send = useCallback(async (line) => {
    const cmd = cmdRef.current;
    if (!cmd) throw new Error("No BLE peer connected.");
    await cmd.writeValue(new TextEncoder().encode(line));
    setSent((n) => n + 1);
  }, []);

  // One poll of the feed, then one frame per row: the board never talks to the
  // network itself, it only hears these notifications.
  const pushTape = useCallback(async () => {
    if (!deviceKey) throw new Error("No device key — save the device first.");
    const res = await base44.functions.invoke("deviceFeed", { key: deviceKey, symbols });
    const body = res.data || {};
    const list = Array.isArray(body.d) ? body.d : [];
    if (!list.length) throw new Error("The feed returned nothing to push.");
    // One frame at a time with a short gap: a peer that has not finished reading
    // the last notification drops the next one, which shows up as a missing row.
    for (const row of list) {
      await send(encodeRow(row));
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    const news = Array.isArray(body.n) ? body.n[0] : null;
    if (news) await send(encodeHeadline(news));
    say(`pushed ${list.length} rows over BLE`, "up");
  }, [deviceKey, symbols, send, say]);

  async function pushNow() {
    setBusy(true);
    setError("");
    try {
      await pushTape();
    } catch (err) {
      setError(err?.message || "The push failed.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!streaming) return undefined;
    const tick = () => {
      pushTape().catch((err) => {
        setError(err?.message || "The stream stopped.");
        setStreaming(false);
      });
    };
    tick();
    const id = setInterval(tick, Math.max(10, Number(refreshSeconds) || 15) * 1000);
    return () => clearInterval(id);
  }, [streaming, pushTape, refreshSeconds]);

  return {
    supported,
    status,
    name,
    error,
    frames,
    rows: Object.values(rows),
    headline,
    sent,
    streaming,
    busy,
    connect,
    disconnect,
    pushNow,
    toggleStream: () => setStreaming((on) => !on),
  };
}