// Builds a real .pcap file in the browser from the board's own capture lines.
// No network calls, no uploads — everything here is local byte assembly.
//
// Wire format from the firmware (SNIFF mode), one text line per captured frame,
// so it rides the same USB-serial line reader the shell already uses:
//
//   #PCAP <channel 1-14> <rssi dBm, signed> <byte length> <hex frame bytes>
//
// This module turns a stream of those lines into LINKTYPE_IEEE802_11_RADIOTAP
// pcap records, so Wireshark can show per-packet channel and signal strength
// without any plugin.

const PCAP_MAGIC = 0xa1b2c3d4;
const LINKTYPE_IEEE802_11_RADIOTAP = 127;
const DEFAULT_SNAPLEN = 2048;

const PCAP_LINE = /^#PCAP (\d{1,2}) (-?\d{1,3}) (\d{1,4}) ([0-9a-fA-F]*)$/;

function u16le(view, off, val) {
  view.setUint16(off, val, true);
}
function u32le(view, off, val) {
  view.setUint32(off, val, true);
}

function globalHeader(snaplen) {
  const buf = new ArrayBuffer(24);
  const v = new DataView(buf);
  u32le(v, 0, PCAP_MAGIC);
  u16le(v, 4, 2); // version major
  u16le(v, 6, 4); // version minor
  u32le(v, 8, 0); // GMT offset — timestamps below are host-local already
  u32le(v, 12, 0); // sigfigs, unused
  u32le(v, 16, snaplen);
  u32le(v, 20, LINKTYPE_IEEE802_11_RADIOTAP);
  return new Uint8Array(buf);
}

// 2412 MHz for channel 1 up to 2472 for channel 13; 2484 for channel 14.
function channelToFreqMHz(ch) {
  if (ch === 14) return 2484;
  if (ch >= 1 && ch <= 13) return 2407 + ch * 5;
  return 0;
}

// Minimal radiotap header carrying just channel frequency and signal strength:
// base(8) + IEEE80211_RADIOTAP_CHANNEL(4, bit 3) + DBM_ANTSIGNAL(1, bit 5) + 1 pad = 14 bytes.
function radiotapHeader(channel, rssiDbm) {
  const buf = new ArrayBuffer(14);
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  bytes[0] = 0; // it_version
  bytes[1] = 0; // it_pad
  u16le(v, 2, 14); // it_len
  u32le(v, 4, (1 << 3) | (1 << 5)); // present: channel + antenna signal
  u16le(v, 8, channelToFreqMHz(channel));
  u16le(v, 10, 0x0080); // channel flags: 2.4 GHz
  const clamped = Math.max(-128, Math.min(127, Math.round(rssiDbm)));
  bytes[12] = clamped < 0 ? 256 + clamped : clamped; // signed dBm as one byte
  bytes[13] = 0; // pad to keep the header an even length
  return bytes;
}

function hexToBytes(hex) {
  if (hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    const byte = parseInt(hex.substr(i * 2, 2), 16);
    if (Number.isNaN(byte)) return null;
    out[i] = byte;
  }
  return out;
}

// Reads one firmware capture line; null if it isn't one (so a caller can
// leave ordinary console/shell output alone).
export function parsePcapLine(line) {
  const m = PCAP_LINE.exec(String(line || "").trim());
  if (!m) return null;
  return { channel: Number(m[1]), rssi: Number(m[2]), len: Number(m[3]), hex: m[4] };
}

// Accumulates frames and produces a downloadable .pcap. The board carries no
// clock, so each frame is timestamped when the browser receives it — fine for
// a live local capture, not meant to reproduce exact over-the-air timing.
export class PcapWriter {
  constructor(snaplen = DEFAULT_SNAPLEN) {
    this.snaplen = snaplen;
    this.chunks = [globalHeader(snaplen)];
    this.packetCount = 0;
    this.byteLength = this.chunks[0].length;
  }

  // Returns true if the line was a well-formed capture frame and was added;
  // false for a malformed line (wrong hex length, bad channel/rssi), which the
  // caller should drop rather than let corrupt the file.
  addLine(line) {
    const parsed = parsePcapLine(line);
    if (!parsed) return false;
    const frame = hexToBytes(parsed.hex);
    if (!frame || frame.length !== parsed.len) return false;

    const captured = frame.length > this.snaplen ? frame.slice(0, this.snaplen) : frame;
    const radiotap = radiotapHeader(parsed.channel, parsed.rssi);
    const inclLen = radiotap.length + captured.length;

    const header = new ArrayBuffer(16);
    const v = new DataView(header);
    const nowMs = Date.now();
    u32le(v, 0, Math.floor(nowMs / 1000));
    u32le(v, 4, (nowMs % 1000) * 1000);
    u32le(v, 8, inclLen);
    u32le(v, 12, radiotap.length + frame.length); // true length, even if truncated above

    this.chunks.push(new Uint8Array(header), radiotap, captured);
    this.packetCount += 1;
    this.byteLength += header.byteLength + inclLen;
    return true;
  }

  toBlob() {
    const out = new Uint8Array(this.byteLength);
    let offset = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return new Blob([out], { type: "application/vnd.tcpdump.pcap" });
  }

  reset() {
    this.chunks = [globalHeader(this.snaplen)];
    this.packetCount = 0;
    this.byteLength = this.chunks[0].length;
  }
}
