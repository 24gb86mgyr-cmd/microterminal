import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

// The shell relay: the desk queues a line, the board polls for it, the board
// answers, the desk reads the answer back. The board never has to be reachable
// from the internet — it only ever makes outbound polls through the C5 bridge.
const MAX_TEXT = 240;
const MAX_OUTPUT = 4000;
const MAX_IDS = 12;

export default async function (req) {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "POST only" }, { status: 405 });
    }

    const body = await req.json().catch(() => ({}));
    const op = String((body && body.op) || "").trim().toLowerCase();
    const key = String((body && body.key) || "").trim();
    const base44 = createClientFromRequest(req);

    // ---- device side, authenticated by the device key alone -----------------
    if (op === "poll" || op === "reply") {
      if (!key) return Response.json({ error: "key is required" }, { status: 400 });

      const page = await base44.asServiceRole.entities.Device.filter({ device_key: key }, { limit: 1 });
      const device = page.items && page.items[0];
      if (!device) return Response.json({ error: "Unknown device key" }, { status: 403 });

      if (op === "poll") {
        const queued = await base44.asServiceRole.entities.ShellCommand.filter(
          { device_id: device.id, state: "queued" },
          { sort: "created_date", limit: 1 }
        );
        const next = (queued.items || [])[0];
        if (!next) return Response.json({ ok: true, id: null, text: "" });
        await base44.asServiceRole.entities.ShellCommand.update(next.id, {
          state: "sent",
          sent_at: new Date().toISOString(),
        });
        return Response.json({ ok: true, id: next.id, text: next.text });
      }

      const id = String((body && body.id) || "").trim();
      if (!id) return Response.json({ error: "id is required" }, { status: 400 });
      const record = await base44.asServiceRole.entities.ShellCommand.get(id).catch((e) =>
        e.status === 404 ? null : Promise.reject(e)
      );
      if (!record || record.device_id !== device.id) {
        return Response.json({ error: "Not found" }, { status: 404 });
      }

      const output = String((body && body.output) || "").slice(0, MAX_OUTPUT);
      await base44.asServiceRole.entities.ShellCommand.update(id, {
        state: body && body.error ? "error" : "done",
        output,
        done_at: new Date().toISOString(),
      });
      return Response.json({ ok: true });
    }

    // ---- desk side, authenticated by the signed-in user ---------------------
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    if (op === "send") {
      const text = String((body && body.text) || "").trim().slice(0, MAX_TEXT);
      if (!text) return Response.json({ error: "text is required" }, { status: 400 });

      const devices = await base44.entities.Device.list({ sort: "-created_date", limit: 1 });
      const device = (devices.items || [])[0];
      if (!device) return Response.json({ error: "No device yet — open Device bridge first." }, { status: 400 });

      const record = await base44.entities.ShellCommand.create({ device_id: device.id, text, state: "queued" });
      return Response.json({ ok: true, id: record.id });
    }

    if (op === "fetch") {
      const ids = Array.isArray(body && body.ids)
        ? body.ids.slice(0, MAX_IDS).map((id) => String(id))
        : [];
      if (!ids.length) return Response.json({ ok: true, rows: [] });

      const page = await base44.entities.ShellCommand.filter({ id: { $in: ids } }, { limit: MAX_IDS });
      const rows = (page.items || []).map((row) => ({
        id: row.id,
        state: row.state,
        output: row.output || "",
      }));
      return Response.json({ ok: true, rows });
    }

    return Response.json({ error: "op must be send, fetch, poll or reply" }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}