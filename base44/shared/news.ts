import { secrets } from "base44:runtime";

// Market headlines for the hardware tape. Terse keys keep the payload small;
// any failure returns an empty list so the quote feed never breaks over news.
const MAX_ITEMS = 8;

// Finnhub often appends the outlet to the headline ("... - Reuters") and also sends it
// as `source`. Drop the trailing copy, before truncation so the outlet is never
// half-cut, so the tape shows it once. Every byte is a serial write on the device.
function withoutSource(headline: string, source: string): string {
  if (!source) return headline;
  const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const bare = headline.replace(new RegExp(`\\s+[-–—|]\\s*${escaped}\\s*$`, "i"), "");
  return bare || headline;
}

export async function fetchNews(limit = MAX_ITEMS) {
  const key = secrets.get("FINNHUB_API_KEY");
  if (!key) return [];

  try {
    const res = await fetch("https://finnhub.io/api/v1/news?category=general", {
      headers: { "X-Finnhub-Token": key },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];

    const rows = await res.json();
    if (!Array.isArray(rows)) return [];

    return rows
      .filter((row) => row && typeof row.headline === "string" && row.headline.trim())
      .slice(0, Math.min(limit, 12))
      .map((row) => {
        const source = String(row.source || "").trim();
        const headline = row.headline.trim().replace(/\s+/g, " ");
        return {
          h: withoutSource(headline, source).slice(0, 150),
          s: source.slice(0, 24),
          t: Number(row.datetime) || 0,
        };
      });
  } catch {
    return [];
  }
}