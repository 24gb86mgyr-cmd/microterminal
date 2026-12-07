import React, { useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { downloadRelease, publishRelease } from "@/lib/firmwareReleases";
import { exportTag } from "@/lib/firmwareExport";
import { SA_VERSION } from "@/lib/saConsole";
import ReleaseRow from "@/components/firmware/ReleaseRow";

// Step two: the compiled binaries. One list, one upload — a .bin dropped here is
// published as stable with the tag stamped now, so it is immediately flashable.
export default function ReleasesCard({ releases, releaseId, installedTag, onSelect, onReload }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function publish(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      await publishRelease({
        file,
        version: SA_VERSION,
        tag: exportTag(),
        channel: "stable",
        notes: "published from the firmware page",
      });
      onReload();
    } catch (err) {
      setError(err?.message || "That binary could not be published.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section className="rounded-md border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <h2 className="label-xs">2 · Release</h2>
        <span className="num text-[10px] text-muted-foreground">
          {releases === null ? "loading" : `${releases.length} published`}
        </span>
      </header>

      <div className="p-4">
        {releases === null ? (
          <div className="h-16 animate-pulse rounded-sm bg-secondary/40" />
        ) : releases.length === 0 ? (
          <p className="text-[11.5px] text-muted-foreground">
            No binary yet — run flash.sh from the package, then publish the .bin here.
          </p>
        ) : (
          <div className="overflow-hidden rounded-sm border border-border">
            <div className="divide-y divide-border/70">
              {releases.map((release) => (
                <ReleaseRow
                  key={release.id}
                  release={release}
                  selected={release.id === releaseId}
                  installed={Boolean(installedTag) && installedTag === release.tag}
                  onSelect={onSelect}
                  onDownload={() => downloadRelease(release)}
                />
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="mt-2 border-l-2 border-down/50 bg-down/10 px-2 py-1.5 text-[11px] leading-relaxed text-down">
            {error}
          </p>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".bin,application/octet-stream"
          onChange={publish}
          className="hidden"
          aria-label="Compiled firmware binary"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current && inputRef.current.click()}
          className="keycap mt-3 flex w-full items-center justify-center gap-1.5 rounded-sm px-2.5 py-2 text-[10px] tracking-[0.12em] text-muted-foreground disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          {busy ? "PUBLISHING" : "PUBLISH .BIN"}
        </button>
        <p className="mt-1.5 text-center text-[9.5px] text-muted-foreground">
          stored privately · served only through a signed link
        </p>
      </div>
    </section>
  );
}