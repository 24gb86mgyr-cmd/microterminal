import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

export default function useDevice() {
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    base44.entities.Device.list({ limit: 1 })
      .then((page) => {
        if (alive) setDevice((page.items || [])[0] || null);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  return { device, loading };
}