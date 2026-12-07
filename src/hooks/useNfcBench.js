import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The NFC bench runs one verb at a time: over USB the board answers directly,
// with no port open the same line is queued for the C5 relay. Either way the
// reply text comes back here, and the stored reading updates by itself.
export default function useNfcBench({ device, serial } = {}) {
  const [reading, setReading] = useState((device && device.telemetry && device.telemetry.nfc) || null);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);

  useEffect(() => {
    setReading((device && device.telemetry && device.telemetry.nfc) || null);
  }, [device && device.telemetry && device.telemetry.nfc && device.telemetry.nfc.at]);

  useEffect(() => {
    const unsubscribe = base44.entities.Device.subscribe((event) => {
      if (event.type !== "update" && event.type !== "create") return;
      const id = event.id || (event.data && event.data.id);
      if (device && device.id && id && id !== device.id) return;
      const next = event.data && event.data.telemetry && event.data.telemetry.nfc;
      if (next) setReading(next);
    });
    return unsubscribe;
  }, [device && device.id]);

  const push = useCallback((tone, text) => {
    setLog((prev) => [...prev, { id: nextId.current++, at: Date.now(), tone, text: String(text ?? "") }].slice(-40));
  }, []);

  const run = useCallback(
    async (raw) => {
      const text = String(raw || "").trim();
      if (!text || busy) return "";
      setBusy(true);
      push("in", text);
      try {
        if (serial && serial.connected) {
          const cursor = serial.linesRef.current.length;
          if (!(await serial.send(text))) {
            push("err", "The port did not accept the verb.");
            return "";
          }
          const out = [];
          const started = Date.now();
          let at = cursor;
          let last = Date.now();
          while (Date.now() - started < 8000) {
            const all = serial.linesRef.current;
            if (all.length < at) at = 0;
            if (all.length > at) {
              all.slice(at).forEach((line) => {
                if (!line || line.startsWith("> ") || line.startsWith("sa> ")) return;
                out.push(line);
              });
              at = all.length;
              last = Date.now();
            }
            if (out.length && Date.now() - last >= 600) break;
            await wait(120);
          }
          const answer = out.join("\n");
          (answer ? answer.split("\n") : ["no reply - check the USB session"]).forEach((line) =>
            push(line.startsWith("ERR") ? "err" : "out", line)
          );
          return answer;
        }

        const res = await base44.functions.invoke("deviceShell", { op: "send", text });
        const id = res.data && res.data.id;
        if (!id) {
          push("err", (res.data && res.data.error) || "The bridge refused the verb.");
          return "";
        }
        push("sys", "queued · the board picks it up on its next poll (≤ 2.5 s)");
        const started = Date.now();
        while (Date.now() - started < 25000) {
          await wait(900);
          const poll = await base44.functions.invoke("deviceShell", { op: "fetch", ids: [id] });
          const row = ((poll.data && poll.data.rows) || [])[0];
          if (!row) continue;
          if (row.state === "done" || row.state === "error") {
            const output = row.output || (row.state === "error" ? "ERR" : "");
            (output ? output.split("\n") : ["done"]).forEach((line) =>
              push(row.state === "error" || line.startsWith("ERR") ? "err" : "out", line)
            );
            return output;
          }
        }
        push("err", "No reply within 25 s — the board has not polled. Check the C5 link.");
        return "";
      } catch (error) {
        push("err", error?.response?.data?.error || error?.message || "The verb failed.");
        return "";
      } finally {
        setBusy(false);
      }
    },
    [busy, push, serial]
  );

  return { reading, log, run, busy, link: serial && serial.connected ? "USB" : "C5 relay" };
}