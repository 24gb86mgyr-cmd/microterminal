import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import ExportForm from "@/components/firmware/ExportForm";
import ExportFiles from "@/components/firmware/ExportFiles";
import ReleaseList from "@/components/firmware/ReleaseList";
import { buildExport, cleanSymbols } from "@/lib/firmwareExport";
import { NIGHT_HERON } from "@/lib/nightHeron";
import { Terminal } from "lucide-react";

export default function Firmware() {
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [symbols, setSymbols] = useState([]);
  const [refresh, setRefresh] = useState("15");
  const [ssid, setSsid] = useState("");
  const [pass, setPass] = useState("");
  const [pkg, setPkg] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [devicePage, watchlistPage] = await Promise.all([
          base44.entities.Device.list({ limit: 1 }),
          base44.entities.Watchlist.list({ sort: "created_date", limit: 1 }),
        ]);
        if (!alive) return;
        const record = (devicePage.items || [])[0] || null;
        const watchlist = (watchlistPage.items || [])[0];
        setDevice(record);
        setSymbols(cleanSymbols(record?.symbols?.length ? record.symbols : watchlist?.symbols));
        setRefresh(String(record?.refresh_seconds || 15));
      } catch (err) {
        if (alive) setSymbols(cleanSymbols([]));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const feedUrl = device?.device_key
    ? `${window.location.origin}/functions/deviceFeed?key=${device.device_key}`
    : "";

  function generate() {
    setPkg(
      buildExport({
        symbols,
        refreshSeconds: refresh,
        ssid: ssid.trim(),
        pass,
        deviceKey: device?.device_key,
        feedUrl,
      })
    );
  }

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
          <h1 className="font-heading text-[22px] font-medium tracking-tight">Firmware export</h1>
          <p className="mt-1 max-w-[70ch] text-[12.5px] leading-relaxed text-muted-foreground">
            Generate the sketch with this desk's tape, interval and network baked in, build it into a .bin, then publish
            that binary here — every Cardputer downloads the same stable file from this page.
          </p>
        </div>
        <span className="flex items-center gap-1.5 rounded-sm border border-border px-2 py-1 text-[10px] tracking-[0.12em] text-muted-foreground">
          <Terminal className="h-3 w-3" /> {NIGHT_HERON.env.toUpperCase()} · {NIGHT_HERON.build.toUpperCase()}
        </span>
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="min-w-0">
          <ExportForm
            ssid={ssid}
            pass={pass}
            refresh={refresh}
            symbols={symbols}
            feedUrl={feedUrl}
            onSsid={setSsid}
            onPass={setPass}
            onRefresh={setRefresh}
            onGenerate={generate}
          />
        </div>

        <div className="min-w-0 space-y-4">
          <div className="rounded-md border border-border bg-card px-3.5 py-3">
            <div className="label-xs">How a binary gets here</div>
            <ol className="mt-1.5 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <li>
                <span className="num not-italic text-foreground">1.</span> Generate the package, save{" "}
                <span className="num not-italic text-foreground">flash.sh</span> beside it and run it — it compiles the
                sketch and writes{" "}
                <span className="num not-italic text-foreground">{(pkg && pkg.tag) || "<tag>"}.bin</span> with its
                SHA-256.
              </li>
              <li>
                <span className="num not-italic text-foreground">2.</span> Publish that file once. It is stored
                privately and served from this page as a signed download, so every Cardputer takes the same build.
              </li>
            </ol>
            <p className="mt-2 border-t border-border pt-2 text-[11px] leading-relaxed text-muted-foreground">
              The ESP32 compiler cannot run in a browser, so the binary always comes from the build script. Compiling
              in the Arduino IDE instead? Install{" "}
              <span className="num not-italic text-foreground">M5Cardputer</span> (it pulls{" "}
              <span className="num not-italic text-foreground">M5Unified</span> and{" "}
              <span className="num not-italic text-foreground">M5GFX</span>), pick the M5Stack Cardputer board, then
              Sketch → Export Compiled Binary and publish the .bin here.
            </p>
          </div>

          <ExportFiles pkg={pkg} />
        </div>
      </div>

      <ReleaseList defaultTag={pkg ? pkg.tag : ""} />
    </main>
  );
}