import React, { useCallback, useEffect, useState } from "react";
import { Nfc } from "lucide-react";
import { fmtTime } from "@/lib/format";
import useNfcBench from "@/hooks/useNfcBench";
import NfcControls from "@/components/lab/nfc/NfcControls";
import NfcBenchLog from "@/components/lab/nfc/NfcBenchLog";

// An arm lasts one operation: the guard closes itself on the board, so the hint
// here follows the same clock instead of trusting a stored field.
const ARM_MS = 30000;

export default function NfcBenchPanel({ device, serial }) {
  const { reading, log, run, busy, link } = useNfcBench({ device, serial });
  const [now, setNow] = useState(Date.now());
  const [armUntil, setArmUntil] = useState(0);

  // One clock drives both the arm countdown and the age of the stored reading,
  // so a bench left alone shows STALE instead of a value that looks live.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const armed = armUntil > now;
  const armLeft = armed ? Math.ceil((armUntil - now) / 1000) : 0;

  const send = useCallback(
    async (verb) => {
      const answer = await run(verb);
      const upper = verb.toUpperCase();
      if (upper === "NFC ARM" && /armed/i.test(answer)) {
        setArmUntil(Date.now() + ARM_MS);
      } else if (upper.startsWith("NFC WRITE") || upper.startsWith("NFC NDEF WRITE") || upper.startsWith("NFC EMU")) {
        setArmUntil(0);
      }
      return answer;
    },
    [run]
  );

  const data = (reading && reading.data) || {};
  const uid = data.uid || "";
  const age = reading && reading.at ? Math.max(0, Math.round((now - new Date(reading.at).getTime()) / 1000)) : null;

  const stats = [
    { label: "Protocol", value: data.protocol || "—", tone: data.protocol ? "text-primary" : "text-foreground" },
    { label: "Type", value: data.type || "—" },
    { label: "Blocks", value: typeof data.blocks === "number" ? String(data.blocks) : "—" },
    { label: "APDU SW", value: data.apdu_sw || "—" },
  ];

  return (
    <section className="panel min-w-0 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Nfc className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="title-hand">NFC bench · ST25R3916</span>
          <span className="label-xs hidden truncate sm:inline">read · write · emulate</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="num font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
            {age === null ? "no read" : age < 90 ? `live · ${age}s` : `stale · ${Math.round(age / 60)}m`}
          </span>
          <span className="num font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground">{link}</span>
          <span
            className={`flex items-center gap-1.5 rounded-sm border bg-card px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] ${
              reading ? "border-up/40 text-up" : "border-border text-muted-foreground"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${reading ? "bg-up" : "bg-muted-foreground/60"}`} />
            {reading ? "PICC ON FILE" : "NO READ"}
          </span>
        </div>
      </div>

      <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-[1.1fr_1fr]">
        <div className="screen min-w-0 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">Active PICC</span>
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">
              {data.operation || "idle"}
            </span>
          </div>
          <div className="num mt-1 break-all text-[15px] leading-tight text-screen-foreground">{uid || "—"}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-screen-muted/25 pt-1.5 num text-[9.5px] text-screen-muted">
            <span>{data.type || "—"}</span>
            <span>ATQA/SAK {data.atqa_sak || "—"}</span>
            <span>{typeof data.blocks === "number" ? `${data.blocks} blocks` : "blocks —"}</span>
          </div>
          <div className="mt-1.5 border-t border-screen-muted/25 pt-1.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">NDEF</span>
            <p className="num mt-0.5 break-words text-[11px] leading-relaxed text-screen-foreground">
              {data.ndef || "—"}
            </p>
          </div>
        </div>

        <div className="grid min-w-0 grid-cols-2 gap-1.5">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-sm border border-border bg-secondary px-2 py-1.5">
              <div className="label-xs">{stat.label}</div>
              <div className={`num mt-0.5 text-[12px] ${stat.tone || "text-foreground"}`}>{stat.value}</div>
            </div>
          ))}
        </div>
      </div>

      <NfcControls run={send} busy={busy} armed={armed} armLeft={armLeft} />

      <NfcBenchLog log={log} />

      <p className="mt-1.5 border-t border-border pt-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-muted-foreground">
        Grove Port A shares the C5 pins · reader claimed on the first verb · one write or emulation per arm
        {reading && reading.at ? ` · read ${fmtTime(reading.at)}` : ""}
      </p>
    </section>
  );
}