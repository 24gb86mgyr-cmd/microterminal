import React from "react";
import { Link } from "react-router-dom";
import { Terminal } from "lucide-react";
import { MESH_LINE_LIMIT } from "@/lib/mesh";

const VERBS = [
  ["MESH SYNC <proto>", "Select Meshtastic or MeshCore, then report status and tables"],
  ["MESH STATUS", "Adapter, radio, node and channel counts"],
  ["MESH SEND CH <n> <text>", "Post to one channel"],
  ["MESH SEND DM <id> <text>", "Direct message to one node"],
  ["MESH DRAIN", "Flush inbound frames — the relay's receive path"],
];

export default function MeshContract({ info }) {
  return (
    <section className="panel overflow-hidden">
      <header className="flex items-baseline justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="title-hand flex items-center gap-1.5">
          <Terminal className="h-3 w-3 text-primary/80" /> Firmware contract
        </h2>
        <Link to="/firmware" className="text-[11px] text-muted-foreground hover:text-primary">
          Build
        </Link>
      </header>
      <div className="px-3.5 py-3">
        <dl className="space-y-1.5">
          {VERBS.map(([verb, detail]) => (
            <div key={verb} className="flex flex-wrap items-baseline gap-x-2">
              <dt className="num shrink-0 text-[10.5px] text-foreground">{verb}</dt>
              <dd className="text-[10.5px] leading-snug text-muted-foreground">{detail}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 border-t border-border pt-2.5 text-[10.5px] leading-relaxed text-muted-foreground">
          The board answers one line per event and never claims a delivery it did not see. {info.name} allows{" "}
          <span className="num text-foreground">{info.maxChars}</span> characters per message inside a{" "}
          <span className="num text-foreground">{MESH_LINE_LIMIT} B</span> console line. The radio adapter is compiled
          into the sketch: until one is linked the board answers{" "}
          <span className="num text-foreground">MESH ERR adapter not linked</span> instead of pretending a frame left.
        </p>
      </div>
    </section>
  );
}