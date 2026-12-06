import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

const GROUPS = [
  {
    title: "Valuation",
    metrics: [
      { key: "peTTM", label: "P/E (TTM)", format: "ratio" },
      { key: "peAnnual", label: "P/E (annual)", format: "ratio" },
      { key: "pbAnnual", label: "P/B (annual)", format: "ratio" },
      { key: "psTTM", label: "P/S (TTM)", format: "ratio" },
      { key: "pfcfShareTTM", label: "P/FCF", format: "ratio" },
      { key: "evEbitdaTTM", label: "EV/EBITDA", format: "ratio" },
      { key: "pegRatio", label: "PEG", format: "ratio" },
      { key: "dividendYieldIndicatedAnnual", label: "Dividend yield", format: "pct" },
    ],
  },
  {
    title: "Profitability",
    metrics: [
      { key: "roeTTM", label: "Return on equity", format: "pct" },
      { key: "roaTTM", label: "Return on assets", format: "pct" },
      { key: "roiTTM", label: "Return on investment", format: "pct" },
      { key: "grossMarginTTM", label: "Gross margin", format: "pct" },
      { key: "operatingMarginTTM", label: "Operating margin", format: "pct" },
      { key: "pretaxMarginTTM", label: "Pretax margin", format: "pct" },
      { key: "netProfitMarginTTM", label: "Net margin", format: "pct" },
    ],
  },
  {
    title: "Growth",
    metrics: [
      { key: "revenueGrowthTTMYoy", label: "Revenue growth (YoY)", format: "pct" },
      { key: "revenueGrowth3Y", label: "Revenue growth (3Y)", format: "pct" },
      { key: "revenueGrowth5Y", label: "Revenue growth (5Y)", format: "pct" },
      { key: "epsGrowthTTMYoy", label: "EPS growth (YoY)", format: "pct" },
      { key: "epsGrowth3Y", label: "EPS growth (3Y)", format: "pct" },
      { key: "epsGrowth5Y", label: "EPS growth (5Y)", format: "pct" },
      { key: "dividendGrowthRate5Y", label: "Dividend growth (5Y)", format: "pct" },
    ],
  },
  {
    title: "Balance sheet",
    metrics: [
      { key: "currentRatioAnnual", label: "Current ratio", format: "ratio" },
      { key: "quickRatioAnnual", label: "Quick ratio", format: "ratio" },
      { key: "totalDebt/totalEquityAnnual", label: "Debt / equity", format: "ratio" },
      { key: "interestCoverageAnnual", label: "Interest coverage", format: "ratio" },
      { key: "bookValuePerShareAnnual", label: "Book value / share", format: "price" },
      { key: "cashFlowPerShareTTM", label: "Cash flow / share", format: "price" },
      { key: "revenuePerShareTTM", label: "Revenue / share", format: "price" },
      { key: "epsTTM", label: "EPS (TTM)", format: "price" },
    ],
  },
  {
    title: "Trading & risk",
    metrics: [
      { key: "beta", label: "Beta", format: "ratio" },
      { key: "52WeekHigh", label: "52W high", format: "price" },
      { key: "52WeekLow", label: "52W low", format: "price" },
      { key: "5DayPriceReturnDaily", label: "Return (5D)", format: "pct" },
      { key: "13WeekPriceReturnDaily", label: "Return (13W)", format: "pct" },
      { key: "52WeekPriceReturnDaily", label: "Return (52W)", format: "pct" },
      { key: "yearToDatePriceReturnDaily", label: "Return (YTD)", format: "pct" },
      { key: "10DayAverageTradingVolume", label: "Avg volume (10D)", format: "millions" },
      { key: "3MonthAverageTradingVolume", label: "Avg volume (3M)", format: "millions" },
    ],
  },
];

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const symbol = String((body && body.symbol) || "").trim().toUpperCase();
    if (!/^[A-Z0-9.^=-]{1,12}$/.test(symbol)) {
      return Response.json({ error: "Enter a valid ticker, e.g. AAPL." }, { status: 400 });
    }

    const key = secrets.get("FINNHUB_API_KEY");
    if (!key) return Response.json({ error: "Finnhub API key is not configured." }, { status: 500 });

    // Metrics carry no identity of their own, so the profile is fetched in the
    // same breath and the two must agree before any figure is returned.
    const headers = { "X-Finnhub-Token": key };
    const [metricsRes, profileRes] = await Promise.all([
      fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all`, {
        headers,
        signal: AbortSignal.timeout(10000),
      }),
      fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}`, {
        headers,
        signal: AbortSignal.timeout(10000),
      }),
    ]);

    for (const res of [metricsRes, profileRes]) {
      if (res.status === 401 || res.status === 403) {
        return Response.json({ error: "Finnhub rejected the saved API key." }, { status: 502 });
      }
      if (res.status === 429) {
        return Response.json({ error: "Finnhub rate limit hit — try again in a minute." }, { status: 429 });
      }
      if (!res.ok) {
        return Response.json({ error: `Finnhub returned ${res.status}.` }, { status: 502 });
      }
    }

    const profile = await profileRes.json().catch(() => null);
    const identity = String((profile && profile.ticker) || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

    if (!profile || !profile.name || identity !== symbol.replace(/[^A-Z0-9]/g, "")) {
      return Response.json(
        {
          error: profile && profile.ticker
            ? `Finnhub answered ${profile.ticker} for ${symbol}. The identity does not match, so no metrics are shown.`
            : `No verified identity returned for ${symbol}, so no metrics are shown.`,
          requested: symbol,
          resolved: (profile && profile.ticker) || null,
        },
        { status: 409 }
      );
    }

    const data = await metricsRes.json();
    const metric = (data && data.metric) || {};

    const groups = GROUPS.map((group) => ({
      title: group.title,
      metrics: group.metrics
        .map((m) => ({ label: m.label, value: metric[m.key], format: m.format }))
        .filter((m) => typeof m.value === "number" && Number.isFinite(m.value)),
    })).filter((group) => group.metrics.length);

    if (!groups.length) {
      return Response.json({ error: `No fundamentals returned for ${symbol}.` }, { status: 404 });
    }

    return Response.json({
      symbol,
      resolved: String(profile.ticker || symbol).slice(0, 16),
      groups,
      updated_at: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}