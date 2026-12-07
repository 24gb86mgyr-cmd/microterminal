import React from "react";
import { Bluetooth, BluetoothConnected, Loader2, Upload } from "lucide-react";
import BleFrameList from "@/components/instruments/BleFrameList";
import useBleLink from "@/hooks/useBleLink";
import { BLE_NAME, BLE_SERVICE } from "@/lib/bleTransport";

// The direct link: this browser talks to the board over BLE and pushes the tape
// itself, so the Cardputer needs no Wi-Fi and no C5 bridge to show prices.
export default function BleDirectLink({ device }) {
  const link = useBleLink({
    deviceKey: device?.device_key,
    symbols: device?.symbols,
    refreshSeconds: device?.refresh_seconds,
  });

  const live = link.status === "connected";
  const rows = link.rows.slice(0, 6);

  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs flex items-center gap-1.5">
          <Bluetooth className="h-3 w-3 text-primary" /> Direct link · BLE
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

          {live && (
            <>
              <button
                type="button"
                onClick={link.pushNow}
                disabled={link.busy}
                className="keycap flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-[10px] tracking-[0.1em] text-muted-foreground disabled:opacity-50"
              >
                {link.busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                PUSH TAPE
              </button>
              <button
                type="button"
                onClick={link.toggleStream}
                className={`flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-[10px] tracking-[0.1em] ${
                  link.streaming ? "keycap-primary" : "keycap text-muted-foreground"
                }`}
              >
                {link.streaming ? "STREAMING" : "STREAM"}
              </button>
            </>
          )}

          <span className="num min-w-0 truncate text-[9.5px] text-muted-foreground">
            {live ? `${link.name} · ${link.sent} frames out` : link.supported ? `looks for ${BLE_NAME}` : "no Web Bluetooth"}
          </span>
        </div>

        {!link.supported && (
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
            This browser cannot open a BLE link. Use Chrome or Edge on a desktop or Android — the board side is
            unchanged.
          </p>
        )}

        {link.error && (
          <p className="mt-2 border-l-2 border-down/50 bg-down/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-down">
            {link.error}
          </p>
        )}

        {rows.length > 0 && (
          <div className="mt-3 divide-y divide-border/60 rounded-sm border border-border">
            {rows.map((row) => (
              <div key={row.symbol} className="flex items-center gap-2 px-2.5 py-1.5">
                <span className="num w-20 shrink-0 truncate text-[11px] text-foreground">{row.symbol}</span>
                <span className="num flex-1 text-right text-[11px] text-foreground">{row.price.toFixed(2)}</span>
                <span className={`num w-16 text-right text-[10.5px] ${row.pct >= 0 ? "text-up" : "text-down"}`}>
                  {row.pct >= 0 ? "+" : ""}
                  {row.pct.toFixed(2)}%
                </span>
              </div>
            ))}
          </div>
        )}

        {link.headline && (
          <p className="num mt-2 truncate text-[10px] text-muted-foreground">
            {link.headline.text}
            {link.headline.src ? ` · ${link.headline.src}` : ""}
          </p>
        )}

        <BleFrameList frames={link.frames} />

        <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
          Service <span className="num text-foreground">{BLE_SERVICE.slice(0, 8)}…</span> · FRAME notify, CMD write.
          The board streams its own tape to a second Cardputer with <span className="num">ble_peer.ino</span> from the
          firmware package — that pair needs no Wi-Fi either.
        </p>
      </div>
    </section>
  );
}