import React, { useEffect, useRef } from "react";

function lineClass(line) {
  if (line.startsWith(">")) return "text-primary";
  if (line.startsWith("[")) return "text-muted-foreground";
  return "text-foreground/90";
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
      className="h-[52vh] min-h-[240px] overflow-auto border border-border bg-card/70 p-3 font-mono text-[11.5px] leading-[1.6]"
    >
      {lines.length === 0 ? (
        <p className="text-muted-foreground">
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