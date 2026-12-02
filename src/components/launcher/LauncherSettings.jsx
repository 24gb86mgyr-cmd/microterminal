import React from "react";

const FIELDS = [
  { key: "launcher_host", label: "Launcher address", hint: "172.20.10.2" },
  { key: "launcher_user", label: "Web UI user", hint: "admin" },
  { key: "launcher_pass", label: "Web UI password", hint: "launcher", type: "password" },
  { key: "launcher_path", label: "File on the SD card", hint: "/nightheron.txt" },
  { key: "launcher_agent", label: "Agent address", hint: "http://127.0.0.1:8765" },
];

export default function LauncherSettings({ values, onChange, onSave, saving, message }) {
  return (
    <form onSubmit={onSave} className="border border-border bg-card p-4">
      <h2 className="label-xs">Launcher settings</h2>

      {FIELDS.map((field) => (
        <label key={field.key} className="mt-3 block">
          <span className="text-[11px] text-muted-foreground">{field.label}</span>
          <input
            value={values[field.key] || ""}
            onChange={(e) => onChange(field.key, e.target.value)}
            type={field.type || "text"}
            aria-label={field.label}
            placeholder={field.hint}
            className="num mt-1 h-9 w-full border border-border bg-background px-2.5 text-[12px] text-foreground focus:border-primary/60 focus:outline-none"
          />
        </label>
      ))}

      <button
        type="submit"
        disabled={saving}
        className="mt-4 w-full bg-primary px-3 py-2 text-[11px] font-medium tracking-[0.12em] text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {saving ? "SAVING…" : "SAVE SETTINGS"}
      </button>

      {message && <p className="mt-2 text-center text-[10.5px] text-muted-foreground">{message}</p>}

      <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
        Default Launcher login is <span className="num">admin</span> / <span className="num">launcher</span>. These
        values stay on your own device record and are written into the script you download.
      </p>
    </form>
  );
}