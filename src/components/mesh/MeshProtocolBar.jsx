import React from "react";
import { Usb, RadioTower, WifiOff } from "lucide-react";
import { MESH_PROTOCOL_LIST } from "@/lib/mesh";

const TONE = {
  usb: { label: "USB serial", icon: Usb, cls: "text-up" },
  relay: { label: "C5 bridge", icon: RadioTower, cls: "text-primary" },
  offline: { label: "No link", icon: WifiOff, cls: "text-muted-foreground" },
};

export default function MeshProtocolBar({
  protocol,
  onProtocol,
  transport,
  readiness,
  usbOpen,
  usbAvailable,
  blocked,
  onConnect,
  onDisconnect,
}) {
  const tone = TONE[transport] || TONE.offline;
  const Icon = tone.icon;
  const linked = readiness?.adapter === "linked";

  return (
    <section className="panel flex flex-wrap items-center gap-2 px-3 py-2.5">
      <div className="flex items-center gap-0.5 rounded-sm border border-border bg-secondary p-0.5">
        {MESH_PROTOCOL_LIST.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onProtocol(item.id)}
            className={`rounded-[2px] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
              protocol === item.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.name}
          </button>
        ))}
      </div>

      <span className="keycap flex items-center gap-1.5 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em]">
        <Icon className={`h-3 w-3 ${tone.cls}`} />
        <span className={tone.cls}>{tone.label}</span>
      </span>

      <span className="hidden items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground md:flex">
        adapter <span className={linked ? "text-up" : "text-alert"}>{readiness?.adapter || "unknown"}</span>
        <span className="text-border">/</span>
        <span className="num normal-case tracking-normal">{readiness?.radio || "radio unknown"}</span>
      </span>

      <div className="ml-auto flex items-center gap-1.5">
        {usbAvailable && !usbOpen && (
          <button
            type="button"
            onClick={onConnect}
            className="keycap keycap-primary px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em]"
          >
            Connect USB
          </button>
        )}
        {usbOpen && (
          <button
            type="button"
            onClick={onDisconnect}
            className="keycap px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground"
          >
            Close port
          </button>
        )}
        {blocked && (
          <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-alert">Open in its own tab for USB</span>
        )}
        {!usbAvailable && !blocked && (
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground sm:inline">
            USB needs Chrome or Edge
          </span>
        )}
      </div>
    </section>
  );
}