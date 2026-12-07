import React from "react";
import { Check, Usb } from "lucide-react";
import { fmtBytes, stamp } from "@/lib/firmwareReleases";

export default function ReleaseRow({ release, selected, installedTag, onSelect, onChannel, onDelete }) {
  const stable = release.channel === "stable";
  const installed = Boolean(installedTag) && installedTag === release.tag;

  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 ${
        selected ? "bg-primary/5" : "hover:bg-secondary/50"
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="num text-[11.5px] text-foreground">{release.tag}</span>
          {release.version && (
            <span className="num rounded-sm border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[8.5px] uppercase tracking-[0.1em] text-primary">
              {release.version}
            </span>
          )}
          {installed && (
            <span className="num rounded-sm border border-up/40 px-1.5 py-0.5 text-[8.5px] uppercase tracking-[0.1em] text-up">
              on device
            </span>
          )}
          <span
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em] ${
              stable ? "border-up/40 text-up" : "border-border text-muted-foreground"
            }`}
          >
            {release.channel || "canary"}
          </span>
        </div>
        <div className="num mt-0.5 truncate text-[9.5px] text-muted-foreground">
          {release.binary_name} · {fmtBytes(release.binary_bytes)}
          {release.checksum ? ` · sha256 ${release.checksum.slice(0, 12)}` : ""}
        </div>
        {release.notes && <p className="mt-1 text-[10.5px] leading-snug text-muted-foreground">{release.notes}</p>}
      </div>

      <span className="num text-[9px] text-muted-foreground">{stamp(release.built_at || release.created_date)}</span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelect(release.id)}
          className={`flex items-center gap-1 rounded-sm px-2 py-1 text-[9px] tracking-[0.1em] ${
            selected ? "keycap-primary" : "keycap text-foreground"
          }`}
        >
          {selected ? <Check className="h-3 w-3" /> : <Usb className="h-3 w-3" />}
          {selected ? "SELECTED" : "SELECT"}
        </button>
        <button
          type="button"
          onClick={() => onChannel(release, stable ? "canary" : "stable")}
          className="keycap rounded-sm px-2 py-1 text-[9px] tracking-[0.1em] text-muted-foreground hover:text-foreground"
        >
          {stable ? "DEMOTE" : "MAKE STABLE"}
        </button>
        <button
          type="button"
          onClick={() => onDelete(release)}
          className="keycap rounded-sm px-2 py-1 text-[9px] tracking-[0.1em] text-muted-foreground hover:text-down"
        >
          DELETE
        </button>
      </div>
    </div>
  );
}