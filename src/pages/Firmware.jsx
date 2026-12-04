import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import ExportForm from "@/components/firmware/ExportForm";
import ExportFiles from "@/components/firmware/ExportFiles";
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
            One package per build: the sketch with this desk's tape, interval and network baked in, plus the script that
            compiles it into the binary you flash.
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
            <div className="label-xs">Where the .bin comes from</div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              The ESP32 compiler cannot run in a browser, so the binary is produced by{" "}
              <span className="num not-italic text-foreground">flash.sh</span> on your machine: it writes the sketch,
              compiles it, and leaves{" "}
              <span className="num not-italic text-foreground">nightheron.ino.merged.bin</span> in the work directory,
              printing the path and the esptool line to flash it. Keep that file — it is the build you can hand to
              another Cardputer.
            </p>
            <p className="mt-2 border-t border-border pt-2 text-[11px] leading-relaxed text-muted-foreground">
              Compiling in the Arduino IDE instead? Install the{" "}
              <span className="num not-italic text-foreground">M5Cardputer</span> library (it pulls{" "}
              <span className="num not-italic text-foreground">M5Unified</span> and{" "}
              <span className="num not-italic text-foreground">M5GFX</span>) and pick the M5Stack Cardputer board —
              otherwise the build stops at{" "}
              <span className="num not-italic text-foreground">M5Cardputer.h: No such file or directory</span>.
            </p>
          </div>

          <ExportFiles pkg={pkg} />
        </div>
      </div>
    </main>
  );
}