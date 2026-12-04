import React from "react";
import CodeBlock from "@/components/device/CodeBlock";
import {
  BUILD_CMD,
  DEPLOY_CMD,
  ESPTOOL_CMD,
  NIGHT_HERON,
  PLATFORMIO_INI,
  ROLLBACK_BASE_CMD,
  ROLLBACK_CMD,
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
      <Step n="1" title="Check the build file">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Pinned platform and libraries — the same versions R04 was written against, including the pinned NFC driver.
        </p>
        <CodeBlock code={PLATFORMIO_INI} label="Copy platformio.ini" filename="platformio.ini" />
      </Step>

      <Step n="2" title="Build, no upload">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Archives the binaries, partition table and a SHA-256 manifest under{" "}
          <span className="num not-italic">releases/</span>. This must succeed before anything is deployed; otherwise
          run <span className="num not-italic">pio run -e {NIGHT_HERON.env}</span> directly.
        </p>
        <CodeBlock code={BUILD_CMD} label="Copy build command" />
      </Step>

      <Step n="3" title="Deploy the app partition">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Close the Lab USB and any serial monitor, power off, detach peripherals and enter G0 download mode. The script
          verifies the {NIGHT_HERON.verified} manifest, partition and bootloader equality, device MAC and security
          state, then writes only the application partition after the GO prompt. Stop on any mismatch.
        </p>
        <CodeBlock code={DEPLOY_CMD} label="Copy deploy command" />
      </Step>

      <Step n="4" title="Verify or roll back">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Reboot normally with peripherals detached and check BUILD, HEALTH, SYSTEM, MEMORY, CHRONOS, DISPLAY STATUS and
          navigation. Attach peripherals with power off, one at a time. Rollback restores a verified baseline and
          verifies the written app; neither script touches the C5 or the partition table.
        </p>
        <CodeBlock code={ROLLBACK_CMD} label="Copy rollback command" />
        <CodeBlock code={ROLLBACK_BASE_CMD} label="Copy CLI4 rollback" />
      </Step>

      <Step n="5" title="Manual flash, if you need it">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          PlatformIO over USB, or the archived binaries with esptool — bootloader first, then the partition table, then
          the app.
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