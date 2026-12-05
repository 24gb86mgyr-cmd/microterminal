import React from "react";
import { NFC_PROTOCOLS } from "@/lib/nfc";

const OPS = [
  ["detect", "DETECT"],
  ["read", "READ"],
  ["write", "WRITE"],
  ["emulate", "EMU"],
];

// Every protocol family the ST25R3916 bench answers to, and what this stack
// actually implements for each one.
export default function NfcProtocolMatrix() {
  return (
    <section className="panel min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">Protocol matrix</h2>
        <span className="num text-[10px] text-muted-foreground">ST25R3916 · 13.56 MHz</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px]">
          <thead>
            <tr className="border-b border-border/70">
              {["Family", "Standard", "Detect", "Read", "Write", "Emu"].map((head) => (
                <th key={head} className="label-xs px-3 py-1.5 text-left font-normal">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {NFC_PROTOCOLS.map((row) => (
              <tr key={row.id}>
                <td className="px-3 py-2 align-top">
                  <div className="num text-[11px] text-foreground">{row.nfc}</div>
                  <p className="mt-0.5 max-w-[260px] text-[10.5px] leading-relaxed text-muted-foreground">
                    {row.note}
                  </p>
                </td>
                <td className="px-3 py-2 align-top">
                  <div className="num text-[10.5px] text-muted-foreground">{row.standard}</div>
                  <div className="mt-0.5 max-w-[220px] text-[10.5px] leading-relaxed text-muted-foreground/80">
                    {row.tags}
                  </div>
                </td>
                {OPS.map(([key]) => (
                  <td key={key} className="px-3 py-2 align-top">
                    <span
                      className={`num text-[10px] tracking-[0.08em] ${
                        row[key] ? "text-up" : "text-muted-foreground/40"
                      }`}
                    >
                      {row[key] ? "YES" : "—"}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="border-t border-border px-3.5 py-2 text-[10.5px] leading-relaxed text-muted-foreground">
        Detect covers inventory and identification. Emulation is NFC-A and NFC-F only — the chip's
        NFC-B / NFC-V target modes are not exposed by the host stack. Payment applications need EMV
        software and certification; nothing here reads bank-card data.
      </p>
    </section>
  );
}