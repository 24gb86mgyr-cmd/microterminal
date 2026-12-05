import React, { useCallback, useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Globe2 } from "lucide-react";
import { AREAS } from "@/lib/earth";
import { pressureIndex } from "@/lib/flows";
import AreaBar from "@/components/lab/earth/AreaBar";
import TankerFlowPanel from "@/components/lab/earth/TankerFlowPanel";
import CommodityForecastPanel from "@/components/lab/earth/CommodityForecastPanel";
import NoaaPanel from "@/components/lab/earth/NoaaPanel";
import SentinelPanel from "@/components/lab/earth/SentinelPanel";

export default function EarthDashboard() {
  const [area, setArea] = useState(AREAS[0]);
  const [flow, setFlow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadFlow = useCallback(() => {
    setLoading(true);
    base44.functions
      .invoke("labPublicData", { dataset: "flow" })
      .then((res) => {
        setFlow(res.data);
        setError("");
      })
      .catch((err) => setError(err?.message || "PortWatch pull failed."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadFlow();
  }, [loadFlow]);

  const pressure = useMemo(() => {
    if (!flow || !Array.isArray(flow.rows)) return null;
    return pressureIndex(flow.rows);
  }, [flow]);

  return (
    <section className="min-w-0">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Globe2 className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="font-heading text-[15px] font-semibold uppercase tracking-[0.14em] text-foreground">
            Earth desk
          </h2>
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
            tanker flow · projection · NOAA · Sentinel-2
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        <AreaBar area={area} onArea={setArea} />

        <div className="grid min-w-0 items-stretch gap-2.5 lg:grid-cols-2">
          <TankerFlowPanel
            flow={flow}
            pressure={pressure}
            loading={loading}
            error={error}
            onRefresh={loadFlow}
          />
          <CommodityForecastPanel pressureIndex={pressure ? pressure.index : 0} />
        </div>

        <div className="grid min-w-0 items-start gap-2.5 lg:grid-cols-3">
          <NoaaPanel area={area} />
          <div className="min-w-0 lg:col-span-2">
            <SentinelPanel area={area} />
          </div>
        </div>
      </div>
    </section>
  );
}