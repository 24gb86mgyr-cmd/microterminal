import React from "react";

const TONE = {
  muted: "text-muted-foreground",
  info: "text-screen-foreground",
  ok: "text-up",
  down: "text-down",
};

export default function FlashLog({ log }) {
  return (
    <div className="screen mt-3 min-h-[220px] overflow-hidden">
      <div className="max-h-[260px] overflow-y-auto px-3 py-2.5">
        {log.length === 0 ? (
          <p className="font-mono text-[10.5px] leading-relaxed text-screen-muted">
            waiting — the bootloader conversation appears here line by line
          </p>
        ) : (
          log.map((line) => (
            <p key={line.id} className="font-mono text-[10.5px] leading-relaxed">
              <span className="text-screen-muted">{line.at}</span>{" "}
              <span className={TONE[line.tone] || TONE.muted}>{line.text}</span>
            </p>
          ))
        )}
      </div>
    </div>
  );
}