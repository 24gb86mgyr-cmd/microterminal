// The BLE contract between the Cardputer, a second M5Stack and this desk: one
// service, three characteristics, one JSON object per notification. The frames
// carry the same tape rows the screen draws, so no Wi-Fi and no C5 bridge sit in
// the path between two boards.

export const BLE_NAME = "NH-TAPE";
export const BLE_SERVICE = "6e1f0001-6e1f-4a02-9a3e-1d3c2f4b5a01";
export const BLE_FRAME = "6e1f0002-6e1f-4a02-9a3e-1d3c2f4b5a01";
export const BLE_CMD = "6e1f0003-6e1f-4a02-9a3e-1d3c2f4b5a01";
export const BLE_INFO = "6e1f0004-6e1f-4a02-9a3e-1d3c2f4b5a01";

const clean = (value, max = 90) => String(value ?? "").replace(/["\\\r\n]/g, " ").slice(0, max);
const round = (value) => (Number.isFinite(Number(value)) ? Number(Number(value).toFixed(2)) : 0);

// One tape row, exactly the shape the firmware parses on write.
export function encodeRow(row) {
  return JSON.stringify({ s: clean(row?.s, 12).toUpperCase(), p: round(row?.p), c: round(row?.c) });
}

export function encodeHeadline(item) {
  return JSON.stringify({ h: clean(item?.h || "", 90), src: clean(item?.s || "", 24) });
}

// A notification is either a row, the chyron, or a plain verb reply.
export function decodeFrame(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  if (!raw.startsWith("{")) return { kind: "reply", text: raw };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { kind: "reply", text: raw };
  }
  if (data && typeof data.s === "string") {
    return { kind: "row", symbol: data.s, price: round(data.p), pct: round(data.c) };
  }
  if (data && typeof data.h === "string") {
    return { kind: "headline", text: String(data.h), src: String(data.src || "") };
  }
  return { kind: "reply", text: raw };
}