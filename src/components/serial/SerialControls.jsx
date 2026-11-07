import React from "react";
import { Plug, Unplug } from "lucide-react";

const BAUDS = [9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600];

export default function SerialControls({ connected, baud, onBaud, onConnect, onDisconnect }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border border-border bg-card px-3 py-2.5">
      <button
        type="button"
        onClick={connected ? onDisconnect : onConnect}
        className={`flex items-center gap-1.5 px-3 py-1.5 text-[12px] transition-colors ${
          connected
            ? "border border-down/50 text-down hover:bg-down/10"
            : "border border-primary bg-primary text-primary-foreground hover:opacity-90"
        }`}
      >
        {connected ? <Unplug className="h-3.5 w-3.5" /> : <Plug className="h-3.5 w-3.5" />}
        {connected ? "Disconnect" : "Connect port"}
      </button>

      <label className="flex items-center gap-2 text-[11.5px] text-muted-foreground">
        Baud
        <select
          value={baud}
          onChange={(e) => onBaud(Number(e.target.value))}
          disabled={connected}
          className="num border border-border bg-background px-1.5 py-1 text-[11.5px] text-foreground focus:border-primary/60 focus:outline-none disabled:opacity-50"
        >
          {BAUDS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>

      <span className="ml-auto flex items-center gap-2 text-[11.5px] text-muted-foreground">
        <span className={`h-1.5 w-1.5 ${connected ? "bg-up" : "bg-muted-foreground/60"}`} />
        {connected ? "Port open" : "No port"}
      </span>
    </div>
  );
}