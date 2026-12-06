import { useCallback, useEffect, useRef, useState } from "react";

const MAX_LINES = 800;

export default function useSerialPort() {
  const supported = typeof navigator !== "undefined" && "serial" in navigator;
  const [connected, setConnected] = useState(false);
  const [baud, setBaud] = useState(115200);
  const [lines, setLines] = useState([]);
  const [error, setError] = useState("");
  const [granted, setGranted] = useState(false);
  const [blocked, setBlocked] = useState(false);

  const linesRef = useRef([]);
  const portRef = useRef(null);
  const readerRef = useRef(null);
  const stopRef = useRef(false);
  const connectedRef = useRef(false);
  const baudRef = useRef(baud);
  baudRef.current = baud;

  // The ref is the live log; state only mirrors it. A caller waiting for the
  // answer to one line reads the ref, which no render can leave stale.
  const append = useCallback((text) => {
    const next = linesRef.current.concat(String(text));
    linesRef.current = next.length > MAX_LINES ? next.slice(next.length - MAX_LINES) : next;
    setLines(linesRef.current);
  }, []);

  const updateConnected = useCallback((value) => {
    connectedRef.current = value;
    setConnected(value);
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
        // A stream that ended without us asking means the board went away.
        if (!stopRef.current) break;
      }
      if (buffer.length) append(buffer);
    },
    [append]
  );

  const openPort = useCallback(
    async (port) => {
      try {
        await port.open({ baudRate: baudRef.current });
      } catch (err) {
        if (port.readable || port.writable) {
          setError("That port is already open in another tab.");
          return;
        }
        throw err;
      }
      portRef.current = port;
      stopRef.current = false;
      updateConnected(true);
      setError("");
      append(`[connected · ${baudRef.current} baud]`);
      readLoop(port);
    },
    [append, readLoop, updateConnected]
  );

  const connect = useCallback(
    async (forcePrompt = false) => {
      if (!supported || blocked) {
        setError(
          blocked
            ? "The preview frame blocks USB serial — open this page in its own tab, then connect."
            : "This browser cannot reach USB serial. Use Chrome or Edge on a computer."
        );
        return;
      }
      setError("");
      try {
        let port = null;
        if (!forcePrompt) {
          const known = await navigator.serial.getPorts();
          port = known && known.length ? known[0] : null;
        }
        if (!port) port = await navigator.serial.requestPort();
        await openPort(port);
        setGranted(true);
      } catch (err) {
        if (err?.name === "SecurityError") {
          setBlocked(true);
          setError("The preview frame blocks USB serial — open this page in its own tab, then connect.");
        } else if (err?.name !== "NotFoundError") {
          setError(err.message || "Could not open the port.");
        }
      }
    },
    [supported, blocked, openPort]
  );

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
    updateConnected(false);
    append("[disconnected]");
  }, [append, updateConnected]);

  const send = useCallback(
    async (text) => {
      const port = portRef.current;
      if (!connectedRef.current || !port?.writable) {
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

  const clear = useCallback(() => {
    linesRef.current = [];
    setLines([]);
  }, []);

  // Reflect an unplug and try to get the port back when it returns.
  useEffect(() => {
    if (!supported) return;
    let alive = true;

    // The preview runs in a frame without the serial permission, so this can
    // reject with a SecurityError: report it instead of throwing.
    navigator.serial
      .getPorts()
      .then((ports) => {
        if (alive) setGranted(Boolean(ports && ports.length));
      })
      .catch((err) => {
        if (alive && err?.name === "SecurityError") setBlocked(true);
      });

    const onDisconnect = () => {
      if (!connectedRef.current) return;
      stopRef.current = true;
      portRef.current = null;
      updateConnected(false);
      append("[port unplugged]");
    };
    const onConnect = async () => {
      if (connectedRef.current || !alive) return;
      try {
        const ports = await navigator.serial.getPorts();
        if (!ports || !ports.length) return;
        await openPort(ports[0]);
      } catch (err) {
        if (err?.name === "SecurityError") setBlocked(true);
        else setError(err.message || "Could not reopen the port.");
      }
    };

    try {
      navigator.serial.addEventListener("disconnect", onDisconnect);
      navigator.serial.addEventListener("connect", onConnect);
    } catch {
      /* no event target in this frame */
    }
    return () => {
      alive = false;
      try {
        navigator.serial.removeEventListener("disconnect", onDisconnect);
        navigator.serial.removeEventListener("connect", onConnect);
      } catch {
        /* ignore */
      }
    };
  }, [supported, append, openPort, updateConnected]);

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

  return {
    supported,
    connected,
    blocked,
    granted,
    baud,
    setBaud,
    lines,
    linesRef,
    error,
    connect,
    disconnect,
    send,
    clear,
  };
}