import React from "react";
import CodeBlock from "@/components/device/CodeBlock";
import {
  BUILD_CMD,
  CONFIG_EXAMPLE,
  ESPTOOL_CMD,
  NIGHT_HERON,
  PLATFORMIO_INI,
  UPLOAD_CMD,
} from "@/lib/nightHeron";

function Step({ n, title, children }) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="num text-[11px] text-primary">{n}.</span>
        <span className="title-hand">{title}</span>
      </div>
      <div className="mt-1.5 space-y-1.5 pl-4">{children}</div>
    </div>
  );
}

export default function NightHeronBuild() {
  return (
    <div className="space-y-4">
      <Step n="1" title="Set the WiFi">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Copy the example to <span className="num not-italic">src/MarketConfig.h</span> and fill in a 2.4 GHz
          network. Left empty it still compiles, and MARKET reads SET WIFI CONFIG.
        </p>
        <CodeBlock code={CONFIG_EXAMPLE} label="Copy config example" filename="MarketConfig.example.h" />
      </Step>

      <Step n="2" title="Check the build file">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Pinned platform and libraries — the same versions the board was written against.
        </p>
        <CodeBlock code={PLATFORMIO_INI} label="Copy platformio.ini" filename="platformio.ini" />
      </Step>

      <Step n="3" title="Build, no upload">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Archives the binaries, partition table and a SHA-256 manifest under{" "}
          <span className="num not-italic">releases/</span>. Needs the existing Python env at{" "}
          <span className="num not-italic">~/.venvs/bitpirate</span>; otherwise run{" "}
          <span className="num not-italic">pio run -e {NIGHT_HERON.env}</span> directly.
        </p>
        <CodeBlock code={BUILD_CMD} label="Copy build command" />
      </Step>

      <Step n="4" title="Put it on the board">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Over USB with PlatformIO, or flash the archived binaries from{" "}
          <span className="num not-italic">releases/</span> with esptool — bootloader first, then the partition
          table, then the app.
        </p>
        <CodeBlock code={UPLOAD_CMD} label="Copy upload command" />
        <CodeBlock code={ESPTOOL_CMD} label="Copy esptool command" />
      </Step>

      <div>
        <div className="label-xs mb-1.5">Before you hand a build to anyone</div>
        <ul className="space-y-1 text-[11px] leading-relaxed text-muted-foreground">
          {NIGHT_HERON.notes.map((note) => (
            <li key={note} className="flex gap-1.5">
              <span className="text-primary">·</span>
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}