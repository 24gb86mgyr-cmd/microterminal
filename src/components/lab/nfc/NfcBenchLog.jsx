import React from "react";

const TONES = {
  in: "text-foreground",
  out: "text-muted-foreground",
  err: "text-down",
  sys: "text-primary/80",
};

export default function NfcBenchLog({ log }) {
  return (
    <div className="mt-2 rounded-sm border border-border bg-screen p-2">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">Reply</span>
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">{log.length} lines</span>
      </div>
      <div className="mt-1 max-h-[104px] overflow-auto">
        {log.length === 0 ? (
          <p className="num text-[10.5px] leading-relaxed text-screen-muted">
            No verb sent yet. Scan a tag, then read, write or emulate.
          </p>
        ) : (
          log.slice(-8).map((entry) => (
            <p key={entry.id} className={`num whitespace-pre-wrap break-words text-[10.5px] leading-relaxed ${TONES[entry.tone] || TONES.out}`}>
              {entry.tone === "in" ? "nh> " : ""}
              {entry.text}
            </p>
          ))
        )}
      </div>
    </div>
  );
}