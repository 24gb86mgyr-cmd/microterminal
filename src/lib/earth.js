// Area presets and the commodity projection used by the Lab dashboard.
// The projection is a transparent model, not a forecast: intraday drift plus the
// tanker-pressure index, with a band from realised volatility.

export const AREAS = [
  { label: "Houston Ship Channel", lat: 29.75, lon: -95.28, region: "US Gulf" },
  { label: "Galveston / crude docks", lat: 29.3, lon: -94.79, region: "US Gulf" },
  { label: "Rotterdam", lat: 51.95, lon: 4.14, region: "ARA" },
  { label: "Singapore", lat: 1.26, lon: 103.83, region: "Malacca" },
  { label: "Strait of Hormuz", lat: 26.57, lon: 56.25, region: "MEG" },
  { label: "Suez Canal", lat: 30.02, lon: 32.58, region: "Red Sea" },
];

export const COMMODITIES = [
  { symbol: "CL=F", label: "WTI crude" },
  { symbol: "BZ=F", label: "Brent crude" },
  { symbol: "NG=F", label: "Henry Hub gas" },
];

export function bboxFor(lat, lon, spanDeg = 0.6) {
  const span = Math.max(0.05, Math.min(2, Number(spanDeg) || 0.6));
  return [lon - span, lat - span, lon + span, lat + span].map((n) => Math.round(n * 1000) / 1000);
}

export function coordLabel(lat, lon) {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(3)}°${ns} ${Math.abs(lon).toFixed(3)}°${ew}`;
}

function stdev(values) {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// quote: marketQuotes row ({ price, spark }). pressureIndex: -100..100.
export function projectCommodity(quote, pressureIndex = 0, days = 8) {
  const spark = Array.isArray(quote?.spark) ? quote.spark.filter((n) => typeof n === "number" && n > 0) : [];
  const last = typeof quote?.price === "number" && quote.price > 0 ? quote.price : spark[spark.length - 1];
  if (!Number.isFinite(last) || last <= 0) return null;

  const series = spark.length >= 2 ? spark : [last, last];
  const returns = [];
  for (let i = 1; i < series.length; i += 1) returns.push(Math.log(series[i] / series[i - 1]));

  const vol = Math.max(0.002, stdev(returns));
  const sessionMove = (series[series.length - 1] - series[0]) / series[0];
  const pressure = clamp(Number(pressureIndex) || 0, -100, 100);
  const drift = clamp(sessionMove * 0.3 + (pressure / 100) * 0.006, -0.025, 0.025);

  const rows = series.map((price, i) => ({
    i,
    actual: price,
    projected: i === series.length - 1 ? price : null,
    band: null,
  }));

  for (let t = 1; t <= days; t += 1) {
    const mid = last * Math.exp(drift * t);
    const spread = 1.28 * vol * Math.sqrt(t) * last;
    rows.push({
      i: series.length - 1 + t,
      actual: null,
      projected: Math.round(mid * 100) / 100,
      band: [Math.round((mid - spread) * 100) / 100, Math.round((mid + spread) * 100) / 100],
    });
  }

  const target = rows[rows.length - 1].projected;
  return {
    rows,
    last,
    vol,
    drift,
    pressure,
    days,
    target,
    changePct: ((target - last) / last) * 100,
    samples: series.length,
  };
}