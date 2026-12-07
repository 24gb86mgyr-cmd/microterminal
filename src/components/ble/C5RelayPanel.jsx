import React, { useState } from "react";
import { Bluetooth, BluetoothConnected, Loader2, Send } from "lucide-react";
import useC5Link from "@/hooks/useC5Link";
import { C5_HOST, C5_SERVICE, C5_VERBS } from "@/lib/c5Transport";

const TONES = {
  in: "text-primary",
  out: "text-foreground",
  up: "text-up",
  down: "text-down",
  muted: "text-muted-foreground",
};

// The C5 as a BLE slave: one command in, one reply out, over Web Bluetooth. It
// is the same relay the S3 uses over UART, so a desk with no USB cable can still
// read the feed and prove the server is up.
export default function C5RelayPanel() {
  const link = useC5Link();
  const [line, setLine] = useState("");
  const live = link.status === "connected";

  function submit(event) {
    event.preventDefault();
    const text = line.trim();
    if (!text) return;
    link.run(text);
    setLine("");
  }

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs flex items-center gap-1.5">
          <Bluetooth className="h-3 w-3 text-primary" /> C5 relay · BLE slave
        </h2>
        <span className={`num text-[10px] ${live ? "text-up" : "text-muted-foreground"}`}>
          {link.status === "connecting" ? "PAIRING" : live ? "LIVE" : link.status === "error" ? "STOPPED" : "OFF"}
        </span>
      </header>

      <div className="p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {live ? (
            <button
              type="button"
              onClick={link.disconnect}
              className="keycap flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-[10px] tracking-[0.1em] text-muted-foreground hover:text-down"
            >
              <BluetoothConnected className="h-3.5 w-3.5" /> DISCONNECT
            </button>
          ) : (
            <button
              type="button"
              onClick={link.connect}
              disabled={link.status === "connecting" || !link.supported}
              className="keycap-primary flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.1em] disabled:opacity-50"
            >
              {link.status === "connecting" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bluetooth className="h-3.5 w-3.5" />
              )}
              CONNECT
            </button>
          )}
          <span className="num min-w-0 truncate text-[9.5px] text-muted-foreground">
            {live ? `${link.name} · ${link.sent} verbs sent` : link.supported ? `looks for NH-C5 at ${C5_HOST}` : "no Web Bluetooth"}
          </span>
        </div>

        {!link.supported && (
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
            This browser cannot open a BLE link. Use Chrome or Edge on a desktop or Android — the C5 side is unchanged.
          </p>
        )}

        {link.error && (
          <p className="mt-2 border-l-2 border-down/50 bg-down/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-down">
            {link.error}
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {C5_VERBS.map((item) => (
            <button
              key={item.verb}
              type="button"
              onClick={() => link.run(item.verb)}
              disabled={!live}
              title={item.hint}
              className="keycap rounded-sm px-2 py-1 text-[10px] tracking-[0.1em] text-muted-foreground disabled:opacity-40"
            >
              {item.verb}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-2 flex items-center gap-1.5">
          <input
            value={line}
            onChange={(e) => setLine(e.target.value)}
            placeholder="NET /functions/deviceShell {...}"
            aria-label="C5 command"
            className="num h-7 min-w-0 flex-1 rounded-[3px] border border-border bg-card px-2 text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
          />
          <button
            type="submit"
            disabled={!live}
            className="keycap flex h-7 items-center gap-1 px-2 text-[10px] tracking-[0.1em] text-muted-foreground disabled:opacity-40"
          >
            <Send className="h-3 w-3" /> SEND
          </button>
        </form>

        <div className="mt-2 rounded-sm border border-border bg-screen p-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">Reply</span>
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-screen-muted">{link.log.length} lines</span>
          </div>
          <div className="mt-1 max-h-[120px] overflow-auto">
            {link.log.length === 0 ? (
              <p className="num text-[10.5px] leading-relaxed text-screen-muted">
                No verb yet. STATUS proves the relay, FEED reads its cache.
              </p>
            ) : (
              link.log.slice(-8).map((entry) => (
                <p
                  key={entry.id}
                  className={`num flex gap-1.5 whitespace-pre-wrap break-words text-[10.5px] leading-relaxed ${
                    TONES[entry.tone] || TONES.out
                  }`}
                >
                  <span className="shrink-0 text-screen-muted">{entry.at}</span>
                  <span className="min-w-0 break-words">
                    {entry.tone === "in" ? "c5> " : ""}
                    {entry.text}
                  </span>
                </p>
              ))
            )}
          </div>
        </div>

        <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
          Service <span className="num text-foreground">{C5_SERVICE.slice(0, 8)}…</span> · CMD write, REPLY notify. FEED
          answers from the C5's own cache, so it still works when the WAN is down.
        </p>
      </div>
    </section>
  );
}