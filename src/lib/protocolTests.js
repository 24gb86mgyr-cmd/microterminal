// One acceptance test per protocol. Each entry names the verb the unified
// firmware answers for that protocol and the line it prints when the peripheral
// is healthy, so a sweep on the desk reports pass or fail per bus instead of
// asking you to read the whole transcript.

export const PROTOCOLS = [
  {
    id: "c5",
    name: "C5 bridge",
    bus: "HTTP relay",
    verb: "BRIDGE",
    pass: /bridge up/i,
    fail: /bridge down|no link/i,
  },
  {
    id: "usb",
    name: "USB serial",
    bus: "Native USB device",
    verb: "USB CHECK",
    pass: /usb ok/i,
    fail: /usb unavailable|usb err/i,
  },
  {
    id: "nfc",
    name: "NFC",
    bus: "ST25R3916",
    verb: "NFC STATUS",
    pass: /nfc ok/i,
    fail: /nfc unavailable/i,
  },
  {
    id: "ble",
    name: "BLE",
    bus: "NimBLE observer",
    verb: "BT STATUS",
    pass: /ble ok/i,
    fail: /ble unavailable/i,
  },
  {
    id: "lora",
    name: "LoRa",
    bus: "SX1262 · 915 MHz",
    verb: "LORA STATUS",
    pass: /lora ok/i,
    fail: /lora unavailable/i,
  },
  {
    id: "gnss",
    name: "GNSS",
    bus: "NMEA over UART",
    verb: "GPS STATUS",
    pass: /gnss ok/i,
    fail: /gnss unavailable/i,
  },
  {
    id: "power",
    name: "Power",
    bus: "Battery monitor",
    verb: "POWER STATUS",
    pass: /power ok/i,
    fail: /power unavailable/i,
  },
];

function firstReportingLine(text, pattern) {
  const line = text.split("\n").map((part) => part.trim()).find((part) => pattern.test(part));
  return line || text.split("\n").map((part) => part.trim()).filter(Boolean).pop() || "";
}

// A protocol passes only on its own ok line. Silence and the firmware's generic
// passthrough both count as a failure, which is what a board on an older build
// returns for a status verb it does not know.
export function judge(protocol, output) {
  const text = String(output || "").trim();
  if (!text) return { state: "fail", line: "no reply within the window" };
  if (protocol.fail.test(text)) return { state: "fail", line: firstReportingLine(text, protocol.fail) };
  if (protocol.pass.test(text)) return { state: "pass", line: firstReportingLine(text, protocol.pass) };
  return { state: "fail", line: "no ok line — needs unified R02.2" };
}