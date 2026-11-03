import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { waitUntil } from "base44:runtime";
import { fetchQuotes, normalizeSymbols, DEFAULT_SYMBOLS } from "../../shared/yahoo.ts";

// Public read-only feed for the hardware. The long random device key is the check:
// reject a missing or blank key, match it exactly, and return only quote data.
export default async function (req) {
  try {
    const url = new URL(req.url);
    let key = (url.searchParams.get("key") || "").trim();

    if (!key && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      key = String((body && body.key) || "").trim();
    }
    if (!key) return Response.json({ error: "key is required" }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const page = await base44.asServiceRole.entities.Device.filter({ device_key: key }, { limit: 1 });
    const device = page.items && page.items[0];
    if (!device) return Response.json({ error: "Unknown device key" }, { status: 403 });

    const requested = url.searchParams.get("symbols");
    const symbols = normalizeSymbols(
      requested ? requested.split(",") : device.symbols && device.symbols.length ? device.symbols : DEFAULT_SYMBOLS
    ).slice(0, 12);

    if (!symbols.length) return Response.json({ error: "No symbols configured" }, { status: 400 });

    const { quotes } = await fetchQuotes(symbols);

    const lastSeen = device.last_seen ? new Date(device.last_seen).getTime() : 0;
    if (Date.now() - lastSeen > 60000) {
      waitUntil(
        base44.asServiceRole.entities.Device.update(device.id, { last_seen: new Date().toISOString() }).catch(() => {})
      );
    }

    // Deliberately terse keys: every byte is a serial write on a 240x135 screen.
    return Response.json({
      t: Math.floor(Date.now() / 1000),
      d: quotes.map((q) => ({
        s: q.symbol,
        p: q.price,
        c: q.change_pct,
        a: q.change,
      })),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}