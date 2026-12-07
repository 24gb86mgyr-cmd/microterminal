import React, { useState } from "react";
import NfcOpCard, { BTN, FIELD } from "@/components/lab/nfc/NfcOpCard";

const FAMILIES = ["A", "B", "F", "V", "ALL"];

export default function NfcControls({ run, busy, armed, armLeft }) {
  const [family, setFamily] = useState("ALL");
  const [readBlock, setReadBlock] = useState("4");
  const [writeBlock, setWriteBlock] = useState("4");
  const [hex, setHex] = useState("");
  const [ndef, setNdef] = useState("nightheron://tape");
  const [apdu, setApdu] = useState("00A4040007A0000000031010");
  const [emuFam, setEmuFam] = useState("A");
  const [emuText, setEmuText] = useState("nightheron://tape");

  return (
    <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <NfcOpCard title="Inventory" hint={family}>
        <div className="flex flex-wrap gap-1">
          {FAMILIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFamily(item)}
              className={`rounded-sm border px-1.5 py-1 font-mono text-[9px] tracking-[0.12em] transition-colors ${
                family === item
                  ? "border-primary/60 bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-primary"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <button type="button" disabled={busy} onClick={() => run(`NFC SCAN ${family}`)} className={`${BTN} w-full`}>
          Scan tag
        </button>
      </NfcOpCard>

      <NfcOpCard title="Session" hint={armed ? `armed · ${armLeft}s` : "closed"}>
        <button type="button" disabled={busy} onClick={() => run("NFC ARM")} className={`${BTN} w-full`}>
          Arm 30 s
        </button>
        <div className="flex gap-1.5">
          <button type="button" disabled={busy} onClick={() => run("NFC INFO")} className={`${BTN} flex-1`}>
            Info
          </button>
          <button type="button" disabled={busy} onClick={() => run("NFC CANCEL")} className={`${BTN} flex-1`}>
            Cancel
          </button>
        </div>
      </NfcOpCard>

      <NfcOpCard title="Read block" hint="A / F / V">
        <input
          value={readBlock}
          onChange={(e) => setReadBlock(e.target.value)}
          inputMode="numeric"
          className={`${FIELD} w-full`}
          aria-label="Block to read"
        />
        <div className="flex gap-1.5">
          <button type="button" disabled={busy} onClick={() => run(`NFC READ ${readBlock}`)} className={`${BTN} flex-1`}>
            Read
          </button>
          <button type="button" disabled={busy} onClick={() => run("NFC DUMP")} className={`${BTN} flex-1`}>
            Dump
          </button>
        </div>
      </NfcOpCard>

      <NfcOpCard title="Write block" hint={armed ? `armed · ${armLeft}s` : "arm first"}>
        <div className="flex gap-1.5">
          <input
            value={writeBlock}
            onChange={(e) => setWriteBlock(e.target.value)}
            inputMode="numeric"
            className={`${FIELD} w-12`}
            aria-label="Block to write"
          />
          <input
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            placeholder="A1 B2 C3 D4"
            className={`${FIELD} min-w-0 flex-1`}
            aria-label="Payload bytes in hex"
          />
        </div>
        <button
          type="button"
          disabled={busy || !hex.trim()}
          onClick={() => run(`NFC WRITE ${writeBlock} ${hex.trim()}`)}
          className={`${BTN} w-full`}
        >
          Write block
        </button>
      </NfcOpCard>

      <NfcOpCard title="NDEF" hint="Type 2 / 5">
        <input
          value={ndef}
          onChange={(e) => setNdef(e.target.value)}
          className={`${FIELD} w-full`}
          aria-label="NDEF text"
        />
        <div className="flex gap-1.5">
          <button type="button" disabled={busy} onClick={() => run("NFC NDEF")} className={`${BTN} flex-1`}>
            Read
          </button>
          <button
            type="button"
            disabled={busy || !ndef.trim()}
            onClick={() => run(`NFC NDEF WRITE ${ndef.trim()}`)}
            className={`${BTN} flex-1`}
          >
            Write
          </button>
        </div>
      </NfcOpCard>

      <NfcOpCard title="APDU" hint="ISO 7816-4">
        <input
          value={apdu}
          onChange={(e) => setApdu(e.target.value)}
          className={`${FIELD} w-full`}
          aria-label="APDU command in hex"
        />
        <button
          type="button"
          disabled={busy || !apdu.trim()}
          onClick={() => run(`NFC APDU ${apdu.trim()}`)}
          className={`${BTN} w-full`}
        >
          Send APDU
        </button>
      </NfcOpCard>

      <NfcOpCard title="Emulate" hint={armed ? `armed · ${armLeft}s` : "arm first"}>
        <div className="flex gap-1.5">
          {["A", "F"].map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setEmuFam(item)}
              className={`rounded-sm border px-2 py-1 font-mono text-[9px] tracking-[0.12em] transition-colors ${
                emuFam === item
                  ? "border-primary/60 bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-primary"
              }`}
            >
              {item}
            </button>
          ))}
          <input
            value={emuText}
            onChange={(e) => setEmuText(e.target.value)}
            className={`${FIELD} min-w-0 flex-1`}
            aria-label="Emulated tag text"
          />
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(`NFC EMU ${emuFam} ${emuText.trim() || "nightheron://tape"}`)}
          className={`${BTN} w-full`}
        >
          Present 20 s
        </button>
      </NfcOpCard>

      <NfcOpCard title="Peer to peer" hint="NFC-DEP">
        <button type="button" disabled={busy} onClick={() => run("NFC P2P")} className={`${BTN} w-full`}>
          Check capability
        </button>
        <p className="font-mono text-[8.5px] leading-relaxed text-muted-foreground">
          Chip-level only. No endpoint is exposed, so nothing is linked.
        </p>
      </NfcOpCard>
    </div>
  );
}