import React from "react";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { fmtTime } from "@/lib/format";
import { NFC_HOLD_MS } from "@/lib/lab";

const STEPS = [
  ["NFC ARM", "Arm exactly one operation for 30 seconds (BtnA on the board does the same)"],
  ["NFC SCAN", "Inventory A/B/F/V, or one family, and keep the last PICC active"],
  ["NFC READ", "Read one block, or DUMP the whole user area"],
  ["NFC WRITE", "Write one block while the guard is open"],
  ["NFC NDEF", "Read the NDEF text, or WRITE a new one"],
  ["NFC EMU", "Present the NFC-A or NFC-F profile for 20 s"],
  ["NFC CANCEL", "Drop the field and disarm"],
];

// Unified R02.2 holds NFC closed until an arm opens exactly one operation.
export default function NfcGuardPanel({ health, reading }) {
  const data = health?.data || {};
  // The firmware ships restricted; only an explicit NO opens the guard.
  const held =
    typeof data.nfc_safety_hold === "boolean"
      ? data.nfc_safety_hold
      : data.nfc_safety_hold === "NO"
        ? false
        : true;
  const armed = data.nfc_armed === true || data.nfc_armed === "YES";
  const operation = data.nfc || reading?.data?.operation || "—";

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">Safety hold</h2>
        <span
          className={`flex items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] ${
            armed ? "border-up/40 text-up" : held ? "border-border text-muted-foreground" : "border-down/40 text-down"
          }`}
        >
          {armed ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
          {armed ? "ARMED" : held ? "HELD" : "OPEN"}
        </span>
      </div>

      <div className="space-y-2 px-3.5 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11px] text-muted-foreground">Guard</span>
          <span className="num text-[11px] text-foreground">{held ? "RESTRICTED" : "OPEN"}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11px] text-muted-foreground">Window</span>
          <span className="num text-[11px] text-foreground">{Math.round(NFC_HOLD_MS / 1000)} s · one operation</span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11px] text-muted-foreground">Instrument</span>
          <span className="num text-right text-[11px] text-foreground">{operation}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11px] text-muted-foreground">Read at</span>
          <span className="num text-[11px] text-muted-foreground">{health ? fmtTime(health.at) : "—"}</span>
        </div>
      </div>

      <div className="border-t border-border/70 px-3.5 py-2.5">
        <div className="label-xs mb-1.5">Verbs · USB or the C5 relay</div>
        <ul className="space-y-1">
          {STEPS.map(([key, detail]) => (
            <li key={key} className="flex gap-2 text-[11px] leading-relaxed text-muted-foreground">
              <span className="num w-9 shrink-0 text-primary">{key}</span>
              <span>{detail}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
          Starts are refused while another instrument or network operation is active, and the window closes on its
          own. The historical brownout is unresolved — do not run NFC repeatedly if the device resets.
        </p>
      </div>
    </section>
  );
}