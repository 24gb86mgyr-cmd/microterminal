import React, { useState } from "react";
import { Search } from "lucide-react";

export default function SymbolPicker({ symbol, symbols, busy, onSubmit }) {
  const [input, setInput] = useState(symbol);

  function submit(event) {
    event.preventDefault();
    const next = input.trim().toUpperCase();
    if (/^[A-Z0-9.^=-]{1,12}$/.test(next)) onSubmit(next);
  }

  return (
    <div className="mb-5">
      <form onSubmit={submit} className="flex items-center gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ticker, e.g. AAPL"
          aria-label="Ticker for fundamentals"
          className="num h-9 w-40 border border-border bg-card px-2.5 text-[12px] uppercase text-foreground placeholder:font-body placeholder:normal-case placeholder:italic placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="flex h-9 items-center gap-1.5 border border-border px-3 text-[12px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
        >
          <Search className="h-3.5 w-3.5" /> Look up
        </button>
      </form>

      {symbols.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="font-body text-[11.5px] italic text-muted-foreground">From your list:</span>
          {symbols.map((ticker) => (
            <button
              key={ticker}
              type="button"
              onClick={() => {
                setInput(ticker);
                onSubmit(ticker);
              }}
              className={`num border px-2 py-1 text-[11px] transition-colors ${
                ticker === symbol
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-primary/50 hover:text-primary"
              }`}
            >
              {ticker}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}