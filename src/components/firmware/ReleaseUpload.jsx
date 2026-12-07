import React, { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Upload } from "lucide-react";
import { NIGHT_HERON } from "@/lib/nightHeron";
import { SA_VERSION } from "@/lib/saConsole";
import { cleanTag, fmtBytes, MAX_BYTES, sha256Hex } from "@/lib/firmwareReleases";

const field =
  "mt-1 h-9 w-full rounded-sm border border-border bg-background px-2.5 text-[12px] text-foreground focus:border-primary/60 focus:outline-none";

export default function ReleaseUpload({ defaultTag, onPublished }) {
  const inputRef = useRef(null);
  const touched = useRef(false);
  const [file, setFile] = useState(null);
  const [version, setVersion] = useState(SA_VERSION);
  const [tag, setTag] = useState(defaultTag || "");
  const [channel, setChannel] = useState("canary");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!touched.current && defaultTag) setTag(defaultTag);
  }, [defaultTag]);

  function pick(event) {
    const next = event.target.files && event.target.files[0];
    setFile(next || null);
    setError("");
  }

  async function publish(event) {
    event.preventDefault();
    if (!file) {
      setError("Choose the compiled .bin first.");
      return;
    }
    if (!/\.bin$/i.test(file.name)) {
      setError("Only the compiled .bin is accepted.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`Keep the binary under ${fmtBytes(MAX_BYTES)}.`);
      return;
    }
    const tagValue = cleanTag(tag);
    if (!tagValue) {
      setError("Give the release a tag, e.g. nh-20261205-184900.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const checksum = await sha256Hex(file);
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      await base44.entities.FirmwareRelease.create({
        tag: tagValue,
        version: version.trim() || SA_VERSION,
        channel,
        firmware: NIGHT_HERON.build,
        binary_name: file.name,
        binary_uri: file_uri,
        binary_bytes: file.size,
        checksum,
        notes: notes.trim(),
        built_at: new Date().toISOString(),
      });
      setFile(null);
      setNotes("");
      touched.current = false;
      if (inputRef.current) inputRef.current.value = "";
      onPublished();
    } catch (err) {
      setError(err?.message || "The binary could not be published.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={publish} className="rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <h3 className="label-xs">Publish a binary</h3>
        <span className="num text-[10px] text-muted-foreground">{NIGHT_HERON.build.toUpperCase()}</span>
      </div>

      <div className="space-y-3 p-4">
        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".bin,application/octet-stream"
            onChange={pick}
            className="sr-only"
            aria-label="Compiled firmware binary"
          />
          <button
            type="button"
            onClick={() => inputRef.current && inputRef.current.click()}
            className="keycap flex w-full items-center justify-center gap-1.5 rounded-sm px-2.5 py-2 text-[10px] tracking-[0.12em] text-muted-foreground"
          >
            <Upload className="h-3.5 w-3.5" /> {file ? "REPLACE FILE" : "CHOOSE .BIN"}
          </button>
          <p className="num mt-1 truncate text-[10px] text-muted-foreground">
            {file ? `${file.name} · ${fmtBytes(file.size)}` : "the file flash.sh writes, or the IDE's exported binary"}
          </p>
        </div>

        <label className="block">
          <span className="text-[11px] text-muted-foreground">Firmware version</span>
          <input
            value={version}
            onChange={(event) => setVersion(event.target.value)}
            placeholder="R02.2"
            aria-label="Firmware version"
            className={`${field} num`}
          />
        </label>

        <label className="block">
          <span className="text-[11px] text-muted-foreground">Release tag</span>
          <input
            value={tag}
            onChange={(event) => {
              touched.current = true;
              setTag(event.target.value);
            }}
            placeholder="nh-20261205-184900"
            aria-label="Release tag"
            className={`${field} num`}
          />
        </label>

        <div>
          <span className="text-[11px] text-muted-foreground">Channel</span>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            {[
              { key: "canary", label: "CANARY" },
              { key: "stable", label: "STABLE" },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setChannel(option.key)}
                className={`rounded-sm border px-2 py-1.5 font-mono text-[9.5px] tracking-[0.12em] transition-colors ${
                  channel === option.key
                    ? "border-primary/60 bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="text-[11px] text-muted-foreground">Notes</span>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={2}
            placeholder="what changed in this build"
            aria-label="Release notes"
            className="mt-1 w-full resize-none rounded-sm border border-border bg-background px-2.5 py-2 text-[12px] leading-relaxed text-foreground focus:border-primary/60 focus:outline-none"
          />
        </label>

        {error && (
          <p className="border-l-2 border-down/50 bg-down/10 px-2 py-1.5 text-[11px] leading-relaxed text-down">{error}</p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="keycap-primary flex w-full items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-[10.5px] font-medium tracking-[0.12em] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          {busy ? "UPLOADING & CHECKSUMMING" : "PUBLISH RELEASE"}
        </button>
        <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
          Stored privately, served only through a signed link from this page.
        </p>
      </div>
    </form>
  );
}