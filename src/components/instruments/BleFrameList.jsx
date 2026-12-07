import React from "react";

const TONE = {
  muted: "text-screen-muted",
  info: "text-screen-foreground",
  up: "text-up",
  down: "text-down",
};

// The BLE conversation, newest last, in the same screen style as the flash log.
export default function BleFrameList({ frames }) {
  return (
    <div className="screen mt-3 min-h-[120px] overflow-hidden">
      <div className="max-h-[160px] overflow-y-auto px-3 py-2">
        {frames.length === 0 ? (
          <p className="font-mono text-[10.5px] leading-relaxed text-screen-muted">
            no frames yet — connect, then the notifications appear here
          </p>
        ) : (
          frames.map((line) => (
            <p key={line.id} className="font-mono text-[10.5px] leading-relaxed">
              <span className="text-screen-muted">{line.at}</span>{" "}
              <span className={TONE[line.tone] || TONE.info}>{line.text}</span>
            </p>
          ))
        )}
      </div>
    </div>
  );
}