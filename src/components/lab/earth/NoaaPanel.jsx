import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { CloudSun } from "lucide-react";

export default function NoaaPanel({ area }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    base44.functions
      .invoke("labEarth", { op: "noaa", lat: area.lat, lon: area.lon })
      .then((res) => {
        if (alive) setData(res.data);
      })
      .catch((err) => {
        if (alive) setError(err?.message || "NOAA lookup failed.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [area.lat, area.lon]);

  const periods = (data && data.forecast && data.forecast.periods) || [];
  const buoys = (data && data.buoys) || [];

  return (
    <section className="panel min-w-0 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <CloudSun className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="title-hand">NOAA</span>
          <span className="label-xs hidden sm:inline">weather + sea state</span>
        </div>
      </div>

      {loading && !data && (
        <div className="mt-3 space-y-1.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-5 animate-pulse rounded-sm bg-secondary" />
          ))}
        </div>
      )}

      {error && <p className="mt-3 font-mono text-[10px] text-down">{error}</p>}

      {data && (
        <>
          <div className="mt-3 border-t border-border pt-2">
            <div className="label-xs">NWS forecast · {data.forecast?.place || "—"}</div>
            {periods.length === 0 && (
              <p className="mt-1 font-mono text-[10px] leading-relaxed text-muted-foreground">
                {data.note || "No forecast periods returned for this point."}
              </p>
            )}
            <div className="mt-1 space-y-1">
              {periods.slice(0, 4).map((period) => (
                <div key={period.name} className="flex items-baseline gap-2">
                  <span className="w-[62px] shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
                    {period.name}
                  </span>
                  <span className="num w-[38px] shrink-0 text-[10px] text-foreground">
                    {period.temp === null ? "—" : `${period.temp}°`}
                  </span>
                  <span className="min-w-0 truncate text-[10px] text-muted-foreground">{period.short}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 border-t border-border pt-2">
            <div className="label-xs">NDBC buoys · wind / pressure / water</div>
            <div className="mt-1 space-y-1">
              {buoys.map((buoy) => (
                <div key={buoy.id} className="flex items-baseline gap-2">
                  <span className="w-[38px] shrink-0 font-mono text-[9px] text-muted-foreground">{buoy.id}</span>
                  <span className="min-w-0 flex-1 truncate text-[10px] text-foreground">{buoy.name}</span>
                  <span className="num shrink-0 text-[9.5px] text-muted-foreground">
                    {buoy.error
                      ? "n/a"
                      : `${buoy.wind_kt ?? "—"}kt · ${buoy.pressure_hpa ?? "—"}hPa · ${buoy.water_c ?? "—"}°C`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-2 border-t border-border pt-2 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
            api.weather.gov grid · ndbc.noaa.gov realtime2 · latest observation{" "}
            {buoys.find((b) => b.observed)?.observed || "—"}
          </p>
        </>
      )}
    </section>
  );
}