import React, { useEffect, useRef, useState } from "react";
import { CornerDownLeft, Eraser, Plug, Unplug } from "lucide-react";
import { modeByNumber } from "@/lib/saConsole";

const TONES = {
  in: "text-primary",
  out: "text-screen-foreground",
  device: "text-screen-foreground/85",
  sys: "text-screen-muted",
  err: "text-alert",
  head: "text-primary",
};

export default function ShellConsole({ shell }) {
  const { entries, run, busy, mode, pending, serial, clear } = shell;
  const [input, setInput] = useState("");
  const [history, setHistory] = useState([]);
  const [cursor, setCursor] = useState(-1);
  const endRef = useRef(null);
  const active = modeByNumber(mode);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [entries, busy]);

  function submit(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    run(text);
    setHistory((prev) => [...prev, text].slice(-40));
    setCursor(-1);
    setInput("");
  }

  function recall(event) {
    if (!history.length) return;
    if (event.key === "ArrowUp") {
      event.preventDefault();
      const next = cursor < 0 ? history.length - 1 : Math.max(0, cursor - 1);
      setCursor(next);
      setInput(history[next]);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (cursor < 0) return;
      const next = cursor + 1;
      if (next >= history.length) {
        setCursor(-1);
        setInput("");
      } else {
        setCursor(next);
        setInput(history[next]);
      }
    }
  }

  const { bridge } = shell;
  const linkLabel = serial.connected ? "USB SESSION" : pending ? "RELAY · WAITING" : "C5 RELAY";
  const linkTone = serial.connected ? "border-up/45 text-up" : "border-primary/45 text-primary";

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-md border border-border bg-card">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
        <h2 className="label-xs mr-auto">ssh nh@sa · shell</h2>
        <span className={`flex items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] ${linkTone}`}>
          <span className={`h-1.5 w-1.5 ${serial.connected ? "bg-up" : "bg-primary"}`} />
          {linkLabel}
        </span>
        {!serial.connected && (
          <span
            title={bridge.lastSeen ? `Last bridge heartbeat ${new Date(bridge.lastSeen).toLocaleString("en-US")}` : "No bridge heartbeat yet"}
            className={`flex items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] ${
              bridge.online ? "border-up/45 text-up" : "border-down/45 text-down"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${bridge.online ? "bg-up" : "bg-down"}`} />
            C5 {bridge.online ? "LIVE" : "STALE"}
          </span>
        )}
        <span className="border border-border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] text-muted-foreground">
          {active ? `${active.n} ${active.name}` : "HIZ"}
        </span>
        <button
          type="button"
          onClick={() => (serial.connected ? serial.disconnect() : serial.connect())}
          className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
        >
          {serial.connected ? <Unplug className="h-3 w-3" /> : <Plug className="h-3 w-3" />}
          {serial.connected ? "DISCONNECT" : "CONNECT USB"}
        </button>
        <button
          type="button"
          onClick={clear}
          aria-label="Clear shell"
          className="border border-border p-1 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
        >
          <Eraser className="h-3 w-3" />
        </button>
      </div>

      <div className="h-[460px] overflow-auto bg-screen px-3 py-2.5">
        {entries.length === 0 && <p className="num text-[11px] text-screen-muted">Console cleared. Type help.</p>}
        {entries.map((entry) => (
          <div
            key={entry.id}
            className={`num whitespace-pre-wrap break-words text-[11.5px] leading-relaxed ${TONES[entry.tone] || TONES.out}`}
          >
            {entry.text}
          </div>
        ))}
        {(busy || pending > 0) && (
          <div className="num text-[11px] text-screen-muted">{pending > 0 ? "… waiting for the board" : "…"}</div>
        )}
        <div ref={endRef} />
      </div>

      <p className="border-t border-border px-3 py-1.5 text-[10px] leading-relaxed text-muted-foreground">
        Raw passthrough: any line the desk does not answer itself goes to the board unchanged. The C5 bridge polls the
        queue every 2.5 s, so a session survives a mode change or a page reload.
      </p>

      {serial.blocked && (
        <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          This frame blocks USB serial — the shell still works over the C5 relay.
        </p>
      )}
      {serial.error && <p className="border-t border-border px-3 py-2 text-[11px] text-down">{serial.error}</p>}

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-border px-3 py-2">
        <span className="num shrink-0 text-[11px] text-primary">nh@sa:~$</span>
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={recall}
          placeholder="help · mode · m 5 · i2c scan · keys"
          aria-label="Shell command"
          autoComplete="off"
          spellCheck={false}
          className="num h-8 min-w-0 flex-1 rounded-[3px] border border-border bg-secondary px-2 text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="keycap flex h-8 shrink-0 items-center gap-1 px-2 text-[11px] text-muted-foreground disabled:opacity-40"
        >
          <CornerDownLeft className="h-3 w-3" /> Run
        </button>
      </form>
    </section>
  );
}