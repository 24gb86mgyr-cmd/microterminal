import React, { useRef } from "react";
import { FileUp } from "lucide-react";
import FlashControls from "@/components/flash/FlashControls";
import FlashLog from "@/components/flash/FlashLog";
import { downloadRelease, fmtBytes } from "@/lib/firmwareReleases";

// The install half of the firmware page: what is selected in the registry (or a
// .bin from disk), the install button, and the bootloader conversation.
export default function FlashPanel({ flasher }) {
  const inputRef = useRef(null);
  const { release, file, phase, busy, progress, error, supported, blocked, log } = flasher;
  const ready = Boolean(file || release);

  const label = file
    ? `local · ${file.name}`
    : release
    ? `${release.version ? `${release.version} · ` : ""}${release.tag}${
        release.binary_bytes ? ` · ${fmtBytes(release.binary_bytes)}` : ""
      }`
    : "select a build above, or a local .bin";

  return (
    <section className="rounded-md border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <h2 className="label-xs">Flash the board</h2>
        <div className="flex min-w-0 items-center gap-2">
          <span className="num min-w-0 truncate text-[10px] text-muted-foreground">{label}</span>
          <input
            ref={inputRef}
            type="file"
            accept=".bin,application/octet-stream"
            className="hidden"
            onChange={(event) => flasher.chooseFile(event.target.files?.[0] || null)}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="keycap flex shrink-0 items-center gap-1.5 px-2 py-1 text-[9.5px] tracking-[0.1em] text-muted-foreground disabled:opacity-50"
          >
            <FileUp className="h-3 w-3" /> LOCAL .BIN
          </button>
        </div>
      </header>

      <div className="grid min-w-0 gap-4 p-4 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <FlashControls
          phase={phase}
          busy={busy}
          progress={progress}
          onFlash={() => flasher.flash()}
          onReset={flasher.reset}
          onDownload={() => release && downloadRelease(release)}
          canDownload={Boolean(release) && !busy}
          disabled={!ready}
          error={error}
          supported={supported}
          blocked={blocked}
          onOpenTab={() => window.open(window.location.href, "_blank", "noopener,noreferrer")}
        />
        <FlashLog log={log} />
      </div>
    </section>
  );
}