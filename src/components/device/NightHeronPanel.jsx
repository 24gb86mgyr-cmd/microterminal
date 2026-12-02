import React from "react";
import { NIGHT_HERON } from "@/lib/nightHeron";

export default function NightHeronPanel() {
  return (
    <div className="space-y-3">
      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
        Carousel instrument UI on the Cardputer: nine slots, MARKET wired to live index quotes, the rest left
        blank until their hardware exists. Source lives on your machine — this page is the runbook. The
        single-file build below carries the same three indices over your watchlist tape, if you would rather skip
        PlatformIO.
      </p>

      <div className="border-l-2 border-primary/50 bg-primary/5 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
        <span className="text-primary">Status:</span> build and hardware validation still outstanding — no build of
        v{NIGHT_HERON.version} has been flashed yet.
      </div>

      <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {NIGHT_HERON.specs.map((spec) => (
          <div
            key={spec.label}
            className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-1"
          >
            <span className="label-xs shrink-0">{spec.label}</span>
            <span className="num text-right text-[10px] leading-tight text-foreground">{spec.value}</span>
          </div>
        ))}
      </div>

      <div>
        <div className="label-xs mb-1.5">Wired up</div>
        <ul className="space-y-1 text-[11px] leading-relaxed text-muted-foreground">
          {NIGHT_HERON.live.map((line) => (
            <li key={line} className="flex gap-1.5">
              <span className="text-up">+</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="label-xs mb-1.5">Placeholders — screen reads NOT INTEGRATED</div>
        <div className="flex flex-wrap gap-1.5">
          {NIGHT_HERON.placeholders.map((name) => (
            <span
              key={name}
              className="num border border-border px-1.5 py-1 text-[10px] tracking-[0.1em] text-muted-foreground"
            >
              {name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}