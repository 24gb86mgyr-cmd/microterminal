import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

const KINDS = ["network", "power", "nfc", "chronos", "wexp", "health"];
const MAX_KEYS = 24;
const MAX_STRING = 240;
const MAX_LIST = 12;

// Keep only flat, small values: the whole reading rides on one Device record.
function clean(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean" || value === null) return value;
  if (typeof value === "string") return value.slice(0, MAX_STRING);
  if (Array.isArray(value)) {
    return value.slice(0, MAX_LIST).map((item) => {
      if (typeof item === "number") return Number.isFinite(item) ? item : null;
      if (typeof item === "boolean") return item;
      return typeof item === "string" ? item.slice(0, MAX_STRING) : null;
    });
  }
  return undefined;
}

// Write-only ingest for the hardware: one device key in, one instrument reading stored.
export default async function (req) {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "POST only" }, { status: 405 });
    }

    const body = await req.json().catch(() => ({}));
    const key = String((body && body.key) || "").trim();
    const kind = String((body && body.kind) || "").trim().toLowerCase();
    const payload = body && body.payload;

    if (!key) return Response.json({ error: "key is required" }, { status: 400 });
    if (!KINDS.includes(kind)) {
      return Response.json({ error: `kind must be one of ${KINDS.join(", ")}` }, { status: 400 });
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return Response.json({ error: "payload must be an object" }, { status: 400 });
    }

    const base44 = createClientFromRequest(req);
    const page = await base44.asServiceRole.entities.Device.filter({ device_key: key }, { limit: 1 });
    const device = page.items && page.items[0];
    if (!device) return Response.json({ error: "Unknown device key" }, { status: 403 });

    const data = {};
    let count = 0;
    for (const [rawKey, rawValue] of Object.entries(payload)) {
      if (count >= MAX_KEYS) break;
      const value = clean(rawValue);
      if (value === undefined) continue;
      data[String(rawKey).slice(0, 40)] = value;
      count += 1;
    }
    if (!count) return Response.json({ error: "payload is empty" }, { status: 400 });

    const at = new Date().toISOString();
    const telemetry = { ...(device.telemetry || {}), [kind]: { at, data } };
    await base44.asServiceRole.entities.Device.update(device.id, { telemetry, last_seen: at });

    return Response.json({ ok: true, kind, at, fields: Object.keys(data) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}