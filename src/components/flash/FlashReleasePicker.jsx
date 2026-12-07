import React, { useRef } from "react";
import { Link } from "react-router-dom";
import { FileUp } from "lucide-react";
import { fmtBytes, stamp } from "@/lib/firmwareReleases";

function shortNote(item) {
  const note = String(item?.notes || "").replace(/\s+/g, " ").trim();
  return note.length > 44 ? `${note.slice(0, 44).trim()}…` : note;
}

function optionLabel(item) {
  const head = item.version ? `${item.version} · ${item.tag}` : item.tag;
  const note = shortNote(item);
  return note ? `${head} — ${note}` : head;
}

export default function FlashReleasePicker({ releases, release, releaseId, onSelect, file, onFile, disabled }) {
  const inputRef = useRef(null);
  const list = releases || [];

  return (
    <section className="panel mt-6 overflow-hidden">
      <header className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h2 className="title-hand">Choose a build</h2>
        <span className="num text-[10px] text-muted-foreground">
          {releases === null ? "loading" : `${list.length} published`}
        </span>
      </header>

      <div className="space-y-3 p-4">
        <label className="block">
          <span className="text-[11px] text-muted-foreground">Version</span>
          <select
            value={releaseId}
            onChange={(event) => onSelect(event.target.value)}
            disabled={disabled || list.length === 0}
            aria-label="Firmware version"
            className="num mt-1 h-10 w-full rounded-sm border border-border bg-background px-2.5 text-[12px] text-foreground focus:border-primary/60 focus:outline-none disabled:opacity-60"
          >
            {list.length === 0 && (
              <option value="">{releases === null ? "Reading the registry…" : "No build published yet"}</option>
            )}
            {list.map((item) => (
              <option key={item.id} value={item.id}>
                {optionLabel(item)}
              </option>
            ))}
          </select>
        </label>

        {release && (
          <div className="rounded-sm border border-border bg-background/60 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="num text-[12.5px] text-foreground">{release.version || release.tag}</span>
              <span
                className={`num rounded-sm border px-1.5 py-0.5 text-[8.5px] uppercase tracking-[0.1em] ${
                  release.channel === "stable" ? "border-up/40 text-up" : "border-border text-muted-foreground"
                }`}
              >
                {release.channel || "canary"}
              </span>
              <span className="num text-[10px] text-muted-foreground">{release.tag}</span>
            </div>
            {release.notes && (
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">{release.notes}</p>
            )}
            <p className="num mt-1.5 text-[9.5px] leading-relaxed text-muted-foreground">
              {release.binary_name} · {fmtBytes(release.binary_bytes)} · built{" "}
              {stamp(release.built_at || release.created_date)}
              {release.checksum ? ` · sha256 ${release.checksum.slice(0, 12)}` : ""}
            </p>
          </div>
        )}

        {releases && list.length === 0 && (
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            Nothing published yet. Build the sketch, then upload the .bin on the{" "}
            <Link to="/firmware" className="text-primary hover:underline">
              Firmware page
            </Link>
            .
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <span className="min-w-0 truncate text-[10.5px] text-muted-foreground">
            {file ? `local image · ${file.name}` : "or flash a .bin from disk"}
          </span>
          <input
            ref={inputRef}
            type="file"
            accept=".bin,application/octet-stream"
            className="hidden"
            onChange={(event) => onFile(event.target.files?.[0] || null)}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="keycap flex shrink-0 items-center gap-1.5 px-2 py-1 text-[10px] tracking-[0.1em] text-muted-foreground disabled:opacity-50"
          >
            <FileUp className="h-3 w-3" /> LOAD .BIN
          </button>
        </div>
      </div>
    </section>
  );
}