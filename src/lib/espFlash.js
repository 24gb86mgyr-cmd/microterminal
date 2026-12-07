// The ESP32 ROM serial bootloader, spoken directly over the browser's Web Serial
// port. The board answers in SLIP-framed command packets; an image is written as
// a run of 4 KiB blocks and the ROM acknowledges every one, so a flash that
// reports success here really did land in flash.

const SLIP_END = 0xc0;
const SLIP_ESC = 0xdb;
const SLIP_ESC_END = 0xdc;
const SLIP_ESC_ESC = 0xdd;

const OP_FLASH_BEGIN = 0x02;
const OP_FLASH_DATA = 0x03;
const OP_FLASH_END = 0x04;
const OP_SYNC = 0x08;
const OP_SET_PARAMS = 0x0b;

// The app image sits here on the standard 8 MB layout. The bootloader and the
// partition table are never touched, so a bad image cannot stop the board from
// entering download mode again.
export const APP_OFFSET = 0x10000;
export const BAUD = 115200;

const BLOCK = 0x1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const SYNC_PAYLOAD = (() => {
  const payload = new Uint8Array(36);
  payload.set([0x07, 0x07, 0x12, 0x20], 0);
  payload.fill(0x55, 4);
  return payload;
})();

// The board restarts its USB peripheral on reset, which kills the open port.
// Callers reopen the port when they see this flag.
function portLost() {
  const err = new Error("The serial port dropped — the board restarted.");
  err.portLost = true;
  return err;
}

function concat(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function slipEncode(bytes) {
  const out = [SLIP_END];
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i];
    if (byte === SLIP_END) out.push(SLIP_ESC, SLIP_ESC_END);
    else if (byte === SLIP_ESC) out.push(SLIP_ESC, SLIP_ESC_ESC);
    else out.push(byte);
  }
  out.push(SLIP_END);
  return new Uint8Array(out);
}

function slipDecode(frame) {
  const out = [];
  for (let i = 0; i < frame.length; i++) {
    const byte = frame[i];
    if (byte !== SLIP_ESC) {
      out.push(byte);
      continue;
    }
    i++;
    if (frame[i] === SLIP_ESC_END) out.push(SLIP_END);
    else if (frame[i] === SLIP_ESC_ESC) out.push(SLIP_ESC);
  }
  return new Uint8Array(out);
}

function xor(bytes) {
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) sum ^= bytes[i];
  return sum >>> 0;
}

function putU32(target, offset, value) {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >>> 8) & 0xff;
  target[offset + 2] = (value >>> 16) & 0xff;
  target[offset + 3] = (value >>> 24) & 0xff;
}

export class EspFlasher {
  constructor(port, { log = () => {} } = {}) {
    this.port = port;
    this.log = log;
    this.buf = new Uint8Array(0);
    this.reader = null;
    this.reading = false;
  }

  async start() {
    if (!this.port.readable) throw new Error("The port is not open.");
    this.reader = this.port.readable.getReader();
    this.reading = true;
    this.pump().catch(() => {});
  }

  // One reader for the whole session: bytes are collected as they arrive so no
  // chunk can be swallowed by a timeout on a single read.
  async pump() {
    while (this.reading) {
      let result;
      try {
        result = await this.reader.read();
      } catch {
        break;
      }
      if (result.done) break;
      if (result.value && result.value.length) this.buf = concat(this.buf, result.value);
    }
    this.reading = false;
  }

  takeFrame() {
    let start = -1;
    for (let i = 0; i < this.buf.length; i++) {
      if (this.buf[i] === SLIP_END) {
        start = i;
        break;
      }
    }
    if (start < 0) {
      this.keepNoise();
      this.buf = new Uint8Array(0);
      return null;
    }
    let end = -1;
    for (let i = start + 1; i < this.buf.length; i++) {
      if (this.buf[i] === SLIP_END) {
        end = i;
        break;
      }
    }
    if (end < 0) {
      this.buf = this.buf.slice(start);
      return null;
    }
    const frame = this.buf.slice(start + 1, end);
    this.buf = this.buf.slice(end);
    return slipDecode(frame);
  }

  // Anything the board prints while it is not answering (a boot log, mostly) is
  // kept as readable text, so the log can show what the port is really doing.
  keepNoise() {
    this.noise = this.noise || "";
    if (!this.buf.length || this.noise.length >= 160) return;
    this.noise += Array.from(this.buf.slice(0, 40))
      .map((byte) => (byte >= 32 && byte < 127 ? String.fromCharCode(byte) : " "))
      .join("");
  }

  takeNoise() {
    const text = (this.noise || "").replace(/\s+/g, " ").trim();
    this.noise = "";
    return text;
  }

  async readPacket(timeout) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const frame = this.takeFrame();
      if (frame) {
        if (frame.length >= 8) return frame;
        continue;
      }
      await sleep(8);
    }
    throw new Error(`The board did not answer within ${Math.round(timeout / 1000)} s.`);
  }

  async write(bytes) {
    if (!this.port.writable) throw portLost();
    const writer = this.port.writable.getWriter();
    try {
      await writer.write(bytes);
    } catch {
      throw portLost();
    } finally {
      try {
        writer.releaseLock();
      } catch {
        /* the stream errored under us */
      }
    }
  }

  async command(op, payload, checksum, timeout) {
    const head = new Uint8Array(8);
    head[0] = 0x00;
    head[1] = op;
    head[2] = payload.length & 0xff;
    head[3] = (payload.length >>> 8) & 0xff;
    putU32(head, 4, checksum === undefined ? xor(payload) : checksum);

    await this.write(slipEncode(concat(head, payload)));

    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const frame = await this.readPacket(deadline - Date.now());
      if (frame[0] !== 0x01 || frame[1] !== op) continue;
      const value = (frame[4] | (frame[5] << 8) | (frame[6] << 16) | (frame[7] << 24)) >>> 0;
      if (value !== 0) throw new Error(`The bootloader refused op 0x${op.toString(16)} (0x${value.toString(16)}).`);
      return frame.slice(8);
    }
    throw new Error("The bootloader stopped answering.");
  }

  async sync(timeout = 400) {
    try {
      await this.command(OP_SYNC, SYNC_PAYLOAD, 0, timeout);
      return true;
    } catch (err) {
      if (err && err.portLost) throw err;
      return false;
    }
  }

  async signals({ dtr, rts }) {
    const options = {};
    if (typeof dtr === "boolean") options.dataTerminalReady = dtr;
    if (typeof rts === "boolean") options.requestToSend = rts;
    try {
      await this.port.setSignals(options);
    } catch {
      /* not every port exposes the control lines */
    }
  }

  // A reset drops the S3's USB peripheral off the bus: close and reopen the same
  // granted port until the device answers again.
  async reopen() {
    this.reading = false;
    try {
      await this.reader?.cancel();
    } catch {
      /* already gone */
    }
    try {
      this.reader?.releaseLock();
    } catch {
      /* already released */
    }
    this.reader = null;
    try {
      await this.port.close();
    } catch {
      /* already closed */
    }
    for (let attempt = 0; attempt < 6; attempt++) {
      await sleep(250);
      try {
        await this.port.open({ baudRate: BAUD });
        this.buf = new Uint8Array(0);
        await this.start();
        return true;
      } catch {
        // The board can come back as a fresh port entry; take that one instead.
        try {
          const ports = (await navigator.serial.getPorts()) || [];
          const info = this.port.getInfo?.() || {};
          const match = ports.find((candidate) => {
            const found = candidate.getInfo?.() || {};
            return found.usbVendorId === info.usbVendorId && found.usbProductId === info.usbProductId;
          });
          if (match && match !== this.port) {
            this.port = match;
            await this.port.open({ baudRate: BAUD });
            this.buf = new Uint8Array(0);
            await this.start();
            return true;
          }
        } catch {
          /* still away */
        }
      }
    }
    return false;
  }

  async findBootloader(attempts = 6) {
    for (let i = 0; i < attempts; i++) {
      let answered = false;
      try {
        answered = await this.sync(400);
      } catch {
        this.log("the port dropped — reopening it");
        await this.reopen();
        continue;
      }
      if (answered) return true;
    }
    return false;
  }

  // Sync comes first, with no reset: a board already sitting in the ROM
  // downloader (G0 held while the cable goes in) answers immediately, while on
  // the S3's native USB the control lines reset the core and drop the port.
  // A board that stays silent gets one control-line reset, then a long listen so
  // the G0 + reset dance can be done while the flasher is already waiting.
  async enterBootloader() {
    this.log("looking for the bootloader");
    if (await this.findBootloader(4)) {
      this.log("bootloader answered");
      return;
    }
    const noise = this.takeNoise();
    if (noise) this.log(`board said: ${noise.slice(0, 90)}`);

    this.log("no answer — resetting with the control lines");
    await this.signals({ dtr: false, rts: true });
    await sleep(150);
    await this.signals({ dtr: true, rts: false });
    await sleep(150);
    await this.signals({ dtr: false });
    await this.reopen();
    if (await this.findBootloader(4)) {
      this.log("bootloader answered after reset");
      return;
    }

    this.log("listening — hold G0, tap reset, then let go");
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (await this.findBootloader(3)) {
        this.log("bootloader answered");
        return;
      }
    }

    throw new Error(
      "The board never answered. Hold the G0 side button, tap reset (or unplug and replug the cable), let go of G0, then press Flash again."
    );
  }

  async flash(bytes, { onProgress = () => {}, onPhase = () => {} } = {}) {
    if (!bytes || !bytes.length) throw new Error("The image is empty.");

    const total = bytes.length;
    const blocks = Math.ceil(total / BLOCK);

    // Best effort: the ROM knows its own chip, but esptool tells it the flash
    // size before a write and some ROM revisions expect that first. A refusal
    // here is not fatal — the write below is what matters.
    const params = new Uint8Array(24);
    putU32(params, 4, 8 * 1024 * 1024);
    putU32(params, 8, 0x10000);
    putU32(params, 12, 0x1000);
    putU32(params, 16, 0x100);
    putU32(params, 20, 0xffff);
    try {
      await this.command(OP_SET_PARAMS, params, undefined, 5000);
    } catch {
      /* this ROM does not take the hint */
    }

    const begin = new Uint8Array(16);
    putU32(begin, 0, total);
    putU32(begin, 4, blocks);
    putU32(begin, 8, BLOCK);
    putU32(begin, 12, APP_OFFSET);

    onPhase("erase");
    this.log(`erasing ${blocks} blocks at 0x${APP_OFFSET.toString(16)}`);
    await this.command(OP_FLASH_BEGIN, begin, undefined, 120000);

    onPhase("write");
    for (let seq = 0; seq < blocks; seq++) {
      const slice = bytes.subarray(seq * BLOCK, Math.min((seq + 1) * BLOCK, total));
      const data = new Uint8Array(BLOCK).fill(0xff);
      data.set(slice, 0);

      const payload = new Uint8Array(16 + BLOCK);
      putU32(payload, 0, BLOCK);
      putU32(payload, 4, seq);
      putU32(payload, 8, 0);
      putU32(payload, 12, 0);
      payload.set(data, 16);

      // The ROM checksums the flash bytes only, not the 16-byte block header.
      await this.command(OP_FLASH_DATA, payload, xor(data), 20000);
      onProgress(Math.min(total, (seq + 1) * BLOCK), total);
    }

    onPhase("reboot");
    this.log("image written, restarting the board");
    await this.command(OP_FLASH_END, new Uint8Array(4), undefined, 30000);
  }

  async close() {
    this.reading = false;
    try {
      await this.reader?.cancel();
    } catch {
      /* the board already went away */
    }
    try {
      this.reader?.releaseLock();
    } catch {
      /* already released */
    }
    this.reader = null;
    try {
      await this.port.close();
    } catch {
      /* already closed */
    }
  }
}