// Builds the Night Heron export package from the one firmware: the unified
// R02.2 sketch (console, C5 bridge and the tape), the script that compiles it
// into a flashable binary, and a manifest recording what the build was made
// from. There is no second sketch to keep in step.

import { NIGHT_HERON } from "@/lib/nightHeron";
import { LAB_VERSION } from "@/lib/lab";
import { buildSaFirmware, TAPE_SYMBOLS } from "@/lib/saFirmware";
import { buildPioFlasher, PIO_INI } from "@/lib/pioProject";
import { buildBlePeer } from "@/lib/bleFirmware";
import { buildC5Firmware, C5_SKETCH_NAME } from "@/lib/c5Firmware";

const SYMBOL = /^[A-Z0-9.^=-]{1,12}$/;

export function cleanSymbols(list) {
  const out = (Array.isArray(list) ? list : [])
    .map((symbol) => String(symbol || "").trim().toUpperCase())
    .filter((symbol) => SYMBOL.test(symbol));
  return out.length ? Array.from(new Set(out)).slice(0, 12) : TAPE_SYMBOLS.slice(0, 12);
}

export function cleanRefresh(value) {
  return Math.min(3600, Math.max(10, Math.round(Number(value) || 15)));
}

export function exportTag(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `nh-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(
    date.getMinutes()
  )}${pad(date.getSeconds())}`;
}

export function buildSketch({ deviceKey, refreshSeconds, tag, generatedAt, mesh }) {
  const sketch = buildSaFirmware({ deviceKey, refreshSeconds: cleanRefresh(refreshSeconds), mesh });
  const head = `// NIGHT HERON export ${tag} · ${NIGHT_HERON.build} · generated ${generatedAt}`;
  return `${head}\n${sketch}`;
}

export function buildManifest({ symbols, refreshSeconds, deviceKey, feedUrl, tag, generatedAt, binName }) {
  return JSON.stringify(
    {
      tag,
      generated_at: generatedAt,
      firmware: NIGHT_HERON.build,
      verified_baseline: NIGHT_HERON.verified,
      env: NIGHT_HERON.env,
      board: "m5stack-stamps3",
      transport: NIGHT_HERON.protocol,
      desk: `Night Heron Lab ${LAB_VERSION}`,
      settings: {
        symbols: cleanSymbols(symbols),
        refresh_seconds: cleanRefresh(refreshSeconds),
        feed_url: feedUrl || null,
        device_key_tail: deviceKey ? String(deviceKey).slice(-6) : null,
      },
      files: ["nightheron.ino", "ble_peer.ino", C5_SKETCH_NAME, "flash.sh", "platformio.ini", "manifest.json"],
      binary: binName || "nightheron.bin",
    },
    null,
    2
  );
}

export function buildExport(input) {
  const generatedAt = new Date().toISOString();
  const tag = exportTag(new Date(generatedAt));
  const settings = { ...input, tag, generatedAt };
  const sketch = buildSketch(settings);
  const binName = `${tag}.bin`;

  return {
    tag,
    binName,
    generatedAt,
    files: [
      {
        name: "nightheron.ino",
        code: sketch,
        note: "The one unified sketch — console, C5 bridge and tape — with this desk's key and refresh interval baked in. The NFC and BLE sections switch themselves off when their libraries are missing, so it compiles as-is; install M5UnitUnified + M5UnitUnifiedNFC to turn the NFC bench on.",
      },
      {
        name: "flash.sh",
        code: buildPioFlasher({ sketch, tag }),
        note: `macOS flasher. Self-contained: it writes platformio.ini and the sketch, installs PlatformIO if it is missing, compiles, flashes the Cardputer over USB and leaves ${binName} with its SHA-256 — publish that file below.`,
      },
      {
        name: "ble_peer.ino",
        code: buildBlePeer(),
        note: "The receiver for the direct link: flash it on a second Cardputer and it draws the tape streamed over BLE — no Wi-Fi and no C5 bridge between the two boards.",
      },
      {
        name: C5_SKETCH_NAME,
        code: buildC5Firmware({
          deviceKey: settings.deviceKey,
          ssid: settings.wifiSsid,
          pass: settings.wifiPass,
          baseUrl: settings.baseUrl,
          refreshSeconds: settings.refreshSeconds,
        }),
        note: "The C5's own firmware: Wi-Fi, the UART relay the Cardputer talks to, telemetry and the NH-C5 BLE slave. Build it as a separate ESP32-C5 project — it carries this desk's Wi-Fi and key, so treat it as a credential.",
      },
      {
        name: "platformio.ini",
        code: PIO_INI,
        note: "The same project flash.sh builds, for opening the folder in VS Code with the PlatformIO extension.",
      },
      {
        name: "manifest.json",
        code: buildManifest({ ...settings, binName }),
        note: "Provenance for the build — what it was generated from and when.",
      },
    ],
  };
}