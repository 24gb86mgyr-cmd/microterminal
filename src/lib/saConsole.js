// One grammar, two runtimes. This module is the single source of truth for the
// ESP32 Swiss Army Knife console: the WEXP shell lists and sends exactly these
// commands, and saFirmware.js bakes the same tables into the sketch.
//
// The C5 bridge is never part of a mode. Switching a mode only changes which
// bus the S3 drives; the network link stays up for the whole session.

export const SA_VERSION = "R02.2";
export const SA_LINE = "Unified";
export const SA_BANNER = [
  "NIGHT HERON UNIFIED",
  `Version ${SA_VERSION}    Ready to board`,
  "Type 'mode' to start or 'help' for commands",
];

export const SA_MODES = [
  {
    n: 1,
    name: "HIZ",
    bus: "GPIO",
    hint: "High impedance. Pins float, nothing is driven, the bridge keeps polling.",
    verbs: [
      ["HIZ", "Return every pin to high impedance"],
      ["PULLUP <pin>", "Enable the internal pull-up on one pin"],
      ["PULLDOWN <pin>", "Enable the internal pull-down on one pin"],
      ["READ <pin>", "Sample a floating pin"],
    ],
  },
  {
    n: 2,
    name: "1WIRE",
    bus: "1-Wire",
    hint: "Dallas/Maxim single-wire bus on the Grove data pin.",
    verbs: [
      ["1W SCAN", "Search the bus for 1-Wire ROM codes"],
      ["1W ID", "Read the family code of the last device found"],
      ["1W READ", "Read the 8-byte scratchpad"],
      ["1W WRITE <hex>", "Write one byte to the scratchpad"],
    ],
  },
  {
    n: 3,
    name: "UART",
    bus: "UART",
    hint: "Async serial on Grove TX/RX. 8N1 unless told otherwise.",
    verbs: [
      ["UART INIT <baud>", "Open the UART at 300–921600 baud"],
      ["UART TX <hex>", "Transmit raw bytes"],
      ["UART RX", "Read whatever arrived in the last second"],
      ["UART BRIDGE", "Pipe the UART to this console until ~"],
    ],
  },
  {
    n: 4,
    name: "HDUART",
    bus: "Half-duplex UART",
    hint: "One-wire half duplex serial, as used by SDI-12 and smart batteries.",
    verbs: [
      ["HDUART INIT <baud>", "Open the half-duplex line"],
      ["HDUART TX <hex>", "Transmit and release the line"],
      ["HDUART RX", "Read the echo and reply"],
    ],
  },
  {
    n: 5,
    name: "I2C",
    bus: "I2C",
    hint: "Two-wire bus, 100 kHz default, clock stretching allowed.",
    verbs: [
      ["I2C SCAN", "Address every device on the bus"],
      ["I2C READ <addr> <reg>", "Read one register"],
      ["I2C WRITE <addr> <reg> <hex>", "Write one register"],
      ["I2C SPEED <khz>", "Set the clock to 10–1000 kHz"],
    ],
  },
  {
    n: 6,
    name: "SPI",
    bus: "SPI",
    hint: "Four-wire bus with software chip select on the Grove CS pin.",
    verbs: [
      ["SPI SCAN", "Probe chip selects for a responding device"],
      ["SPI READ <addr>", "Read one byte at an address"],
      ["SPI WRITE <addr> <hex>", "Write bytes at an address"],
      ["SPI FLASH ID", "Read the JEDEC id of a NOR flash"],
    ],
  },
  {
    n: 7,
    name: "2WIRE",
    bus: "2-wire",
    hint: "Two-wire proprietary bus used by smart batteries and some EEPROMs.",
    verbs: [
      ["2W SCAN", "Enumerate the bus"],
      ["2W READ", "Read one word"],
      ["2W WRITE <hex>", "Write one word"],
    ],
  },
  {
    n: 8,
    name: "3WIRE",
    bus: "3-wire",
    hint: "Clock, data in, data out. No chip select.",
    verbs: [
      ["3W SCAN", "Clock out a probe pattern"],
      ["3W READ", "Read one byte"],
      ["3W WRITE <hex>", "Write one byte"],
    ],
  },
  {
    n: 9,
    name: "DIO",
    bus: "Digital IO",
    hint: "Direct pin control, no protocol on top.",
    verbs: [
      ["DIO MODE <pin> <in|out>", "Set one pin's direction"],
      ["DIO SET <pin> <0|1>", "Drive one pin"],
      ["DIO READ <pin>", "Read one pin"],
      ["DIO SWEEP", "Toggle every Grove pin once"],
    ],
  },
  {
    n: 10,
    name: "LED",
    bus: "LED",
    hint: "Drive an addressable LED strip on the Grove pin.",
    verbs: [
      ["LED SET <hex>", "Paint every pixel one colour"],
      ["LED FADE", "Slow fade through the wheel"],
      ["LED OFF", "Blank the strip"],
    ],
  },
  {
    n: 11,
    name: "INFRARED",
    bus: "Infrared",
    hint: "38 kHz demodulating receiver plus a raw IR emitter.",
    verbs: [
      ["IR RX", "Listen for a frame"],
      ["IR DECODE", "Decode the last frame as NEC or RC5"],
      ["IR TX <hex>", "Emit a raw timing list"],
      ["IR LEARN", "Store the last frame as a macro"],
    ],
  },
  {
    n: 12,
    name: "USB",
    bus: "USB",
    hint: "Native USB device role on the S3.",
    verbs: [
      ["USB INFO", "Descriptor and speed of the device role"],
      ["USB HID", "Present as a keyboard"],
      ["USB MSC", "Present as a disk"],
      ["USB RESET", "Re-enumerate the device"],
    ],
  },
  {
    n: 13,
    name: "BLUETOOTH",
    bus: "BLE",
    hint: "NimBLE observer on the C5. Passive advertisements only.",
    verbs: [
      ["BT SCAN", "Five second passive window"],
      ["BT STATUS", "Devices seen, strongest RSSI"],
      ["BT STOP", "Close the window early"],
    ],
  },
  {
    n: 14,
    name: "WIFI",
    bus: "Wi-Fi",
    hint: "Station/AP via the C5. SNIFF instead uses the S3's own radio for passive monitor-mode capture.",
    verbs: [
      ["WIFI SCAN", "List access points in range"],
      ["WIFI STATUS", "Band, channel, RSSI, address"],
      ["WIFI JOIN <ssid>", "Ask the C5 to associate"],
      ["WIFI AP", "Bring up the device's own access point"],
      ["SNIFF START [ch|HOP]", "Passive monitor-mode capture on the S3's own radio — receive only"],
      ["SNIFF STOP", "End capture; Wi-Fi station resumes if it was running"],
      ["SNIFF STATUS", "Channel, packets seen, drops"],
    ],
  },
  {
    n: 15,
    name: "JTAG",
    bus: "JTAG",
    hint: "Boundary scan over the Grove pins, 4-wire.",
    verbs: [
      ["JTAG ID", "Read the IDCODE chain"],
      ["JTAG SCAN", "Enumerate TAPs"],
      ["JTAG DUMP", "Dump the first 256 bytes"],
    ],
  },
  {
    n: 16,
    name: "I2S",
    bus: "I2S",
    hint: "Digital audio in and out.",
    verbs: [
      ["I2S IN", "Capture a one second buffer"],
      ["I2S OUT", "Play a test tone"],
      ["I2S STOP", "Release the peripheral"],
    ],
  },
  {
    n: 17,
    name: "CAN",
    bus: "CAN",
    hint: "TWAI controller, 500 kbit/s default.",
    verbs: [
      ["CAN LISTEN", "Log frames until ~"],
      ["CAN SEND <id> <hex>", "Transmit one frame"],
      ["CAN STATUS", "Bus state and error counters"],
    ],
  },
  {
    n: 18,
    name: "ETHERNET",
    bus: "Ethernet",
    hint: "RMII PHY on the Grove header, when a PHY is fitted.",
    verbs: [
      ["ETH LINK", "Report link and speed"],
      ["ETH STATUS", "Address and counters"],
      ["ETH MDIO", "Read the PHY registers"],
    ],
  },
  {
    n: 19,
    name: "SUBGHZ",
    bus: "Sub-GHz",
    hint: "300–928 MHz OOK/FSK, receive first.",
    verbs: [
      ["SUB RX", "Listen on the configured frequency"],
      ["SUB TX <hex>", "Emit a raw frame"],
      ["SUB REPLAY", "Replay the last captured frame"],
      ["SUB STATUS", "Frequency, modulation, RSSI"],
    ],
  },
  {
    n: 20,
    name: "RFID",
    bus: "125 kHz RFID",
    hint: "Low frequency reader for EM4100 and compatible fobs.",
    verbs: [
      ["RFID SCAN", "Look for a fob"],
      ["RFID READ", "Read the ID block"],
      ["RFID CLONE", "Write the last ID to a blank"],
      ["RFID STATUS", "Coil and field state"],
    ],
  },
  {
    n: 21,
    name: "RF24",
    bus: "nRF24",
    hint: "Nordic nRF24L01 on the SPI header.",
    verbs: [
      ["RF24 SCAN", "Walk the 2.4 GHz channels"],
      ["RF24 RX", "Receive one packet"],
      ["RF24 TX <hex>", "Transmit one packet"],
    ],
  },
  {
    n: 22,
    name: "FM",
    bus: "FM",
    hint: "Broadcast FM receiver with RDS.",
    verbs: [
      ["FM TUNE <mhz>", "Tune 87.5–108.0 MHz"],
      ["FM SCAN", "Seek the next strong station"],
      ["FM RDS", "Dump the RDS group"],
      ["FM OFF", "Power the tuner down"],
    ],
  },
  {
    n: 23,
    name: "CELL",
    bus: "Cellular",
    hint: "AT console for a modem on the Grove UART.",
    verbs: [
      ["CELL INFO", "Modem model and firmware"],
      ["CELL SCAN", "List visible operators"],
      ["CELL SIM", "SIM state and IMSI prefix"],
      ["CELL STATUS", "Registration and signal"],
    ],
  },
  {
    n: 24,
    name: "LORA",
    bus: "LoRa",
    hint: "SX1262 at 915 MHz, receive-only by default.",
    verbs: [
      ["LORA INIT", "Configure the radio"],
      ["LORA RX", "20 second receive window"],
      ["LORA TX <hex>", "Transmit one packet"],
      ["LORA STATUS", "Frequency, spreading factor, RSSI"],
    ],
  },
  {
    n: 25,
    name: "EXPANDER",
    bus: "Expander",
    hint: "The I2C port expander that carries the extra Grove pins.",
    verbs: [
      ["EXP STATUS", "Direction and level of every line"],
      ["EXP GPIO <pin> <0|1>", "Drive one line"],
      ["EXP ADC <pin>", "Read one analogue line"],
    ],
  },
];

export const SA_SHELL = [
  ["HELP", "Every shell verb and every mode"],
  ["MODE", "Print the 25 mode menu"],
  ["M <n>", "Select a mode by number (1–25)"],
  ["TAPE", "Tape state — symbols, feed age, first headline"],
  ["FEED", "Read the feed now"],
  ["MESH SYNC", "Mesh protocol, adapter and channel table"],
  ["MESH DRAIN", "Read inbound mesh frames"],
  ["MESH SEND", "Post to a channel or one node"],
  ["SCAN", "Run the scan verb of the active mode"],
  ["BRIDGE", "C5 link state, frames relayed, last frame age"],
  ["KEYS", "Key map — which key moves which way"],
  ["STATUS", "Active mode, bridge, session"],
  ["VERSION", "Firmware identity"],
  ["INFO", "Chip, flash and heap"],
  ["PING", "Round trip to the console"],
  ["BUILD", "Unified build identity and compile stamp"],
  ["USB CHECK", "TX capacity, queued bytes, port health"],
  ["NFC STATUS", "NFC reader and field state"],
  ["BT STATUS", "BLE observer state"],
  ["LORA STATUS", "Radio frequency, spreading factor, receive"],
  ["GPS STATUS", "GNSS fix and satellite count"],
  ["POWER STATUS", "Battery samples and history"],
  ["~", "Leave the active mode, back to HIZ"],
  ["CLS", "Clear the console"],
];

export const SA_KEYS = [
  { key: "UP", cardputer: ";", action: "previous row", axis: "vertical −1" },
  { key: "DOWN", cardputer: ".", action: "next row", axis: "vertical +1" },
  { key: "LEFT", cardputer: ",", action: "back / leave mode", axis: "horizontal −1" },
  { key: "RIGHT", cardputer: "/", action: "select / enter", axis: "horizontal +1" },
  { key: "ENTER", cardputer: "ENTER", action: "run the highlighted mode", axis: "confirm" },
  { key: "T", cardputer: "T", action: "tape / mode menu", axis: "view" },
  { key: "ESC", cardputer: "`", action: "leave the active mode", axis: "back" },
];

export const KEY_MAP_NOTE =
  "UP moves the highlight up the list, DOWN moves it down. LEFT backs out, RIGHT enters. The axes are never swapped: vertical keys only ever move vertically.";

export function modeByNumber(n) {
  return SA_MODES.find((mode) => mode.n === Number(n)) || null;
}

export function modeByName(name) {
  const wanted = String(name || "").trim().toUpperCase();
  return SA_MODES.find((mode) => mode.name === wanted) || null;
}

export function modeMenu() {
  return ["Select mode:", ...SA_MODES.map((mode) => `  ${String(mode.n).padStart(2, " ")}. ${mode.name}`)];
}

export function modeEntry(n) {
  const mode = modeByNumber(n);
  if (!mode) return [`ERR no mode ${n}. MODE lists 1–25.`];
  return [
    `mode ${mode.n} · ${mode.name} · ${mode.bus}`,
    mode.hint,
    "bridge stays up — a mode change only touches the target bus.",
    `verbs: ${mode.verbs.map(([verb]) => verb).join(" · ")}`,
  ];
}

export function helpText(mode) {
  const active = mode ? `${mode.name} · ${mode.bus}` : "HIZ";
  return [
    "ESP32 SWISS ARMY KNIFE shell — one grammar on the desk and on the board.",
    `active mode: ${active}`,
    ...SA_SHELL.map(([verb, detail]) => `${verb.padEnd(14, " ")} ${detail}`),
    "anything else is sent to the board unchanged (e.g. I2C SCAN, LORA RX, M 5).",
  ];
}

export function keysText() {
  return [
    "key map",
    ...SA_KEYS.map(
      ({ key, cardputer, action, axis }) => `${key.padEnd(6, " ")} ${cardputer.padEnd(9, " ")} ${action} · ${axis}`
    ),
    KEY_MAP_NOTE,
  ];
}

export function bridgeText({ link = "offline", frames = 0, lastFrame = null } = {}) {
  const age = lastFrame ? Math.max(0, Math.round((Date.now() - lastFrame) / 1000)) : null;
  return [
    `C5 bridge · ${link === "usb" ? "USB session" : link === "relay" ? "HTTP relay" : "no link"}`,
    "the C5 association is never torn down by a mode change or a command.",
    `frames relayed ${frames} · last frame ${age === null ? "—" : `${age} s ago`}`,
  ];
}

// What the shell does with one typed line. Local verbs answer in the browser;
// everything else goes to the board verbatim.
export function runShellLine(text, { modeNumber = 0, link = "offline", frames = 0, lastFrame = null } = {}) {
  const raw = String(text || "").trim();
  if (!raw) return { lines: [], device: null };
  const upper = raw.toUpperCase();
  const mode = modeByNumber(modeNumber);

  if (upper === "HELP" || upper === "?") return { lines: helpText(mode), device: null };
  if (upper === "MODE" || upper === "MODES") return { lines: modeMenu(), device: null };
  if (upper === "KEYS" || upper === "KEYMAP") return { lines: keysText(), device: null };
  if (upper === "BRIDGE" || upper === "C5") return { lines: bridgeText({ link, frames, lastFrame }), device: null };
  if (upper === "STATUS") {
    return {
      lines: [
        `mode ${mode ? `${mode.n} ${mode.name}` : "none (menu)"} · link ${link}`,
        `bridge up · frames ${frames}`,
      ],
      device: null,
    };
  }

  const pick = upper.match(/^(?:M|MODE)\s+(\d{1,2})$/);
  if (pick) {
    const n = Number(pick[1]);
    if (!modeByNumber(n)) return { lines: [`ERR no mode ${n}. MODE lists 1–25.`], device: null };
    return { lines: modeEntry(n), device: `m ${n}` };
  }

  const named = upper.match(/^(?:M|MODE)\s+([A-Z0-9]+)$/);
  if (named && modeByName(named[1])) {
    const target = modeByName(named[1]);
    return { lines: modeEntry(target.n), device: `m ${target.n}` };
  }

  if (upper === "~" || upper === "EXIT") {
    return { lines: ["mode cleared · HIZ", "bridge stays up"], device: "~" };
  }

  return { lines: [], device: raw };
}

export const SA_CATALOG = SA_MODES.map((mode) => ({
  id: `mode-${mode.n}`,
  n: mode.n,
  title: mode.name,
  bus: mode.bus,
  hint: mode.hint,
  send: `m ${mode.n}`,
  items: mode.verbs.map(([cmd, detail]) => ({ cmd, detail, send: cmd })),
}));