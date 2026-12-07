import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { BAUD, EspFlasher } from "@/lib/espFlash";

const clock = () => new Date().toLocaleTimeString("en-US", { hour12: false });

// Espressif's own USB-JTAG, plus the common USB-UART bridges on dev boards.
const USB_SERIAL_VENDORS = [0x303a, 0x10c4, 0x1a86, 0x0403, 0x2e8a];

// The flasher's whole state machine: registry, chosen image, port, progress.
export default function useFlasher() {
  const supported = typeof navigator !== "undefined" && "serial" in navigator;

  const [releases, setReleases] = useState(null);
  const [releaseId, setReleaseId] = useState("");
  const [file, setFile] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [progress, setProgress] = useState({ written: 0, total: 0 });
  const [log, setLog] = useState([]);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);

  const portRef = useRef(null);
  const busyRef = useRef(false);

  const say = useCallback((text, tone = "muted") => {
    setLog((prev) => [...prev.slice(-300), { id: `${Date.now()}-${Math.random()}`, at: clock(), text, tone }]);
  }, []);

  const load = useCallback(async () => {
    try {
      const page = await base44.entities.FirmwareRelease.list({ sort: "-created_date", limit: 50 });
      const items = page.items || [];
      setReleases(items);
      setReleaseId((prev) => prev || (items.find((item) => item.channel === "stable") || items[0])?.id || "");
    } catch (err) {
      setReleases([]);
      setError(err?.message || "Could not read the release registry.");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const release = (releases || []).find((item) => item.id === releaseId) || null;
  const busy = phase !== "idle" && phase !== "done" && phase !== "error";

  const chooseFile = useCallback((picked) => {
    setFile(picked || null);
    if (picked) say(`local image ${picked.name}`, "info");
  }, [say]);

  // A release and a local file are two sources for the same image: picking one
  // drops the other so the panel never flashes something it did not show.
  const selectRelease = useCallback((id) => {
    setReleaseId(id);
    setFile(null);
  }, []);

  async function openPort() {
    if (!supported) throw new Error("This browser cannot reach USB serial. Use Chrome or Edge on a desktop.");
    let port = portRef.current;
    if (!port) {
      try {
        const known = (await navigator.serial.getPorts()) || [];
        port =
          known.find((candidate) => USB_SERIAL_VENDORS.includes(candidate.getInfo?.().usbVendorId)) ||
          known[0] ||
          (await navigator.serial.requestPort());
      } catch (err) {
        if (err?.name === "SecurityError") {
          setBlocked(true);
          throw new Error("The preview frame blocks USB serial — open this page in its own tab to flash.");
        }
        if (err?.name === "NotFoundError") throw new Error("No port chosen.");
        throw err;
      }
      portRef.current = port;
    }
    // Bounded: a port that never becomes readable must fail loudly, not hang the
    // button in "a flash is already running" forever.
    for (let attempt = 0; !port.readable; attempt++) {
      if (attempt >= 4) {
        portRef.current = null;
        throw new Error("The port would not open — unplug the board, plug it back in, then press Flash again.");
      }
      try {
        await port.open({ baudRate: BAUD });
      } catch (err) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
    return port;
  }

  async function imageBytes(explicit, chosen) {
    // The one-click run names the release it just published and writes exactly
    // that; the panel keeps letting a locally picked file win.
    if (!explicit && file) return new Uint8Array(await file.arrayBuffer());
    if (!chosen) throw new Error("Pick a release or a local .bin first.");
    const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({
      file_uri: chosen.binary_uri,
      expires_in: 300,
    });
    const response = await fetch(signed_url);
    if (!response.ok) throw new Error(`The release could not be read (${response.status}).`);
    return new Uint8Array(await response.arrayBuffer());
  }

  // The board that was just flashed is the one this record describes: keep the
  // installed build current so the tracker can mark it without a manual step. A
  // batch names the device it wrote, so a queue never stamps the wrong board.
  async function remember(target, device) {
    if (!target) return;
    try {
      const record = device?.id ? device : (await base44.entities.Device.list({ limit: 1 })).items?.[0];
      if (!record?.id) return;
      await base44.entities.Device.update(record.id, {
        installed_version: target.version || "",
        installed_tag: target.tag || "",
      });
      say(`${record.name || "device"} now records ${target.version || target.tag}`, "info");
    } catch {
      say("could not record the installed build on the device", "muted");
    }
  }

  // A caller may name the build to write (the one-click run publishes first and
  // flashes that release); otherwise the selected one is used.
  const flash = useCallback(async (target, device) => {
    if (busyRef.current) return { ok: false, error: "A flash is already running." };
    const chosen = target || release;
    busyRef.current = true;
    setError("");
    setPhase("port");
    setProgress({ written: 0, total: 0 });

    let flasher = null;
    try {
      const port = await openPort();
      const info = port.getInfo?.() || {};
      const id = info.usbVendorId
        ? ` · ${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)}`
        : "";
      say(`port open at 115200${id}`, "info");

      flasher = new EspFlasher(port, { log: (text) => say(text, "info") });
      await flasher.start();

      await flasher.enterBootloader();

      const bytes = await imageBytes(target, chosen);
      say(`image ${(bytes.length / 1024).toFixed(0)} KB`, "info");

      await flasher.flash(bytes, {
        onPhase: setPhase,
        onProgress: (written, total) => setProgress({ written, total }),
      });

      // Record the build before announcing the finish, so a page reading the
      // device on "done" already sees the new version.
      await remember(chosen, device);
      setPhase("done");
      say("flashed — the board is restarting", "ok");
      return { ok: true };
    } catch (err) {
      const message = err?.message || "The flash failed.";
      setPhase("error");
      setError(message);
      // A blocked frame fails the same way every attempt: the alert says it once,
      // so the log does not fill with identical lines.
      if (!/preview frame blocks/i.test(message)) say(message, "down");
      return { ok: false, error: message };
    } finally {
      try {
        await flasher?.close();
      } catch {
        /* the board rebooted before the port could be released */
      }
      portRef.current = null;
      busyRef.current = false;
    }
  }, [say, release, file]);

  const reset = useCallback(() => {
    setPhase("idle");
    setError("");
    setProgress({ written: 0, total: 0 });
  }, []);

  return {
    supported,
    blocked,
    releases,
    release,
    releaseId,
    selectRelease,
    file,
    chooseFile,
    phase,
    busy,
    progress,
    log,
    error,
    flash,
    reset,
    reload: load,
  };
}