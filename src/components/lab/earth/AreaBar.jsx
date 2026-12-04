import React, { useState } from "react";
import { Crosshair, Loader2, MapPin } from "lucide-react";
import { AREAS, coordLabel } from "@/lib/earth";

export default function AreaBar({ area, onArea }) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  function useGps() {
    if (!navigator.geolocation) {
      setError("This browser has no geolocation.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onArea({
          label: "My GPS fix",
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          region: "GPS",
          accuracy: Math.round(pos.coords.accuracy),
        });
      },
      (err) => {
        setLocating(false);
        setError(err && err.message ? err.message : "GPS fix refused.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  return (
    <div className="panel min-w-0 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="label-xs">Area of interest</span>
          <span className="num truncate text-[11px] text-foreground">{coordLabel(area.lat, area.lon)}</span>
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground sm:inline">
            {area.label}
            {typeof area.accuracy === "number" ? ` · ±${area.accuracy}m` : ""}
          </span>
        </div>

        <button
          type="button"
          onClick={useGps}
          disabled={locating}
          className="keycap flex shrink-0 items-center gap-1.5 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground"
        >
          {locating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Crosshair className="h-3 w-3" />}
          {locating ? "Fixing" : "Use GPS"}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {AREAS.map((preset) => {
          const active = preset.label === area.label;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => onArea(preset)}
              className={`rounded-sm border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors ${
                active
                  ? "border-primary/60 bg-primary/10 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {error && <p className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.1em] text-down">{error}</p>}
    </div>
  );
}