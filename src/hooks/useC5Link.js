import { useCallback, useEffect, useRef, useState } from "react";
import { C5_CMD, C5_NAME, C5_REPLY, C5_SERVICE } from "@/lib/c5Transport";

const clock = () => new Date().toLocaleTimeString("en-US", { hour12: false });

// The desk's end of the C5 slave: Web Bluetooth straight to the board at
// 10.0.0.92, one command written, the reply reassembled from its slices. This
// path needs no USB and no Wi-Fi client on the desk.
export default function useC5Link() {
  const supported = typeof navigator !== "undefined" && Boolean(navigator.bluetooth);

  const [status, setStatus] = useState("idle");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [log, setLog] = useState([]);
  const [sent, setSent] = useState(0);

  const deviceRef = useRef(null);
  const cmdRef = useRef(null);
  const bufRef = useRef("");
  const flushRef = useRef(null);
  const counter = useRef(0);

  const say = useCallback((tone, text) => {
    setLog((prev) => [...prev.slice(-40), { id: counter.current++, at: clock(), tone, text: String(text ?? "") }]);
  }, []);

  // A FEED reply arrives as several 170-byte notifications. They are collected
  // and shown as one answer once the burst stops, not as fragments.
  const onReply = useCallback(
    (event) => {
      bufRef.current += new TextDecoder().decode(event.target.value);
      clearTimeout(flushRef.current);
      flushRef.current = setTimeout(() => {
        const text = bufRef.current.trim();
        bufRef.current = "";
        if (text) say("out", text);
      }, 120);
    },
    [say]
  );

  useEffect(() => () => clearTimeout(flushRef.current), []);

  async function connect() {
    if (!supported) {
      setError("This browser has no Web Bluetooth — use Chrome or Edge on a desktop or Android.");
      return;
    }
    setStatus("connecting");
    setError("");
    try {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: C5_NAME }],
        optionalServices: [C5_SERVICE],
      });
      device.addEventListener("gattserverdisconnected", () => {
        cmdRef.current = null;
        deviceRef.current = null;
        setStatus("idle");
        say("down", "c5 disconnected");
      });

      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(C5_SERVICE);
      const cmd = await service.getCharacteristic(C5_CMD);
      const replyCh = await service.getCharacteristic(C5_REPLY);
      await replyCh.startNotifications();
      replyCh.addEventListener("characteristicvaluechanged", onReply);

      deviceRef.current = device;
      cmdRef.current = cmd;
      setName(device.name || C5_NAME);
      setStatus("connected");
      say("up", `linked · ${C5_NAME}`);
    } catch (err) {
      setStatus("error");
      setError(err?.name === "NotFoundError" ? "No device chosen." : err?.message || "The BLE link could not be opened.");
    }
  }

  function disconnect() {
    try {
      deviceRef.current?.gatt?.disconnect();
    } catch {
      /* already gone */
    }
    deviceRef.current = null;
    cmdRef.current = null;
    setStatus("idle");
    say("muted", "link closed");
  }

  const send = useCallback(
    async (line) => {
      const cmd = cmdRef.current;
      if (!cmd) throw new Error("No C5 connected.");
      await cmd.writeValue(new TextEncoder().encode(line));
      setSent((n) => n + 1);
      say("in", line);
    },
    [say]
  );

  async function run(line) {
    setError("");
    try {
      await send(line);
    } catch (err) {
      setError(err?.message || "The command was refused.");
    }
  }

  return { supported, status, name, error, log, sent, connect, disconnect, run };
}