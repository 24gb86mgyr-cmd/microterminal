import { useCallback, useEffect, useRef, useState } from "react";

const MAX_LINES = 500;

export default function useSerialPort() {
  const supported = typeof navigator !== "undefined" && "serial" in navigator;
  const [connected, setConnected] = useState(false);
  const [baud, setBaud] = useState(115200);
  const [lines, setLines] = useState([]);
  const [error, setError] = useState("");

  const portRef = useRef(null);
  const readerRef = useRef(null);
  const stopRef = useRef(false);

  const append = useCallback((text) => {
    setLines((prev) => {
      const next = [...prev, text];
      return next.length > MAX_LINES ? next.slice(next.length - MAX_LINES) : next;
    });
  }, []);

  const readLoop = useCallback(
    async (port) => {
      const decoder = new TextDecoder();
      let buffer = "";
      while (port.readable && !stopRef.current) {
        const reader = port.readable.getReader();
        readerRef.current = reader;
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const parts = buffer.split(/\r?\n/);
            buffer = parts.pop();
            parts.forEach((line) => append(line));
          }
        } catch (err) {
          if (!stopRef.current) append(`[read error] ${err.message}`);
        } finally {
          reader.releaseLock();
          readerRef.current = null;
        }
      }
    },
    [append]
  );

  const connect = useCallback(async () => {
    if (!supported) {
      setError("This browser cannot open serial ports. Use Chrome or Edge on a desktop.");
      return;
    }
    setError("");
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: baud });
      portRef.current = port;
      stopRef.current = false;
      setConnected(true);
      append(`[connected · ${baud} baud]`);
      readLoop(port);
    } catch (err) {
      if (err?.name !== "NotFoundError") setError(err.message || "Could not open the port.");
    }
  }, [supported, baud, append, readLoop]);

  const disconnect = useCallback(async () => {
    stopRef.current = true;
    try {
      await readerRef.current?.cancel();
    } catch {
      /* reader already gone */
    }
    try {
      await portRef.current?.close();
    } catch {
      /* port already closed */
    }
    portRef.current = null;
    setConnected(false);
    append("[disconnected]");
  }, [append]);

  const send = useCallback(
    async (text) => {
      const port = portRef.current;
      if (!port?.writable) {
        setError("Nothing is connected.");
        return false;
      }
      try {
        const writer = port.writable.getWriter();
        await writer.write(new TextEncoder().encode(`${text}\r\n`));
        writer.releaseLock();
        append(`> ${text}`);
        setError("");
        return true;
      } catch (err) {
        setError(err.message || "Write failed.");
        return false;
      }
    },
    [append]
  );

  const clear = useCallback(() => setLines([]), []);

  useEffect(
    () => () => {
      stopRef.current = true;
      try {
        readerRef.current?.cancel();
      } catch {
        /* ignore */
      }
      try {
        portRef.current?.close();
      } catch {
        /* ignore */
      }
    },
    []
  );

  return { supported, connected, baud, setBaud, lines, error, connect, disconnect, send, clear };
}