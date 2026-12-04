import React, { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import TerminalHeader from "@/components/market/TerminalHeader";
import { isFresh } from "@/lib/format";

export default function Layout() {
  const [device, setDevice] = useState(null);

  useEffect(() => {
    let alive = true;
    base44.entities.Device.list({ limit: 1 })
      .then((page) => {
        if (alive) setDevice((page.items || [])[0] || null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const online = isFresh(device?.last_seen);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TerminalHeader deviceOnline={online} deviceKey={device?.device_key} />

      <div className="flex-1">
        <Outlet />
      </div>

      <footer className="mx-auto w-full max-w-[1240px] px-5 pb-5 sm:px-8">
        <div className="flex items-center justify-between gap-3 border-t border-border pt-3 font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
          <span className="flex items-center gap-2 truncate">
            <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-up" : "bg-muted-foreground/50"}`} />
            <span>Night Heron ADV</span>
            <span className="text-border">/</span>
            <span className={online ? "text-up" : "text-muted-foreground"}>
              {online ? "Feed syncing" : "No device ping"}
            </span>
          </span>
          <span className="num hidden shrink-0 sm:block">{device?.host || "172.20.2.1"}</span>
        </div>
      </footer>
    </div>
  );
}