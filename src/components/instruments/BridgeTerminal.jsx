import React, { useRef, useState } from "react";
import { CornerDownLeft, Eraser } from "lucide-react";
import { pingFeed } from "@/lib/instruments";

const QUICK = ["HELP", "PING", "INFO", "MEMORY"];

const TONES = {
  in: "text-primary",
  out: "text-foreground",
  err: "text-down",
  sys: "text-muted-foreground",
};

export default function BridgeTerminal({ device }) {
  const [lines, setLines] = useState([
    { id: 0, tone: "sys", text: "Night Heron bridge console. Type HELP for commands." },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);

  function log(tone, text) {
    setLines((prev) => [...prev, { id: nextId.current, tone, text }].slice(-200));
    nextId.current += 1;
  }

  async function run(raw) {
    const command = String(raw || "").trim().toUpperCase();
    if (!command || busy) return;
    log("in", `NH/WEXP> ${command}`);
    setBusy(true);
    try {
      if (command === "HELP") {
        log("out", "HELP · PING · INFO · MEMORY · TAPE");
      } else if (command === "PING") {
        const { ms, data } = await pingFeed(device?.device_key);
        log("out", `OK ${ms} ms · ${(data?.d || []).length} quotes · ${(data?.n || []).length} headlines`);
      } else if (command === "INFO") {
        log(
          "out",
          `host ${device?.host || "—"} · ${device?.refresh_seconds || 15}s cadence · ${
            (device?.symbols || []).length
          } symbols · key ${device?.device_key ? "set" : "missing"}`
        );
      } else if (command === "MEMORY") {
        const { data } = await pingFeed(device?.device_key);
        log("out", `${JSON.stringify(data || {}).length} bytes in the last feed payload`);
      } else if (command === "TAPE") {
        log("out", (device?.symbols || []).join(" ") || "no symbols on the tape");
      } else {
        log("err", `${command} is not a bridge command. Try HELP.`);
      }
    } catch (err) {
      log("err", "ERR the feed did not answer");
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    run(input);
    setInput("");
  }

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
        <h2 className="label-xs mr-auto">Bridge terminal</h2>
        {QUICK.map((command) => (
          <button
            key={command}
            type="button"
            disabled={busy}
            onClick={() => run(command)}
            className="num border border-border px-1.5 py-0.5 text-[9px] tracking-[0.1em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
          >
            {command}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setLines([])}
          aria-label="Clear terminal"
          className="border border-border p-1 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
        >
          <Eraser className="h-3 w-3" />
        </button>
      </div>

      <div className="h-56 overflow-auto bg-background/70 px-3 py-2">
        {lines.map((line) => (
          <div key={line.id} className={`num whitespace-pre-wrap break-words text-[11px] leading-relaxed ${TONES[line.tone]}`}>
            {line.text}
          </div>
        ))}
        {busy && <div className="num text-[11px] text-muted-foreground">…</div>}
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-border px-3 py-2">
        <span className="num shrink-0 text-[11px] text-primary">NH/WEXP&gt;</span>
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Type a command"
          aria-label="Bridge command"
          className="num h-8 min-w-0 flex-1 border border-border bg-background px-2 text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="flex h-8 shrink-0 items-center gap-1 border border-border px-2 text-[11px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
        >
          <CornerDownLeft className="h-3 w-3" /> Run
        </button>
      </form>
    </section>
  );
}