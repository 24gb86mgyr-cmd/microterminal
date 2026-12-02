import React from "react";
import CodeBlock from "@/components/device/CodeBlock";
import { buildFlashScript } from "@/lib/flashScript";

export default function FastPath({ firmware }) {
  const script = buildFlashScript(firmware);

  return (
    <div className="space-y-2.5">
      <ol className="space-y-1.5 font-body text-[11.5px] leading-relaxed text-muted-foreground">
        <li>
          <span className="num text-primary">1.</span> In the sketch below, replace the two WiFi lines with your
          network name and password.
        </li>
        <li>
          <span className="num text-primary">2.</span> Copy the script, save it as{" "}
          <span className="num not-italic">flash.sh</span>, then run{" "}
          <span className="num not-italic">chmod +x flash.sh &amp;&amp; ./flash.sh</span> with the Cardputer on USB.
        </li>
        <li>
          <span className="num text-primary">3.</span> It installs everything, compiles, flashes, and keeps the
          flashable binary. The tape starts on its own; press <span className="num not-italic">HELP</span> in the
          Serial console for commands.
        </li>
      </ol>
      <CodeBlock code={script} label="Copy flash script" filename="flash.sh" />
    </div>
  );
}