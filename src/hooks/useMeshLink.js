import { useCallback, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import useSerialPort from "@/hooks/useSerialPort";
import { isFresh } from "@/lib/format";

const USB_TIMEOUT = 7000;
const RELAY_TIMEOUT = 18000;
const RELAY_POLL_MS = 900;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// One session, two transports. A Cardputer on USB answers immediately; with no
// port open the same line is queued for the board and relayed through the C5
// bridge on its next poll. Queries are chained, so two of them can never read
// each other's reply.
export default function useMeshLink(device) {
  const serial = useSerialPort();
  const chain = useRef(Promise.resolve());
  const [error, setError] = useState("");

  const transport = serial.connected ? "usb" : isFresh(device?.last_seen, 120) ? "relay" : "offline";

  const execute = useCallback(
    async (command, { timeout } = {}) => {
      const text = String(command || "").trim();
      if (!text) return { ok: false, output: "", error: "Empty command." };

      if (serial.connected) {
        let cursor = serial.linesRef.current.length;
        if (!(await serial.send(text))) {
          return { ok: false, output: "", error: serial.error || "The port did not accept the line." };
        }
        const out = [];
        const started = Date.now();
        let last = Date.now();
        while (Date.now() - started < (timeout || USB_TIMEOUT)) {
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
          if (out.length && Date.now() - last >= 400) break;
          await sleep(90);
        }
        return { ok: true, output: out.join("\n"), error: "" };
      }

      if (transport === "offline") {
        return {
          ok: false,
          output: "",
          error: "No link. Open the Cardputer on USB, or wait for the board to poll the C5 bridge.",
        };
      }

      try {
        const res = await base44.functions.invoke("deviceShell", { op: "send", text });
        const id = res.data && res.data.id;
        if (!id) {
          return { ok: false, output: "", error: (res.data && res.data.error) || "The bridge refused the line." };
        }
        const started = Date.now();
        while (Date.now() - started < (timeout || RELAY_TIMEOUT)) {
          await sleep(RELAY_POLL_MS);
          const poll = await base44.functions.invoke("deviceShell", { op: "fetch", ids: [id] });
          const row = ((poll.data && poll.data.rows) || [])[0];
          if (!row) continue;
          if (row.state === "done") return { ok: true, output: row.output || "", error: "" };
          if (row.state === "error") {
            return { ok: false, output: row.output || "", error: row.output || "The board reported an error." };
          }
        }
        return { ok: false, output: "", error: "The board did not answer before the bridge window closed." };
      } catch (err) {
        return {
          ok: false,
          output: "",
          error: err?.response?.data?.error || err?.message || "The relay failed.",
        };
      }
    },
    [serial, transport]
  );

  const query = useCallback(
    (command, options = {}) => {
      const run = () => execute(command, options);
      const next = chain.current.then(run, run);
      chain.current = next.then(
        () => undefined,
        () => undefined
      );
      return next;
    },
    [execute]
  );

  return { serial, transport, query, error, setError };
}