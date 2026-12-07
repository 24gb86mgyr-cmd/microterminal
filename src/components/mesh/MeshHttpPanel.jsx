import React, { useMemo, useState } from "react";
import { Loader2, Plug, PlugZap, Send } from "lucide-react";
import useMeshtasticHttp from "@/hooks/useMeshtasticHttp";
import MeshHttpThread from "@/components/mesh/MeshHttpThread";
import { hexNode, nodeName } from "@/lib/meshtastic";

const STATUS = {
  idle: { label: "OFF", tone: "text-muted-foreground" },
  probing: { label: "PROBING", tone: "text-alert" },
  live: { label: "LIVE", tone: "text-up" },
  error: { label: "STOPPED", tone: "text-down" },
};

// The node's own HTTP API, spoken directly: no bridge, no agent. This is the
// transport the firmware documents for browser clients, so the desk can talk to
// a Meshtastic radio that is already on Wi-Fi.
export default function MeshHttpPanel() {
  const api = useMeshtasticHttp();
  const [draft, setDraft] = useState("");
  const chip = STATUS[api.status] || STATUS.idle;
  const live = api.status === "live";

  const names = useMemo(() => {
    const map = {};
    api.nodes.forEach((node) => {
      map[node.num] = nodeName(node, node.num);
    });
    return map;
  }, [api.nodes]);

  async function submit(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    try {
      await api.sendText(body);
      setDraft("");
    } catch {
      /* the hook already put the reason on screen */
    }
  }

  return (
    <section className="mt-5 overflow-hidden rounded-md border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">Meshtastic HTTP API · direct</h2>
        <span className={`num flex items-center gap-1.5 text-[10px] ${chip.tone}`}>
          <span className={`h-1.5 w-1.5 ${live ? "bg-up" : api.status === "error" ? "bg-down" : "bg-muted-foreground/60"}`} />
          {chip.label}
          {api.latency !== null && live ? ` · ${api.latency} ms` : ""}
        </span>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3.5 py-2.5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (live) api.disconnect();
            else api.connect(api.host);
          }}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5"
        >
          <input
            value={api.host}
            onChange={(event) => api.setHost(event.target.value)}
            placeholder="192.168.1.42 or meshtastic.local"
            aria-label="Meshtastic node address"
            disabled={live}
            className="num h-7 min-w-[190px] flex-1 rounded-[3px] border border-border bg-card px-2 text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={api.status === "probing"}
            className={`flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-[10px] font-semibold tracking-[0.1em] disabled:opacity-50 ${
              live ? "keycap text-muted-foreground" : "keycap-primary"
            }`}
          >
            {api.status === "probing" ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : live ? (
              <PlugZap className="h-3 w-3" />
            ) : (
              <Plug className="h-3 w-3" />
            )}
            {live ? "DISCONNECT" : "CONNECT"}
          </button>
        </form>

        <span className="num shrink-0 text-[9.5px] text-muted-foreground">
          {api.myNodeNum ? `me ${hexNode(api.myNodeNum)}` : "no node id"} · {api.nodes.length} nodes · {api.frames} frames
          · {api.polls} polls
        </span>
      </div>

      {api.error && (
        <div className="border-b border-border/70 bg-down/10 px-3.5 py-2 text-[11.5px] leading-relaxed text-down">
          {api.error}
        </div>
      )}

      <MeshHttpThread messages={api.messages} names={names} />

      <form onSubmit={submit} className="flex items-center gap-1.5 border-t border-border px-3.5 py-2.5">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Broadcast on the primary channel"
          aria-label="Message to broadcast"
          disabled={!live}
          className="h-7 min-w-0 flex-1 rounded-[3px] border border-border bg-card px-2 text-[11.5px] text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!live || api.sending}
          className="keycap flex h-7 items-center gap-1 px-2 text-[10px] tracking-[0.1em] text-muted-foreground disabled:opacity-40"
        >
          {api.sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} SEND
        </button>
      </form>

      <p className="border-t border-border/70 px-3.5 py-2 text-[9.5px] leading-relaxed text-muted-foreground">
        <span className="num text-foreground">PUT /api/v1/toradio</span> (one ToRadio,{" "}
        <span className="num">application/x-protobuf</span>) · <span className="num">GET /api/v1/fromradio</span> (one
        FromRadio per request, drained in a loop). Wi-Fi must be up on the node; the desk has to be on the same network.
        {api.configured ? " Config dump complete." : ""}
      </p>
    </section>
  );
}