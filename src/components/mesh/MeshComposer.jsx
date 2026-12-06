import React, { useState } from "react";
import { Send } from "lucide-react";

export default function MeshComposer({ onSend, limit, busy, disabled, hint, target }) {
  const [draft, setDraft] = useState("");
  const clean = draft.replace(/\s+/g, " ").trim();
  const ready = clean.length > 0 && !busy && !disabled;

  function submit(event) {
    event?.preventDefault();
    if (!ready) return;
    onSend(clean);
    setDraft("");
  }

  function onKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="border-t border-border p-2.5">
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value.slice(0, limit))}
        onKeyDown={onKeyDown}
        rows={2}
        placeholder={disabled ? "No transport — connect the Cardputer or wait for the bridge" : `Message ${target}`}
        aria-label="Mesh message"
        disabled={disabled}
        className="w-full resize-none rounded-sm border border-border bg-secondary px-2.5 py-2 text-[12px] leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 disabled:opacity-60"
      />
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[9.5px] text-muted-foreground/80">
          <span className="num text-muted-foreground">
            {clean.length}/{limit}
          </span>
          <span className="hidden sm:inline"> · {hint}</span>
        </span>
        <button
          type="submit"
          disabled={!ready}
          className="keycap keycap-primary flex shrink-0 items-center gap-1.5 px-2.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.12em] disabled:opacity-40"
        >
          <Send className="h-3 w-3" /> {busy ? "Sending" : "Send"}
        </button>
      </div>
    </form>
  );
}