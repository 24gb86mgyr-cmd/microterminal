import React from "react";

function Row({ item, active, unread, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(item.key)}
      className={`flex w-full items-baseline gap-2 rounded-[3px] px-1.5 py-1.5 text-left transition-colors ${
        active ? "bg-accent" : "hover:bg-secondary"
      }`}
    >
      <span className="min-w-0 flex-1">
        <span
          className={`block truncate font-mono text-[11px] tracking-[0.02em] ${
            active ? "text-foreground" : "text-muted-foreground"
          }`}
        >
          {item.kind === "ch" ? "# " : "› "}
          {item.name}
        </span>
        <span className="num block truncate text-[9px] text-muted-foreground/70">{item.meta}</span>
      </span>
      {unread > 0 && (
        <span className="num shrink-0 rounded-full bg-primary px-1.5 text-[9px] font-medium text-primary-foreground">
          {unread}
        </span>
      )}
    </button>
  );
}

export default function MeshConversationList({ conversations, selectedKey, onSelect, unread, protocol }) {
  return (
    <section className="panel overflow-hidden">
      <header className="flex items-baseline justify-between border-b border-border px-3 py-2">
        <h2 className="title-hand">Conversations</h2>
        <span className="label-xs">{protocol}</span>
      </header>
      <div className="max-h-[430px] overflow-y-auto p-1.5">
        <p className="label-xs px-1.5 pb-1 pt-1">Channels</p>
        {conversations.channels.map((item) => (
          <Row
            key={item.key}
            item={item}
            active={item.key === selectedKey}
            unread={unread[item.key] || 0}
            onSelect={onSelect}
          />
        ))}
        <p className="label-xs px-1.5 pb-1 pt-3">Direct</p>
        {conversations.nodes.map((item) => (
          <Row
            key={item.key}
            item={item}
            active={item.key === selectedKey}
            unread={unread[item.key] || 0}
            onSelect={onSelect}
          />
        ))}
        {!conversations.nodes.length && (
          <p className="px-1.5 pb-1 text-[10.5px] leading-relaxed text-muted-foreground/80">
            No nodes heard yet. A sync lists every peer the radio reports.
          </p>
        )}
      </div>
    </section>
  );
}