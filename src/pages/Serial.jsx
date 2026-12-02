import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { CornerDownLeft, Download, Eraser, ExternalLink, ListPlus } from "lucide-react";
import useSerialPort from "@/hooks/useSerialPort";
import SerialControls from "@/components/serial/SerialControls";
import SerialLog from "@/components/serial/SerialLog";

const QUICK = ["HELP", "PING", "TAPE", "IDX"];

export default function Serial() {
  const {
    supported,
    connected,
    blocked,
    granted,
    baud,
    setBaud,
    lines,
    error,
    connect,
    disconnect,
    send,
    clear,
  } = useSerialPort();
  const [command, setCommand] = useState("");
  const [history, setHistory] = useState([]);
  const [cursor, setCursor] = useState(-1);
  const [pushError, setPushError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const text = command.trim();
    if (!text) return;
    const ok = await send(text);
    if (ok) {
      setHistory((prev) => [...prev, text].slice(-40));
      setCursor(-1);
      setCommand("");
    }
  }

  function recall(event) {
    if (!history.length) return;
    if (event.key === "ArrowUp") {
      event.preventDefault();
      const next = cursor < 0 ? history.length - 1 : Math.max(0, cursor - 1);
      setCursor(next);
      setCommand(history[next]);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      if (cursor < 0) return;
      const next = cursor + 1;
      if (next >= history.length) {
        setCursor(-1);
        setCommand("");
      } else {
        setCursor(next);
        setCommand(history[next]);
      }
    }
  }

  async function pushWatchlist() {
    setPushError("");
    try {
      const page = await base44.entities.Watchlist.list({ sort: "created_date", limit: 1 });
      const symbols = (page.items || [])[0]?.symbols || [];
      if (!symbols.length) {
        setPushError("No watchlist symbols to send yet.");
        return;
      }
      await send(`SYMS ${symbols.slice(0, 12).join(",")}`);
    } catch (err) {
      setPushError("Could not read the watchlist.");
    }
  }

  function openOwnTab() {
    window.open(window.location.href, "_blank", "noopener,noreferrer");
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

      {supported && blocked && (
        <div className="mb-4 border border-primary/40 bg-primary/10 px-3.5 py-2.5 text-[12.5px] text-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1">
              This embedded preview frame blocks USB serial, so no port can open here. Open this page in
              its own tab, then press <span className="not-italic">Connect port</span>.
            </span>
            <button
              type="button"
              onClick={openOwnTab}
              className="flex shrink-0 items-center gap-1.5 border border-primary bg-primary px-2.5 py-1.5 text-[10px] font-medium tracking-[0.12em] text-primary-foreground transition-opacity hover:opacity-90"
            >
              <ExternalLink className="h-3 w-3" /> OPEN IN NEW TAB
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 border border-down/40 bg-down/10 px-3.5 py-2 text-[12px] text-down">
          {error}
        </div>
      )}

      <SerialControls
        connected={connected}
        granted={granted}
        baud={baud}
        onBaud={setBaud}
        onConnect={connect}
        onDisconnect={disconnect}
        onChangePort={() => connect(true)}
      />

      <div className="mt-3">
        <SerialLog lines={lines} />
      </div>

      <form onSubmit={submit} className="mt-3 flex flex-wrap items-center gap-2">
        <input
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          onKeyDown={recall}
          placeholder={connected ? "Type a command and press enter" : "Connect a port to send commands"}
          aria-label="Serial command"
          disabled={!connected}
          className="num h-9 w-full min-w-0 shrink-0 border border-border bg-card px-2.5 text-[12px] text-foreground placeholder:font-body placeholder:text-[12px] placeholder:italic placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none disabled:opacity-50 sm:w-auto sm:flex-1"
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

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="label-xs mr-1">Commands</span>
        {QUICK.map((text) => (
          <button
            key={text}
            type="button"
            disabled={!connected}
            onClick={() => send(text)}
            className="num border border-border px-2 py-1 text-[10px] tracking-[0.1em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
          >
            {text}
          </button>
        ))}
        <button
          type="button"
          disabled={!connected}
          onClick={pushWatchlist}
          className="flex items-center gap-1.5 border border-border px-2 py-1 text-[10px] tracking-[0.1em] text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-40"
        >
          <ListPlus className="h-3 w-3" /> SYMS FROM WATCHLIST
        </button>
        {pushError && <span className="text-[11px] text-down">{pushError}</span>}
      </div>

      <p className="mt-3 font-body text-[11.5px] italic text-muted-foreground">
        The browser asks which port to open the first time — on macOS pick the{" "}
        <span className="num not-italic">/dev/cu.usbmodem…</span> entry (it may read “USB JTAG/serial
        debug unit”), then Reconnect reuses it. On Linux, grant access first with{" "}
        <span className="num not-italic">sudo setfacl -m u:$USER:rw /dev/ttyACM0</span>. Press ↑ to
        recall a command. Nothing is uploaded anywhere; the log stays in this tab.
      </p>
    </main>
  );
}