import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

// Headlines for the chyron. The feed endpoint already assembles them for the
// hardware, so the desk reads the same payload rather than a second source.
export default function useHeadlines(deviceKey, intervalMs = 120000) {
  const [headlines, setHeadlines] = useState([]);
  const [at, setAt] = useState(null);

  useEffect(() => {
    if (!deviceKey) return;
    let alive = true;

    async function load() {
      try {
        const res = await base44.functions.invoke("deviceFeed", { key: deviceKey });
        if (!alive) return;
        const next = (res.data && res.data.n) || [];
        if (next.length) {
          setHeadlines(next.slice(0, 8));
          setAt(new Date().toISOString());
        }
      } catch (err) {
        // Keep whatever is already scrolling; the next poll retries.
      }
    }

    load();
    const id = setInterval(load, intervalMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [deviceKey, intervalMs]);

  return { headlines, at };
}