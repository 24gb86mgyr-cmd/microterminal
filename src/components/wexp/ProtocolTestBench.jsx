import React, { useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { PROTOCOLS, judge } from "@/lib/protocolTests";
import { fmtTime } from "@/lib/format";

const TONES = {
  pass: "border-up/45 text-up",
  fail: "border-down/45 text-down",
  running: "border-primary/45 text-primary",
  idle: "border-border text-muted-foreground",
};

const initialRows = () =>
  PROTOCOLS.map((protocol) => ({ ...protocol, state: "idle", ms: null, reply: "", at: null }));

export default function ProtocolTestBench({ shell }) {
  const [rows, setRows] = useState(initialRows);
  const [sweeping, setSweeping] = useState(false);

  const transport = shell.serial.connected
    ? "USB · direct"
    : shell.bridge.online
      ? "C5 relay · queued"
      : "no link";
  const passed = rows.filter((row) => row.state === "pass").length;
  const failed = rows.filter((row) => row.state === "fail").length;
  const busy = sweeping || rows.some((row) => row.state === "running");

  async function testOne(protocol) {
    setRows((prev) =>
      prev.map((row) => (row.id === protocol.id ? { ...row, state: "running", reply: "" } : row))
    );
    const started = Date.now();
    let reply = "";
    try {
      reply = await shell.runAndWait(protocol.verb);
    } catch (error) {
      reply = error?.response?.data?.error || error?.message || "";
    }
    const verdict = judge(protocol, reply);
    setRows((prev) =>
      prev.map((row) =>
        row.id === protocol.id
          ? { ...row, state: verdict.state, reply: verdict.line, ms: Date.now() - started, at: Date.now() }
          : row
      )
    );
    return verdict.state;
  }

  async function sweep() {
    setSweeping(true);
    for (const protocol of PROTOCOLS) await testOne(protocol);
    setSweeping(false);
  }

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <div>
          <h2 className="label-xs">Protocol acceptance</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            One verb per protocol, judged on the line the firmware prints back.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="border border-border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] text-muted-foreground">
            {transport}
          </span>
          <button
            onClick={sweep}
            disabled={busy}
            className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
          >
            {sweeping ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
            {sweeping ? "SWEEPING" : "RUN SWEEP"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-px bg-border">
        {[
          ["PROTOCOLS", String(rows.length)],
          ["PASS", String(passed)],
          ["FAIL", String(failed)],
        ].map(([label, value]) => (
          <div key={label} className="bg-card px-3 py-2.5">
            <div className="font-mono text-[9px] tracking-[0.14em] text-muted-foreground">{label}</div>
            <div className={`num mt-1 text-[16px] ${label === "FAIL" && failed ? "text-down" : "text-foreground"}`}>
              {value}
            </div>
          </div>
        ))}
      </div>

      <div className="divide-y divide-border/70 border-t border-border">
        {rows.map((row) => (
          <div key={row.id} className="flex items-start gap-3 px-3.5 py-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[11.5px] font-medium text-foreground">{row.name}</span>
                <span className="font-mono text-[9px] tracking-[0.1em] text-muted-foreground">{row.bus}</span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                {row.reply || row.verb}
              </div>
            </div>

            <span className={`num shrink-0 pt-0.5 text-[10px] text-muted-foreground`}>
              {row.ms === null ? "—" : `${row.ms} ms`}
            </span>
            {row.at && <span className="num shrink-0 pt-0.5 text-[10px] text-muted-foreground">{fmtTime(row.at)}</span>}

            <span
              className={`shrink-0 border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] ${TONES[row.state]}`}
            >
              {row.state === "idle" ? "IDLE" : row.state === "running" ? "…" : row.state.toUpperCase()}
            </span>

            <button
              onClick={() => testOne(row)}
              disabled={busy}
              title={`Send ${row.verb}`}
              className="shrink-0 border border-border p-1 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
            >
              <Play className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>

      <p className="border-t border-border px-3.5 py-2 text-[10.5px] leading-relaxed text-muted-foreground">
        Status verbs answer from the board itself, so a failure is a real peripheral report, not a desk timeout. A
        firmware older than unified R02.2 has no status verbs and fails every row.
      </p>
    </section>
  );
}