import React from "react";

// The command grammar an instrument answers to, plus the operator notes.
export default function ProtocolCard({ protocol, footer }) {
  return (
    <section className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <h2 className="label-xs">Protocol</h2>
        <span className="num text-[10px] text-muted-foreground">{protocol.status}</span>
      </div>

      <div className="divide-y divide-border/60">
        {protocol.commands.map((command) => (
          <div key={command.cmd} className="px-3.5 py-2">
            <div className="num text-[11px] tracking-[0.06em] text-primary">{command.cmd}</div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{command.detail}</p>
          </div>
        ))}
      </div>

      <div className="border-t border-border/70 px-3.5 py-2.5">
        <ul className="space-y-1 text-[11px] leading-relaxed text-muted-foreground">
          {protocol.notes.map((note) => (
            <li key={note} className="flex gap-1.5">
              <span className="text-primary">·</span>
              <span>{note}</span>
            </li>
          ))}
        </ul>
        {footer && <div className="mt-2">{footer}</div>}
      </div>
    </section>
  );
}