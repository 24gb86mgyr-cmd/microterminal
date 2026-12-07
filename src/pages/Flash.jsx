import React from "react";
import { Link } from "react-router-dom";
import { Cable, ShieldCheck, Usb } from "lucide-react";
import useFlasher from "@/hooks/useFlasher";
import FlashReleasePicker from "@/components/flash/FlashReleasePicker";
import FlashControls from "@/components/flash/FlashControls";
import FlashLog from "@/components/flash/FlashLog";
import { APP_OFFSET } from "@/lib/espFlash";

export default function Flash() {
  const flasher = useFlasher();
  const ready = Boolean(flasher.file || flasher.release);

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-7 sm:px-8">
      <div className="mb-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-[24px] font-semibold leading-none tracking-[-0.015em] text-foreground sm:text-[27px]">
              Flasher
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 font-body text-[12.5px] leading-snug text-muted-foreground">
              <span>Night Heron R02.2</span>
              <span className="text-border">/</span>
              <span className="flex items-center gap-1">
                <Usb className="h-3 w-3" /> USB bootloader
              </span>
              <span className="text-border">/</span>
              <span className="num">app at 0x{APP_OFFSET.toString(16)}</span>
            </p>
          </div>
          <span className="num shrink-0 rounded-sm border border-border px-2 py-1 text-[10px] text-muted-foreground">
            {flasher.file ? "LOCAL IMAGE" : flasher.release ? flasher.release.tag : "NO IMAGE"}
          </span>
        </div>
        <div className="mt-3 border-t border-border" />
      </div>

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <FlashReleasePicker
          releases={flasher.releases}
          releaseId={flasher.releaseId}
          onSelect={flasher.selectRelease}
          file={flasher.file}
          onFile={flasher.chooseFile}
          disabled={flasher.busy}
        />

        <div className="panel min-w-0 p-4">
          <FlashControls
            phase={flasher.phase}
            busy={flasher.busy}
            progress={flasher.progress}
            onFlash={flasher.flash}
            onReset={flasher.reset}
            disabled={!ready}
            error={flasher.error}
            supported={flasher.supported}
          />
          <FlashLog log={flasher.log} />
          {!ready && (
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Pick a release on the left, or load a <span className="num not-italic">.bin</span> from disk.
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="panel overflow-hidden">
          <header className="border-b border-border px-3.5 py-2.5">
            <h2 className="title-hand">What gets written</h2>
          </header>
          <div className="space-y-2.5 px-3.5 py-3 text-[11px] leading-relaxed text-muted-foreground">
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-up" />
              <span>
                Only the app image at{" "}
                <span className="num not-italic text-foreground">0x{APP_OFFSET.toString(16)}</span>. The bootloader and
                the partition table are left alone, so a bad image can never lock the board out of download mode.
              </span>
            </p>
            <p>
              Every 4 KB block is acknowledged by the ROM before the next one is sent — the progress bar cannot run
              ahead of the flash, and a green result means the bytes really landed.
            </p>
            <p>
              The port is released when the run ends, so the Serial page can talk to the board straight after.
            </p>
          </div>
        </section>

        <section className="panel overflow-hidden">
          <header className="border-b border-border px-3.5 py-2.5">
            <h2 className="title-hand">If the board does not answer</h2>
          </header>
          <div className="space-y-2.5 px-3.5 py-3 text-[11px] leading-relaxed text-muted-foreground">
            <p className="flex items-start gap-2">
              <Cable className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span>
                Hold the side <span className="num not-italic text-foreground">G0</span> button while plugging the
                Cardputer in, then press Flash again. That puts the ROM straight into download mode with no reset
                needed.
              </span>
            </p>
            <p>Use a USB-C data cable, not a charge-only one, and close any other tab holding the port.</p>
            <p>
              No binary published yet?{" "}
              <Link to="/firmware" className="text-primary hover:underline">
                Build and publish one
              </Link>
              .
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}