import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cpu } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { fmtTime, isFresh } from "@/lib/format";

// The boards this desk knows about, each with the build tag last flashed onto
// it — the one thing to check before debugging anything else.
export default function DeviceList({ activeId }) {
  const [devices, setDevices] = useState(null);

  useEffect(() => {
    let alive = true;
    base44.entities.Device.list({ sort: "-created_date", limit: 10 })
      .then((page) => {
        if (alive) setDevices(page.items || []);
      })
      .catch(() => {
        if (alive) setDevices([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h2 className="label-xs">Devices · installed build</h2>
        <Link to="/firmware" className="text-[10px] tracking-[0.1em] text-muted-foreground hover:text-primary">
          FIRMWARE
        </Link>
      </div>

      <div className="divide-y divide-border/70">
        {devices === null && <div className="h-16 animate-pulse bg-secondary/40" />}

        {devices && devices.length === 0 && (
          <p className="px-4 py-3 text-[11.5px] text-muted-foreground">No device records yet.</p>
        )}

        {(devices || []).map((item) => {
          const online = isFresh(item.last_seen, 90);
          return (
            <div key={item.id} className={`px-4 py-2.5 ${item.id === activeId ? "bg-primary/5" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Cpu className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span className="truncate text-[12px] text-foreground">{item.name || "Cardputer"}</span>
                </span>
                <span
                  className={`num flex shrink-0 items-center gap-1 text-[9px] uppercase tracking-[0.1em] ${
                    online ? "text-up" : "text-muted-foreground"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-up" : "bg-muted-foreground"}`} />
                  {online ? "live" : "offline"}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="num text-[13px] leading-none text-foreground">{item.installed_version || "—"}</span>
                <span className="num truncate text-[10px] text-muted-foreground">
                  {item.installed_tag || "no build recorded"}
                </span>
              </div>

              <div className="num mt-1 text-[9px] text-muted-foreground">last ping {fmtTime(item.last_seen)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}