// Meshtastic over its own HTTP API, the way the firmware defines it:
// PUT /api/v1/toradio with one ToRadio protobuf, GET /api/v1/fromradio with one
// FromRadio per request. Field numbers come from meshtastic/mesh.proto —
// from/to/id are fixed32 there, which is the detail hand-written encoders get
// wrong. No protobuf runtime, no package: see @/lib/protobuf.

import { bytesOf, fixed, float, int32, number, read, text, write } from "@/lib/protobuf";

export const PORT = {
  TEXT: 1,
  POSITION: 3,
  NODEINFO: 4,
  ROUTING: 5,
  TELEMETRY: 67,
};

export const BROADCAST = 0xffffffff;

// ---------------------------------------------------------------- encoding

// ToRadio.want_config_id = 3
export function encodeWantConfig(id) {
  return write().uint(3, id).finish();
}

// Data { portnum = 1, payload = 2 } wrapped in MeshPacket wrapped in ToRadio.
// from stays 0: the node stamps its own number on the way out.
export function encodeTextPacket({ body, to = BROADCAST, channel = 0, id, hopLimit = 3, wantAck = false }) {
  const payload = new TextEncoder().encode(String(body ?? "").slice(0, 220));
  const data = write().uint(1, PORT.TEXT).bytes(2, payload).finish();
  const packet = write()
    .fixed32(1, 0)
    .fixed32(2, to)
    .uint(3, channel)
    .bytes(4, data)
    .fixed32(6, id >>> 0)
    .uint(9, hopLimit)
    .bool(10, wantAck)
    .finish();
  return write().bytes(1, packet).finish();
}

// ---------------------------------------------------------------- decoding

export function decodeUser(buffer) {
  const fields = read(buffer);
  return {
    id: text(fields, 1),
    longName: text(fields, 2),
    shortName: text(fields, 3),
    hwModel: number(fields, 5),
  };
}

export function decodePosition(buffer) {
  const fields = read(buffer);
  const lat = int32(fields, 1);
  const lon = int32(fields, 2);
  return {
    lat: lat === null ? null : lat / 1e7,
    lon: lon === null ? null : lon / 1e7,
    altitude: number(fields, 3),
    time: fixed(fields, 4),
    timestamp: fixed(fields, 7),
  };
}

export function decodeNodeInfo(buffer) {
  const fields = read(buffer);
  const user = bytesOf(fields, 2);
  const position = bytesOf(fields, 3);
  return {
    num: number(fields, 1),
    user: user ? decodeUser(user) : null,
    position: position ? decodePosition(position) : null,
    snr: float(fields, 4),
    lastHeard: fixed(fields, 5),
    hops: number(fields, 9),
  };
}

export function decodeData(buffer) {
  const fields = read(buffer);
  return {
    portnum: number(fields, 1) ?? 0,
    payload: bytesOf(fields, 2) || new Uint8Array(0),
  };
}

export function decodePacket(buffer) {
  const fields = read(buffer);
  const data = bytesOf(fields, 4);
  return {
    from: fixed(fields, 1) ?? 0,
    to: fixed(fields, 2) ?? 0,
    channel: number(fields, 3) ?? 0,
    id: fixed(fields, 6) ?? 0,
    rxTime: fixed(fields, 7),
    snr: float(fields, 8),
    hopLimit: number(fields, 9),
    hopStart: number(fields, 15),
    rssi: number(fields, 12),
    viaMqtt: Boolean(number(fields, 14)),
    data: data ? decodeData(data) : null,
  };
}

// One FromRadio message. The GET endpoint returns exactly one per request, so
// there is no framing to guess at.
export function decodeFromRadio(buffer) {
  const fields = read(buffer);
  const packet = bytesOf(fields, 2);
  if (packet) return { kind: "packet", packet: decodePacket(packet) };
  const myInfo = bytesOf(fields, 3);
  if (myInfo) return { kind: "my_info", myNodeNum: number(read(myInfo), 1) };
  const nodeInfo = bytesOf(fields, 4);
  if (nodeInfo) return { kind: "node_info", node: decodeNodeInfo(nodeInfo) };
  const configComplete = number(fields, 7);
  if (configComplete !== null) return { kind: "config_complete", id: configComplete };
  if (bytesOf(fields, 5)) return { kind: "config" };
  if (bytesOf(fields, 9)) return { kind: "module_config" };
  if (bytesOf(fields, 10)) return { kind: "channel" };
  if (bytesOf(fields, 13)) return { kind: "metadata" };
  if (number(fields, 11) !== null) return { kind: "queue" };
  return { kind: "other", id: number(fields, 1) };
}

// The text of a text packet, or null when the packet carries something else
// (position, routing, telemetry …), so the thread never invents a message.
export function packetText(packet) {
  const data = packet?.data;
  if (!data || data.portnum !== PORT.TEXT || !data.payload.length) return null;
  return new TextDecoder().decode(data.payload);
}

export const nodeName = (node, num) => {
  const user = node?.user;
  if (user?.longName) return user.longName;
  if (user?.shortName) return user.shortName;
  return `!${Number(num || 0).toString(16).padStart(8, "0")}`;
};

export const hexNode = (num) => (num ? `!${Number(num).toString(16).padStart(8, "0")}` : "—");