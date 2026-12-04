import React from "react";
import useHeadlines from "@/hooks/useHeadlines";

// The chyron: one continuously scrolling line of market headlines, the same
// eight the hardware receives.
export default function NewsChyron({ deviceKey }) {
  const { headlines } = useHeadlines(deviceKey);

  const items = headlines.length
    ? headlines.map((item) => (item.s ? `${item.h} — ${item.s}` : item.h))
    : ["NEWS FEED IDLE — no device key, or the headline source has not answered yet"];

  const line = items.join("   ·   ");

  return (
    <div className="group relative overflow-hidden border-t border-border/70 bg-background/80">
      <div className="flex items-stretch">
        <span className="z-10 flex shrink-0 items-center gap-1.5 border-r border-border bg-primary px-2 py-0.5 font-mono text-[9px] font-medium tracking-[0.16em] text-primary-foreground">
          NEWS
        </span>
        <div className="relative flex-1 overflow-hidden">
          <div className="flex w-max animate-marquee whitespace-nowrap py-0.5 group-hover:[animation-play-state:paused]">
            <span className="num px-3 text-[10.5px] tracking-[0.04em] text-muted-foreground">{line}</span>
            <span className="num px-3 text-[10.5px] tracking-[0.04em] text-muted-foreground" aria-hidden="true">
              {line}
            </span>
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent" />
        </div>
      </div>
    </div>
  );
}