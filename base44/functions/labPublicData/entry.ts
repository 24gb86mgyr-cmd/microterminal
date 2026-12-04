import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

const FLOW_BASE =
  "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0";

const STATS = encodeURIComponent(
  JSON.stringify([
    { statisticType: "avg", onStatisticField: "n_tanker", outStatisticFieldName: "avg_total" },
    { statisticType: "count", onStatisticField: "n_tanker", outStatisticFieldName: "n_days" },
  ])
);

const DATASETS = ["flow", "macro"];

function shiftDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function round(value, places) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

async function latestFlowDate() {
  const url = `${FLOW_BASE}/query?where=1%3D1&outFields=date&orderByFields=${encodeURIComponent(
    "date DESC"
  )}&resultRecordCount=1&returnGeometry=false&f=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`PortWatch returned ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "PortWatch query failed");
  const row = (data.features || [])[0];
  return row && row.attributes ? String(row.attributes.date || "") : "";
}

async function averageWindow(from, to) {
  const where = encodeURIComponent(`date >= DATE '${from}' AND date <= DATE '${to}'`);
  const url = `${FLOW_BASE}/query?where=${where}&outStatistics=${STATS}&groupByFieldsForStatistics=${encodeURIComponent(
    "portname"
  )}&returnGeometry=false&f=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`PortWatch returned ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || "PortWatch query failed");
  return (data.features || []).map((feature) => feature.attributes || {});
}

async function flow() {
  const asOf = await latestFlowDate();
  if (!asOf) throw new Error("PortWatch has no dated rows.");

  const recentFrom = shiftDays(asOf, 6);
  const priorTo = shiftDays(asOf, 7);
  const priorFrom = shiftDays(asOf, 34);

  const [recent, prior] = await Promise.allSettled([
    averageWindow(recentFrom, asOf),
    averageWindow(priorFrom, priorTo),
  ]);

  if (recent.status !== "fulfilled") throw new Error(recent.reason.message || "PortWatch query failed");

  const priorByName = new Map();
  if (prior.status === "fulfilled") {
    prior.value.forEach((row) => priorByName.set(String(row.portname || ""), row));
  }

  const rows = recent.value
    .map((row) => {
      const name = String(row.portname || "").slice(0, 60);
      const avg7 = round(row.avg_total, 1);
      const days7 = typeof row.n_days === "number" ? row.n_days : null;
      const before = priorByName.get(name);
      const avg28 = before ? round(before.avg_total, 1) : null;
      const days28 = before && typeof before.n_days === "number" ? before.n_days : null;
      const delta = avg7 !== null && avg28 ? round(((avg7 - avg28) / avg28) * 100, 2) : null;
      return { name, avg7, avg28, delta, days7, days28 };
    })
    .filter((row) => row.name)
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    dataset: "flow",
    as_of: asOf,
    metric: "mean daily tanker transit calls (AIS-derived)",
    rows,
    retrieved_at: new Date().toISOString(),
  };
}

async function macro() {
  const res = await fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFII10", {
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`FRED returned ${res.status}`);

  const text = await res.text();
  const observations = text
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(","))
    .filter((cells) => cells.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(cells[0]))
    .map((cells) => ({ date: cells[0], value: Number(cells[1]) }))
    .filter((row) => Number.isFinite(row.value));

  if (!observations.length) throw new Error("FRED returned no observations for DFII10.");

  const last = observations[observations.length - 1];
  const previous = observations.length > 1 ? observations[observations.length - 2] : null;

  return {
    dataset: "macro",
    series: "DFII10",
    label: "10-year Treasury yield, constant maturity",
    date: last.date,
    value: round(last.value, 2),
    previous: previous ? round(previous.value, 2) : null,
    previous_date: previous ? previous.date : null,
    delta: previous ? round(last.value - previous.value, 2) : null,
    retrieved_at: new Date().toISOString(),
  };
}

// Public evidence desk for the lab: IMF PortWatch chokepoint transits and FRED rates.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const dataset = String((body && body.dataset) || "").toLowerCase();
    if (!DATASETS.includes(dataset)) {
      return Response.json({ error: `dataset must be one of ${DATASETS.join(", ")}` }, { status: 400 });
    }

    const data = dataset === "flow" ? await flow() : await macro();
    return Response.json(data);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}