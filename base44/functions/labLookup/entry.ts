import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

const SYMBOL = /^[A-Z0-9.^=-]{1,12}$/;
const MAX_QUERY = 24;

// BRKB and BRK.B are the same listing. Comparing compacted symbols is what lets
// an explicit class search stay on that class instead of drifting to BRK.A.
const compact = (symbol) => String(symbol || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Company intelligence for the lab console: symbol search and one company profile.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const op = String((body && body.op) || "").toLowerCase();
    const key = secrets.get("FINNHUB_API_KEY");
    if (!key) return Response.json({ error: "Finnhub API key is not configured." }, { status: 500 });

    if (op === "search") {
      const q = String((body && body.q) || "").trim().slice(0, MAX_QUERY);
      if (!q) return Response.json({ error: "q is required" }, { status: 400 });

      const res = await fetch(`https://finnhub.io/api/v1/search?q=${encodeURIComponent(q)}`, {
        headers: { "X-Finnhub-Token": key },
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 401 || res.status === 403) {
        return Response.json({ error: "Finnhub rejected the saved API key." }, { status: 502 });
      }
      if (res.status === 429) {
        return Response.json({ error: "Finnhub rate limit hit — try again in a minute." }, { status: 429 });
      }
      if (!res.ok) return Response.json({ error: `Finnhub returned ${res.status}.` }, { status: 502 });

      const data = await res.json();
      const rows = Array.isArray(data && data.result) ? data.result : [];
      const results = rows.slice(0, 8).map((row) => ({
        symbol: String((row && row.symbol) || "").slice(0, 16),
        description: String((row && row.description) || "").slice(0, 90),
        type: String((row && row.type) || "").slice(0, 40),
      }));

      // When the provider offers the exact listing the query names (BRKB ->
      // BRK.B), only that listing is returned. Without an exact match the full
      // result set is shown, so a plain "BRK" still lists both classes.
      const exact = results.filter((row) => compact(row.symbol) === compact(q));
      const picked = exact.length ? exact : results;

      return Response.json({
        op,
        q,
        results: picked,
        class_filter: exact.length ? compact(q) : null,
        retrieved_at: new Date().toISOString(),
      });
    }

    if (op === "profile") {
      const symbol = String((body && body.symbol) || "").trim().toUpperCase();
      if (!SYMBOL.test(symbol)) return Response.json({ error: "Enter a valid ticker." }, { status: 400 });

      const res = await fetch(
        `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}`,
        { headers: { "X-Finnhub-Token": key }, signal: AbortSignal.timeout(10000) }
      );
      if (res.status === 401 || res.status === 403) {
        return Response.json({ error: "Finnhub rejected the saved API key." }, { status: 502 });
      }
      if (res.status === 429) {
        return Response.json({ error: "Finnhub rate limit hit — try again in a minute." }, { status: 429 });
      }
      if (!res.ok) return Response.json({ error: `Finnhub returned ${res.status}.` }, { status: 502 });

      const p = await res.json();
      if (!p || !p.name) {
        return Response.json({ error: `No company profile available for ${symbol}.` }, { status: 404 });
      }

      // A profile is only shown for the identity that was asked for. Finnhub
      // answers BRK.A when asked for BRKB, and returning that silently is how a
      // class mix-up reaches the desk.
      if (compact(p.ticker) !== compact(symbol)) {
        return Response.json(
          {
            error: `Finnhub answered ${p.ticker || "a different ticker"} for ${symbol}. The identity does not match, so no profile is shown.`,
            requested: symbol,
            resolved: String(p.ticker || "").slice(0, 16) || null,
          },
          { status: 409 }
        );
      }

      return Response.json({
        op,
        symbol,
        resolved: String(p.ticker || symbol).slice(0, 16),
        profile: {
          name: String(p.name).slice(0, 120),
          ticker: String(p.ticker || symbol).slice(0, 16),
          exchange: String(p.exchange || "").slice(0, 40),
          industry: String(p.finnhubIndustry || "").slice(0, 80),
          country: String(p.country || "").slice(0, 40),
          currency: String(p.currency || "").slice(0, 8),
          ipo: String(p.ipo || "").slice(0, 20),
          market_cap_musd: typeof p.marketCapitalization === "number" ? p.marketCapitalization : null,
          shares_m: typeof p.shareOutstanding === "number" ? p.shareOutstanding : null,
          weburl: String(p.weburl || "").slice(0, 160),
        },
        retrieved_at: new Date().toISOString(),
      });
    }

    return Response.json({ error: "op must be search or profile" }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}