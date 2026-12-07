import React from "react";
import { hexNode } from "@/lib/meshtastic";

const timeOf = (value) => new Date(value).toLocaleTimeString("en-US", { hour12: false });

// One decoded TEXT_MESSAGE_APP packet per row, straight off the node's
// FromRadio stream — no local echo, so what is shown is what the radio heard.
export default function MeshHttpThread({ messages, names }) {
  if (!messages.length) {
    return (
      <div className="px-3.5 py-6">
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          Nothing heard yet. The node's FromRadio stream is polled every 3 s — packets appear here as they arrive, and
          only <span className="num text-foreground">TEXT_MESSAGE_APP</span> frames become messages.
        </p>
      </div>
    );
  }

  return (
    <div className="max-h-[300px] space-y-2 overflow-auto px-3.5 py-3">
      {messages.map((message) => (
        <div key={message.key} className="rounded-sm border border-border/70 bg-secondary/40 px-2.5 py-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="num truncate text-[10px] text-foreground">
              {names[message.from] || hexNode(message.from)}
            </span>
            <span className="num shrink-0 text-[9.5px] text-muted-foreground">
              {timeOf(message.at)}
              {typeof message.snr === "number" ? ` · ${message.snr.toFixed(1)} dB` : ""}
              {typeof message.hops === "number" ? ` · ${message.hops} hop` : ""}
              {message.viaMqtt ? " · mqtt" : ""}
            </span>
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-snug text-foreground">{message.text}</p>
        </div>
      ))}
    </div>
  );
}