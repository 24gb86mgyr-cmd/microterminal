import React from "react";
import { RefreshCw, RadioTower, Usb, WifiOff } from "lucide-react";
import useMeshChat from "@/hooks/useMeshChat";
import MeshProtocolBar from "@/components/mesh/MeshProtocolBar";
import MeshConversationList from "@/components/mesh/MeshConversationList";
import MeshThread from "@/components/mesh/MeshThread";
import MeshComposer from "@/components/mesh/MeshComposer";
import MeshContract from "@/components/mesh/MeshContract";
import MeshSettings from "@/components/mesh/MeshSettings";
import MeshHttpPanel from "@/components/mesh/MeshHttpPanel";
import C5MeshCard from "@/components/mesh/C5MeshCard";
import useDevice from "@/hooks/useDevice";

const timeOf = (value) => new Date(value).toLocaleTimeString("en-US", { hour12: false });

const TRANSPORT = {
  usb: { label: "USB serial", icon: Usb },
  relay: { label: "C5 bridge", icon: RadioTower },
  offline: { label: "No link", icon: WifiOff },
};

export default function Mesh() {
  const mesh = useMeshChat();
  const { device } = useDevice();
  const info = mesh.info;
  const transport = TRANSPORT[mesh.transport];
  const TransportIcon = transport.icon;
  const offline = mesh.transport === "offline";
  const adapterMissing = mesh.readiness && mesh.readiness.adapter !== "linked";

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-20 pt-7 sm:px-8">
      <div className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-[24px] font-semibold leading-none tracking-[-0.015em] text-foreground sm:text-[27px]">
              Mesh chat
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 font-body text-[12.5px] leading-snug text-muted-foreground">
              <span>R02.2 unified firmware</span>
              <span className="text-border">/</span>
              <span className="flex items-center gap-1">
                <TransportIcon className="h-3 w-3" /> {transport.label}
              </span>
              <span className="text-border">/</span>
              <span>{info.name}</span>
              {mesh.lastSync && (
                <>
                  <span className="text-border">/</span>
                  <span className="num">synced {timeOf(mesh.lastSync)}</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={mesh.refresh}
            disabled={mesh.syncing || offline}
            className="keycap flex shrink-0 items-center gap-1.5 px-2.5 py-1.5 text-[11px] text-muted-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${mesh.syncing ? "animate-spin" : ""}`} />
            {mesh.syncing ? "Syncing" : "Re-sync"}
          </button>
        </div>
        <div className="mt-3 border-t border-border" />
      </div>

      <MeshProtocolBar
        protocol={mesh.protocol}
        onProtocol={mesh.setProtocol}
        transport={mesh.transport}
        readiness={mesh.readiness}
        usbOpen={mesh.serial.connected}
        usbAvailable={mesh.serial.supported}
        blocked={mesh.serial.blocked}
        onConnect={() => mesh.serial.connect()}
        onDisconnect={() => mesh.serial.disconnect()}
      />

      {mesh.error && (
        <div className="mt-3 rounded-sm border border-down/30 bg-down/10 px-3.5 py-2 text-[12px] leading-relaxed text-down">
          {mesh.error}
        </div>
      )}

      {offline && (
        <div className="mt-3 rounded-sm border border-alert/30 bg-alert/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-alert">
          No transport. Open the Cardputer on USB, or let the board poll the C5 bridge — the desk queues every line
          either way, and nothing is sent twice.
        </div>
      )}

      {mesh.lastSync && !mesh.readiness && !offline && (
        <div className="mt-3 rounded-sm border border-alert/30 bg-alert/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-alert">
          The board answered no mesh status. Flash the R02.2 build from the Firmware page — this desk speaks the MESH
          verb contract only, and nothing is sent until the board answers it.
        </div>
      )}

      {adapterMissing && !offline && (
        <div className="mt-3 rounded-sm border border-alert/30 bg-alert/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-alert">
          The board reports <span className="num">adapter {mesh.readiness.adapter}</span>. The R02.2 console is live, but
          no mesh radio adapter is compiled into this build — messages will be refused, not silently dropped.
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[236px_minmax(0,1fr)]">
        <MeshConversationList
          conversations={mesh.conversations}
          selectedKey={mesh.selected?.key}
          onSelect={mesh.select}
          unread={mesh.unread}
          protocol={mesh.protocol}
        />

        <div className="panel flex min-h-[520px] flex-col overflow-hidden">
          <MeshThread conversation={mesh.selected} messages={mesh.thread} onClear={mesh.clearThread} />
          <MeshComposer
            onSend={mesh.send}
            limit={info.maxChars}
            busy={mesh.sending}
            disabled={offline}
            hint={info.ack}
            target={mesh.selected ? mesh.selected.name : "the mesh"}
          />
        </div>
      </div>

      <MeshHttpPanel />

      <MeshSettings
        settings={mesh.settings}
        onSave={mesh.saveSettings}
        saving={mesh.saving}
        onProbe={() => mesh.probe("MESH CONFIG")}
        canProbe={!offline}
      />

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <MeshContract info={info} />

        <section className="panel overflow-hidden">
          <header className="border-b border-border px-3.5 py-2.5">
            <h2 className="title-hand">Transports</h2>
          </header>
          <div className="space-y-2.5 px-3.5 py-3 text-[11px] leading-relaxed text-muted-foreground">
            <p>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">USB serial</span> —
              preferred when a port is open. The board answers in milliseconds and prints every frame it hears, so
              inbound traffic lands as it arrives.
            </p>
            <p>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">C5 bridge</span> — used
              whenever no port is open. Lines are queued for the board's next poll (≤ 2.5 s) and inbound frames are
              drained on a 12 s cycle. Delivery is reported by the board, never assumed.
            </p>
            <p>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-foreground">{info.name}</span> —{" "}
              {info.blurb}
            </p>
            <p className="border-t border-border pt-2.5">
              Meshtastic and MeshCore are separate radios and separate conversations. This desk does not bridge between
              them and never forwards a frame from one to the other.
            </p>
          </div>
        </section>

        <div className="lg:col-span-2">
          <C5MeshCard device={device} />
        </div>
      </div>
    </main>
  );
}