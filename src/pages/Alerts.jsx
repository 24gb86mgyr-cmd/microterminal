import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import AlertForm from "@/components/alerts/AlertForm";
import { fmtPrice, fmtTime } from "@/lib/format";
import { Power, Trash2 } from "lucide-react";

export default function Alerts() {
  const [alerts, setAlerts] = useState([]);
  const [prices, setPrices] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const page = await base44.entities.Alert.list({ sort: "-created_date", limit: 100 });
        const items = page.items || [];
        if (!alive) return;
        setAlerts(items);
        const symbols = [...new Set(items.map((a) => a.symbol))];
        if (symbols.length) {
          const res = await base44.functions.invoke("marketQuotes", { symbols });
          const map = {};
          (res.data?.quotes || []).forEach((q) => {
            map[q.symbol] = q;
          });
          if (alive) setPrices(map);
        }
      } catch (err) {
        if (alive) setError("Could not load your alerts.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function createAlert(payload) {
    setBusy(true);
    try {
      const created = await base44.entities.Alert.create({ ...payload, active: true });
      setAlerts((prev) => [created, ...prev]);
      setError("");
      const res = await base44.functions.invoke("marketQuotes", { symbols: [payload.symbol] });
      const quote = (res.data?.quotes || [])[0];
      if (quote) setPrices((prev) => ({ ...prev, [quote.symbol]: quote }));
    } catch (err) {
      setError("Could not create that alert.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(alert) {
    const patch = alert.active
      ? { active: false }
      : { active: true, triggered_at: null, triggered_price: null };
    setAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, ...patch } : a)));
    try {
      await base44.entities.Alert.update(alert.id, patch);
    } catch (err) {
      setAlerts((prev) => prev.map((a) => (a.id === alert.id ? alert : a)));
      setError("Could not update that alert.");
    }
  }

  async function remove(alert) {
    setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
    try {
      await base44.entities.Alert.delete(alert.id);
    } catch (err) {
      setAlerts((prev) => [alert, ...prev]);
      setError("Could not delete that alert.");
    }
  }

  const armed = alerts.filter((a) => a.active).length;
  const triggered = alerts.filter((a) => a.triggered_at).length;

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-7 sm:px-8">
      <div className="mb-5">
        <h1 className="font-heading text-[22px] font-medium tracking-tight">Price alerts</h1>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          Levels are checked against the live feed every 15 seconds while the board is open.
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-sm border border-down/30 bg-down/10 px-3.5 py-2 text-[12px] text-down">{error}</div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="label-xs">Your alerts</h2>
            <span className="num text-[10px] text-muted-foreground">
              {armed} armed · {triggered} triggered
            </span>
          </div>

          <div className="overflow-hidden rounded-md border border-border">
            {loading && (
              <div className="space-y-2 bg-card p-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-10 animate-pulse rounded-sm bg-secondary" />
                ))}
              </div>
            )}

            {!loading && alerts.length === 0 && (
              <div className="bg-card px-4 py-10 text-center">
                <p className="text-[13px] text-muted-foreground">No alerts yet. Arm one on the right.</p>
              </div>
            )}

            {!loading &&
              alerts.map((a) => {
                const quote = prices[a.symbol];
                const distance =
                  quote && a.target_price
                    ? ((a.target_price - quote.price) / quote.price) * 100
                    : null;
                return (
                  <div
                    key={a.id}
                    className="group flex flex-wrap items-center gap-3 border-b border-border/60 bg-card px-4 py-3 last:border-b-0"
                  >
                    <div className="min-w-[110px]">
                      <div className="num text-[13px] text-foreground">{a.symbol}</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {a.condition} {fmtPrice(a.target_price)}
                      </div>
                    </div>

                    <div className="min-w-[90px]">
                      <div className="label-xs">Last</div>
                      <div className="num text-[12px] text-foreground">{fmtPrice(quote?.price)}</div>
                    </div>

                    <div className="min-w-[90px]">
                      <div className="label-xs">Distance</div>
                      <div className="num text-[12px] text-muted-foreground">
                        {distance === null ? "—" : `${distance > 0 ? "+" : ""}${distance.toFixed(2)}%`}
                      </div>
                    </div>

                    <div className="ml-auto flex items-center gap-2">
                      {a.triggered_at ? (
                        <span className="rounded-sm bg-primary/15 px-1.5 py-0.5 text-[9px] tracking-[0.12em] text-primary">
                          {fmtTime(a.triggered_at)}
                        </span>
                      ) : (
                        <span
                          className={`rounded-sm px-1.5 py-0.5 text-[9px] tracking-[0.12em] ${
                            a.active ? "bg-up/15 text-up" : "bg-secondary text-muted-foreground"
                          }`}
                        >
                          {a.active ? "ARMED" : "OFF"}
                        </span>
                      )}
                      <button
                        onClick={() => toggle(a)}
                        aria-label={a.active ? `Disarm ${a.symbol} alert` : `Arm ${a.symbol} alert`}
                        className="rounded-sm border border-border p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => remove(a)}
                        aria-label={`Delete ${a.symbol} alert`}
                        className="rounded-sm border border-border p-1.5 text-muted-foreground transition-colors hover:border-down/40 hover:text-down"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {a.note && <p className="w-full text-[11px] text-muted-foreground">{a.note}</p>}
                  </div>
                );
              })}
          </div>
        </section>

        <AlertForm onSubmit={createAlert} busy={busy} />
      </div>
    </main>
  );
}