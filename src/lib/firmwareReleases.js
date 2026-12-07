// Compiled firmware binaries: the browser cannot run the ESP32 compiler, so the
// build script produces the .bin and this app stores, checksums and serves it.

import { base44 } from "@/api/base44Client";
import { NIGHT_HERON } from "@/lib/nightHeron";
import { SA_VERSION } from "@/lib/saConsole";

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

// The one publish path: validates, checksums, stores and records a binary. Both
// the manual form and the one-click run go through it, so they cannot drift.
export async function publishRelease({ file, version, tag, channel = "canary", notes = "" }) {
  if (!file) throw new Error("Choose the compiled .bin first.");
  if (!/\.bin$/i.test(file.name)) throw new Error("Only the compiled .bin is accepted.");
  if (file.size > MAX_BYTES) throw new Error(`Keep the binary under ${fmtBytes(MAX_BYTES)}.`);
  const tagValue = cleanTag(tag);
  if (!tagValue) throw new Error("Give the release a tag, e.g. nh-20261205-184900.");

  const checksum = await sha256Hex(file);
  const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
  return await base44.entities.FirmwareRelease.create({
    tag: tagValue,
    version: String(version || "").trim() || SA_VERSION,
    channel,
    firmware: NIGHT_HERON.build,
    binary_name: file.name,
    binary_uri: file_uri,
    binary_bytes: file.size,
    checksum,
    notes: String(notes || "").trim(),
    built_at: new Date().toISOString(),
  });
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