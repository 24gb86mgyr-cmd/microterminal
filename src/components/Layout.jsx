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

  return (
    <div className="min-h-screen bg-background">
      <TerminalHeader deviceOnline={isFresh(device?.last_seen)} />
      <Outlet />
    </div>
  );
}