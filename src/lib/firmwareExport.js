// Builds the Night Heron export package: the sketch with the desk's latest Lab
// settings baked in, the script that compiles it into a flashable binary, and a
// manifest recording what the build was made from.

import { NIGHT_HERON } from "@/lib/nightHeron";
import { LAB_VERSION } from "@/lib/lab";
import { buildFirmware, TAPE_SYMBOLS } from "@/lib/taplineFirmware";
import { buildFlashScript } from "@/lib/flashScript";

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

const cstr = (value) => `"${String(value || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

export function buildSketch({ symbols, refreshSeconds, ssid, pass, tag, generatedAt }) {
  const sketch = buildFirmware({ symbols: cleanSymbols(symbols), refreshSeconds: cleanRefresh(refreshSeconds) });
  const head = `// NIGHT HERON export ${tag} · ${NIGHT_HERON.build} · generated ${generatedAt}`;

  return sketch
    .replace("// NIGHT HERON - single-file firmware for the M5Cardputer (ESP32-S3)", head)
    .replace('const char *WIFI_SSID = "your-network";', `const char *WIFI_SSID = ${cstr(ssid)};`)
    .replace('const char *WIFI_PASS = "your-password";', `const char *WIFI_PASS = ${cstr(pass)};`);
}

export function buildManifest({ symbols, refreshSeconds, ssid, deviceKey, feedUrl, tag, generatedAt, binName }) {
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
        wifi_ssid: ssid || null,
        symbols: cleanSymbols(symbols),
        refresh_seconds: cleanRefresh(refreshSeconds),
        feed_url: feedUrl || null,
        device_key_tail: deviceKey ? String(deviceKey).slice(-6) : null,
      },
      files: ["nightheron.ino", "flash.sh", "manifest.json"],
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
        note: "Sketch with this desk's tape, refresh interval and WiFi baked in.",
      },
      {
        name: "flash.sh",
        code: buildFlashScript(sketch, { binOnly: true, tag }),
        note: `Installs the toolchain, compiles the sketch and writes ${binName} with its SHA-256 — publish that file below.`,
      },
      {
        name: "manifest.json",
        code: buildManifest({ ...settings, binName }),
        note: "Provenance for the build — what it was generated from and when.",
      },
    ],
  };
}