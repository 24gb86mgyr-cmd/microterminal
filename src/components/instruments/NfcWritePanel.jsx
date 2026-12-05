import React from "react";
import { Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { NFC_HOLD_MS } from "@/lib/lab";

const STEPS = [
  {
    n: "1",
    title: "Arm on the device",
    detail: "Press BtnA on the NFC panel. The firmware opens exactly one write or emulation for 30 seconds — the desk cannot do this remotely.",
  },
  {
    n: "2",
    title: "Start one operation",
    detail: "Run NFC WRITE <block> <hex>, NFC NDEF WRITE <text> or NFC EMU A|F from the Lab. One operation per hold, then the guard closes itself.",
  },
  {
    n: "3",
    title: "Confirm, then disarm",
    detail: "NFC INFO reports what happened. NFC CANCEL closes the session early; DEL on the device leaves and disarms.",
  },
];

export default function NfcWritePanel({ health }) {
  const data = (health && health.data) || {};
  const held = typeof data.nfc_safety_hold === "boolean" ? data.nfc_safety_hold : data.nfc_safety_hold !== "NO";
  const armed = data.nfc_armed === true || data.nfc_armed === "YES";

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">Write &amp; emulate</h2>
        <span
          className={`num flex items-center gap-1.5 text-[10px] ${armed ? "text-primary" : "text-muted-foreground"}`}
        >
          {held ? <Lock className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
          {held ? "RESTRICTED" : "OPEN"}
        </span>
      </div>

      <div className="divide-y divide-border/60">
        {STEPS.map((step) => (
          <div key={step.n} className="flex gap-2 px-3.5 py-2">
            <span className="num pt-0.5 text-[11px] text-primary">{step.n}.</span>
            <div>
              <div className="title-hand text-[12.5px]">{step.title}</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{step.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-border/70 px-3.5 py-2.5">
        <div className="flex items-center justify-between">
          <span className="label-xs">Guard</span>
          <span className={`num text-[10px] ${armed ? "text-up" : "text-muted-foreground"}`}>
            {armed ? "ARMED — one operation" : "CLOSED"}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          Hold window {Math.round(NFC_HOLD_MS / 1000)} s. The written record is compiled into the firmware — the desk
          never sends its own payload, so a scan can never be turned into an arbitrary write.
        </p>
        <p className="mt-1.5 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
          Empty, formatted NTAG213 only. Anything already carrying data is refused, not overwritten.
        </p>
      </div>
    </section>
  );
}