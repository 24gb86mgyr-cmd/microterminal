import { useCallback, useEffect, useRef, useState } from "react";
import { ESPLoader, Transport } from "esptool-js";
import { base44 } from "@/api/base44Client";
import { APP_OFFSET, BAUD, USB_SERIAL_FILTERS, checkAppImage, md5Hex } from "@/lib/espFlash";

const clock = () => new Date().toLocaleTimeString("en-US", { hour12: false });

// The flasher's whole state machine: registry, chosen image, port, progress.
// One click does everything: the browser shows the Mac's own port prompt, the
// chosen board is connected, checked, written, verified and restarted.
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

  // Always ask. The browser shows the Mac's own list of serial ports, so the
  // board that gets written is the one the person picked: a second ESP board
  // plugged into the same Mac looks identical, and a remembered port could be it.
  // This must be the first thing a click does: the prompt needs the click.
  async function choosePort() {
    if (!supported) {
      throw new Error("This browser cannot reach USB serial. Safari and Firefox cannot: open this page in Chrome or Edge.");
    }
    setPhase("choose");
    try {
      return await navigator.serial.requestPort({ filters: USB_SERIAL_FILTERS });
    } catch (err) {
      if (err?.name === "SecurityError") {
        setBlocked(true);
        throw new Error("The preview frame blocks USB serial — open this page in its own tab to flash.");
      }
      if (err?.name === "NotFoundError") {
        throw new Error("No port chosen — press Flash again and pick the board's port (usbmodem…).");
      }
      throw err;
    }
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

  // Turn the library's wording into what to do next.
  function friendly(err) {
    const message = err?.message || "The flash failed.";
    if (/did not answer|failed to connect|timed out|timeout|sync|no serial data|could not open|failed to open/i.test(message)) {
      return "The board did not answer. Hold the G0 side button while you unplug and replug the USB cable, let go, then press Flash and pick the port again.";
    }
    if (/md5/i.test(message)) {
      return "The board's flash did not match the image after writing. Press Flash again; if it repeats, try another USB cable or port.";
    }
    return message;
  }

  // A caller may name the build to write (the one-click run publishes first and
  // flashes that release); otherwise the selected one is used.
  const flash = useCallback(async (target, device) => {
    if (busyRef.current) return { ok: false, error: "A flash is already running." };
    const chosen = target || release;
    busyRef.current = true;
    setError("");
    setProgress({ written: 0, total: 0 });

    let transport = null;
    try {
      const port = await choosePort();
      const info = port.getInfo?.() || {};
      say(
        info.usbVendorId
          ? `port chosen · ${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)}`
          : "port chosen",
        "info"
      );

      // The image is read and checked before the board is touched.
      setPhase("port");
      const bytes = await imageBytes(target, chosen);
      checkAppImage(bytes);
      say(`image ${(bytes.length / 1024).toFixed(0)} KB · checked`, "info");

      const relay = (data) => {
        const text = String(data).replace(/\s+/g, " ").trim();
        // Per-block progress lines would bury the log; the bar shows them.
        if (!text || /^Writing at 0x/i.test(text) || /^[.\-_]+$/.test(text)) return;
        say(text, "info");
      };
      transport = new Transport(port, false);
      const loader = new ESPLoader({
        transport,
        baudrate: BAUD,
        romBaudrate: BAUD,
        terminal: { clean() {}, writeLine: relay, write: relay },
      });

      const chip = await loader.main();
      say(`connected · ${chip}`, "ok");

      // A second ESP board on the same Mac looks identical in the port list, so
      // confirm it is the S3 before a single byte is written.
      if (!/ESP32-S3/i.test(chip)) {
        throw new Error(
          `That port is a ${String(chip).split(" ")[0]}, not the Cardputer's ESP32-S3. Nothing was written: press Flash and pick the other port.`
        );
      }

      setPhase("write");
      await loader.writeFlash({
        fileArray: [{ data: bytes, address: APP_OFFSET }],
        flashSize: "keep",
        flashMode: "keep",
        flashFreq: "keep",
        eraseAll: false,
        compress: true,
        reportProgress: (_index, written, total) => setProgress({ written, total }),
        // Reads the flash back as an MD5 and compares: success means it landed.
        calculateMD5Hash: md5Hex,
      });

      setPhase("reboot");
      await loader.after("hard_reset");

      // Record the build before announcing the finish, so a page reading the
      // device on "done" already sees the new version.
      await remember(chosen, device);
      setPhase("done");
      say("flashed and verified — the board is restarting", "ok");
      return { ok: true };
    } catch (err) {
      const message = friendly(err);
      setPhase("error");
      setError(message);
      // A blocked frame fails the same way every attempt: the alert says it once,
      // so the log does not fill with identical lines.
      if (!/preview frame blocks/i.test(message)) say(message, "down");
      return { ok: false, error: message };
    } finally {
      try {
        await transport?.disconnect();
      } catch {
        /* the board restarted before the port could be released */
      }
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
