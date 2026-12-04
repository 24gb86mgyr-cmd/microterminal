import React from "react";
import { ExternalLink, Plug, Unplug } from "lucide-react";

export default function UsbDock({ serial }) {
  const tail = (serial.lines || []).filter((line) => line && !line.startsWith("> ")).slice(-10);
  const connected = serial.connected;

  function openOwnTab() {
    window.open(window.location.href, "_blank", "noopener,noreferrer");
  }

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">◈ S3 / USB instrument dock</h2>
        <span
          className={`flex items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] ${
            connected ? "border-up/40 text-up" : "border-border text-muted-foreground"
          }`}
        >
          <span className={`h-1.5 w-1.5 ${connected ? "bg-up" : "bg-muted-foreground/60"}`} />
          {connected ? "USB VERIFIED" : "USB DISCONNECTED"}
        </span>
      </div>

      <div className="space-y-2.5 px-3.5 py-3">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Cardputer ADV · {serial.baud} baud · no Wi-Fi or session code needed. Disconnect other serial monitors
          first. USB output stays in this browser tab.
        </p>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => serial.connect()}
            className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            <Plug className="h-3 w-3" /> CONNECT CARDPUTER USB
          </button>
          <button
            type="button"
            onClick={serial.disconnect}
            disabled={!connected}
            className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-down/40 hover:text-down disabled:opacity-40"
          >
            <Unplug className="h-3 w-3" /> DISCONNECT
          </button>
        </div>

        {serial.blocked && (
          <div className="border border-primary/40 bg-primary/10 px-2.5 py-2 text-[11px] leading-relaxed text-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1">This preview frame blocks USB serial. Open the Lab in its own tab.</span>
              <button
                type="button"
                onClick={openOwnTab}
                className="flex shrink-0 items-center gap-1.5 border border-primary bg-primary px-2 py-1 text-[9px] tracking-[0.12em] text-primary-foreground"
              >
                <ExternalLink className="h-3 w-3" /> NEW TAB
              </button>
            </div>
          </div>
        )}

        {serial.error && <p className="text-[11px] text-down">{serial.error}</p>}

        {!serial.supported && (
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            This browser has no Web Serial support. Use Chrome or Edge on a desktop.
          </p>
        )}

        <div className="max-h-40 overflow-auto rounded-sm border border-border/70 bg-secondary px-2 py-1.5">
          {tail.length === 0 ? (
            <p className="num text-[10px] text-muted-foreground">Port closed. No output.</p>
          ) : (
            tail.map((line, index) => (
              <div key={`${index}-${line.slice(0, 12)}`} className="num whitespace-pre-wrap break-words text-[10px] leading-relaxed text-muted-foreground">
                {line}
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}