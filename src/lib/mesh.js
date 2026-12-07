// The R02.2 mesh contract: one console grammar over both transports, so the desk
// never needs to know how a radio frames a packet. The adapter behind these
// verbs speaks Meshtastic or MeshCore; the lines below are what comes back.
//
// desk -> board
//   MESH SYNC <meshtastic|meshcore>   set the protocol, then report status + tables
//   MESH STATUS                       status line only
//   MESH DRAIN                        flush inbound frames (relay polling)
//   MESH SEND CH <index> <text>       post to a channel
//   MESH SEND DM <node> <text>        direct message to one node
//
// board -> desk (the message text is always the last field on the line)
//   mesh ok - proto meshtastic - adapter linked - radio 915.000 SF9 BW125 - nodes 3 - chans 2
//   MESH CH <index> <name>
//   MESH NODE <id> <name> <rssi> <hops> <age>
//   MESH RX <msgid> <CH|DM> <target> <from> <name> <rssi> <hops> <text>
//   MESH ACK <msgid> <accepted|delivered>
//   MESH ERR <reason>
//   MESH END

// The firmware reads one console line into a 240 byte buffer, and the relay caps
// a queued line at the same size, so a command plus its text must fit in both.
export const MESH_LINE_LIMIT = 240;

export const MESH_PROTOCOLS = {
  meshtastic: {
    id: "meshtastic",
    name: "Meshtastic",
    tag: "flood",
    blurb: "Flood-routed mesh. Channel 0 is the primary key, channels 1-7 are secondary.",
    maxChars: 180,
    channels: 8,
    ack: "Direct messages are acknowledged by the receiving node. Channel posts are not.",
  },
  meshcore: {
    id: "meshcore",
    name: "MeshCore",
    tag: "routed",
    blurb: "Path-routed mesh. Eight channel slots, 133 characters per message.",
    maxChars: 133,
    channels: 8,
    ack: "Direct messages are acknowledged by the receiving node. Channel posts are not.",
  },
};

export const MESH_PROTOCOL_LIST = Object.values(MESH_PROTOCOLS);

export function protocolOf(id) {
  return MESH_PROTOCOLS[id] || MESH_PROTOCOLS.meshtastic;
}

// One line, no newlines, inside the protocol's own character budget. Long text is
// refused rather than silently split across frames.
export function clampText(protocol, text) {
  const limit = protocolOf(protocol).maxChars;
  return String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

export function buildSendCommand(conversation, text) {
  if (!conversation) return "";
  if (conversation.kind === "dm") return `MESH SEND DM ${conversation.target} ${text}`;
  return `MESH SEND CH ${conversation.target} ${text}`;
}

const toNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const cleanName = (value) => String(value || "").replace(/_/g, " ").trim();

export function parseMeshStatus(line) {
  if (!/^mesh /i.test(line)) return null;
  const field = (name) => {
    const match = line.match(new RegExp(`${name} ([^-]+)`, "i"));
    return match ? match[1].trim() : "";
  };
  return {
    state: /^mesh ok/i.test(line) ? "linked" : "idle",
    proto: field("proto") || "",
    adapter: field("adapter") || "unknown",
    radio: field("radio") || "—",
    nodes: Number(field("nodes")) || 0,
    chans: Number(field("chans")) || 0,
  };
}

export function parseMeshLine(line) {
  const text = String(line || "").trim();
  if (!text) return null;

  if (/^mesh /i.test(text)) {
    const status = parseMeshStatus(text);
    return status ? { type: "status", status } : null;
  }

  const rx = text.match(/^MESH RX (\S+) (CH|DM) (\S+) (\S+) (\S+) (-?\d+|-) (\d+|-) ?(.*)$/i);
  if (rx) {
    return {
      type: "rx",
      message: {
        id: rx[1],
        kind: rx[2].toLowerCase(),
        target: rx[3],
        from: rx[4],
        name: cleanName(rx[5]),
        rssi: toNumber(rx[6]),
        hops: toNumber(rx[7]),
        text: rx[8],
      },
    };
  }

  const ack = text.match(/^MESH ACK (\S+) (\S+)$/i);
  if (ack) return { type: "ack", id: ack[1], state: ack[2].toLowerCase() };

  const err = text.match(/^MESH ERR (.*)$/i);
  if (err) return { type: "err", reason: err[1].trim() };

  const chan = text.match(/^MESH CH (\d+) (.+)$/i);
  if (chan) return { type: "chan", channel: { index: Number(chan[1]), name: chan[2].trim() } };

  const node = text.match(/^MESH NODE (\S+) (\S+) (-?\d+|-) (\d+|-) (\d+|-)$/i);
  if (node) {
    return {
      type: "node",
      node: {
        id: node[1],
        name: cleanName(node[2]),
        rssi: toNumber(node[3]),
        hops: toNumber(node[4]),
        age: toNumber(node[5]),
      },
    };
  }

  if (/^MESH END$/i.test(text)) return { type: "end" };
  if (/^ERR /i.test(text)) return { type: "err", reason: text.slice(4).trim() };
  return null;
}

export function parseMeshOutput(output) {
  return String(output || "")
    .split(/\r?\n/)
    .map(parseMeshLine)
    .filter(Boolean);
}

export function upsertChannel(list, channel) {
  const next = list.filter((row) => row.index !== channel.index);
  next.push(channel);
  return next.sort((a, b) => a.index - b.index);
}

export function upsertNode(list, node) {
  const next = list.filter((row) => row.id !== node.id);
  next.push({ ...node, at: new Date().toISOString() });
  return next.slice(-32);
}

// ---------------------------------------------------------------- provisioning
// What the desk writes into the sketch. The adapter applies these on boot, and
// MESH CONFIG prints them back, so a build can be checked against the desk.

export const MESH_REGIONS = [
  { id: "US", label: "US 902–928", freq: 915.0 },
  { id: "EU_868", label: "EU 863–870", freq: 869.525 },
  { id: "EU_433", label: "EU 433", freq: 433.175 },
  { id: "ANZ", label: "ANZ 915–928", freq: 915.0 },
  { id: "JP", label: "JP 920", freq: 920.0 },
  { id: "KR", label: "KR 920.9", freq: 920.9 },
  { id: "TW", label: "TW 923", freq: 923.0 },
  { id: "IN", label: "IN 865", freq: 865.0 },
];

export const MESH_PRESETS = [
  { id: "SHORT_FAST", label: "Short fast", sf: 7, bw: 250 },
  { id: "MEDIUM_FAST", label: "Medium fast", sf: 9, bw: 250 },
  { id: "LONG_FAST", label: "Long fast", sf: 9, bw: 125 },
  { id: "LONG_SLOW", label: "Long slow", sf: 11, bw: 125 },
  { id: "VERY_LONG_SLOW", label: "Very long slow", sf: 12, bw: 125 },
];

export const MESH_DEFAULTS = {
  node_name: "nh-desk",
  region: "US",
  preset: "LONG_FAST",
  channel_name: "LongFast",
  psk: "",
};

export function regionOf(id) {
  return MESH_REGIONS.find((row) => row.id === id) || MESH_REGIONS[0];
}

export function presetOf(id) {
  return MESH_PRESETS.find((row) => row.id === id) || MESH_PRESETS.find((row) => row.id === MESH_DEFAULTS.preset);
}

// Takes the raw settings object, never the device: the sketch builder has the
// stored values, not a record.
export function normalizeMeshSettings(raw) {
  const saved = raw && typeof raw === "object" ? raw : {};
  const region = regionOf(saved.region);
  const preset = presetOf(saved.preset);
  return {
    node_name: String(saved.node_name || MESH_DEFAULTS.node_name).slice(0, 20),
    region: region.id,
    preset: preset.id,
    channel_name: String(saved.channel_name || MESH_DEFAULTS.channel_name).slice(0, 16),
    psk: String(saved.psk || "").slice(0, 64),
    freq: region.freq,
    sf: preset.sf,
    bw: preset.bw,
  };
}

export function meshSettingsOf(device) {
  return normalizeMeshSettings(device && device.mesh);
}