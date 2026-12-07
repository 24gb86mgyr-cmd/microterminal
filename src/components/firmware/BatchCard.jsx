import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Play, SkipForward, Square, Usb } from "lucide-react";
import { base44 } from "@/api/base44Client";

const TONE = {
  current: "border-up/40 text-up",
  behind: "border-alert/40 text-alert",
  next: "border-primary/50 text-primary",
  done: "border-up/40 text-up",
  failed: "border-down/40 text-down",
  skipped: "border-border text-muted-foreground",
};

const WORD = {
  current: "CURRENT",
  behind: "BEHIND",
  next: "NEXT",
  done: "DONE",
  failed: "FAILED",
  skipped: "SKIPPED",
};

// Step four: the same flash, walked across every board on the desk. One USB port
// means one board at a time, so this is a queue rather than a parallel write —
// each press flashes the board in the cursor and records the build against that
// device, not against whichever record happened to be first.
export default function BatchCard({ flasher }) {
  const { release, busy, supported } = flasher;
  const [devices, setDevices] = useState(null);
  const [picked, setPicked] = useState([]);
  const [queue, setQueue] = useState([]);
  const [cursor, setCursor] = useState(0);
  const [results, setResults] = useState({});
  const [note, setNote] = useState("");
  const seeded = useRef(false);

  const load = useCallback(async () => {
    try {
      const page = await base44.entities.Device.list({ sort: "-created_date", limit: 50 });
      setDevices(page.items || []);
    } catch {
      setDevices([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // First read decides the default selection: every board not already on the
  // chosen build. After that the operator's own picks win.
  useEffect(() => {
    if (seeded.current || !devices || !release) return;
    seeded.current = true;
    setPicked(devices.filter((device) => device.installed_tag !== release.tag).map((device) => device.id));
  }, [devices, release]);

  const armed = queue.length > 0;
  const current = armed && cursor < queue.length ? devices?.find((device) => device.id === queue[cursor]) : null;
  const finished = armed && cursor >= queue.length;
  const doneCount = queue.filter((id) => results[id] === "done").length;

  useEffect(() => {
    if (finished) load();
  }, [finished, load]);

  const behind = useMemo(
    () => (devices || []).filter((device) => !release || device.installed_tag !== release.tag),
    [devices, release]
  );

  function toggle(id) {
    if (armed) return;
    setPicked((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function start() {
    if (!picked.length || !release) return;
    setQueue(picked);
    setCursor(0);
    setResults({});
    setNote("");
  }

  function stop() {
    setQueue([]);
    setCursor(0);
    setResults({});
    setNote("");
    load();
  }

  async function step() {
    if (!current || !release || busy) return;
    setNote("");
    const result = await flasher.flash(release, current);
    if (result.ok) {
      setResults((prev) => ({ ...prev, [current.id]: "done" }));
      setDevices((prev) =>
        (prev || []).map((device) =>
          device.id === current.id
            ? { ...device, installed_tag: release.tag, installed_version: release.version || device.installed_version }
            : device
        )
      );
      setCursor((value) => value + 1);
    } else {
      setResults((prev) => ({ ...prev, [current.id]: "failed" }));
      setNote(result.error || "The flash failed — check the cable, then press again.");
    }
  }

  function skip() {
    if (!current) return;
    setResults((prev) => ({ ...prev, [current.id]: "skipped" }));
    setCursor((value) => value + 1);
    setNote("");
  }

  function stateOf(device) {
    if (results[device.id]) return results[device.id];
    if (armed && current && current.id === device.id) return "next";
    if (release && device.installed_tag === release.tag) return "current";
    return "behind";
  }

  return (
    <section className="rounded-md border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <h2 className="label-xs">4 · Batch</h2>
        <span className="num truncate text-[10px] text-muted-foreground">
          {!release
            ? "no release selected"
            : armed
            ? `${doneCount} / ${queue.length} flashed · ${release.tag}`
            : `${behind.length} of ${(devices || []).length} behind · ${release.tag}`}
        </span>
      </header>

      <div className="p-4">
        {devices === null ? (
          <div className="h-16 animate-pulse rounded-sm bg-secondary/40" />
        ) : devices.length === 0 ? (
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            No device records yet — add each board on the Device page and it will appear here with the build it last
            took.
          </p>
        ) : (
          <>
            <div className="overflow-hidden rounded-sm border border-border">
              <div className="divide-y divide-border/70">
                {devices.map((device) => {
                  const state = stateOf(device);
                  const checked = armed ? queue.includes(device.id) : picked.includes(device.id);
                  return (
                    <label
                      key={device.id}
                      className={`flex items-center gap-2.5 px-3 py-2 ${
                        armed && current && current.id === device.id ? "bg-primary/5" : ""
                      } ${armed ? "cursor-default" : "cursor-pointer"}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={armed}
                        onChange={() => toggle(device.id)}
                        className="h-3.5 w-3.5 shrink-0 accent-primary disabled:opacity-60"
                        aria-label={`Include ${device.name || "device"}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] text-foreground">{device.name || "Cardputer"}</span>
                        <span className="num block truncate text-[9.5px] text-muted-foreground">
                          {device.host || "—"} · {device.installed_tag || "no build"}
                        </span>
                      </span>
                      <span
                        className={`num shrink-0 rounded-sm border bg-card px-1.5 py-0.5 text-[8.5px] uppercase tracking-[0.1em] ${
                          TONE[state] || TONE.behind
                        }`}
                      >
                        {WORD[state] || "BEHIND"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {!armed && (
                <button
                  type="button"
                  onClick={() => setPicked(behind.map((device) => device.id))}
                  className="keycap rounded-sm px-2.5 py-1.5 text-[9.5px] tracking-[0.1em] text-muted-foreground hover:text-foreground"
                >
                  SELECT BEHIND
                </button>
              )}
              <span className="num text-[9.5px] text-muted-foreground">
                {armed ? `${cursor < queue.length ? cursor + 1 : queue.length} of ${queue.length}` : `${picked.length} selected`}
              </span>
            </div>

            {finished ? (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-sm border border-up/40 bg-up/10 px-2.5 py-2">
                <span className="num flex items-center gap-1.5 text-[10px] text-up">
                  <Check className="h-3 w-3" /> batch complete · {doneCount} flashed
                </span>
                <button
                  type="button"
                  onClick={stop}
                  className="keycap rounded-sm px-2 py-1 text-[9px] tracking-[0.1em] text-muted-foreground"
                >
                  CLOSE
                </button>
              </div>
            ) : armed ? (
              <div className="mt-2 space-y-1.5">
                <button
                  type="button"
                  onClick={step}
                  disabled={busy || !current || !supported}
                  className="keycap-primary flex w-full items-center justify-center gap-2 rounded-sm px-3 py-2.5 text-[11px] font-semibold tracking-[0.14em] disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Usb className="h-3.5 w-3.5" />}
                  {busy ? "FLASHING…" : `FLASH ${(current?.name || "BOARD").toUpperCase()}`}
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={skip}
                    disabled={busy || !current}
                    className="keycap flex flex-1 items-center justify-center gap-1.5 rounded-sm px-2 py-1.5 text-[9.5px] tracking-[0.1em] text-muted-foreground disabled:opacity-50"
                  >
                    <SkipForward className="h-3 w-3" /> SKIP
                  </button>
                  <button
                    type="button"
                    onClick={stop}
                    disabled={busy}
                    className="keycap flex flex-1 items-center justify-center gap-1.5 rounded-sm px-2 py-1.5 text-[9.5px] tracking-[0.1em] text-muted-foreground disabled:opacity-50"
                  >
                    <Square className="h-3 w-3" /> STOP
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={start}
                disabled={!picked.length || !release || !supported}
                className="keycap mt-2 flex w-full items-center justify-center gap-2 rounded-sm px-3 py-2.5 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" /> START BATCH · {picked.length}
              </button>
            )}

            {note && (
              <p className="mt-2 border-l-2 border-down/50 bg-down/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-down">
                {note}
              </p>
            )}

            <p className="mt-2 text-[9.5px] leading-relaxed text-muted-foreground">
              One USB port, so the queue flashes one board per press: plug in the board marked NEXT, press, and the
              build is written back to that device. {supported ? "" : "This browser has no USB serial — use Chrome or Edge on a desktop."}
            </p>
          </>
        )}
      </div>
    </section>
  );
}