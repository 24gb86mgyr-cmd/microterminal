import React from "react";
import { Usb } from "lucide-react";
import FlashLog from "@/components/flash/FlashLog";

const WORD = {
  choose: "pick the port in the browser prompt",
  port: "connecting to the board",
  erase: "erasing",
  write: "writing",
  reboot: "verifying and restarting",
};

// Step three: one button. The status line and the log say everything else.
export default function FlashCard({ flasher }) {
  const { release, phase, busy, progress, error, supported, blocked, log, flash, reset } = flasher;
  const pct = progress.total ? Math.round((progress.written / progress.total) * 100) : 0;

  function start() {
    if (phase === "done" || phase === "error") reset();
    flash();
  }

  const status = !supported
    ? "this browser has no USB serial — use Chrome or Edge on a desktop"
    : !release
    ? "pick a release above first"
    : phase === "done"
    ? "flashed — the board is restarting"
    : phase === "error"
    ? "stopped"
    : busy
    ? `${WORD[phase] || "working"}${pct ? ` · ${pct}%` : ""}`
    : `ready · ${release.tag}`;

  return (
    <section className="rounded-md border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <h2 className="label-xs">3 · Flash</h2>
        <span className={`num truncate text-[10px] ${busy ? "text-primary" : "text-muted-foreground"}`}>{status}</span>
      </header>

      <div className="p-4">
        <button
          type="button"
          onClick={start}
          disabled={busy || !release || !supported}
          className="keycap-primary flex w-full items-center justify-center gap-2 rounded-sm px-3 py-3 text-[11.5px] font-semibold tracking-[0.16em] disabled:opacity-50"
        >
          <Usb className="h-4 w-4" />
          {busy ? "FLASHING…" : phase === "done" ? "FLASH AGAIN" : "FLASH BOARD"}
        </button>

        {busy && (
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
        )}

        <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
          Plug the board in, press Flash and pick its port in the prompt (on a Mac it is named usbmodem…). If it does
          not answer, hold G0 while you plug it in. Use Chrome or Edge, with this page open in its own tab — the
          preview frame blocks USB serial.
        </p>

        {error && (
          <p className="mt-2 border-l-2 border-down/50 bg-down/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-down">
            {error}
          </p>
        )}

        {blocked && (
          <button
            type="button"
            onClick={() => window.open(window.location.href, "_blank", "noopener,noreferrer")}
            className="keycap mt-2 w-full rounded-sm px-2.5 py-1.5 text-[9.5px] tracking-[0.1em] text-muted-foreground hover:text-primary"
          >
            OPEN IN ITS OWN TAB
          </button>
        )}

        <FlashLog log={log} />
      </div>
    </section>
  );
}