import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { SA_CATALOG, SA_MODES, SA_SHELL } from "@/lib/saConsole";

export default function CommandCatalog({ onRun, activeMode }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(activeMode || 1);

  const mode = useMemo(() => SA_MODES.find((item) => item.n === picked) || SA_MODES[0], [picked]);

  const matches = useMemo(() => {
    const term = query.trim().toUpperCase();
    if (!term) return null;
    const rows = [];
    SA_CATALOG.forEach((entry) => {
      entry.items.forEach((item) => {
        if (item.cmd.includes(term) || item.detail.toUpperCase().includes(term)) {
          rows.push({ ...item, group: `${entry.n} ${entry.title}` });
        }
      });
    });
    SA_SHELL.forEach(([cmd, detail]) => {
      if (cmd.includes(term) || detail.toUpperCase().includes(term)) rows.push({ cmd, detail, send: cmd, group: "shell" });
    });
    return rows.slice(0, 40);
  }, [query]);

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <h2 className="label-xs mr-auto">Command contract · 25 modes</h2>
        <span className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground">{SA_MODES.length} MODES</span>
      </div>

      <div className="border-b border-border px-3 py-2">
        <label className="flex items-center gap-1.5 border border-border bg-secondary px-2 py-1.5">
          <Search className="h-3 w-3 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Find a verb — i2c, scan, lora"
            aria-label="Search commands"
            className="num w-full bg-transparent text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
          />
        </label>
      </div>

      {matches ? (
        <div className="max-h-[420px] overflow-auto divide-y divide-border/60">
          {matches.length === 0 && <p className="px-3 py-3 text-[11px] text-muted-foreground">No verb matches.</p>}
          {matches.map((item) => (
            <button
              key={`${item.group}-${item.cmd}`}
              type="button"
              onClick={() => onRun(item.send)}
              className="flex w-full items-start justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-secondary"
            >
              <span className="min-w-0">
                <span className="num block text-[11px] text-foreground">{item.cmd}</span>
                <span className="block text-[10px] leading-snug text-muted-foreground">{item.detail}</span>
              </span>
              <span className="num shrink-0 text-[9px] uppercase tracking-[0.1em] text-muted-foreground">{item.group}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <div className="grid grid-cols-2 gap-px bg-border">
            {SA_MODES.map((item) => (
              <button
                key={item.n}
                type="button"
                onClick={() => setPicked(item.n)}
                className={`flex items-center gap-1.5 bg-card px-2 py-1.5 text-left transition-colors hover:bg-secondary ${
                  item.n === picked ? "bg-secondary" : ""
                }`}
              >
                <span className="num w-4 shrink-0 text-[9px] text-muted-foreground">{item.n}</span>
                <span className={`num truncate text-[10.5px] ${item.n === picked ? "text-primary" : "text-foreground"}`}>
                  {item.name}
                </span>
              </button>
            ))}
          </div>

          <div className="border-t border-border px-3 py-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="title-hand">
                {mode.n} · {mode.name}
              </span>
              <span className="num text-[9px] uppercase tracking-[0.1em] text-muted-foreground">{mode.bus}</span>
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">{mode.hint}</p>
            <div className="mt-2 space-y-1">
              {mode.verbs.map(([cmd, detail]) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => onRun(cmd)}
                  className="keycap flex w-full items-start justify-between gap-2 px-2 py-1 text-left"
                >
                  <span className="num text-[10.5px] text-foreground">{cmd}</span>
                  <span className="hidden shrink-0 text-[9px] text-muted-foreground sm:block">run</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onRun(`m ${mode.n}`)}
              className="keycap-primary mt-2 w-full px-2 py-1 font-mono text-[9px] tracking-[0.12em]"
            >
              SELECT MODE {mode.n}
            </button>
          </div>

          <div className="border-t border-border px-3 py-2.5">
            <div className="label-xs">Shell</div>
            <div className="mt-1.5 space-y-1">
              {SA_SHELL.map(([cmd, detail]) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => onRun(cmd)}
                  className="flex w-full items-baseline justify-between gap-2 px-0 py-0.5 text-left transition-colors hover:text-primary"
                >
                  <span className="num text-[10.5px] text-foreground">{cmd}</span>
                  <span className="truncate text-[9.5px] text-muted-foreground">{detail}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}