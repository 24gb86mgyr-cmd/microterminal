import React from "react";
import { Check, Download, Usb } from "lucide-react";
import { fmtBytes, stamp } from "@/lib/firmwareReleases";

// One published binary: what it is, whether the board already runs it, and the
// two things you can do with it — use it, or take a copy.
export default function ReleaseRow({ release, selected, installed, onSelect, onDownload }) {
  return (
    <div className={`flex items-center gap-2 px-2.5 py-2 ${selected ? "bg-primary/5" : ""}`}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="num truncate text-[11.5px] text-foreground">{release.tag}</span>
          {release.version && <span className="num text-[9.5px] text-primary">{release.version}</span>}
          {installed && (
            <span className="num rounded-sm border border-up/40 px-1 py-0.5 text-[8px] uppercase tracking-[0.1em] text-up">
              on device
            </span>
          )}
        </div>
        <div className="num truncate text-[9.5px] text-muted-foreground">
          {fmtBytes(release.binary_bytes)} · {stamp(release.built_at || release.created_date)}
        </div>
      </div>

      <button
        type="button"
        onClick={onDownload}
        aria-label={`Download ${release.tag}`}
        className="keycap flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-primary"
      >
        <Download className="h-3 w-3" />
      </button>

      <button
        type="button"
        onClick={() => onSelect(release.id)}
        className={`flex shrink-0 items-center gap-1 rounded-sm px-2 py-1 text-[9px] tracking-[0.1em] ${
          selected ? "keycap-primary" : "keycap text-foreground"
        }`}
      >
        {selected ? <Check className="h-3 w-3" /> : <Usb className="h-3 w-3" />}
        {selected ? "USED" : "USE"}
      </button>
    </div>
  );
}