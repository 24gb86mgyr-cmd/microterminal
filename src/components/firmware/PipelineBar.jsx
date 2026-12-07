import React, { useRef } from "react";
import { FileUp, Zap } from "lucide-react";
import { fmtBytes } from "@/lib/firmwareReleases";

const STEPS = [
  { key: "build", label: "Generate package", hint: "sketch · flash.sh · pio" },
  { key: "publish", label: "Publish the .bin", hint: "tagged and stored" },
  { key: "flash", label: "Flash the board", hint: "over USB serial" },
];

const TONE = {
  idle: "border-border text-muted-foreground",
  run: "border-primary/60 bg-primary/10 text-primary animate-pulse",
  done: "border-up/50 bg-up/10 text-up",
  skip: "border-border text-muted-foreground",
  error: "border-down/50 bg-down/10 text-down",
};

const WORD = { idle: "WAITING", run: "RUNNING", done: "DONE", skip: "REUSED", error: "STOPPED" };

export default function PipelineBar({ pipeline }) {
  const inputRef = useRef(null);
  const { file, chooseFile, stages, error, running, published, run } = pipeline;

  return (
    <section className="mb-6 rounded-md border border-primary/30 bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <Zap className="h-4 w-4 text-primary" />
          <h2 className="label-xs">Automatic run</h2>
        </div>
        <span className="num text-[10px] text-muted-foreground">
          {published ? `${published.tag} published` : "build → publish → flash"}
        </span>
      </header>

      <div className="grid min-w-0 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,280px)]">
        <ol className="grid min-w-0 gap-2 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.key} className={`min-w-0 rounded-sm border px-3 py-2.5 ${TONE[stages[step.key]] || TONE.idle}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="num text-[10px]">{i + 1}</span>
                <span className="font-mono text-[8.5px] uppercase tracking-[0.12em]">
                  {WORD[stages[step.key]] || WORD.idle}
                </span>
              </div>
              <div className="mt-1 text-[11.5px] font-medium">{step.label}</div>
              <div className="text-[9.5px] leading-snug opacity-80">{step.hint}</div>
            </li>
          ))}
        </ol>

        <div className="min-w-0">
          <input
            ref={inputRef}
            type="file"
            accept=".bin,application/octet-stream"
            className="hidden"
            onChange={(event) => chooseFile(event.target.files?.[0] || null)}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={running}
            className="keycap flex w-full items-center justify-center gap-1.5 rounded-sm px-2.5 py-2 text-[9.5px] tracking-[0.12em] text-muted-foreground disabled:opacity-50"
          >
            <FileUp className="h-3.5 w-3.5" /> {file ? "REPLACE .BIN" : "STAGE .BIN"}
          </button>
          <p className="num mt-1 truncate text-[10px] text-muted-foreground">
            {file ? `${file.name} · ${fmtBytes(file.size)}` : "optional — the selected release is used"}
          </p>

          <button
            type="button"
            onClick={run}
            disabled={running}
            className="keycap-primary mt-3 w-full rounded-sm px-3 py-2.5 text-[11px] font-semibold tracking-[0.16em] disabled:opacity-60"
          >
            {running ? "RUNNING…" : "RUN ALL THREE"}
          </button>

          <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
            Plug the board in first. If the preview blocks USB serial, open the page in its own tab.
          </p>

          {error && (
            <p className="mt-2 border-l-2 border-down/50 bg-down/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-down">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}