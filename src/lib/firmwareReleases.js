// Compiled firmware binaries: the browser cannot run the ESP32 compiler, so the
// build script produces the .bin and this app stores, checksums and serves it.

import { base44 } from "@/api/base44Client";

export const MAX_BYTES = 8 * 1024 * 1024;

export function cleanTag(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function fmtBytes(bytes) {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function stamp(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

export async function sha256Hex(file) {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

// Signs the stored binary and hands it to the browser as a download.
export async function downloadRelease(release) {
  const { signed_url } = await base44.integrations.Core.CreateFileSignedUrl({
    file_uri: release.binary_uri,
    expires_in: 300,
  });
  const link = document.createElement("a");
  link.href = signed_url;
  link.download = release.binary_name || "firmware.bin";
  link.target = "_blank";
  link.rel = "noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}