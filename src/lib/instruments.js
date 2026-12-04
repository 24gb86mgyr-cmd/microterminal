import { base44 } from "@/api/base44Client";

// Instrument rack. Numbers follow the Night Heron lab bench.
export const INSTRUMENTS = [
  { n: "02", slug: "network", name: "Network", to: "/network" },
  { n: "03", slug: "wexp", name: "Wexp", to: "/wexp" },
  { n: "04", slug: "nfc", name: "NFC", to: "/nfc" },
  { n: "05", slug: "ble", name: "BLE", to: "/ble" },
  { n: "06", slug: "power", name: "Power", to: "/power" },
  { n: "07", slug: "lora", name: "LoRa", to: "/lora" },
  { n: "08", slug: "gnss", name: "GNSS", to: "/gnss" },
  { n: "12", slug: "chronos", name: "Chronos", to: "/chronos" },
  { n: "13", slug: "flows", name: "Flows", to: "/flows" },
];

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

// One real round trip to the feed the hardware polls.
export async function pingFeed(key) {
  const started = performance.now();
  const res = await base44.functions.invoke("deviceFeed", { key });
  return { ms: Math.round(performance.now() - started), data: res.data };
}

export function telemetryCurl(key, kind, sample) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const body = JSON.stringify({ key: key || "YOUR_DEVICE_KEY", kind, payload: sample });
  return `curl -s -X POST "${origin}/functions/deviceTelemetry" \\\n  -H "Content-Type: application/json" \\\n  -d '${body}'`;
}