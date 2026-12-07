import React, { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { NavLink } from "react-router-dom";
import { HardDriveDownload, Usb } from "lucide-react";
import { downloadRelease, fmtBytes, stamp } from "@/lib/firmwareReleases";
import ReleaseUpload from "@/components/firmware/ReleaseUpload";
import ReleaseRow from "@/components/firmware/ReleaseRow";

export default function ReleaseList({ defaultTag }) {
  const [releases, setReleases] = useState(null);
  const [error, setError] = useState("");
  const [pulling, setPulling] = useState(false);
  const [installedTag, setInstalledTag] = useState("");

  const load = useCallback(async () => {
    try {
      const [page, devices] = await Promise.all([
        base44.entities.FirmwareRelease.list({ sort: "-created_date", limit: 50 }),
        base44.entities.Device.list({ limit: 1 }),
      ]);
      setReleases(page.items || []);
      setInstalledTag((devices.items || [])[0]?.installed_tag || "");
      setError("");
    } catch (err) {
      setReleases([]);
      setError(err?.message || "Could not read the release registry.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stable = (releases || []).filter((release) => release.channel === "stable");
  const latestStable = stable[0];

  async function pull(release) {
    setPulling(true);
    try {
      await downloadRelease(release);
      setError("");
    } catch (err) {
      setError(err?.message || "The download link could not be signed.");
    } finally {
      setPulling(false);
    }
  }

  async function setChannel(release, channel) {
    await base44.entities.FirmwareRelease.update(release.id, { channel });
    load();
  }

  async function remove(release) {
    if (!window.confirm(`Delete ${release.tag} from the registry?`)) return;
    await base44.entities.FirmwareRelease.delete(release.id);
    load();
  }

  return (
    <section className="mt-6 min-w-0">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <HardDriveDownload className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="font-heading text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            Stable binaries
          </h2>
          <span className="label-xs hidden sm:inline">published builds · signed download</span>
        </div>
        <span className="num text-[10px] text-muted-foreground">
          {releases === null ? "loading" : `${releases.length} released`}
        </span>
      </div>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <ReleaseUpload defaultTag={defaultTag} onPublished={load} />

        <div className="min-w-0 space-y-2.5">
          {latestStable ? (
            <div className="rounded-md border border-up/30 bg-card px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="label-xs text-up">Latest stable</div>
                    {latestStable.version && (
                      <span className="num rounded-sm border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[8.5px] uppercase tracking-[0.1em] text-primary">
                        {latestStable.version}
                      </span>
                    )}
                    {installedTag && installedTag === latestStable.tag && (
                      <span className="num rounded-sm border border-up/40 px-1.5 py-0.5 text-[8.5px] uppercase tracking-[0.1em] text-up">
                        on device
                      </span>
                    )}
                  </div>
                  <div className="num mt-1 text-[15px] text-foreground">{latestStable.tag}</div>
                  <div className="num mt-0.5 text-[9.5px] text-muted-foreground">
                    {latestStable.binary_name} · {fmtBytes(latestStable.binary_bytes)} ·{" "}
                    {stamp(latestStable.built_at || latestStable.created_date)}
                  </div>
                </div>
                <NavLink
                  to="/flash"
                  className="keycap flex shrink-0 items-center gap-1.5 rounded-sm px-3 py-2 text-[10px] tracking-[0.12em] text-muted-foreground"
                >
                  <Usb className="h-3.5 w-3.5" /> FLASH
                </NavLink>
                <button
                  type="button"
                  onClick={() => pull(latestStable)}
                  disabled={pulling}
                  className="keycap-primary flex shrink-0 items-center gap-1.5 rounded-sm px-3 py-2 text-[10px] font-medium tracking-[0.12em] disabled:opacity-60"
                >
                  <HardDriveDownload className="h-3.5 w-3.5" />
                  {pulling ? "SIGNING" : "DOWNLOAD .BIN"}
                </button>
              </div>
              {latestStable.checksum && (
                <div className="num mt-2 truncate border-t border-border pt-2 text-[9px] text-muted-foreground">
                  sha256 {latestStable.checksum}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-border bg-card/40 px-3.5 py-3 text-[11.5px] leading-relaxed text-muted-foreground">
              No stable build yet. Publish the .bin from your last build and mark it stable — that file is what every
              Cardputer downloads from here.
            </div>
          )}

          {error && (
            <p className="border-l-2 border-down/50 bg-down/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-down">
              {error}
            </p>
          )}

          {releases === null ? (
            <div className="h-28 animate-pulse rounded-md border border-border bg-card" />
          ) : releases.length === 0 ? (
            <p className="rounded-md border border-border bg-card px-3.5 py-3 text-[11.5px] leading-relaxed text-muted-foreground">
              The registry is empty. Build the sketch with flash.sh, then publish the .bin on the left.
            </p>
          ) : (
            <div className="overflow-hidden rounded-md border border-border bg-card">
              <div className="divide-y divide-border/70">
                {releases.map((release) => (
                  <ReleaseRow
                    key={release.id}
                    release={release}
                    installedTag={installedTag}
                    downloading={pulling}
                    onDownload={pull}
                    onChannel={setChannel}
                    onDelete={remove}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}