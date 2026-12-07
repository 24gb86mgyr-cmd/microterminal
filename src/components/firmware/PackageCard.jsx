import React from "react";
import { Download, FileDown } from "lucide-react";
import { NIGHT_HERON } from "@/lib/nightHeron";
import { cleanRefresh, cleanSymbols } from "@/lib/firmwareExport";

function save(file) {
  const blob = new Blob([file.code], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
}

// Step one: the source package this desk's settings produce. Four files, one
// download each — the sketch and flash.sh are what actually make a .bin.
export default function PackageCard({ refresh, symbols, deviceKey, onRefresh, onGenerate, pkg }) {
  const tape = cleanSymbols(symbols);
  const ready = Boolean(deviceKey);

  return (
    <section className="rounded-md border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <h2 className="label-xs">1 · Package</h2>
        <span className="num text-[10px] text-muted-foreground">{NIGHT_HERON.build.toUpperCase()}</span>
      </header>

      <div className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-[11px] text-muted-foreground">Refresh (s)</span>
            <input
              value={refresh}
              onChange={(event) => onRefresh(event.target.value)}
              inputMode="numeric"
              aria-label="Refresh interval in seconds"
              className="num mt-1 h-9 w-20 rounded-sm border border-border bg-background px-2 text-[12px] text-foreground focus:border-primary/60 focus:outline-none"
            />
          </label>

          <div className="min-w-0 flex-1">
            <span className="label-xs">Tape</span>
            <p className="num mt-1 truncate text-[11px] text-foreground">{tape.join(" · ")}</p>
            <p className={`num text-[9.5px] ${ready ? "text-muted-foreground" : "text-down"}`}>
              {tape.length} symbols · {cleanRefresh(refresh)}s · {ready ? "key baked in" : "no device key"}
            </p>
          </div>

          <button
            type="button"
            onClick={onGenerate}
            className="keycap-primary flex items-center gap-1.5 rounded-sm px-3 py-2 text-[10.5px] font-semibold tracking-[0.12em]"
          >
            <FileDown className="h-3.5 w-3.5" /> GENERATE
          </button>
        </div>

        {pkg ? (
          <div className="mt-4 overflow-hidden rounded-sm border border-border">
            <div className="divide-y divide-border/70">
              {pkg.files.map((file) => (
                <div key={file.name} className="flex items-center gap-2 px-2.5 py-1.5">
                  <span className="num min-w-0 flex-1 truncate text-[11px] text-foreground">{file.name}</span>
                  <span className="num shrink-0 text-[9.5px] text-muted-foreground">
                    {(file.code.length / 1024).toFixed(1)} KB
                  </span>
                  <button
                    type="button"
                    onClick={() => save(file)}
                    aria-label={`Download ${file.name}`}
                    className="keycap flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-primary"
                  >
                    <Download className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-3 text-[10.5px] leading-relaxed text-muted-foreground">
            Generate, run flash.sh, then publish the .bin it leaves behind below.
          </p>
        )}
      </div>
    </section>
  );
}