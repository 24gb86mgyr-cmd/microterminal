import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import useSerialPort from "@/hooks/useSerialPort";
import { isFresh } from "@/lib/format";
import { SA_BANNER, SA_VERSION, runShellLine } from "@/lib/saConsole";

const POLL_MS = 1400;
const MAX_ENTRIES = 400;
const QUEUE_NOTE_MS = 20000;

// The shell: one session, two transports. A Cardputer on USB answers directly;
// with no port open the same line is queued for the board and relayed through
// the C5 bridge, which is always connected.
export default function useSaShell({ device } = {}) {
  const serial = useSerialPort();
  const [entries, setEntries] = useState(() =>
    SA_BANNER.map((text, index) => ({ id: index, tone: index === 0 ? "head" : "sys", text }))
  );
  const [mode, setMode] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(0);
  const [relay, setRelay] = useState({ frames: 0, lastFrame: null });

  const nextId = useRef(10);
  const seen = useRef(0);
  const waiting = useRef(new Map());
  const noted = useRef(new Set());

  const push = useCallback((tone, text) => {
    setEntries((prev) =>
      [...prev, { id: nextId.current++, tone, text: String(text ?? "") }].slice(-MAX_ENTRIES)
    );
  }, []);

  // Anything the board prints lands in the same log as the desk's own replies.
  useEffect(() => {
    const lines = serial.lines || [];
    if (lines.length < seen.current) seen.current = 0;
    const fresh = lines.slice(seen.current);
    seen.current = lines.length;
    if (!fresh.length) return;
    setRelay((prev) => ({ frames: prev.frames + fresh.length, lastFrame: Date.now() }));
    fresh.forEach((text) => {
      if (!text || text.startsWith("> ") || text.startsWith("sa> ")) return;
      if (text.startsWith("#PCAP ")) return; // captured-frame data — useWifiSniff owns these
      if (text.startsWith("[connected")) {
        push("sys", text.replace(/[[\]]/g, ""));
        return;
      }
      push(text.startsWith("[") ? "sys" : "device", text);
    });
  }, [serial.lines, push]);

  const run = useCallback(
    async (raw) => {
      const text = String(raw || "").trim();
      if (!text || busy) return;
      push("in", `nh@sa:~$ ${text}`);

      const link = serial.connected ? "usb" : "relay";
      const result = runShellLine(text, {
        modeNumber: mode,
        link,
        frames: relay.frames,
        lastFrame: relay.lastFrame,
      });
      result.lines.forEach((line) => push("out", line));

      const selected = text.toUpperCase().match(/^(?:M|MODE)\s+(\d{1,2})$/);
      if (selected) setMode(Number(selected[1]));

      if (!result.device) return;

      setBusy(true);
      try {
        if (serial.connected) {
          const ok = await serial.send(result.device);
          if (!ok) push("err", "The port did not accept the line.");
        } else {
          const res = await base44.functions.invoke("deviceShell", { op: "send", text: result.device });
          const id = res.data && res.data.id;
          if (!id) {
            push("err", (res.data && res.data.error) || "The bridge refused the line.");
          } else {
            waiting.current.set(id, Date.now());
            setPending(waiting.current.size);
            push("sys", `queued ${id.slice(-6)} · relayed on the board's next poll (≤ 2.5 s)`);
          }
        }
      } catch (error) {
        push("err", error?.response?.data?.error || error?.message || "The relay failed.");
      } finally {
        setBusy(false);
      }
    },
    [busy, mode, push, relay.frames, relay.lastFrame, serial]
  );

  // Send one line and hand back its answer. The bench needs the reply text, not
  // just the echo: over USB it reads the lines that land after the write, and
  // over the relay it waits for the queued command to reach a terminal state.
  const runAndWait = useCallback(
    async (raw, { timeout = 9000, quiet = 700 } = {}) => {
      const text = String(raw || "").trim();
      if (!text) return "";
      push("in", `nh@sa:~$ ${text}`);
      const started = Date.now();

      if (serial.connected) {
        let cursor = serial.linesRef.current.length;
        if (!(await serial.send(text))) return "";
        const out = [];
        let last = Date.now();
        while (Date.now() - started < timeout) {
          const all = serial.linesRef.current;
          if (all.length < cursor) cursor = 0;
          if (all.length > cursor) {
            all.slice(cursor).forEach((line) => {
              if (!line || line.startsWith("> ") || line.startsWith("sa> ")) return;
              out.push(line);
            });
            cursor = all.length;
            last = Date.now();
          }
          if (out.length && Date.now() - last >= quiet) break;
          await new Promise((resolve) => setTimeout(resolve, 120));
        }
        return out.join("\n");
      }

      const res = await base44.functions.invoke("deviceShell", { op: "send", text });
      const id = res.data && res.data.id;
      if (!id) return "";
      push("sys", `queued ${id.slice(-6)} · waiting for the board's next poll`);
      while (Date.now() - started < timeout + 12000) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        const poll = await base44.functions.invoke("deviceShell", { op: "fetch", ids: [id] });
        const row = ((poll.data && poll.data.rows) || [])[0];
        if (!row) continue;
        if (row.state === "done" || row.state === "error") {
          if (row.output) {
            row.output.split("\n").forEach((line) => push(row.state === "error" ? "err" : "device", line));
          }
          return row.output || (row.state === "error" ? "ERR" : "");
        }
      }
      return "";
    },
    [push, serial]
  );

  // Read the answers back. One call covers every line still in flight.
  useEffect(() => {
    if (!pending) return;
    let alive = true;

    const tick = async () => {
      const ids = Array.from(waiting.current.keys());
      if (!ids.length) return;
      try {
        const res = await base44.functions.invoke("deviceShell", { op: "fetch", ids });
        const rows = (res.data && res.data.rows) || [];
        rows.forEach((row) => {
          if (!waiting.current.has(row.id)) return;
          if (row.state === "queued" || row.state === "sent") {
            if (!noted.current.has(row.id) && Date.now() - waiting.current.get(row.id) > QUEUE_NOTE_MS) {
              noted.current.add(row.id);
              push("sys", "still queued — the board has not polled yet. Check the C5 link.");
            }
            return;
          }
          waiting.current.delete(row.id);
          noted.current.delete(row.id);
          if (row.output) {
            row.output.split("\n").forEach((line) => push(row.state === "error" ? "err" : "device", line));
          } else {
            push("sys", row.state === "error" ? "the board reported an error" : "done");
          }
        });
        if (alive) setPending(waiting.current.size);
      } catch (error) {
        if (alive) push("err", error?.message || "Could not read the reply.");
      }
    };

    const timer = setInterval(tick, POLL_MS);
    tick();
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [pending, push]);

  return {
    entries,
    run,
    runAndWait,
    busy,
    mode,
    pending,
    relay,
    serial,
    bridge: { online: isFresh(device?.last_seen, 120), lastSeen: device?.last_seen || null },
    clear: () => setEntries([]),
    version: SA_VERSION,
  };
}