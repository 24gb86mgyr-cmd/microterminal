import React, { useCallback, useEffect, useState } from "react";
import { agentApps, agentLaunch, agentPing } from "@/lib/launcherAgent";
import { Play, RefreshCw } from "lucide-react";

export default function AgentApps({ agentUrl }) {
  const [state, setState] = useState("checking");
  const [apps, setApps] = useState([]);
  const [version, setVersion] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setState("checking");
    setError("");
    const ping = await agentPing(agentUrl);
    if (!ping.ok) {
      setApps([]);
      setState("offline");
      return;
    }
    const res = await agentApps(agentUrl);
    if (!res.ok) {
      setApps([]);
      setError(res.error || "");
      setState("offline");
      return;
    }
    setApps(res.data.apps || []);
    setVersion(res.data.version || "");
    setState("online");
  }, [agentUrl]);

  useEffect(() => {
    load();
  }, [load]);

  async function launch(app) {
    setBusy(app.label);
    setNote("");
    setError("");
    const res = await agentLaunch(agentUrl, app.label);
    setBusy("");
    if (res.ok) {
      setNote(`Launcher is switching to ${app.name || app.label}. The device restarts into it.`);
    } else {
      setError(res.error || "The device refused the launch.");
    }
  }

  const dot = state === "online" ? "bg-up" : state === "checking" ? "bg-primary" : "bg-down";
  const statusText = state === "online" ? "AGENT ONLINE" : state === "checking" ? "CHECKING" : "AGENT OFFLINE";

  return (
    <div className="min-w-0 border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
          <h2 className="label-xs">Device apps</h2>
          <span className="num text-[9px] tracking-[0.12em] text-muted-foreground">{statusText}</span>
          {version && <span className="num text-[9px] text-muted-foreground">v{version}</span>}
        </div>
        <button
          onClick={load}
          className="flex items-center gap-1.5 border border-border px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
        >
          <RefreshCw className="h-3 w-3" /> RESCAN
        </button>
      </div>

      <div className="p-4">
        {state === "offline" && (
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            No agent answering at <span className="num text-foreground">{agentUrl}</span>. Start the agent script below
            on a computer joined to the device&apos;s Wi-Fi, then press rescan.
            {error && <span className="block pt-1 text-[11px] text-down">{error}</span>}
          </p>
        )}

        {state === "online" && apps.length === 0 && (
          <p className="text-[12px] text-muted-foreground">The Launcher reports no installed apps yet.</p>
        )}

        {apps.length > 0 && (
          <div className="divide-y divide-border/60">
            {apps.map((app) => (
              <div key={app.label} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] text-foreground">{app.name || app.label}</div>
                  <div className="num truncate text-[10px] text-muted-foreground">{app.label}</div>
                </div>
                <button
                  onClick={() => launch(app)}
                  disabled={busy === app.label}
                  className="flex shrink-0 items-center gap-1.5 border border-primary/45 px-2.5 py-1 font-mono text-[10px] tracking-[0.1em] text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
                >
                  <Play className="h-3 w-3" />
                  {busy === app.label ? "SENDING" : "LAUNCH"}
                </button>
              </div>
            ))}
          </div>
        )}

        {note && <p className="mt-2 text-[11.5px] leading-relaxed text-up">{note}</p>}
      </div>
    </div>
  );
}