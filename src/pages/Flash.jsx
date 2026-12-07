import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import useFlasher from "@/hooks/useFlasher";
import FlashReleasePicker from "@/components/flash/FlashReleasePicker";
import FlashControls from "@/components/flash/FlashControls";
import FlashLog from "@/components/flash/FlashLog";
import { downloadRelease } from "@/lib/firmwareReleases";

export default function Flash() {
  const flasher = useFlasher();
  const ready = Boolean(flasher.file || flasher.release);

  async function download() {
    if (flasher.release) await downloadRelease(flasher.release);
  }

  return (
    <main className="mx-auto w-full max-w-[820px] px-5 pb-20 pt-8 sm:px-8">
      <h1 className="font-heading text-[26px] font-semibold leading-tight tracking-[-0.02em] text-foreground">
        Flash your board
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        Connect the Cardputer over USB, close anything else holding the serial port, and press Install. The wizard
        opens the bootloader, erases the app region, writes the image and verifies every block.
      </p>

      <FlashReleasePicker
        releases={flasher.releases}
        release={flasher.release}
        releaseId={flasher.releaseId}
        onSelect={flasher.selectRelease}
        file={flasher.file}
        onFile={flasher.chooseFile}
        disabled={flasher.busy}
      />

      <section className="panel mt-4 p-4 sm:p-5">
        <FlashControls
          phase={flasher.phase}
          busy={flasher.busy}
          progress={flasher.progress}
          onFlash={flasher.flash}
          onReset={flasher.reset}
          onDownload={download}
          canDownload={Boolean(flasher.release) && !flasher.busy}
          disabled={!ready}
          error={flasher.error}
          supported={flasher.supported}
          blocked={flasher.blocked}
          onOpenTab={() => window.open(window.location.href, "_blank", "noopener,noreferrer")}
        />
        {flasher.log.length > 0 && <FlashLog log={flasher.log} />}
      </section>

      <section className="mt-8">
        <h2 className="title-hand">Looking for firmware binaries?</h2>
        <div className="panel mt-2.5 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="max-w-[46ch] text-[11.5px] leading-relaxed text-muted-foreground">
            Every published build lives in the release registry — version, channel, checksum and what changed.
          </p>
          <Link
            to="/firmware"
            className="keycap flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] tracking-[0.12em] text-muted-foreground"
          >
            OPEN REGISTRY <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </section>
    </main>
  );
}