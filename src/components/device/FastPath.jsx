import React from "react";
import CodeBlock from "@/components/device/CodeBlock";
import { buildPioFlasher } from "@/lib/pioProject";

export default function FastPath({ firmware }) {
  const script = buildPioFlasher({ sketch: firmware, tag: "nightheron" });

  return (
    <div className="space-y-2.5">
      <ol className="space-y-1.5 font-body text-[11.5px] leading-relaxed text-muted-foreground">
        <li>
          <span className="num text-primary">1.</span> Save the script as{" "}
          <span className="num not-italic">flash.sh</span>, then run{" "}
          <span className="num not-italic">chmod +x flash.sh &amp;&amp; ./flash.sh</span> with the Cardputer on USB.
          Nothing to edit — the key is already in it.
        </li>
        <li>
          <span className="num text-primary">2.</span> It installs PlatformIO if it is missing, compiles the sketch,
          flashes the board and keeps <span className="num not-italic">nightheron.bin</span> beside the script.
        </li>
        <li>
          <span className="num text-primary">3.</span> The tape starts on its own; press{" "}
          <span className="num not-italic">HELP</span> in the Serial console for commands.
        </li>
      </ol>
      <CodeBlock code={script} label="Copy flash script" filename="flash.sh" />
    </div>
  );
}