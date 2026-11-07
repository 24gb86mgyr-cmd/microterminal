import React, { useState } from "react";
import { CornerDownLeft, Download, Eraser } from "lucide-react";
import useSerialPort from "@/hooks/useSerialPort";
import SerialControls from "@/components/serial/SerialControls";
import SerialLog from "@/components/serial/SerialLog";

export default function Serial() {
  const { supported, connected, baud, setBaud, lines, error, connect, disconnect, send, clear } =
    useSerialPort();
  const [command, setCommand] = useState("");

  async function submit(event) {
    event.preventDefault();
    const text = command.trim();
    if (!text) return;
    const ok = await send(text);
    if (ok) setCommand("");
  }

  function saveLog() {
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `serial-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-5 pb-16 pt-7 sm:px-8">
      <div className="mb-5">
        <h1 className="font-heading text-[27px] leading-none tracking-tight text-foreground sm:text-[32px]">
          Serial console
        </h1>
        <p className="mt-2 font-body text-[12.5px] italic leading-snug text-muted-foreground">
          Read the board's log and type straight into it over USB. Chrome or Edge on a desktop.
        </p>
        <div className="mt-3 border-t-2 border-border" />
        <div className="mt-[2px] border-t border-primary/25" />
      </div>

      {!supported && (
        <div className="mb-4 border border-primary/40 bg-primary/10 px-3.5 py-2.5 text-[12.5px] text-foreground">
          This browser has no Web Serial support, so the console cannot open a port. Open the app in
          Chrome or Edge on a computer, then reload.
        </div>
      )}

      {error && (
        <div className="mb-4 border border-down/40 bg-down/10 px-3.5 py-2 text-[12px] text-down">
          {error}
        </div>
      )}

      <SerialControls
        connected={connected}
        baud={baud}
        onBaud={setBaud}
        onConnect={connect}
        onDisconnect={disconnect}
      />

      <div className="mt-3">
        <SerialLog lines={lines} />
      </div>

      <form onSubmit={submit} className="mt-3 flex flex-wrap items-center gap-2">
        <input
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          placeholder={connected ? "Type a command and press enter" : "Connect a port to send commands"}
          aria-label="Serial command"
          disabled={!connected}
          className="num h-9 min-w-0 flex-1 border border-border bg-card px-2.5 text-[12px] text-foreground placeholder:font-body placeholder:text-[12px] placeholder:italic placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!connected || !command.trim()}
          className="flex h-9 items-center gap-1.5 border border-border px-3 text-[12px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
        >
          <CornerDownLeft className="h-3.5 w-3.5" /> Send
        </button>
        <button
          type="button"
          onClick={clear}
          className="flex h-9 items-center gap-1.5 border border-border px-3 text-[12px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
        >
          <Eraser className="h-3.5 w-3.5" /> Clear
        </button>
        <button
          type="button"
          onClick={saveLog}
          disabled={!lines.length}
          className="flex h-9 items-center gap-1.5 border border-border px-3 text-[12px] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" /> Save log
        </button>
      </form>

      <p className="mt-3 font-body text-[11.5px] italic text-muted-foreground">
        The browser asks which port to open — pick the board's USB serial device. On Linux, grant
        access first with <span className="num not-italic">sudo setfacl -m u:$USER:rw /dev/ttyACM0</span>.
        Nothing is uploaded anywhere; the log stays in this tab.
      </p>
    </main>
  );
}