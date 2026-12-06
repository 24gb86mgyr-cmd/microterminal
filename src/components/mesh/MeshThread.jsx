import React from "react";
import { Trash2 } from "lucide-react";

const STATE = {
  sending: ["sending", "text-muted-foreground"],
  accepted: ["accepted", "text-primary"],
  delivered: ["delivered", "text-up"],
  unconfirmed: ["unconfirmed", "text-alert"],
  failed: ["failed", "text-down"],
  received: ["rx", "text-muted-foreground/80"],
};

const FALLBACK = ["received", "text-muted-foreground/80"];

const timeOf = (value) =>
  new Date(value).toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default function MeshThread({ conversation, messages, onClear }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-baseline justify-between gap-2 border-b border-border px-3 py-2">
        <div className="min-w-0">
          <h2 className="title-hand truncate">
            {conversation?.kind === "ch" ? "# " : "› "}
            {conversation?.name || "No conversation"}
          </h2>
          <p className="num text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
            {conversation?.kind === "ch" ? `channel ${conversation?.target}` : "direct"} · {messages.length} message
            {messages.length === 1 ? "" : "s"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          disabled={!messages.length}
          className="keycap flex shrink-0 items-center gap-1 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground disabled:opacity-40"
        >
          <Trash2 className="h-3 w-3" /> Clear
        </button>
      </header>

      <div className="max-h-[460px] min-h-[260px] flex-1 overflow-y-auto">
        {!messages.length ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-1 px-6 text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">No traffic yet</p>
            <p className="max-w-[280px] text-[11.5px] leading-relaxed text-muted-foreground/80">
              Nothing has arrived in this conversation. Sent messages appear here immediately and change state when the
              board confirms the frame.
            </p>
          </div>
        ) : (
          messages.map((row) => {
            const [label, cls] = STATE[row.state] || FALLBACK;
            return (
              <div
                key={row.id}
                className={`flex gap-2 border-l-2 px-3 py-1.5 ${row.dir === "out" ? "border-primary/60" : "border-border"}`}
              >
                <span className="num shrink-0 pt-0.5 text-[9px] text-muted-foreground/70">{timeOf(row.at)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1.5">
                    <span
                      className={`font-mono text-[9.5px] uppercase tracking-[0.1em] ${
                        row.dir === "out" ? "text-primary" : "text-foreground"
                      }`}
                    >
                      {row.dir === "out" ? "desk" : row.name}
                    </span>
                    <span className={`font-mono text-[8.5px] uppercase tracking-[0.12em] ${cls}`}>{label}</span>
                    {row.rssi !== null && row.rssi !== undefined && (
                      <span className="num text-[8.5px] text-muted-foreground/70">{row.rssi} dBm</span>
                    )}
                  </div>
                  <p className="mt-0.5 break-words text-[12px] leading-relaxed text-foreground/90">{row.text}</p>
                  {row.note && <p className="mt-0.5 text-[10px] leading-snug text-down">{row.note}</p>}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}