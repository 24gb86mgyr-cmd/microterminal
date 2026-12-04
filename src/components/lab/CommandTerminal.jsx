import React, { useEffect, useRef, useState } from "react";
import { CornerDownLeft, Eraser } from "lucide-react";

const TONES = {
  in: "text-primary",
  out: "text-foreground",
  s3: "text-primary/80",
  err: "text-down",
  sys: "text-muted-foreground",
};

const QUICK = ["HELP", "STATUS", "USB CHECK", "BRIDGE HISTORY", "FLOW TANKERS", "MACRO DFII10"];

export default function CommandTerminal({ entries, run, busy, clear }) {
  const [input, setInput] = useState("");
  const [history, setHistory] = useState([]);
  const [cursor, setCursor] = useState(-1);
  const endRef = useRef(null);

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

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-md border border-border bg-card">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
        <h2 className="label-xs mr-auto">Command terminal</h2>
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
          onClick={clear}
          aria-label="Clear terminal"
          className="border border-border p-1 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
        >
          <Eraser className="h-3 w-3" />
        </button>
      </div>

      <div className="h-[420px] overflow-auto bg-background/70 px-3 py-2">
        {entries.length === 0 && (
          <p className="num text-[11px] text-muted-foreground">Console cleared. Type HELP.</p>
        )}
        {entries.map((entry) => (
          <div
            key={entry.id}
            className={`num whitespace-pre-wrap break-words text-[11px] leading-relaxed ${TONES[entry.tone] || TONES.out}`}
          >
            {entry.text}
          </div>
        ))}
        {busy && <div className="num text-[11px] text-muted-foreground">…</div>}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-border px-3 py-2">
        <span className="num shrink-0 text-[11px] text-primary">NH&gt;</span>
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={recall}
          placeholder="Type a command · ↑ ↓ history"
          aria-label="Lab command"
          autoComplete="off"
          spellCheck={false}
          className="num h-8 min-w-0 flex-1 border border-border bg-background px-2 text-[11px] uppercase text-foreground placeholder:normal-case placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none"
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