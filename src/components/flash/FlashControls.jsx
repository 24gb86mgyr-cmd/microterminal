import React from "react";
import { Download, ExternalLink, Usb } from "lucide-react";
import { APP_OFFSET } from "@/lib/espFlash";

const LINE = {
  idle: "Click Install to connect and deploy.",
  port: "Opening the serial port…",
  boot: "Waking the bootloader…",
  erase: "Erasing the app region…",
  write: "Writing the image…",
  reboot: "Restarting the board…",
  done: "Flashed. The board is running the new build.",
  error: "Stopped — the log below has the reason.",
};

export default function FlashControls({
  phase,
  busy,
  progress,
  onFlash,
  onReset,
  onDownload,
  canDownload,
  disabled,
  error,
  supported,
  blocked,
  onOpenTab,
}) {
  const percent = progress.total ? Math.round((progress.written / progress.total) * 100) : phase === "done" ? 100 : 0;
  const label = busy ? "INSTALLING" : phase === "done" ? "FLASH AGAIN" : phase === "error" ? "RETRY" : "INSTALL";
  const status = blocked
    ? "USB serial is blocked in this preview frame — open the page in its own tab."
    : LINE[phase] || LINE.idle;
  const barTone = phase === "error" ? "bg-down" : phase === "done" ? "bg-up" : "bg-primary";

  return (
    <div className="flex flex-col items-center">
      <div
        className={`num text-[52px] leading-none tracking-[-0.03em] ${
          phase === "error" ? "text-down" : phase === "done" ? "text-up" : "text-foreground"
        }`}
      >
        {percent}%
      </div>
      <p className="mt-2 text-center text-[12px] leading-relaxed text-muted-foreground">{status}</p>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div className={`h-full rounded-full transition-all ${barTone}`} style={{ width: `${percent}%` }} />
      </div>

      <div className="mt-4 flex w-full flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={blocked ? onOpenTab : onFlash}
          disabled={blocked ? false : disabled || busy || !supported}
          className="keycap-primary flex flex-1 items-center justify-center gap-2 rounded-sm px-4 py-3 text-[11.5px] font-semibold tracking-[0.16em] disabled:opacity-50"
        >
          {blocked ? <ExternalLink className="h-4 w-4" /> : <Usb className="h-4 w-4" />}
          {blocked ? "OPEN IN NEW TAB" : label}
        </button>
        <button
          type="button"
          onClick={onDownload}
          disabled={!canDownload}
          className="keycap flex items-center justify-center gap-2 rounded-sm px-4 py-3 text-[11px] tracking-[0.12em] text-muted-foreground disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" /> DOWNLOAD
        </button>
      </div>

      {(phase === "done" || phase === "error") && (
        <button
          type="button"
          onClick={onReset}
          className="mt-2 text-[10px] tracking-[0.12em] text-muted-foreground hover:text-primary"
        >
          CLEAR
        </button>
      )}

      {!supported && (
        <p className="mt-3 w-full border-l-2 border-down/50 bg-down/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-down">
          This browser has no USB serial. Open the flasher in Chrome or Edge on a desktop.
        </p>
      )}

      {blocked ? (
        <p className="mt-3 w-full border-l-2 border-alert/50 bg-alert/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-alert">
          The embedded preview cannot open a serial port. Open this page in its own tab, then press Install there.
        </p>
      ) : (
        error && (
          <p className="mt-3 w-full border-l-2 border-down/50 bg-down/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-down">
            {error}
          </p>
        )
      )}

      <p className="mt-3 max-w-[52ch] text-center text-[10.5px] leading-relaxed text-muted-foreground">
        Having trouble? Chrome or Edge on a desktop, over HTTPS. If the board does not answer: hold G0, tap reset, then
        let go — the flasher keeps listening for 20 seconds. The app image is written at 0x
        {APP_OFFSET.toString(16)}.
      </p>
    </div>
  );
}