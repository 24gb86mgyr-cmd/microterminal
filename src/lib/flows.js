// Tanker movement → commodity price pressure. A transparent heuristic, not a
// forecast: chokepoint transit counts lead delivered cargo by two to six weeks,
// so a sustained fall in transits is treated as supply friction and pushes the
// index up. Every input and weight is shown on the page.

export const CHOKEPOINTS = [
  { label: "Strait of Hormuz", tokens: ["hormuz"], weight: 0.22, cargo: "crude" },
  { label: "Bab el-Mandeb", tokens: ["bab", "mandeb"], weight: 0.18, cargo: "crude" },
  { label: "Suez Canal", tokens: ["suez"], weight: 0.18, cargo: "crude" },
  { label: "Malacca Strait", tokens: ["malacca"], weight: 0.18, cargo: "crude" },
  { label: "Panama Canal", tokens: ["panama"], weight: 0.12, cargo: "lpg" },
  { label: "Cape of Good Hope", tokens: ["good hope"], weight: 0.12, cargo: "bulk" },
];

export const OIL_SYMBOLS = ["CL=F", "BZ=F", "NG=F"];

const normalize = (value) => String(value || "").toLowerCase();

function match(rows, chokepoint) {
  return rows.find((row) => chokepoint.tokens.some((token) => normalize(row.name).includes(token))) || null;
}

// rows: [{ name, avg7, avg28, delta }] from PortWatch, delta in percent.
export function pressureIndex(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const contributions = [];
  let weighted = 0;
  let coverage = 0;

  for (const chokepoint of CHOKEPOINTS) {
    const row = match(list, chokepoint);
    if (!row || typeof row.delta !== "number" || !Number.isFinite(row.delta)) continue;
    // Fewer transits than the 28 day baseline = supply friction = upward pressure.
    const pull = -row.delta;
    weighted += chokepoint.weight * pull;
    coverage += chokepoint.weight;
    contributions.push({
      label: chokepoint.label,
      source: row.name,
      weight: chokepoint.weight,
      delta: row.delta,
      avg7: row.avg7,
      avg28: row.avg28,
      pull,
      contribution: Math.round(chokepoint.weight * pull * 10) / 10,
    });
  }

  // Damp by coverage: a signal built from one chokepoint should never read as loud
  // as one built from all six.
  const index = Math.max(-100, Math.min(100, Math.round(weighted * 10 * coverage)));
  const tone = index >= 15 ? "up" : index <= -15 ? "down" : "flat";
  const label =
    tone === "up" ? "Supply tightening" : tone === "down" ? "Supply loosening" : "Balanced";

  return {
    index,
    tone,
    label,
    coverage: Math.round(coverage * 100),
    contributions: contributions.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)),
  };
}

export function readPressure(oilChangePct, index) {
  if (typeof oilChangePct !== "number" || Number.isNaN(oilChangePct)) {
    return { verdict: "No oil print", detail: "The quote feed did not return a change for the front-month contract." };
  }
  const priceTone = oilChangePct >= 0 ? "up" : "down";
  const flowTone = index >= 15 ? "up" : index <= -15 ? "down" : "flat";

  if (flowTone === "flat") {
    return {
      verdict: "Flows agree with nothing in particular",
      detail: "Chokepoint transits are inside their normal band, so the model has no opinion to offer today.",
    };
  }
  if (flowTone === priceTone) {
    return {
      verdict: "Price and flows point the same way",
      detail: "Transit tightening is already being paid for — the signal is confirmation, not an edge.",
    };
  }
  return {
    verdict: "Flows and price disagree",
    detail:
      "Transits are moving against the print. That is the case worth watching: delivered cargo lags the chokepoint by two to six weeks.",
  };
}