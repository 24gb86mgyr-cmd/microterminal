import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Waves } from "lucide-react";
import { Area, ComposedChart, Line, ResponsiveContainer } from "recharts";
import { pressureIndex } from "@/lib/flows";
import { projectCommodity } from "@/lib/earth";

const TONE = { up: "text-up", down: "text-down", flat: "text-muted-foreground" };

export default function EarthWindow() {
  const [pressure, setPressure] = useState(null);
  const [model, setModel] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [flowRes, quoteRes] = await Promise.all([
          base44.functions.invoke("labPublicData", { dataset: "flow" }),
          base44.functions.invoke("marketQuotes", { symbols: ["CL=F"] }),
        ]);
        if (!alive) return;
        const read = pressureIndex(flowRes.data?.rows || []);
        setPressure(read);
        setModel(projectCommodity((quoteRes.data?.quotes || [])[0], read.index));
      } catch (err) {
        /* window stays in its empty state */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const domain = useMemo(() => {
    if (!model) return ["auto", "auto"];
    const values = [];
    model.rows.forEach((row) => {
      if (typeof row.actual === "number") values.push(row.actual);
      if (typeof row.projected === "number") values.push(row.projected);
      if (Array.isArray(row.band)) values.push(...row.band);
    });
    if (!values.length) return ["auto", "auto"];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max((max - min) * 0.15, max * 0.002);
    return [min - pad, max + pad];
  }, [model]);

  return (
    <div className="panel overflow-hidden">
      <div className="flex items-baseline justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="title-hand flex items-center gap-1.5">
          <Waves className="h-3 w-3 text-primary/80" /> Earth desk
        </h2>
        <Link to="/lab" className="text-[11px] text-muted-foreground hover:text-primary">
          Lab
        </Link>
      </div>

      <div className="px-3.5 py-3">
        {loading && !pressure && (
          <div className="space-y-2">
            <div className="h-6 w-24 animate-pulse rounded-sm bg-secondary" />
            <div className="h-[88px] animate-pulse rounded-sm bg-secondary" />
            <div className="h-3 w-32 animate-pulse rounded-sm bg-secondary" />
          </div>
        )}

        {!loading && !pressure && (
          <p className="text-[11px] leading-relaxed text-muted-foreground">Flow feed unreachable.</p>
        )}

        {pressure && (
          <>
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className={`num text-[22px] font-semibold leading-none ${TONE[pressure.tone]}`}>
                  {pressure.index > 0 ? `+${pressure.index}` : pressure.index}
                </div>
                <div className="label-xs mt-1">supply pressure</div>
              </div>
              <div className="min-w-0 pb-0.5 text-right">
                <div className="truncate font-heading text-[11px] font-semibold uppercase tracking-[0.06em] text-foreground">
                  {pressure.label}
                </div>
                <div className="num mt-0.5 text-[9.5px] text-muted-foreground">coverage {pressure.coverage}%</div>
              </div>
            </div>

            {model ? (
              <>
                <div className="mt-2 h-[88px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={model.rows} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
                      <Area
                        type="monotone"
                        dataKey="band"
                        stroke="none"
                        fill="hsl(var(--primary))"
                        fillOpacity={0.12}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="actual"
                        stroke="hsl(var(--foreground))"
                        strokeWidth={1.4}
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="projected"
                        stroke="hsl(var(--primary))"
                        strokeWidth={1.4}
                        strokeDasharray="3 2"
                        dot={false}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">WTI</span>
                  <span className="num text-[11px] text-foreground">
                    {model.last.toFixed(2)}
                    <span className="text-muted-foreground"> → </span>
                    <span className={model.changePct >= 0 ? "text-up" : "text-down"}>
                      {model.target.toFixed(2)} ({model.changePct >= 0 ? "+" : ""}
                      {model.changePct.toFixed(1)}%)
                    </span>
                  </span>
                </div>
              </>
            ) : (
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                No crude tape returned for the projection.
              </p>
            )}

            <div className="mt-2 border-t border-border pt-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
              PortWatch AIS · {model ? `${model.days}-session model` : "transits"}
            </div>
          </>
        )}
      </div>
    </div>
  );
}