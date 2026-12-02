import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { ensureDevice } from "@/lib/device";
import { buildAgentScript, buildReadBack, agentPort } from "@/lib/launcherBridge";
import CodeBlock from "@/components/device/CodeBlock";
import LauncherSettings from "@/components/launcher/LauncherSettings";
import AgentApps from "@/components/launcher/AgentApps";
import { Download } from "lucide-react";

const FALLBACK = {
  launcher_host: "172.20.10.2",
  launcher_user: "admin",
  launcher_pass: "launcher",
  launcher_path: "/nightheron.txt",
  launcher_agent: "http://127.0.0.1:8765",
};

const HOPS = [
  ["Dashboard", "click launch here"],
  ["Local agent", "holds the device session"],
  ["Launcher 3.0", "reboots into the app"],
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
          launcher_agent: record.launcher_agent || FALLBACK.launcher_agent,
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
    ? buildAgentScript({
        host: form.launcher_host,
        user: form.launcher_user,
        password: form.launcher_pass,
        port: agentPort(form.launcher_agent),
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
        launcher_agent: form.launcher_agent.trim() || FALLBACK.launcher_agent,
      });
      setDevice(updated);
      setMessage("Saved. Download the agent again to pick up the changes.");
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
    link.download = "nightheron_agent.py";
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
          Launcher control
        </h1>
        <p className="mt-2 max-w-[70ch] font-body text-[12.5px] italic leading-snug text-muted-foreground">
          Lists the apps installed on a device running B/Morecelli&apos;s Launcher 3.0 and switches the device straight
          into the one you pick.
        </p>
        <div className="mt-3 border-t-2 border-border" />
        <div className="mt-[2px] border-t border-primary/25" />
      </div>

      {error && (
        <div className="mb-4 border border-down/40 bg-down/10 px-3.5 py-2.5 text-[12.5px] text-down">{error}</div>
      )}

      <div className="grid min-w-0 gap-6 lg:grid-cols-[1.5fr_1fr]">
        <section className="min-w-0 space-y-6">
          <AgentApps agentUrl={form.launcher_agent} />

          <div className="min-w-0 border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
              <h2 className="label-xs">Local agent</h2>
              <button
                onClick={download}
                className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
              >
                <Download className="h-3 w-3" /> DOWNLOAD .PY
              </button>
            </div>
            <div className="space-y-3 p-4">
              <CodeBlock code={script} label="Copy agent script" />
              <ol className="list-decimal space-y-1 pl-5 text-[11.5px] leading-relaxed text-muted-foreground">
                <li>
                  Save the file as <span className="num">nightheron_agent.py</span> on a computer on the device&apos;s Wi-Fi.
                </li>
                <li>
                  Run <span className="num">python3 nightheron_agent.py</span> and leave the window open.
                </li>
                <li>Come back to this page — the apps appear above and launch with one click.</li>
              </ol>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                The same process also keeps{" "}
                <span className="num text-foreground">{form.launcher_path || "/nightheron.txt"}</span> on the SD card
                refreshed with the {device?.symbols?.length || 0} tickers from your Device bridge.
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
            <h2 className="label-xs">How it connects</h2>
            <div className="mt-2 divide-y divide-border/60">
              {HOPS.map(([name, detail], i) => (
                <div key={name} className="flex items-baseline justify-between gap-2 py-1.5">
                  <span className="text-[11.5px] text-foreground">
                    <span className="num pr-1.5 text-muted-foreground">{i + 1}</span>
                    {name}
                  </span>
                  <span className="shrink-0 font-body text-[10.5px] text-muted-foreground">{detail}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              This dashboard is served over HTTPS while the Launcher answers on plain HTTP inside your Wi-Fi, so the
              browser cannot call the device itself. The agent talks to both sides.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}