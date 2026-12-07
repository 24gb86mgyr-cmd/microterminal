import React, { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import CodeBlock from "@/components/device/CodeBlock";
import FastPath from "@/components/device/FastPath";
import NightHeronPanel from "@/components/device/NightHeronPanel";
import NightHeronBuild from "@/components/device/NightHeronBuild";
import C5BridgeCard from "@/components/instruments/C5BridgeCard";
import { NIGHT_HERON } from "@/lib/nightHeron";
import { fmtTime, isFresh, makeDeviceKey } from "@/lib/format";
import { buildSaFirmware, TAPE_SYMBOLS } from "@/lib/saFirmware";
import { Cpu, KeyRound, Plus, RefreshCw, X } from "lucide-react";

const DEFAULT_SYMBOLS = TAPE_SYMBOLS;

export default function Device() {
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [host, setHost] = useState("172.20.2.1");
  const [refresh, setRefresh] = useState("15");
  const [symbolInput, setSymbolInput] = useState("");
  const [payload, setPayload] = useState("");
  const [previewError, setPreviewError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [devicePage, wlPage] = await Promise.all([
          base44.entities.Device.list({ limit: 1 }),
          base44.entities.Watchlist.list({ sort: "created_date", limit: 1 }),
        ]);
        if (!alive) return;
        let record = (devicePage.items || [])[0];
        const watchlist = (wlPage.items || [])[0];
        if (!record) {
          record = await base44.entities.Device.create({
            name: "Cardputer",
            host: "172.20.2.1",
            refresh_seconds: 15,
            symbols: watchlist?.symbols?.length ? watchlist.symbols : DEFAULT_SYMBOLS.slice(0, 12),
            device_key: makeDeviceKey(),
          });
        }
        if (!alive) return;
        setDevice(record);
        setName(record.name || "Cardputer");
        setHost(record.host || "172.20.2.1");
        setRefresh(String(record.refresh_seconds || 15));
      } catch (err) {
        if (alive) setError("Could not load your device settings.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const feedUrl = device
    ? `${window.location.origin}/functions/deviceFeed?key=${device.device_key}`
    : "";

  const symbols = device?.symbols || [];
  const online = isFresh(device?.last_seen, 90);

  async function saveSettings(event) {
    event.preventDefault();
    if (!device) return;
    setSaving(true);
    try {
      const seconds = Math.min(300, Math.max(5, Number(refresh) || 15));
      const updated = await base44.entities.Device.update(device.id, {
        name: name.trim() || "Cardputer",
        host: host.trim() || "172.20.2.1",
        refresh_seconds: seconds,
      });
      setDevice(updated);
      setRefresh(String(seconds));
      setError("");
    } catch (err) {
      setError("Could not save those settings.");
    } finally {
      setSaving(false);
    }
  }

  async function updateSymbols(next) {
    if (!device) return;
    const previous = device;
    setDevice({ ...device, symbols: next });
    try {
      const updated = await base44.entities.Device.update(device.id, { symbols: next });
      setDevice(updated);
    } catch (err) {
      setDevice(previous);
      setError("Could not update the device symbols.");
    }
  }

  function addSymbol(event) {
    event.preventDefault();
    const symbol = symbolInput.trim().toUpperCase();
    if (!/^[A-Z0-9.^=-]{1,12}$/.test(symbol) || symbols.includes(symbol)) {
      setSymbolInput("");
      return;
    }
    setSymbolInput("");
    updateSymbols([...symbols, symbol].slice(0, 12));
  }

  async function useWatchlist() {
    const page = await base44.entities.Watchlist.list({ sort: "created_date", limit: 1 });
    const watchlist = (page.items || [])[0];
    if (watchlist?.symbols?.length) updateSymbols(watchlist.symbols.slice(0, 12));
  }

  async function regenerateKey() {
    if (!device) return;
    const ok = window.confirm("Regenerate the device key? The hardware must be reflashed with the new feed URL.");
    if (!ok) return;
    try {
      const updated = await base44.entities.Device.update(device.id, { device_key: makeDeviceKey() });
      setDevice(updated);
      setPayload("");
    } catch (err) {
      setError("Could not regenerate the key.");
    }
  }

  async function testFeed() {
    if (!device) return;
    setPreviewError("");
    try {
      const res = await base44.functions.invoke("deviceFeed", { key: device.device_key });
      setPayload(JSON.stringify(res.data, null, 2));
      setDevice({ ...device, last_seen: new Date().toISOString() });
    } catch (err) {
      setPayload("");
      setPreviewError("The feed did not answer. Publish the app, then test again.");
    }
  }

  const firmware = device
    ? buildSaFirmware({ deviceKey: device.device_key, refreshSeconds: device.refresh_seconds || 15 })
    : "";

  const curl = feedUrl ? `curl -s "${feedUrl}"` : "";

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
        <div className="h-6 w-48 animate-pulse rounded-sm bg-secondary" />
        <div className="mt-6 h-64 animate-pulse rounded-md border border-border bg-card" />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-7 sm:px-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-[22px] font-medium tracking-tight">Device bridge</h1>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            The firmware and the one polling endpoint behind it: quotes, headlines, and any price alert that just
            crossed.
          </p>
        </div>
        <span
          className={`flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[10px] tracking-[0.12em] ${
            online ? "border-up/40 text-up" : "border-border text-muted-foreground"
          }`}
        >
          <Cpu className="h-3 w-3" /> {online ? "POLLING" : "NO PINGS YET"}
        </span>
      </div>

      {error && (
        <div className="mb-4 rounded-sm border border-down/30 bg-down/10 px-3.5 py-2 text-[12px] text-down">{error}</div>
      )}

      <div className="grid min-w-0 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="min-w-0 space-y-6">
          <C5BridgeCard device={device} />

          <div className="rounded-md border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <h2 className="label-xs">Feed endpoint</h2>
              <span className="num text-[10px] text-muted-foreground">GET · JSON</span>
            </div>
            <div className="space-y-3 p-4">
              <CodeBlock code={feedUrl} label="Copy feed URL" />
              <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
                <span>
                  <span className="text-primary">d</span> quotes
                </span>
                <span>
                  <span className="text-primary">n</span> headlines
                </span>
                <span>
                  <span className="text-primary">?symbols=</span> override
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={testFeed}
                  className="flex items-center gap-1.5 rounded-sm border border-border px-2.5 py-1.5 text-[10px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
                >
                  <RefreshCw className="h-3 w-3" /> TEST FEED
                </button>
                <button
                  onClick={regenerateKey}
                  className="flex items-center gap-1.5 rounded-sm border border-border px-2.5 py-1.5 text-[10px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-down/40 hover:text-down"
                >
                  <KeyRound className="h-3 w-3" /> ROTATE KEY
                </button>
                <span className="num text-[10px] text-muted-foreground">
                  Last ping {fmtTime(device?.last_seen)}
                </span>
              </div>
              {previewError && <p className="text-[11px] text-down">{previewError}</p>}
              {payload && (
                <div>
                  <div className="label-xs mb-1.5">Live response</div>
                  <CodeBlock code={payload} label="Copy payload" />
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                The device key is the only credential on the feed. It returns the tape quotes, up to eight market
                headlines, and one entry per armed alert whose level the price just crossed. Keep the URL out of
                screenshots.
              </p>
            </div>
          </div>

          <div className="rounded-md border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <h2 className="label-xs">Night Heron ADV</h2>
              <span className="num text-[10px] text-muted-foreground">
                {NIGHT_HERON.build.toUpperCase()} · PLATFORMIO
              </span>
            </div>
            <div className="p-4">
              <NightHeronPanel />
            </div>
          </div>

          <div className="rounded-md border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <h2 className="label-xs">Build &amp; flash</h2>
              <span className="num text-[10px] text-muted-foreground">ESP32-S3</span>
            </div>
            <div className="p-4">
              <NightHeronBuild />
            </div>
          </div>

          <div className="rounded-md border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <h2 className="label-xs">Night Heron — single-file build</h2>
              <span className="num text-[10px] text-muted-foreground">ARDUINO C++</span>
            </div>
            <div className="space-y-4 p-4">
              <FastPath firmware={firmware} />
              <div>
                <div className="label-xs mb-1.5">Sketch — edit the two WiFi lines</div>
                <CodeBlock code={firmware} label="Copy firmware" filename="nightheron.ino" />
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                The board pulls its own quotes from Yahoo over HTTPS — no key, no server — with the three indices on
                the top strip and your tape below. It also takes commands over USB: open the Serial console for HELP,
                PING, TAPE, IDX, SYMS and REFRESH.
              </p>
            </div>
          </div>
        </section>

        <aside className="min-w-0 space-y-6">
          <div className="rounded-md border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="label-xs">Installed firmware</h2>
              <NavLink to="/flash" className="text-[10px] tracking-[0.1em] text-muted-foreground hover:text-primary">
                FLASH
              </NavLink>
            </div>
            <div className="num mt-2 text-[17px] leading-none text-foreground">
              {device?.installed_version || "unknown"}
            </div>
            <p className="num mt-1.5 text-[9.5px] leading-relaxed text-muted-foreground">
              {device?.installed_tag || "no build recorded yet — flashing a release sets it"}
            </p>
          </div>

          <form onSubmit={saveSettings} className="rounded-md border border-border bg-card p-4">
            <h2 className="label-xs">Bridge settings</h2>

            <label className="mt-3 block">
              <span className="text-[11px] text-muted-foreground">Device name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="Device name"
                className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[12px] text-foreground focus:border-primary/60 focus:outline-none"
              />
            </label>

            <label className="mt-3 block">
              <span className="text-[11px] text-muted-foreground">Device web UI address</span>
              <input
                value={host}
                onChange={(e) => setHost(e.target.value)}
                aria-label="Device web UI address"
                placeholder="172.20.2.1"
                className="num mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[12px] text-foreground focus:border-primary/60 focus:outline-none"
              />
            </label>

            <label className="mt-3 block">
              <span className="text-[11px] text-muted-foreground">Poll interval (seconds)</span>
              <input
                value={refresh}
                onChange={(e) => setRefresh(e.target.value)}
                inputMode="numeric"
                aria-label="Poll interval in seconds"
                className="num mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[12px] text-foreground focus:border-primary/60 focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="mt-4 w-full rounded-sm bg-primary px-3 py-2 text-[11px] font-medium tracking-[0.12em] text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "SAVING…" : "SAVE SETTINGS"}
            </button>
            <p className="mt-2 text-center text-[10px] text-muted-foreground">
              The interval is written into the firmware snippet.
            </p>
          </form>

          <div className="rounded-md border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="label-xs">Symbols on screen</h2>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => updateSymbols(TAPE_SYMBOLS.slice(0, 12))}
                  className="text-[10px] tracking-[0.1em] text-muted-foreground hover:text-primary"
                >
                  MACRO TAPE
                </button>
                <button onClick={useWatchlist} className="text-[10px] tracking-[0.1em] text-muted-foreground hover:text-primary">
                  USE WATCHLIST
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {symbols.length === 0 && <p className="text-[11px] text-muted-foreground">No symbols yet.</p>}
              {symbols.map((s) => (
                <span
                  key={s}
                  className="num flex items-center gap-1 rounded-sm border border-border bg-background px-1.5 py-1 text-[10px] text-foreground"
                >
                  {s}
                  <button
                    onClick={() => updateSymbols(symbols.filter((x) => x !== s))}
                    aria-label={`Remove ${s} from device`}
                    className="text-muted-foreground hover:text-down"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <form onSubmit={addSymbol} className="mt-3 flex items-center gap-1.5">
              <input
                value={symbolInput}
                onChange={(e) => setSymbolInput(e.target.value)}
                placeholder="ADD SYMBOL"
                aria-label="Add symbol to device"
                className="num h-8 w-full rounded-sm border border-border bg-background px-2 text-[11px] uppercase text-foreground placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add symbol"
                className="flex h-8 items-center rounded-sm border border-border px-2 text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
            <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
              Up to 12 tickers — about the limit a 240×135 screen can show at a glance. S&amp;P 500, DJIA and
              NASDAQ always sit on the top strip.
            </p>
          </div>

          <div className="rounded-md border border-border bg-card p-4">
            <h2 className="label-xs">Quick check</h2>
            <div className="mt-2.5">
              <CodeBlock code={curl} label="Copy curl" />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Run this from any machine on the same network to confirm the payload before flashing the board.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}