// BLE pairing table for the Lab. The bridge posts kind=ble with a `pairings`
// array; a plain scan summary (`devices`) is accepted as a fallback.

export function pairingsOf(reading) {
  const data = (reading && reading.data) || {};
  const list = Array.isArray(data.pairings) ? data.pairings : Array.isArray(data.devices) ? data.devices : [];

  return list.slice(0, 12).map((item, index) => {
    const addr = item.addr || item.address || "";
    const level = typeof item.battery === "number" ? Math.max(0, Math.min(100, Math.round(item.battery))) : null;
    const connected = item.connected === true || item.status === "connected";
    const paired = connected || item.paired === true || item.status === "paired";
    return {
      key: addr || `${item.name || "device"}-${index}`,
      name: item.name || addr || "unnamed device",
      addr: addr || "—",
      rssi: typeof item.rssi === "number" ? item.rssi : null,
      battery: level,
      status: connected ? "connected" : paired ? "paired" : "advertised",
      lastSeen: item.last_seen || null,
    };
  });
}

export function signalLabel(rssi) {
  if (rssi === null) return "—";
  if (rssi >= -55) return "strong";
  if (rssi >= -75) return "fair";
  return "weak";
}

export function batteryTone(level) {
  if (level === null) return "muted";
  if (level <= 20) return "down";
  if (level <= 50) return "warn";
  return "up";
}

export function ageLabel(iso) {
  if (!iso) return "—";
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "—";
  const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${Math.round(seconds / 3600)}h`;
}