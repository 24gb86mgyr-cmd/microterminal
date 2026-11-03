import React, { useState } from "react";

export default function AlertForm({ onSubmit, busy = false }) {
  const [symbol, setSymbol] = useState("");
  const [condition, setCondition] = useState("above");
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const cleanSymbol = symbol.trim().toUpperCase();
    const price = Number(target);

    if (!/^[A-Z0-9.^=-]{1,12}$/.test(cleanSymbol)) {
      setError("Enter a valid ticker, e.g. AAPL or ^GSPC.");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setError("Enter a target price above zero.");
      return;
    }

    setError("");
    await onSubmit({ symbol: cleanSymbol, condition, target_price: price, note: note.trim() });
    setSymbol("");
    setTarget("");
    setNote("");
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-md border border-border bg-card p-4">
      <h2 className="label-xs">New alert</h2>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] text-muted-foreground">Ticker</span>
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="AAPL"
            aria-label="Alert ticker"
            className="num mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[13px] uppercase text-foreground placeholder:text-muted-foreground/50 focus:border-primary/60 focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="text-[11px] text-muted-foreground">Target price</span>
          <input
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            inputMode="decimal"
            placeholder="240.00"
            aria-label="Target price"
            className="num mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground/50 focus:border-primary/60 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-[11px] text-muted-foreground">Direction</span>
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            aria-label="Alert direction"
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[12px] text-foreground focus:border-primary/60 focus:outline-none"
          >
            <option value="above">Crosses above</option>
            <option value="below">Falls below</option>
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] text-muted-foreground">Note (optional)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Trim position"
            aria-label="Alert note"
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[12px] text-foreground placeholder:text-muted-foreground/50 focus:border-primary/60 focus:outline-none"
          />
        </label>
      </div>

      {error && <p className="mt-3 text-[11px] text-down">{error}</p>}

      <button
        type="submit"
        disabled={busy}
        className="mt-4 w-full rounded-sm bg-primary px-3 py-2 text-[11px] font-medium tracking-[0.12em] text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "ARMING…" : "ARM ALERT"}
      </button>
    </form>
  );
}