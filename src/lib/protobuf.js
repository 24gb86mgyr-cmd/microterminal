// Minimal protobuf wire format — just enough for the Meshtastic control
// messages. No schema compiler and no dependency: tags, varints,
// length-delimited bytes and fixed32, which is everything ToRadio/FromRadio
// actually use on the wire.

const encoder = new TextEncoder();

export const asBytes = (value) =>
  value instanceof Uint8Array ? value : encoder.encode(String(value ?? ""));

function varintBytes(value) {
  let v = Number(value) >>> 0;
  const out = [];
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v) byte |= 0x80;
    out.push(byte);
  } while (v);
  return out;
}

export function write() {
  const parts = [];
  const api = {
    varint(value) {
      parts.push(new Uint8Array(varintBytes(value)));
      return api;
    },
    tag(field, wire) {
      return api.varint((field << 3) | wire);
    },
    uint(field, value) {
      return api.tag(field, 0).varint(value);
    },
    bool(field, value) {
      return api.uint(field, value ? 1 : 0);
    },
    bytes(field, value) {
      const arr = asBytes(value);
      api.tag(field, 2);
      api.varint(arr.length);
      parts.push(arr);
      return api;
    },
    fixed32(field, value) {
      const v = Number(value) >>> 0;
      api.tag(field, 5);
      parts.push(new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]));
      return api;
    },
    finish() {
      const total = parts.reduce((n, part) => n + part.length, 0);
      const out = new Uint8Array(total);
      let at = 0;
      parts.forEach((part) => {
        out.set(part, at);
        at += part.length;
      });
      return out;
    },
  };
  return api;
}

function readVarint(bytes, pos) {
  let result = 0;
  let shift = 0;
  let at = pos;
  while (at < bytes.length) {
    const byte = bytes[at];
    at += 1;
    result += (byte & 0x7f) * 2 ** shift;
    if (!(byte & 0x80)) return [result, at];
    shift += 7;
    if (shift > 49) return [null, at];
  }
  return [null, at];
}

// Every field of a message, in wire order. Length-delimited values stay as
// subarrays so nested messages can be read without copying.
export function read(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const fields = [];
  let pos = 0;
  while (pos < bytes.length) {
    const [key, afterKey] = readVarint(bytes, pos);
    if (key === null) break;
    pos = afterKey;
    const num = key >>> 3;
    const wire = key & 7;
    if (wire === 0) {
      const [value, next] = readVarint(bytes, pos);
      if (value === null) break;
      fields.push({ field: num, wire, value });
      pos = next;
    } else if (wire === 2) {
      const [len, next] = readVarint(bytes, pos);
      if (len === null || next + len > bytes.length) break;
      fields.push({ field: num, wire, value: bytes.subarray(next, next + len) });
      pos = next + len;
    } else if (wire === 5) {
      if (pos + 4 > bytes.length) break;
      const raw = bytes.subarray(pos, pos + 4);
      fields.push({
        field: num,
        wire,
        value: new DataView(raw.buffer, raw.byteOffset, 4).getUint32(0, true),
        raw,
      });
      pos += 4;
    } else if (wire === 1) {
      if (pos + 8 > bytes.length) break;
      pos += 8;
    } else {
      break;
    }
  }
  return fields;
}

export const bytesOf = (fields, num) => {
  const item = fields.find((f) => f.field === num && f.wire === 2);
  return item ? item.value : null;
};

export const number = (fields, num) => {
  const item = fields.find((f) => f.field === num && f.wire === 0);
  return item ? item.value : null;
};

export const fixed = (fields, num) => {
  const item = fields.find((f) => f.field === num && f.wire === 5);
  return item ? item.value : null;
};

export const int32 = (fields, num) => {
  const value = fixed(fields, num);
  return value === null ? null : value | 0;
};

export const float = (fields, num) => {
  const item = fields.find((f) => f.field === num && f.wire === 5);
  if (!item) return null;
  return new DataView(item.raw.buffer, item.raw.byteOffset, 4).getFloat32(0, true);
};

const decoder = new TextDecoder();
export const text = (fields, num) => {
  const value = bytesOf(fields, num);
  return value ? decoder.decode(value) : null;
};