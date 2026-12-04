import { median, percentile } from "@/lib/instruments";

export const LAB_VERSION = "0.9.0";

export const HELP_TEXT = [
  "LOCAL   HELP · STATUS · USB · SIM · BRIDGE HISTORY · FILES · MOAT SCORE · CLEAR",
  "USB     USB STATUS · USB CHECK · USB DISCONNECT · S3 <command>",
  "S3      VERSION · SYSTEM · MEMORY · UPTIME · POWER · NETINFO · NFC INFO · CAPS · HEALTH · BUILD · WEB STATUS · PING",
  "C5      WEXP STATUS · PING · INFO · VERSION · MEMORY · NETINFO · CHANNEL · UPTIME · CAPS",
  "MARKET  QUOTE <symbol> · NEWS",
  "COMPANY SEARCH <query> · PROFILE <symbol> · METRICS <symbol>",
  "PUBLIC  FLOW TANKERS · MACRO DFII10",
].join("\n");

export const USB_HELP = [
  "Use Connect Cardputer USB to select the port. USB STATUS | USB CHECK | USB DISCONNECT | SIM | S3 <command>.",
  "When the port is open, VERSION, SYSTEM, MEMORY, UPTIME, POWER, NETINFO, NFC INFO, CAPS, HEALTH, BUILD,",
  "WEB STATUS and PING are sent straight to the S3 and its reply streams into this console.",
].join("\n");

// Commands that belong to the firmware's USB contract, not to the lab.
export const S3_COMMANDS = [
  "VERSION",
  "SYSTEM",
  "MEMORY",
  "UPTIME",
  "POWER",
  "NETINFO",
  "NFC INFO",
  "CAPS",
  "HEALTH",
  "BUILD",
  "WEB STATUS",
  "PING",
  "DISPLAY STATUS",
];

export const S3_SWEEP = ["VERSION", "SYSTEM", "MEMORY", "UPTIME", "POWER", "NETINFO", "NFC INFO", "CAPS"];

export const HISTORY_KEY = "nh-lab-bridge-history";
export const HISTORY_LIMIT = 240;

export function readBridgeHistory() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((sample) => sample && typeof sample.at === "number");
  } catch {
    return [];
  }
}

export function appendBridgeHistory(sample) {
  const next = [sample, ...readBridgeHistory()].slice(0, HISTORY_LIMIT);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked or full — the session still shows the live samples */
  }
  return next;
}

export function bridgeStats(samples) {
  const ok = samples.filter((sample) => sample.ok && typeof sample.ms === "number");
  const times = ok.map((sample) => sample.ms);
  return {
    total: samples.length,
    verified: ok.length,
    failures: samples.length - ok.length,
    median: median(times),
    p95: percentile(times, 95),
  };
}

const MOAT_WEIGHTS = [0.3, 0.2, 0.2, 0.15, 0.15];

// Five-factor franchise score: durability, pricing power, returns, reinvestment, resilience.
export function moatScore(values) {
  if (!Array.isArray(values) || values.length !== MOAT_WEIGHTS.length) return null;
  if (values.some((value) => typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 5)) {
    return null;
  }
  const weighted = values.reduce((sum, value, index) => sum + value * MOAT_WEIGHTS[index], 0);
  return { weighted: Math.round(weighted * 100) / 100, pct: Math.round((weighted / 5) * 1000) / 10 };
}

export const MOAT_WEIGHT_TEXT = "durability 30% · pricing power 20% · returns on capital 20% · reinvestment 15% · resilience 15%";