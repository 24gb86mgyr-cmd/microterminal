import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { HardDriveDownload } from "lucide-react";
import ReleaseUpload from "@/components/firmware/ReleaseUpload";
import ReleaseRow from "@/components/firmware/ReleaseRow";

// The registry and the flasher's picker are the same list: a row selects the
// build, and the flash panel below installs or downloads what is selected.
export default function ReleaseList({ releases, installedTag, selectedId, onSelect, onReload, defaultTag }) {
  const [error, setError] = useState("");

  async function setChannel(release, channel) {
    try {
      await base44.entities.FirmwareRelease.update(release.id, { channel });
      setError("");
      onReload();
    } catch (err) {
      setError(err?.message || "Could not change the channel.");
    }
  }

  async function remove(release) {
    if (!window.confirm(`Delete ${release.tag} from the registry?`)) return;
    try {
      await base44.entities.FirmwareRelease.delete(release.id);
      setError("");
      onReload();
    } catch (err) {
      setError(err?.message || "Could not delete the release.");
    }
  }

  return (
    <section className="mt-6 min-w-0">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <HardDriveDownload className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="font-heading text-[15px] font-semibold tracking-[-0.01em] text-foreground">Releases</h2>
        </div>
        <span className="num text-[10px] text-muted-foreground">
          {releases === null ? "loading" : `${releases.length} released`}
        </span>
      </div>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <ReleaseUpload defaultTag={defaultTag} onPublished={onReload} />

        <div className="min-w-0 space-y-2.5">
          {error && (
            <p className="border-l-2 border-down/50 bg-down/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-down">
              {error}
            </p>
          )}

          {releases === null ? (
            <div className="h-28 animate-pulse rounded-md border border-border bg-card" />
          ) : releases.length === 0 ? (
            <p className="rounded-md border border-border bg-card px-3.5 py-3 text-[11.5px] text-muted-foreground">
              No releases yet — publish the .bin above.
            </p>
          ) : (
            <div className="overflow-hidden rounded-md border border-border bg-card">
              <div className="divide-y divide-border/70">
                {releases.map((release) => (
                  <ReleaseRow
                    key={release.id}
                    release={release}
                    installedTag={installedTag}
                    selected={release.id === selectedId}
                    onSelect={onSelect}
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