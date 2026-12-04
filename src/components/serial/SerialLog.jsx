import React, { useEffect, useRef } from "react";

function lineClass(line) {
  if (line.startsWith(">")) return "text-primary";
  if (line.startsWith("[")) return "text-screen-muted";
  return "text-screen-foreground/90";
}

export default function SerialLog({ lines }) {
  const boxRef = useRef(null);

  useEffect(() => {
    const el = boxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  return (
    <div
      ref={boxRef}
      className="h-[52vh] min-h-[240px] overflow-auto rounded-sm border border-border bg-screen p-3 font-mono text-[11.5px] leading-[1.6]"
    >
      {lines.length === 0 ? (
        <p className="text-screen-muted">
          Nothing yet. Plug in the board, open its port, and the device output lands here.
        </p>
      ) : (
        lines.map((line, i) => (
          <div key={i} className={`whitespace-pre-wrap break-words ${lineClass(line)}`}>
            {line || "\u00a0"}
          </div>
        ))
      )}
    </div>
  );
}