import React, { useEffect, useState } from "react";
import { Usb } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ExportForm from "@/components/firmware/ExportForm";
import ExportFiles from "@/components/firmware/ExportFiles";
import ReleaseList from "@/components/firmware/ReleaseList";
import FlashPanel from "@/components/flash/FlashPanel";
import useFlasher from "@/hooks/useFlasher";
import { buildExport, cleanSymbols } from "@/lib/firmwareExport";
import { NIGHT_HERON } from "@/lib/nightHeron";

const STEPS = ["Generate package", "Publish the .bin", "Flash the board"];

// One page for the whole firmware life of the board: build the package, publish
// the compiled binary, then write it over USB. The release list is the picker —
// there is no second list of builds anywhere.
export default function Firmware() {
  const flasher = useFlasher();
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [symbols, setSymbols] = useState([]);
  const [refresh, setRefresh] = useState("15");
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

  // A finished flash records the build on the device: reread it so the header
  // chip and the "on device" mark stay true.
  useEffect(() => {
    if (flasher.phase !== "done") return;
    base44.entities.Device.list({ limit: 1 })
      .then((page) => setDevice((page.items || [])[0] || null))
      .catch(() => {});
  }, [flasher.phase]);

  const feedUrl = device?.device_key
    ? `${window.location.origin}/functions/deviceFeed?key=${device.device_key}`
    : "";

  function generate() {
    setPkg(
      buildExport({
        symbols,
        refreshSeconds: refresh,
        deviceKey: device?.device_key,
        feedUrl,
        mesh: device?.mesh,
      })
    );
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
        <div className="h-6 w-44 animate-pulse rounded-sm bg-secondary" />
        <div className="mt-6 h-64 animate-pulse rounded-md border border-border bg-card" />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-7 sm:px-8">
      <div className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-[24px] font-semibold leading-none tracking-[-0.015em] text-foreground sm:text-[27px]">
              Firmware
            </h1>
            <p className="mt-2 font-body text-[12.5px] leading-snug text-muted-foreground">
              Build, publish and flash · <span className="num not-italic">{NIGHT_HERON.build}</span>
            </p>
          </div>
          <span className="num flex shrink-0 items-center gap-1.5 rounded-sm border border-primary/40 bg-primary/10 px-2 py-1 text-[10px] text-primary">
            <Usb className="h-3 w-3" />
            {device?.installed_version || "NO BUILD"}
            {device?.installed_tag && <span className="text-[9px] text-primary/70">{device.installed_tag}</span>}
          </span>
        </div>
        <div className="mt-3 border-t border-border" />
      </div>

      <ol className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
        {STEPS.map((step, i) => (
          <li key={step} className="flex items-center gap-3">
            <span>
              <span className="mr-1.5 text-primary/70">{i + 1}</span>
              {step}
            </span>
            {i < STEPS.length - 1 && <span className="text-border">/</span>}
          </li>
        ))}
      </ol>

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <ExportForm
          refresh={refresh}
          symbols={symbols}
          deviceKey={device?.device_key}
          onRefresh={setRefresh}
          onGenerate={generate}
        />
        <ExportFiles pkg={pkg} />
      </div>

      <ReleaseList
        releases={flasher.releases}
        installedTag={device?.installed_tag}
        selectedId={flasher.releaseId}
        onSelect={flasher.selectRelease}
        onReload={flasher.reload}
        defaultTag={pkg ? pkg.tag : ""}
      />

      <div className="mt-6">
        <FlashPanel flasher={flasher} />
      </div>
    </main>
  );
}