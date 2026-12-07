import React, { useRef } from "react";
import { Link } from "react-router-dom";
import { Check, FileUp } from "lucide-react";
import { fmtBytes, stamp } from "@/lib/firmwareReleases";

export default function FlashReleasePicker({ releases, releaseId, onSelect, file, onFile, disabled }) {
  const inputRef = useRef(null);

  return (
    <section className="panel min-w-0 overflow-hidden">
      <header className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="title-hand">Image to flash</h2>
        <span className="num text-[10px] text-muted-foreground">
          {releases === null ? "loading" : `${releases.length} in the registry`}
        </span>
      </header>

      <div className="max-h-[420px] divide-y divide-border/70 overflow-y-auto">
        {releases === null && <div className="h-24 animate-pulse bg-secondary/40" />}

        {releases && releases.length === 0 && (
          <div className="px-3.5 py-4 text-[11.5px] leading-relaxed text-muted-foreground">
            Nothing published yet. Build the sketch, then upload the{" "}
            <span className="num not-italic text-foreground">.bin</span> on the{" "}
            <Link to="/firmware" className="text-primary hover:underline">
              Firmware page
            </Link>
            .
          </div>
        )}

        {(releases || []).map((item) => {
          const selected = !file && item.id === releaseId;
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(item.id)}
              className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors ${
                selected ? "bg-primary/10" : "hover:bg-secondary/60"
              } disabled:opacity-60`}
            >
              <span className={`mt-0.5 ${selected ? "text-primary" : "text-border"}`}>
                <Check className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="num truncate text-[12px] text-foreground">
                    {item.version ? `${item.version} · ${item.tag}` : item.tag}
                  </span>
                  <span
                    className={`num shrink-0 text-[9px] uppercase tracking-[0.1em] ${
                      item.channel === "stable" ? "text-up" : "text-muted-foreground"
                    }`}
                  >
                    {item.channel}
                  </span>
                </span>
                <span className="num mt-0.5 block truncate text-[9.5px] text-muted-foreground">
                  {fmtBytes(item.binary_bytes)} · {stamp(item.built_at || item.created_date)}
                </span>
                {item.notes && (
                  <span className="mt-1 block truncate text-[10.5px] leading-relaxed text-muted-foreground">
                    {item.notes}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border px-3.5 py-2.5">
        <span className="min-w-0 truncate text-[10.5px] text-muted-foreground">
          {file ? `local · ${file.name}` : "or flash a .bin from disk"}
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
    </section>
  );
}