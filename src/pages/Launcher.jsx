import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { ensureDevice } from "@/lib/device";
import { buildBridgeScript, buildReadBack } from "@/lib/launcherBridge";
import CodeBlock from "@/components/device/CodeBlock";
import LauncherSettings from "@/components/launcher/LauncherSettings";
import { Download } from "lucide-react";

const FALLBACK = {
  launcher_host: "172.20.10.2",
  launcher_user: "admin",
  launcher_pass: "launcher",
  launcher_path: "/tapline.txt",
};

const ENDPOINTS = [
  ["POST", "/login", "session cookie"],
  ["GET", "/systeminfo", "version, SD space, apps"],
  ["POST", "/editfile?name=", "writes the quote file"],
  ["GET", "/editfile?name=", "reads it back"],
];

export default function Launcher() {
  const [device, setDevice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState(FALLBACK);

  useEffect(() => {
    let alive = true;
    ensureDevice()
      .then((record) => {
        if (!alive) return;
        setDevice(record);
        setForm({
          launcher_host: record.launcher_host || FALLBACK.launcher_host,
          launcher_user: record.launcher_user || FALLBACK.launcher_user,
          launcher_pass: record.launcher_pass || FALLBACK.launcher_pass,
          launcher_path: record.launcher_path || FALLBACK.launcher_path,
        });
      })
      .catch(() => alive && setError("Could not load your device record."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const feedUrl = device ? `${window.location.origin}/functions/deviceFeed?key=${device.device_key}` : "";

  const script = device
    ? buildBridgeScript({
        host: form.launcher_host,
        user: form.launcher_user,
        password: form.launcher_pass,
        remotePath: form.launcher_path,
        feedUrl,
        interval: device.refresh_seconds || 15,
      })
    : "";

  const readBack = buildReadBack(form);

  function change(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setMessage("");
  }

  async function save(event) {
    event.preventDefault();
    if (!device) return;
    setSaving(true);
    setError("");
    try {
      const updated = await base44.entities.Device.update(device.id, {
        launcher_host: form.launcher_host.trim() || FALLBACK.launcher_host,
        launcher_user: form.launcher_user.trim() || FALLBACK.launcher_user,
        launcher_pass: form.launcher_pass || FALLBACK.launcher_pass,
        launcher_path: form.launcher_path.trim() || FALLBACK.launcher_path,
      });
      setDevice(updated);
      setMessage("Saved. Download the script again to pick up the changes.");
    } catch (err) {
      setError("Could not save those settings.");
    } finally {
      setSaving(false);
    }
  }

  function download() {
    const blob = new Blob([script], { type: "text/x-python" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tapline_bridge.py";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8">
        <div className="h-6 w-48 animate-pulse bg-secondary" />
        <div className="mt-6 h-64 animate-pulse border border-border bg-card" />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-16 pt-7 sm:px-8">
      <div className="mb-5">
        <h1 className="font-heading text-[27px] leading-none tracking-tight text-foreground sm:text-[32px]">
          Launcher bridge
        </h1>
        <p className="mt-2 max-w-[70ch] font-body text-[12.5px] italic leading-snug text-muted-foreground">
          Pushes your quote rows onto the SD card of a device running B/Morecelli&apos;s Launcher 3.0, through the
          Launcher&apos;s own web interface.
        </p>
        <div className="mt-3 border-t-2 border-border" />
        <div className="mt-[2px] border-t border-primary/25" />
      </div>

      {error && (
        <div className="mb-4 border border-down/40 bg-down/10 px-3.5 py-2.5 text-[12.5px] text-down">{error}</div>
      )}

      <div className="grid min-w-0 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="min-w-0 space-y-6">
          <div className="min-w-0 border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
              <h2 className="label-xs">Bridge script</h2>
              <button
                onClick={download}
                className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                <Download className="h-3 w-3" /> DOWNLOAD .PY
              </button>
            </div>
            <div className="space-y-3 p-4">
              <CodeBlock code={script} label="Copy bridge script" />
              <ol className="list-decimal space-y-1 pl-5 text-[11.5px] leading-relaxed text-muted-foreground">
                <li>Save the file as <span className="num">tapline_bridge.py</span> on a computer on the device&apos;s Wi-Fi.</li>
                <li>
                  Run <span className="num">python3 tapline_bridge.py --once</span> to try one push.
                </li>
                <li>
                  Drop <span className="num">--once</span> to keep it updating every {device?.refresh_seconds || 15}s.
                </li>
              </ol>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                The file follows the {device?.symbols?.length || 0} tickers on your Device bridge, laid out for a small
                screen. Point a Launcher text viewer at{" "}
                <span className="num text-foreground">{form.launcher_path || "/tapline.txt"}</span> to see it on the device.
              </p>
            </div>
          </div>

          <div className="min-w-0 border border-border bg-card">
            <div className="border-b border-border px-4 py-2.5">
              <h2 className="label-xs">Read the file back</h2>
            </div>
            <div className="space-y-2 p-4">
              <CodeBlock code={readBack} label="Copy curl" />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Logs in, then prints what the device currently holds — the quickest way to confirm a push landed.
              </p>
            </div>
          </div>
        </section>

        <aside className="min-w-0 space-y-6">
          <LauncherSettings values={form} onChange={change} onSave={save} saving={saving} message={message} />

          <div className="border border-border bg-card p-4">
            <h2 className="label-xs">Why a script</h2>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
              This dashboard is served over HTTPS while the Launcher answers on plain HTTP inside your local network, so
              a browser tab blocks the call outright. The script runs next to the device and hops between both sides.
            </p>
            <h2 className="label-xs mt-4">Endpoints used</h2>
            <div className="mt-2 divide-y divide-border/60">
              {ENDPOINTS.map(([method, path, purpose]) => (
                <div key={method + path} className="flex items-baseline justify-between gap-2 py-1.5">
                  <span className="num text-[10.5px] text-foreground">
                    {method} <span className="text-muted-foreground">{path}</span>
                  </span>
                  <span className="shrink-0 font-body text-[10.5px] text-muted-foreground">{purpose}</span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}