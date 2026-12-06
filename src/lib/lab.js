import { median, percentile } from "@/lib/instruments";

export const LAB_VERSION = "0.12.0";

export const HELP_TEXT = [
  "LOCAL   HELP · STATUS · DICT [term] · ALIASES · USB · SIM · BRIDGE HISTORY · FILES · MOAT SCORE · CLEAR",
  "USB     USB STATUS · USB VERIFY · USB CHECK · USB DISCONNECT · S3 <command>",
  "S3      BUILD · HEALTH · CHRONOS · VERSION · SYSTEM · MEMORY · UPTIME · POWER · NETINFO · CAPS",
  "        BUS INFO · DISPLAY STATUS · WEB STATUS · PING",
  "NFC     NFC INFO · SCAN [A|B|F|V|ALL] · SELECT <uid> · READ <block> · DUMP · WRITE <block> <hex>",
  "        APDU <hex> · NDEF · NDEF WRITE <text> · EMU [A|F] · P2P · CANCEL",
  "RADIO   BLE SCAN/STATUS/CANCEL · LORA INIT/RX/STATUS/STOP · GPS START/STATUS/STOP",
  "C5      WEXP STATUS · PING · INFO · VERSION · MEMORY · NETINFO · CHANNEL · UPTIME · CAPS",
  "SHELL   Any board verb passes straight through while USB is open — M 5 · I2C SCAN · LORA RX · BRIDGE · KEYS",
  "MARKET  QUOTE <symbol> · NEWS",
  "COMPANY SEARCH <query> · PROFILE <symbol> · METRICS <symbol>",
  "PUBLIC  FLOW TANKERS · MACRO DFII10 · MACRO DTWEXBGS",
].join("\n");

export const USB_HELP = [
  "Use Connect Cardputer USB to select the port. USB STATUS | USB VERIFY | USB CHECK | USB DISCONNECT | SIM | S3 <command>.",
  "When the port is open, VERSION, BUILD, HEALTH, CHRONOS, SYSTEM, MEMORY, UPTIME, POWER, NETINFO, CAPS,",
  "BUS INFO, DISPLAY STATUS, WEB STATUS, NFC INFO, NFC STATUS and PING go straight to the S3 and stream back.",
].join("\n");

// The firmware's own command dictionary (CLI6 Colony R04, Terminal.h).
export const DICT = [
  { name: "BUILD", alias: "", detail: "Candidate identity" },
  { name: "HEALTH", alias: "", detail: "Instrument state and reset" },
  { name: "CHRONOS", alias: "", detail: "Monotonic clock and last C5 frame" },
  { name: "NFC SCAN A", alias: "", detail: "ISO14443-A inventory" },
  { name: "NFC SCAN B", alias: "", detail: "ISO14443-B inventory" },
  { name: "NFC SCAN F", alias: "", detail: "FeliCa (NFC-F) polling" },
  { name: "NFC SCAN V", alias: "", detail: "ISO15693 (NFC-V) inventory" },
  { name: "NFC SCAN ALL", alias: "", detail: "Every family, last PICC stays active" },
  { name: "NFC SELECT", alias: "", detail: "Select one PICC from the last scan" },
  { name: "NFC READ", alias: "", detail: "Read one block on the active PICC" },
  { name: "NFC DUMP", alias: "", detail: "Walk the whole user area" },
  { name: "NFC WRITE", alias: "", detail: "One block write, armed" },
  { name: "NFC APDU", alias: "", detail: "ISO7816-4 command over ISO-DEP" },
  { name: "NFC NDEF WRITE", alias: "", detail: "Text record to an empty Type 2 tag, armed" },
  { name: "NFC EMU A", alias: "", detail: "NFC-A emulation, 20 s, armed" },
  { name: "NFC EMU F", alias: "", detail: "NFC-F emulation, 20 s, armed" },
  { name: "NFC P2P", alias: "", detail: "NFCIP-1 capability report" },
  { name: "BLE SCAN", alias: "", detail: "Passive 5 second scan" },
  { name: "BLE STATUS", alias: "", detail: "Volatile BLE summary" },
  { name: "BLE CANCEL", alias: "", detail: "Stop scan" },
  { name: "LORA INIT", alias: "", detail: "Initialize cap" },
  { name: "LORA RX", alias: "", detail: "20 s RX-only window" },
  { name: "LORA STATUS", alias: "", detail: "Radio status" },
  { name: "LORA STOP", alias: "", detail: "Stop RX" },
  { name: "GPS START", alias: "", detail: "15 s UART probe" },
  { name: "GPS STATUS", alias: "", detail: "NMEA health" },
  { name: "GPS STOP", alias: "", detail: "Stop probe" },
  { name: "CONNECT", alias: "C", detail: "USB link guidance" },
  { name: "STATUS", alias: "S", detail: "Local terminal status" },
  { name: "VERSION", alias: "V", detail: "Firmware identity" },
  { name: "UPTIME", alias: "UP", detail: "Seconds since boot" },
  { name: "MEMORY", alias: "MEM", detail: "Internal heap and stack" },
  { name: "PING", alias: "P", detail: "Local responsiveness" },
  { name: "SYSTEM", alias: "SYS", detail: "Chip and partition details" },
  { name: "INFO", alias: "I", detail: "Same as SYSTEM" },
  { name: "POWER", alias: "PWR", detail: "Battery ADC estimate" },
  { name: "NETINFO", alias: "NET", detail: "Network availability" },
  { name: "CAPS", alias: "CAP", detail: "Supported instruments" },
  { name: "NFC INFO", alias: "N", detail: "Reader information" },
  { name: "NFC SCAN", alias: "NS", detail: "Inventory A, B, F, V or ALL" },
  { name: "NFC STATUS", alias: "NR", detail: "Active PICC and guard state" },
  { name: "NFC NDEF", alias: "ND", detail: "Decode Type 2 / Type 5 NDEF" },
  { name: "NFC CANCEL", alias: "NC", detail: "Close reader session" },
  { name: "BUS INFO", alias: "BUS", detail: "Grove pin mapping" },
  { name: "DISPLAY STATUS", alias: "DS", detail: "Artwork and display timing" },
  { name: "HEX", alias: "", detail: "Decimal to hexadecimal" },
  { name: "DEC", alias: "", detail: "Hexadecimal to decimal" },
  { name: "HELP", alias: "H", detail: "Quick command guide" },
  { name: "DICT", alias: "D", detail: "Dictionary; optional search" },
  { name: "ALIASES", alias: "A", detail: "List command shortcuts" },
  { name: "CLEAR", alias: "CLS", detail: "Clear local screen and history" },
  { name: "WEB STATUS", alias: "WEB", detail: "HTTP availability" },
  { name: "C5 INFO", alias: "C5", detail: "Direct C5 connection state" },
  { name: "C5 RESULT", alias: "", detail: "Last framed diagnostic" },
  { name: "C5 CANCEL", alias: "", detail: "Cancel pending request" },
  { name: "C5 PING", alias: "", detail: "Start direct diagnostic" },
  { name: "C5 STATUS", alias: "", detail: "Start C5 status request" },
  { name: "C5 MEMORY", alias: "", detail: "Start C5 heap request" },
  { name: "C5 REMOTE INFO", alias: "", detail: "Remote chip info" },
  { name: "C5 VERSION", alias: "", detail: "Remote firmware" },
  { name: "C5 NETINFO", alias: "", detail: "Remote network" },
  { name: "C5 CHANNEL", alias: "", detail: "Remote channel" },
  { name: "C5 UPTIME", alias: "", detail: "Remote uptime" },
  { name: "C5 CAPS", alias: "", detail: "Remote capability list" },
  { name: "C5 TIME", alias: "", detail: "Remote time" },
  { name: "C5 BRIDGE STATUS", alias: "", detail: "Remote bridge status" },
  { name: "MARKET STATUS", alias: "MKT", detail: "Desktop market guidance" },
  { name: "TAPE", alias: "", detail: "Tape state, feed age and first headline" },
  { name: "FEED", alias: "", detail: "Read the device feed now" },
];

export const ALIASES = {
  "?": "HELP",
  LS: "HELP",
  ...Object.fromEntries(DICT.filter((entry) => entry.alias).map((entry) => [entry.alias, entry.name])),
};

export function expandAlias(text) {
  const upper = String(text || "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
  return ALIASES[upper] || upper;
}

// Commands the board accepts over USB. NFC writes and emulation are armed on the
// device panel first; the Lab can start them, it cannot widen the 30 s window.
export const S3_COMMANDS = [
  "BUILD",
  "HEALTH",
  "CHRONOS",
  "VERSION",
  "SYSTEM",
  "INFO",
  "MEMORY",
  "UPTIME",
  "POWER",
  "NETINFO",
  "CAPS",
  "STATUS",
  "PING",
  "CONNECT",
  "BUS INFO",
  "DISPLAY STATUS",
  "WEB STATUS",
  "NFC INFO",
  "NFC SCAN",
  "NFC SCAN A",
  "NFC SCAN B",
  "NFC SCAN F",
  "NFC SCAN V",
  "NFC SCAN ALL",
  "NFC STATUS",
  "NFC SELECT",
  "NFC READ",
  "NFC DUMP",
  "NFC WRITE",
  "NFC APDU",
  "NFC NDEF",
  "NFC NDEF WRITE",
  "NFC EMU",
  "NFC EMU A",
  "NFC EMU F",
  "NFC P2P",
  "NFC CANCEL",
  "BLE SCAN",
  "BLE STATUS",
  "BLE CANCEL",
  "LORA INIT",
  "LORA RX",
  "LORA STATUS",
  "LORA STOP",
  "GPS START",
  "GPS STATUS",
  "GPS STOP",
  "C5 INFO",
  "C5 RESULT",
  "C5 CANCEL",
  "C5 PING",
  "C5 STATUS",
  "C5 MEMORY",
  "C5 VERSION",
  "C5 NETINFO",
  "C5 CHANNEL",
  "C5 UPTIME",
  "C5 CAPS",
  "C5 TIME",
  "C5 BRIDGE STATUS",
  "C5 REMOTE INFO",
  "MARKET STATUS",
  "TAPE",
  "FEED",
  "HEX",
  "DEC",
];

export const S3_SWEEP = [
  "VERSION",
  "BUILD",
  "SYSTEM",
  "MEMORY",
  "UPTIME",
  "POWER",
  "NETINFO",
  "CAPS",
  "HEALTH",
  "CHRONOS",
  "NFC INFO",
  "DISPLAY STATUS",
  "WEB STATUS",
  "PING",
  "GPS STATUS",
];

// What each sweep step must answer before the next one is sent. A step with no
// pattern here still has to return a line; silence always stops the audit.
export const S3_SWEEP_EXPECT = {
  VERSION: /version|R0\d|unified/i,
  BUILD: /unified|R0\d|build/i,
  SYSTEM: /chip|esp32|flash/i,
  MEMORY: /heap|mem/i,
  UPTIME: /up|second|s\b/i,
  POWER: /power|batt|mv/i,
  NETINFO: /net|wifi|link/i,
  CAPS: /caps|command|support/i,
  HEALTH: /health|reset|state/i,
  CHRONOS: /clock|chrono|ms/i,
  "NFC INFO": /nfc/i,
  "DISPLAY STATUS": /display|tft|panel/i,
  "WEB STATUS": /web|http/i,
  PING: /PONG/i,
  "GPS STATUS": /gnss|gps/i,
};

// esp_reset_reason_t, as HEALTH reports it.
export const RESET_REASONS = {
  0: "UNKNOWN",
  1: "POWER-ON",
  2: "EXTERNAL",
  3: "SOFTWARE",
  4: "PANIC",
  5: "INT WDT",
  6: "TASK WDT",
  7: "WDT",
  8: "DEEP SLEEP",
  9: "BROWNOUT",
  10: "SDIO",
};

export function resetReasonName(code) {
  if (typeof code !== "number") return "—";
  return RESET_REASONS[code] || `CODE ${code}`;
}

export const NFC_HOLD_MS = 30000;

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