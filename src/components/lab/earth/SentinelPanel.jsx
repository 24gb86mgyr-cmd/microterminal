import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Satellite } from "lucide-react";
import { Image } from "@/components/ui/image";
import { bboxFor, coordLabel } from "@/lib/earth";

const stamp = (iso) => (iso ? `${iso.slice(5, 10).replace("-", "/")} ${iso.slice(11, 16)}Z` : "—");

export default function SentinelPanel({ area }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    base44.functions
      .invoke("labEarth", { op: "sentinel", bbox: bboxFor(area.lat, area.lon), days: 30, limit: 8 })
      .then((res) => {
        if (alive) setData(res.data);
      })
      .catch((err) => {
        if (alive) setError(err?.message || "Sentinel-2 catalog lookup failed.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [area.lat, area.lon]);

  const scenes = (data && data.scenes) || [];

  return (
    <section className="panel min-w-0 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Satellite className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="title-hand">Sentinel-2 catalog</span>
          <span className="label-xs hidden sm:inline">L2A · last {data?.window_days || 30} days</span>
        </div>
        <span className="num shrink-0 text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
          {coordLabel(area.lat, area.lon)} · {loading ? "…" : `${scenes.length} scenes`}
        </span>
      </div>

      {error && <p className="mt-3 font-mono text-[10px] text-down">{error}</p>}

      {!error && loading && !data && (
        <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="aspect-[4/3] animate-pulse rounded-sm bg-secondary" />
          ))}
        </div>
      )}

      {!error && data && scenes.length === 0 && (
        <p className="mt-3 font-mono text-[10px] leading-relaxed text-muted-foreground">
          No scenes under {data.max_cloud}% cloud in this box over the last {data.window_days} days. Try a wider area or
          another region.
        </p>
      )}

      {scenes.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {scenes.map((scene) => (
            <a
              key={scene.id}
              href={scene.thumbnail || scene.preview || "#"}
              target="_blank"
              rel="noreferrer"
              className="group min-w-0 overflow-hidden rounded-sm border border-border bg-secondary"
            >
              <div className="relative aspect-[4/3] w-full">
                {scene.thumbnail ? (
                  <Image
                    src={scene.thumbnail}
                    alt={`Sentinel-2 scene ${scene.id}`}
                    className="h-full w-full"
                    fittingType="fill"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                    no preview
                  </div>
                )}
                <span className="absolute right-1 top-1 rounded-sm bg-screen/85 px-1 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-screen-foreground">
                  {scene.cloud === null ? "—" : `${scene.cloud}% cl`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1 px-1.5 py-1">
                <span className="num truncate text-[9px] text-foreground">{stamp(scene.datetime)}</span>
                <span className="shrink-0 font-mono text-[8px] uppercase tracking-[0.08em] text-muted-foreground">
                  {scene.platform.replace("SENTINEL-", "S")}
                </span>
              </div>
            </a>
          ))}
        </div>
      )}

      <p className="mt-1.5 border-t border-border pt-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
        Copernicus Sentinel-2 L2A via AWS Earth Search STAC · cloud &lt; {data?.max_cloud ?? 40}% · preview opens the full
        scene thumbnail
      </p>
    </section>
  );
}