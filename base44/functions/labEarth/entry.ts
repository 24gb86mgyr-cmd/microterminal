import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

// Public earth-observation evidence for the Lab: the Sentinel-2 L2A catalog
// (AWS Earth Search STAC, no key) and NOAA (NWS forecast grid + NDBC buoys).

const STAC = "https://earth-search.aws.element84.com/v1/search";
const UA = "NightHeronLab/0.1 (nightheron.app)";

const BUOYS = [
  { id: "42001", name: "Gulf of Mexico", lat: 25.9, lon: -89.67 },
  { id: "42002", name: "Gulf of Mexico W", lat: 25.79, lon: -93.67 },
  { id: "42036", name: "E Gulf / Tampa", lat: 28.5, lon: -84.51 },
  { id: "44013", name: "Boston offshore", lat: 42.35, lon: -70.69 },
];

const round = (value, places) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const f = 10 ** places;
  return Math.round(value * f) / f;
};

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isoDaysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 19) + "Z";
}

async function sentinel(body) {
  const raw = Array.isArray(body && body.bbox) ? body.bbox : [];
  const bbox = raw.length === 4 ? raw.map((n) => Number(n)) : [];
  if (bbox.length !== 4 || bbox.some((n) => !Number.isFinite(n))) {
    throw Object.assign(new Error("bbox must be [west, south, east, north]"), { status: 400 });
  }
  const days = clampNumber(body.days, 1, 90, 30);
  const limit = clampNumber(body.limit, 1, 24, 8);
  const maxCloud = clampNumber(body.maxCloud, 0, 100, 40);

  const params = new URLSearchParams({
    collections: "sentinel-2-l2a",
    bbox: bbox.join(","),
    datetime: `${isoDaysAgo(days)}/${new Date().toISOString().slice(0, 19)}Z`,
    limit: String(limit),
  });
  params.set("query", JSON.stringify({ "eo:cloud_cover": { lt: maxCloud } }));

  const res = await fetch(`${STAC}?${params.toString()}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Earth Search returned ${res.status}`);
  const data = await res.json();
  if (data && data.code && data.description) throw new Error(String(data.description).slice(0, 120));

  const scenes = ((data && data.features) || []).map((f) => {
    const props = (f && f.properties) || {};
    const assets = (f && f.assets) || {};
    return {
      id: String(f.id || "").slice(0, 64),
      datetime: String(props.datetime || "").slice(0, 24),
      cloud: round(props["eo:cloud_cover"], 1),
      platform: String(props.platform || "").toUpperCase().slice(0, 16),
      tile: String(props["grid:code"] || "").slice(0, 20),
      thumbnail: assets.thumbnail && assets.thumbnail.href ? String(assets.thumbnail.href).slice(0, 400) : null,
      preview: assets.visual && assets.visual.href ? String(assets.visual.href).slice(0, 400) : null,
    };
  });

  return {
    op: "sentinel",
    collection: "sentinel-2-l2a",
    bbox,
    window_days: days,
    max_cloud: maxCloud,
    count: scenes.length,
    scenes,
    retrieved_at: new Date().toISOString(),
  };
}

async function readBuoy(station) {
  try {
    const res = await fetch(`https://www.ndbc.noaa.gov/data/realtime2/${station.id}.txt`, {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return { ...station, error: `HTTP ${res.status}` };
    const lines = (await res.text()).split("\n").filter((line) => line.trim().length);
    if (lines.length < 3) return { ...station, error: "no observation rows" };

    const head = lines[0].replace(/^#/, "").trim().split(/\s+/);
    const cells = lines[2].trim().split(/\s+/);
    const read = (key) => {
      const at = head.indexOf(key);
      if (at < 0 || at >= cells.length) return null;
      const raw = cells[at];
      if (!raw || raw === "MM") return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    };

    const observed = cells.length >= 5 ? `${cells[0]}-${cells[1]}-${cells[2]}T${cells[3]}:${cells[4]}Z` : null;

    return {
      ...station,
      observed,
      wind_kt: read("WSPD"),
      gust_kt: read("GST"),
      wave_m: read("WVHT"),
      pressure_hpa: read("PRES"),
      air_c: read("ATMP"),
      water_c: read("WTMP"),
    };
  } catch (error) {
    return { ...station, error: String(error.message || "read failed").slice(0, 60) };
  }
}

async function noaa(body) {
  const lat = clampNumber(body && body.lat, -90, 90, 29.75);
  const lon = clampNumber(body && body.lon, -180, 180, -95.28);

  const buoyResults = await Promise.allSettled(BUOYS.map(readBuoy));
  const buoys = buoyResults.map((result, index) =>
    result.status === "fulfilled" ? result.value : { ...BUOYS[index], error: "read failed" }
  );

  let forecast = null;
  let note = null;

  try {
    const pointRes = await fetch(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`, {
      headers: { "User-Agent": UA, Accept: "application/geo+json" },
      signal: AbortSignal.timeout(15000),
    });
    if (!pointRes.ok) {
      note =
        pointRes.status === 404
          ? "NWS has no forecast grid for this point — coverage is US only."
          : `NWS returned ${pointRes.status}.`;
    } else {
      const point = await pointRes.json();
      const city =
        point && point.properties && point.properties.relativeLocation && point.properties.relativeLocation.properties
          ? String(point.properties.relativeLocation.properties.city || "")
          : "";
      const state =
        point && point.properties && point.properties.relativeLocation && point.properties.relativeLocation.properties
          ? String(point.properties.relativeLocation.properties.state || "")
          : "";

      const fcRes = await fetch(point.properties.forecast, {
        headers: { "User-Agent": UA, Accept: "application/geo+json" },
        signal: AbortSignal.timeout(15000),
      });
      if (!fcRes.ok) {
        note = `NWS forecast returned ${fcRes.status}.`;
      } else {
        const fc = await fcRes.json();
        const periods = ((fc && fc.properties && fc.properties.periods) || []).slice(0, 6).map((p) => ({
          name: String(p.name || "").slice(0, 24),
          temp: typeof p.temperature === "number" ? p.temperature : null,
          unit: String(p.temperatureUnit || "F").slice(0, 1),
          short: String(p.shortForecast || "").slice(0, 60),
          wind: String(p.windSpeed || "").slice(0, 20),
          wind_dir: String(p.windDirection || "").slice(0, 4),
          precip: typeof p.probabilityOfPrecipitation?.value === "number" ? p.probabilityOfPrecipitation.value : null,
        }));
        forecast = {
          place: [city, state].filter(Boolean).join(", "),
          updated: String((fc && fc.properties && fc.properties.updated) || "").slice(0, 24),
          periods,
        };
      }
    }
  } catch (error) {
    note = String(error.message || "NWS read failed").slice(0, 90);
  }

  return {
    op: "noaa",
    point: { lat, lon },
    forecast,
    note,
    buoys,
    retrieved_at: new Date().toISOString(),
  };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const op = String((body && body.op) || "").toLowerCase();

    if (op === "sentinel") {
      const data = await sentinel(body);
      return Response.json(data);
    }
    if (op === "noaa") {
      const data = await noaa(body);
      return Response.json(data);
    }
    return Response.json({ error: "op must be sentinel or noaa" }, { status: 400 });
  } catch (error) {
    const status = typeof error.status === "number" ? error.status : 500;
    return Response.json({ error: String(error.message || "lookup failed") }, { status });
  }
}