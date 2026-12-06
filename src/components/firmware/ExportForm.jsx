import React from "react";
import { Link } from "react-router-dom";
import { FileDown, KeyRound, X } from "lucide-react";
import { NIGHT_HERON } from "@/lib/nightHeron";
import { LAB_VERSION } from "@/lib/lab";
import { cleanRefresh, cleanSymbols } from "@/lib/firmwareExport";

const field =
  "mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[12px] text-foreground focus:border-primary/60 focus:outline-none";

export default function ExportForm({ refresh, symbols, feedUrl, deviceKey, onRefresh, onGenerate }) {
  const tape = cleanSymbols(symbols);
  const seconds = cleanRefresh(refresh);
  const ready = Boolean(deviceKey);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onGenerate();
      }}
      className="rounded-md border border-border bg-card"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h2 className="label-xs">Build inputs</h2>
        <span className="num text-[10px] text-muted-foreground">{NIGHT_HERON.build.toUpperCase()}</span>
      </div>

      <div className="space-y-3 p-4">
        <label className="block">
          <span className="text-[11px] text-muted-foreground">Feed interval (seconds)</span>
          <input
            value={refresh}
            onChange={(event) => onRefresh(event.target.value)}
            inputMode="numeric"
            aria-label="Feed interval in seconds"
            className={`${field} num`}
          />
        </label>

        <div className="border-t border-border/70 pt-3">
          <div className="flex items-baseline justify-between">
            <span className="label-xs">Tape on the board</span>
            <Link to="/device" className="font-mono text-[10px] tracking-[0.1em] text-muted-foreground hover:text-primary">
              EDIT
            </Link>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tape.map((symbol) => (
              <span
                key={symbol}
                className="num rounded-sm border border-border bg-background px-1.5 py-1 text-[10px] text-foreground"
              >
                {symbol}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
            {tape.length} symbols · {seconds}s per feed read · Lab {LAB_VERSION}
            {feedUrl ? ` · feed ${feedUrl.replace(/^https?:\/\//, "").split("/")[0]}` : ""}
          </p>
        </div>

        <div className="flex items-start gap-1.5 rounded-sm border border-border bg-secondary px-2 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <KeyRound className="mt-0.5 h-3 w-3 shrink-0 text-primary/80" />
          <span>
            {ready
              ? "The device key is baked in — the C5 carries the network, so the board needs no WiFi credentials."
              : "Save the device first: the board needs its device key to reach the feed."}
          </span>
        </div>

        {!ready && (
          <p className="flex items-start gap-1.5 border-l-2 border-down/50 bg-down/10 px-2 py-1.5 text-[11px] leading-relaxed text-down">
            <X className="mt-0.5 h-3 w-3 shrink-0" />
            Without a device key the board boots and finds nothing.
          </p>
        )}

        <button
          type="submit"
          className="flex w-full items-center justify-center gap-1.5 rounded-sm bg-primary px-3 py-2 text-[11px] font-medium tracking-[0.12em] text-primary-foreground transition-opacity hover:opacity-90"
        >
          <FileDown className="h-3.5 w-3.5" /> GENERATE PACKAGE
        </button>
        <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
          Regenerate after changing the tape or the interval — the sketch is written at export time.
        </p>
      </div>
    </form>
  );
}