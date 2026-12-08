import React, { useState } from "react";
import { Download, Radio, Square, Trash2 } from "lucide-react";
import useWifiSniff from "@/hooks/useWifiSniff";

const CHANNELS = Array.from({ length: 13 }, (_, i) => i + 1);

// Passive Wi-Fi capture → a real .pcap for Wireshark. Receive-only: this never
// transmits, deauths, or joins a network. Needs the direct USB link, not the
// C5 relay, since a capture can run to thousands of frames a minute — far more
// than the relay's 2.5 s poll was built to carry.
export default function PacketCapturePanel({ shell }) {
  const { serial, run } = shell;
  const sniff = useWifiSniff(serial);
  const [channel, setChannel] = useState("HOP");

  const disabled = !serial.connected;

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">Packet capture · pcap for Wireshark</h2>
        <span
          className={`flex items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.12em] ${
            sniff.capturing ? "border-up/45 text-up" : "border-border text-muted-foreground"
          }`}
        >
          <span className={`h-1.5 w-1.5 ${sniff.capturing ? "animate-pulse bg-up" : "bg-muted-foreground"}`} />
          {sniff.capturing ? "CAPTURING" : "IDLE"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-px bg-border">
        <div className="bg-card px-3 py-3">
          <div className="font-mono text-[9px] tracking-[0.14em] text-muted-foreground">PACKETS</div>
          <div className="num mt-1 text-[17px] text-foreground">{sniff.packetCount}</div>
        </div>
        <div className="bg-card px-3 py-3">
          <div className="font-mono text-[9px] tracking-[0.14em] text-muted-foreground">CAPTURE SIZE</div>
          <div className="num mt-1 text-[17px] text-foreground">{(sniff.byteLength / 1024).toFixed(1)} KB</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-3.5 py-2.5">
        <select
          value={channel}
          onChange={(event) => setChannel(event.target.value)}
          disabled={disabled || sniff.capturing}
          className="num h-8 rounded-[3px] border border-border bg-secondary px-2 text-[11px] text-foreground disabled:opacity-50"
        >
          <option value="HOP">Channel hop 1–13</option>
          {CHANNELS.map((ch) => (
            <option key={ch} value={ch}>
              Channel {ch}
            </option>
          ))}
        </select>

        {!sniff.capturing ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => sniff.start(channel, run)}
            className="flex items-center gap-1.5 border border-border px-2.5 py-1.5 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
          >
            <Radio className="h-3 w-3" /> START
          </button>
        ) : (
          <button
            type="button"
            onClick={() => sniff.stop(run)}
            className="flex items-center gap-1.5 border border-up/45 px-2.5 py-1.5 font-mono text-[9px] tracking-[0.12em] text-up transition-colors hover:border-up"
          >
            <Square className="h-3 w-3" /> STOP
          </button>
        )}

        <button
          type="button"
          disabled={!sniff.packetCount}
          onClick={sniff.download}
          className="flex items-center gap-1.5 border border-border px-2.5 py-1.5 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
        >
          <Download className="h-3 w-3" /> DOWNLOAD .PCAP
        </button>

        <button
          type="button"
          disabled={!sniff.packetCount}
          onClick={sniff.clear}
          aria-label="Clear capture"
          className="border border-border p-1.5 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>

      <p className="border-t border-border px-3.5 py-2 text-[10px] leading-relaxed text-muted-foreground">
        Passive capture only — the board never transmits, deauths, or joins a network. Starting a capture puts the
        S3&apos;s own Wi-Fi radio into monitor mode, which drops any station association until STOP; the C5&apos;s
        link and the Lab feed are unaffected. Requires the USB connection above, not the C5 relay. Capture only
        networks you own or are authorized to monitor.
      </p>

      {disabled && (
        <p className="border-t border-border px-3.5 py-2 text-[11px] text-muted-foreground">
          Connect USB in the shell above to enable capture.
        </p>
      )}
      {sniff.error && <p className="border-t border-border px-3.5 py-2 text-[11px] text-down">{sniff.error}</p>}
    </section>
  );
}
