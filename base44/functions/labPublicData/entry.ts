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

// Two publishers, one contract. Each series carries its label, unit and the
// release page the fallback parser reads when FRED itself cannot be reached.
const MACRO_SERIES = {
  DFII10: {
    label: "10-year Treasury yield, constant maturity",
    unit: "%",
    decimals: 2,
    publisher: "Federal Reserve Board (H.15)",
  },
  DTWEXBGS: {
    label: "Nominal broad U.S. dollar index",
    unit: "index",
    decimals: 4,
    publisher: "Federal Reserve Board (H.10)",
    page: "https://www.federalreserve.gov/releases/h10/summary/jrxwtfb_nb.htm",
  },
};

const WINDOW_DEFAULT = 90;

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

async function fredCsv(series) {
  const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(series)}`, {
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`FRED returned ${res.status}`);

  const text = await res.text();
  const rows = text
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(","))
    .filter((cells) => cells.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(cells[0]))
    .map((cells) => ({ date: cells[0], value: Number(cells[1]) }))
    .filter((row) => Number.isFinite(row.value));

  if (!rows.length) throw new Error(`FRED returned no observations for ${series}.`);
  return rows;
}

function cellText(html) {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&ndash;|&#8211;/gi, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function cellsIn(fragment) {
  return Array.from(fragment.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)).map((match) => cellText(match[1]));
}

function toIsoDate(text) {
  const value = String(text || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const us = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!us) return "";
  return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
}

// The release page has shipped two header layouts: one wraps Date and Rate in a
// <tr> inside <thead>, the other puts the header cells straight inside <thead>
// with no row wrapper. Both are read here, and a page with no thead at all falls
// back to the first row whose cells look like a header.
function fedTable(html) {
  const rows = Array.from(html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi))
    .map((match) => cellsIn(match[1]))
    .filter((cells) => cells.length >= 2);

  let header = null;
  for (const thead of html.matchAll(/<thead\b[^>]*>([\s\S]*?)<\/thead>/gi)) {
    const cells = cellsIn(thead[1]);
    if (cells.some((cell) => /date/i.test(cell))) {
      header = cells;
      break;
    }
  }
  if (!header) {
    header = rows.find((cells) => cells.some((cell) => /^date$/i.test(cell))) || null;
  }

  let dateAt = 0;
  let valueAt = 1;
  if (header) {
    const dateIndex = header.findIndex((cell) => /date/i.test(cell));
    if (dateIndex >= 0) dateAt = dateIndex;
    const valueIndex = header.findIndex(
      (cell, index) => index !== dateAt && /rate|index|value|percent|yield/i.test(cell)
    );
    valueAt = valueIndex >= 0 ? valueIndex : dateAt + 1;
  }

  const observations = [];
  rows.forEach((cells) => {
    const date = toIsoDate(cells[dateAt]);
    const raw = String(cells[valueAt] || "").replace(/[,%\s]/g, "");
    const value = Number(raw);
    if (!date || !raw || !Number.isFinite(value)) return;
    observations.push({ date, value });
  });

  observations.sort((a, b) => a.date.localeCompare(b.date));
  return observations;
}

async function fedPage(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "NightHeron-Lab/0.11.4" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`The Federal Reserve returned ${res.status}`);

  const observations = fedTable(await res.text());
  if (!observations.length) throw new Error("The release page carried no readable observations.");
  return observations;
}

function windowRows(rows, days) {
  if (!rows.length) return [];
  const last = rows[rows.length - 1];
  const from = shiftDays(last.date, days);
  return rows.filter((row) => row.date >= from);
}

async function macro(seriesId, requestedDays) {
  const meta = MACRO_SERIES[seriesId];
  const days = Math.min(365, Math.max(7, Number(requestedDays) || WINDOW_DEFAULT));

  let rows = [];
  let source = "fred-csv";
  let primaryError = "";

  try {
    rows = windowRows(await fredCsv(seriesId), days);
  } catch (error) {
    primaryError = error.message || "FRED did not answer.";
  }

  // A FRED timeout is not the end of the reading: the publisher's own release
  // page carries the same series, so the fallback parser reads that instead.
  if (!rows.length && meta.page) {
    try {
      rows = windowRows(await fedPage(meta.page), days);
      source = "fed-page";
    } catch (error) {
      throw new Error(
        `${primaryError || "FRED did not answer."} The release page fallback also failed: ${error.message}`
      );
    }
  }

  if (!rows.length) throw new Error(primaryError || `FRED returned no observations for ${seriesId}.`);

  const last = rows[rows.length - 1];
  const previous = rows.length > 1 ? rows[rows.length - 2] : null;

  return {
    dataset: "macro",
    series: seriesId,
    label: meta.label,
    unit: meta.unit,
    publisher: meta.publisher,
    source,
    date: last.date,
    value: round(last.value, meta.decimals),
    previous: previous ? round(previous.value, meta.decimals) : null,
    previous_date: previous ? previous.date : null,
    delta: previous ? round(last.value - previous.value, meta.decimals) : null,
    observations: rows.length,
    window_days: days,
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

    if (dataset === "macro") {
      const series = String((body && body.series) || "DFII10").trim().toUpperCase();
      if (!MACRO_SERIES[series]) {
        return Response.json(
          { error: `series must be one of ${Object.keys(MACRO_SERIES).join(", ")}` },
          { status: 400 }
        );
      }
      return Response.json(await macro(series, body && body.days));
    }

    return Response.json(await flow());
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}