import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { waitUntil } from "base44:runtime";
import { fetchQuotes, normalizeSymbols, DEFAULT_SYMBOLS } from "../../shared/yahoo.ts";
import { fetchNews } from "../../shared/news.ts";

const MAX_TAPE = 12;
const MAX_ALERT_SYMBOLS = 6;

// Read-only service for the hardware: one device key in, one terse payload out
// with quotes, headlines and any armed alert the tape just crossed.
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
    const tape = normalizeSymbols(
      requested
        ? requested.split(",")
        : device.symbols && device.symbols.length
        ? device.symbols
        : DEFAULT_SYMBOLS
    ).slice(0, MAX_TAPE);

    if (!tape.length) return Response.json({ error: "No symbols configured" }, { status: 400 });

    // Armed alerts of the operator drive the crossing flags: the device owner plus
    // admins, so a device adopted by another account still reports the right alerts.
    const owners = new Set();
    if (device.created_by_id) owners.add(device.created_by_id);
    const adminRows = await base44.asServiceRole.entities.User.filter({ role: "admin" }).catch(() => []);
    (Array.isArray(adminRows) ? adminRows : adminRows.items || []).forEach((user) => {
      if (user && user.id) owners.add(user.id);
    });

    const alertPage = await base44.asServiceRole.entities.Alert
      .filter({ created_by_id: { $in: [...owners] }, active: true }, { limit: 50 })
      .catch(() => ({ items: [] }));
    const alerts = (alertPage.items || []).filter((a) => a && a.symbol);

    const alertSymbols = normalizeSymbols(alerts.map((a) => a.symbol))
      .filter((s) => !tape.includes(s))
      .slice(0, MAX_ALERT_SYMBOLS);

    const [quoteResult, news] = await Promise.all([
      fetchQuotes([...tape, ...alertSymbols]),
      fetchNews(8),
    ]);
    const quotes = quoteResult.quotes;
    const bySymbol = new Map(quotes.map((q) => [q.symbol, q]));

    const crossed = [];
    const triggers = [];
    for (const alert of alerts) {
      const quote = bySymbol.get(String(alert.symbol).toUpperCase());
      const target = Number(alert.target_price);
      if (!quote || !Number.isFinite(target)) continue;

      const hit = alert.condition === "below" ? quote.price <= target : quote.price >= target;
      if (!hit) continue;

      crossed.push({
        i: alert.id,
        s: quote.symbol,
        c: alert.condition === "below" ? "b" : "a",
        t: target,
        p: quote.price,
        n: String(alert.note || "").slice(0, 40),
      });

      // Stamp the first crossing only, so the tape does not re-alert every poll.
      if (!alert.triggered_at) {
        triggers.push(
          base44.asServiceRole.entities.Alert.update(alert.id, {
            triggered_at: new Date().toISOString(),
            triggered_price: quote.price,
          })
        );
      }
    }
    if (triggers.length) waitUntil(Promise.all(triggers).catch(() => {}));

    const lastSeen = device.last_seen ? new Date(device.last_seen).getTime() : 0;
    if (Date.now() - lastSeen > 60000) {
      waitUntil(
        base44.asServiceRole.entities.Device.update(device.id, { last_seen: new Date().toISOString() }).catch(() => {})
      );
    }

    // Deliberately terse keys: every byte is a serial write on a 240x135 screen.
    return Response.json({
      t: Math.floor(Date.now() / 1000),
      d: tape
        .map((symbol) => bySymbol.get(symbol))
        .filter(Boolean)
        .map((q) => ({
          s: q.symbol,
          p: q.price,
          c: q.change_pct,
          a: q.change,
        })),
      n: news,
      al: crossed,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}