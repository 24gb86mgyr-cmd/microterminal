import React from "react";
import { Usb } from "lucide-react";
import { APP_OFFSET } from "@/lib/espFlash";

const PHASES = {
  idle: "ready",
  port: "opening the port",
  boot: "waking the bootloader",
  erase: "erasing the app region",
  write: "writing the image",
  reboot: "restarting the board",
  done: "flashed",
  error: "stopped",
};

export default function FlashControls({ phase, busy, progress, onFlash, onReset, disabled, error, supported }) {
  const percent = progress.total ? Math.round((progress.written / progress.total) * 100) : 0;
  const label = busy
    ? progress.total
      ? `${percent}%`
      : "WORKING"
    : phase === "done"
      ? "FLASH AGAIN"
      : "FLASH OVER USB";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="label-xs">
          {PHASES[phase] || phase} · 0x{APP_OFFSET.toString(16)}
        </span>
        {progress.total > 0 && (
          <span className="num text-[10px] text-muted-foreground">
            {(progress.written / 1024).toFixed(0)} / {(progress.total / 1024).toFixed(0)} KB
          </span>
        )}
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className={`h-full rounded-full transition-all ${phase === "error" ? "bg-down" : phase === "done" ? "bg-up" : "bg-primary"}`}
          style={{ width: `${phase === "done" ? 100 : percent}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onFlash}
          disabled={disabled || busy || !supported}
          className="keycap-primary flex flex-1 items-center justify-center gap-2 rounded-sm px-3 py-2.5 text-[11px] font-medium tracking-[0.14em] disabled:opacity-50"
        >
          <Usb className="h-3.5 w-3.5" />
          {label}
        </button>
        {(phase === "done" || phase === "error") && (
          <button
            type="button"
            onClick={onReset}
            className="keycap shrink-0 rounded-sm px-2.5 py-2.5 text-[10px] tracking-[0.12em] text-muted-foreground"
          >
            CLEAR
          </button>
        )}
      </div>

      {!supported && (
        <p className="border-l-2 border-down/50 bg-down/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-down">
          This browser has no USB serial. Open the flasher in Chrome or Edge on a desktop.
        </p>
      )}

      {error && (
        <p className="border-l-2 border-down/50 bg-down/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-down">
          {error}
        </p>
      )}
    </div>
  );
}