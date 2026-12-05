// LoRa packet decoding for the Lab. The firmware posts kind=lora with either a
// single packet summary or a `packets` array of up to 12 summaries.

export function hexToAscii(hex) {
  if (typeof hex !== "string") return "";
  const digits = hex.replace(/[^0-9a-fA-F]/g, "");
  if (digits.length < 2) return "";
  let out = "";
  for (let i = 0; i + 1 < digits.length; i += 2) {
    const code = parseInt(digits.slice(i, i + 2), 16);
    out += code >= 32 && code <= 126 ? String.fromCharCode(code) : "·";
  }
  return out;
}

export function radioLine(data) {
  if (!data) return "—";
  return (
    [
      typeof data.freq_mhz === "number" ? `${data.freq_mhz} MHz` : null,
      data.sf ? `SF${data.sf}` : null,
      data.bw_khz ? `BW${data.bw_khz}` : null,
      data.cr ? `CR4/${data.cr}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || "—"
  );
}

export function loraState(data) {
  if (!data) return "NO READING";
  const state = String(data.state || "").toLowerCase();
  if (state === "rx" || state === "receiving") return "RX WINDOW";
  if (state === "idle" || state === "standby") return "IDLE";
  return String(data.state || "reading").toUpperCase();
}

// Prefer the packet array the firmware posts; fall back to the browser's own
// record of successive readings.
export function packetsOf(reading, history) {
  const data = (reading && reading.data) || {};
  if (Array.isArray(data.packets) && data.packets.length) {
    return data.packets.map((packet, i) => ({
      ...packet,
      key: `${reading.at}-${i}`,
      at: packet.at || reading.at,
    }));
  }
  return (history || []).map((row) => ({ ...row, key: row.at }));
}

export function ageSeconds(at, now) {
  if (!at) return null;
  const ms = new Date(at).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round((now - ms) / 1000));
}

// The packet log is kept in this browser, the same way the bridge history is:
// one entry per reading the firmware posts.
export const LORA_LOG_KEY = "nh-lab-lora-log";
export const LORA_LOG_LIMIT = 12;

export function readLoraLog() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LORA_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((packet) => packet && typeof packet.at === "string").slice(0, LORA_LOG_LIMIT);
  } catch {
    return [];
  }
}

export function appendLoraLog(packet) {
  const next = [packet, ...readLoraLog().filter((row) => row.at !== packet.at)].slice(0, LORA_LOG_LIMIT);
  try {
    window.localStorage.setItem(LORA_LOG_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked — the panel still shows the live packets */
  }
  return next;
}

export function fmtAge(seconds) {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${Math.round(seconds / 3600)}h`;
}