import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { fetchQuotes, normalizeSymbols } from "../../shared/yahoo.ts";

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const symbols = normalizeSymbols(body && body.symbols);
    if (!symbols.length) return Response.json({ error: "symbols is required" }, { status: 400 });

    const { quotes, failures } = await fetchQuotes(symbols);
    return Response.json({
      quotes,
      failed: failures,
      updated_at: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}