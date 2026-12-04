import { useCallback, useEffect, useRef, useState } from "react";
import { pingFeed } from "@/lib/instruments";
import { appendBridgeHistory, readBridgeHistory } from "@/lib/lab";

const CADENCE = 15000;

// One recorded heartbeat to the feed every 15 s while the Lab is open.
export default function useBridgeHistory(device) {
  const [samples, setSamples] = useState(() => readBridgeHistory());
  const [checking, setChecking] = useState(false);
  const busyRef = useRef(false);

  const check = useCallback(async () => {
    if (!device?.device_key || busyRef.current) return;
    busyRef.current = true;
    setChecking(true);
    try {
      const { ms } = await pingFeed(device.device_key);
      setSamples(appendBridgeHistory({ at: Date.now(), ms, ok: true }));
    } catch {
      setSamples(appendBridgeHistory({ at: Date.now(), ms: null, ok: false }));
    } finally {
      busyRef.current = false;
      setChecking(false);
    }
  }, [device]);

  useEffect(() => {
    if (!device?.device_key) return undefined;
    check();
    const timer = setInterval(check, CADENCE);
    return () => clearInterval(timer);
  }, [device?.device_key, check]);

  return { samples, check, checking };
}