// GNSS solution decoding for the Lab. The firmware posts kind=gnss with the last
// NMEA-derived fix: lat/lon in degrees, altitude in metres, HDOP, satellite count
// and the receiver's own UTC stamp.

export function hasFix(data) {
  return !!data && typeof data.lat === "number" && typeof data.lon === "number";
}

export function fixState(data) {
  if (!data) return "NO READING";
  if (!hasFix(data)) return "NO FIX";
  return `${String(data.fix || data.state || "3D").toUpperCase()} FIX`;
}

export function position(data) {
  if (!hasFix(data)) return "—";
  return `${data.lat.toFixed(6)}, ${data.lon.toFixed(6)}`;
}

export function hdopQuality(data) {
  if (!data || typeof data.hdop !== "number") return null;
  if (data.hdop < 1) return "EXCELLENT";
  if (data.hdop < 2) return "GOOD";
  if (data.hdop < 5) return "FAIR";
  return "POOR";
}

// 0–4 lit segments, from dilution of precision (lower is better).
export function signalLevel(data) {
  if (!data || typeof data.hdop !== "number") return 0;
  if (data.hdop < 1) return 4;
  if (data.hdop < 2) return 3;
  if (data.hdop < 5) return 2;
  return 1;
}

export function ageSeconds(at, now) {
  if (!at) return null;
  const ms = new Date(at).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round((now - ms) / 1000));
}

export function fmtAge(seconds) {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${Math.round(seconds / 3600)}h`;
}

export function mapUrl(data) {
  if (!hasFix(data)) return null;
  return `https://www.openstreetmap.org/?mlat=${data.lat}&mlon=${data.lon}#map=14/${data.lat}/${data.lon}`;
}

// The track log lives in this browser, one row per reading the firmware posts —
// the same pattern as the LoRa packet log.
export const GNSS_LOG_KEY = "nh-lab-gnss-log";
export const GNSS_LOG_LIMIT = 10;

function trackRow(data, at) {
  return {
    at,
    lat: data.lat,
    lon: data.lon,
    alt_m: typeof data.alt_m === "number" ? data.alt_m : null,
    sats: typeof data.sats === "number" ? data.sats : null,
    hdop: typeof data.hdop === "number" ? data.hdop : null,
    fix: String(data.fix || data.state || "3D").toUpperCase(),
  };
}

export function readGnssLog() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GNSS_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row) => row && typeof row.at === "string" && typeof row.lat === "number").slice(0, GNSS_LOG_LIMIT);
  } catch {
    return [];
  }
}

export function appendGnssLog(row) {
  const next = [row, ...readGnssLog().filter((prev) => prev.at !== row.at)].slice(0, GNSS_LOG_LIMIT);
  try {
    window.localStorage.setItem(GNSS_LOG_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked — the panel still shows the live solution */
  }
  return next;
}

// Prefer the readings this browser recorded; the live one always sits on top.
export function trackOf(reading, history) {
  const data = (reading && reading.data) || {};
  const rows = (history || []).slice(0, GNSS_LOG_LIMIT);
  if (!reading || !reading.at || !hasFix(data)) return rows;
  const head = trackRow(data, reading.at);
  const rest = rows.filter((row) => row.at !== head.at);
  return [head, ...rest].slice(0, GNSS_LOG_LIMIT);
}

export function logFromReading(reading) {
  const data = (reading && reading.data) || {};
  if (!reading || !reading.at || !hasFix(data)) return null;
  return trackRow(data, reading.at);
}