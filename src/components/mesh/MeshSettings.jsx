import React, { useEffect, useState } from "react";
import { Check, Loader2, Radio, RefreshCw } from "lucide-react";
import { MESH_PRESETS, MESH_REGIONS, presetOf, regionOf } from "@/lib/mesh";

const CONTROL =
  "w-full rounded-sm border border-input bg-secondary/50 px-2 py-1.5 text-[11.5px] text-foreground outline-none transition-colors focus:border-primary/60";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="label-xs block pb-1">{label}</span>
      {children}
    </label>
  );
}

// Provisioning for the radio the adapter drives. The values are stored on the
// device record and written into the sketch on export; the board reports what it
// actually holds with MESH CONFIG, so this panel is never the only witness.
export default function MeshSettings({ settings, onSave, saving, onProbe, canProbe }) {
  const [draft, setDraft] = useState(settings);
  const [readback, setReadback] = useState("");
  const [reading, setReading] = useState(false);
  const [failure, setFailure] = useState("");

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const region = regionOf(draft.region);
  const preset = presetOf(draft.preset);
  const set = (key) => (event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }));

  const save = async () => {
    setFailure("");
    try {
      await onSave(draft);
    } catch (error) {
      setFailure(error?.message || "The settings did not save.");
    }
  };

  const read = async () => {
    if (!onProbe) return;
    setReading(true);
    setReadback("");
    try {
      setReadback((await onProbe()) || "No answer from the board.");
    } finally {
      setReading(false);
    }
  };

  return (
    <section className="panel mt-5 overflow-hidden">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border px-3.5 py-2.5">
        <h2 className="title-hand flex items-center gap-1.5">
          <Radio className="h-3 w-3 text-primary/80" /> Radio settings
        </h2>
        <p className="text-[10.5px] text-muted-foreground">
          {region.label} ·{" "}
          <span className="num">
            {region.freq.toFixed(3)} MHz SF{preset.sf} BW{preset.bw}
          </span>
        </p>
      </header>

      <div className="grid gap-3 px-3.5 py-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Node name">
          <input className={`${CONTROL} num`} value={draft.node_name} onChange={set("node_name")} maxLength={20} />
        </Field>
        <Field label="Region">
          <select className={CONTROL} value={draft.region} onChange={set("region")}>
            {MESH_REGIONS.map((row) => (
              <option key={row.id} value={row.id}>
                {row.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Preset">
          <select className={CONTROL} value={draft.preset} onChange={set("preset")}>
            {MESH_PRESETS.map((row) => (
              <option key={row.id} value={row.id}>
                {row.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Channel name">
          <input
            className={`${CONTROL} num`}
            value={draft.channel_name}
            onChange={set("channel_name")}
            maxLength={16}
          />
        </Field>
        <Field label="PSK (base64)">
          <input
            className={`${CONTROL} num`}
            value={draft.psk}
            onChange={set("psk")}
            placeholder="none"
            maxLength={64}
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-3.5 py-2.5">
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="keycap keycap-primary flex items-center gap-1.5 px-2.5 py-1 text-[11px] disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
          {saving ? "Saving" : dirty ? "Save" : "Saved"}
        </button>
        <button
          type="button"
          onClick={read}
          disabled={!canProbe || reading}
          className="keycap flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-muted-foreground disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${reading ? "animate-spin" : ""}`} /> Read board
        </button>
        {failure ? (
          <p className="text-[10.5px] leading-snug text-down">{failure}</p>
        ) : (
          <p className="text-[10.5px] leading-snug text-muted-foreground">
            Written into the R02.2 sketch on export. The adapter applies them on boot;{" "}
            <span className="num">MESH CONFIG</span> prints what the board holds.
          </p>
        )}
      </div>

      {readback && (
        <pre className="num max-h-28 overflow-auto border-t border-border bg-screen px-3.5 py-2 text-[10.5px] leading-relaxed text-screen-foreground">
          {readback}
        </pre>
      )}
    </section>
  );
}