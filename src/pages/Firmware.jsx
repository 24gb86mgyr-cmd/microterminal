import React, { useEffect, useState } from "react";
import { Usb } from "lucide-react";
import { base44 } from "@/api/base44Client";
import PackageCard from "@/components/firmware/PackageCard";
import ReleasesCard from "@/components/firmware/ReleasesCard";
import FlashCard from "@/components/firmware/FlashCard";
import BatchCard from "@/components/firmware/BatchCard";
import RepoSource from "@/components/firmware/RepoSource";
import useFlasher from "@/hooks/useFlasher";
import { buildExport, cleanSymbols } from "@/lib/firmwareExport";
import { NIGHT_HERON } from "@/lib/nightHeron";

// Three steps, top to bottom: make the package, publish the .bin, flash it.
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

  // A finished flash records the build on the device: reread it so the chip and
  // the "on device" mark stay true.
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
        wifiSsid: device?.wifi_ssid,
        wifiPass: device?.wifi_pass,
        baseUrl: window.location.origin,
      })
    );
  }

  return (
    <main className="mx-auto w-full max-w-[920px] px-5 pb-20 pt-7 sm:px-8">
      <div className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-[24px] font-semibold leading-none tracking-[-0.015em] text-foreground sm:text-[27px]">
              Firmware
            </h1>
            <p className="mt-2 font-body text-[12.5px] leading-snug text-muted-foreground">
              Package · release · flash · <span className="num not-italic">{NIGHT_HERON.build}</span>
            </p>
          </div>
          <span className="num flex shrink-0 items-center gap-1.5 rounded-sm border border-primary/40 bg-primary/10 px-2 py-1 text-[10px] text-primary">
            <Usb className="h-3 w-3" />
            {loading ? "…" : device?.installed_version || "NO BUILD"}
            {device?.installed_tag && <span className="text-[9px] text-primary/70">{device.installed_tag}</span>}
          </span>
        </div>
        <div className="mt-3 border-t border-border" />
      </div>

      <div className="space-y-5">
        <PackageCard
          refresh={refresh}
          symbols={symbols}
          deviceKey={device?.device_key}
          onRefresh={setRefresh}
          onGenerate={generate}
          pkg={pkg}
        />

        <ReleasesCard
          releases={flasher.releases}
          releaseId={flasher.releaseId}
          installedTag={device?.installed_tag}
          onSelect={flasher.selectRelease}
          onReload={flasher.reload}
        />

        <FlashCard flasher={flasher} />

        <BatchCard flasher={flasher} />

        <RepoSource />
      </div>
    </main>
  );
}