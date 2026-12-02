import { base44 } from "@/api/base44Client";
import { makeDeviceKey } from "@/lib/format";

export const DEFAULT_SYMBOLS = ["NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "AMD"];

// One device record backs both the firmware feed and the Launcher bridge.
export async function ensureDevice() {
  const page = await base44.entities.Device.list({ limit: 1 });
  const existing = (page.items || [])[0];
  if (existing) return existing;

  const wlPage = await base44.entities.Watchlist.list({ sort: "created_date", limit: 1 });
  const watchlist = (wlPage.items || [])[0];

  return base44.entities.Device.create({
    name: "Cardputer",
    host: "172.20.2.1",
    refresh_seconds: 15,
    symbols: watchlist?.symbols?.length ? watchlist.symbols : DEFAULT_SYMBOLS,
    device_key: makeDeviceKey(),
    launcher_host: "172.20.10.2",
    launcher_user: "admin",
    launcher_pass: "launcher",
    launcher_path: "/nightheron.txt",
  });
}