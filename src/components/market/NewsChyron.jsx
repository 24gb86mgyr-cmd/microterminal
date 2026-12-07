import React from "react";
import useHeadlines from "@/hooks/useHeadlines";

// Wire headlines often already end in " - Reuters" while the outlet also arrives as
// `s`; drop the trailing copy so the outlet is shown once ("... — Reuters").
function labelFor(item) {
  const headline = String(item.h || "").trim();
  const source = String(item.s || "").trim();
  if (!source) return headline;
  const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const bare = headline.replace(new RegExp(`\\s+[-–—|]\\s*${escaped}\\s*$`, "i"), "");
  return `${bare || headline} — ${source}`;
}

// The chyron: one continuously scrolling line of market headlines, the same
// eight the hardware receives.
export default function NewsChyron({ deviceKey }) {
  const { headlines } = useHeadlines(deviceKey);

  const items = headlines.length
    ? headlines.map(labelFor)
    : ["NEWS FEED IDLE — no device key, or the headline source has not answered yet"];

  const line = items.join("   ·   ");

  return (
    <div className="group relative overflow-hidden bg-screen">
      <div className="flex items-stretch">
        <span className="z-10 flex shrink-0 items-center bg-primary px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-primary-foreground">
          News
        </span>
        <div className="relative flex-1 overflow-hidden">
          <div className="flex w-max animate-marquee whitespace-nowrap py-1 group-hover:[animation-play-state:paused]">
            <span className="num px-3 text-[10.5px] tracking-[0.02em] text-screen-foreground/85">{line}</span>
            <span className="num px-3 text-[10.5px] tracking-[0.02em] text-screen-foreground/85" aria-hidden="true">
              {line}
            </span>
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-screen to-transparent" />
        </div>
      </div>
    </div>
  );
}