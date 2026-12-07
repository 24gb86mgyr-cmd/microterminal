// Protocol contracts for the Night Heron instruments. The command grammar is the
// firmware's own (CLI6 Colony R04); the telemetry shape is what the C5 bridge and
// the S3 post back to deviceTelemetry. Grounded in the ESP-IDF ESP32-C5 guides:
// NimBLE host (GAP/GATT), esp_wifi station, and the ieee802154 stack.

export const C5_BRIDGE = {
  chip: "ESP32-C5",
  role: "Always-on network bridge",
  transport: "Wi-Fi 6 station (2.4 / 5 GHz) · HTTP client to this desk",
  capabilities: [
    "Dual-band Wi-Fi 6 station — associates on 5 GHz when available, falls back to 2.4 GHz.",
    "NimBLE host: passive GAP scans, GATT client reads, no bonding by default.",
    "IEEE 802.15.4 radio for Thread / Zigbee sniffing (ESP-IDF ieee802154 stack).",
    "Relays the S3's framed diagnostics over its UART link (C5 <verb>).",
  ],
  ingest: "POST /functions/deviceTelemetry · kind=c5",
  sample: {
    state: "online",
    fw: "c5-0.4.1",
    band: "5 GHz",
    channel: 36,
    rssi: -52,
    ip: "10.0.0.92",
    uptime_s: 41230,
    heap_free: 118784,
    ble: true,
    ieee802154: true,
    s3_link: "uart",
  },
  notes: [
    "The C5 owns the network: the S3 never associates to Wi-Fi itself, so the display keeps working while the bridge re-associates.",
    "One poll of the feed every 15 seconds is the heartbeat — a missing c5 reading for 90 s means the bridge is off, not that the desk is down.",
    "BLE scanning is passive: the NimBLE observer reports advertisements, it never initiates a connection unless a GATT read is asked for.",
  ],
};

import { NFC_COMMANDS } from "@/lib/nfc";

export const PROTOCOLS = {
  ble: {
    n: "05",
    title: "BLE",
    subtitle:
      "Two halves on one radio: a GATT peripheral that streams the tape straight to another board or to this desk, and the passive discovery window the C5 runs for the Lab.",
    status: "S3 · GATT PERIPHERAL",
    commands: [
      { cmd: "BLE ON", detail: "Advertise as NH-TAPE. FRAME notifies the tape rows, CMD accepts a row, a headline or a verb." },
      { cmd: "BLE OFF", detail: "Stop advertising and drop the peers. Nothing is written to flash." },
      { cmd: "BLE STATUS", detail: "Advertising state, connected peers, frames sent and how many rows the tape holds." },
      { cmd: "BLE SCAN", detail: "5 second passive window on the C5's NimBLE host. Results live in RAM until the next scan." },
    ],
    notes: [
      "Direct link needs no Wi-Fi: service 6e1f0001-… with FRAME (notify), CMD (write) and INFO (read) — one JSON object per notification.",
      "A peer that writes {\"s\":\"SPY\",\"p\":599.12,\"c\":0.42} to CMD puts that row on the board's screen, so the desk can drive the tape with no network at all.",
      "ble_peer.ino in the firmware package is the receiving half: flash it on a second Cardputer and it draws what it is streamed.",
      "RSSI is a rough proximity proxy: −40 dBm is arm's length, below −90 dBm is noise floor.",
    ],
    emptyHint:
      "No scan stored yet. Run BLE SCAN in the Lab with the Cardputer on USB, or post a scan summary to the telemetry endpoint.",
    curlSample: {
      state: "complete",
      window_ms: 5000,
      seen: 17,
      unique: 9,
      strongest: { name: "NH-C5", rssi: -41 },
      devices: [
        { addr: "c4:2f:90:1a:8e:02", name: "NH-C5", rssi: -41 },
        { addr: "6b:11:aa:03:77:de", name: "", rssi: -67 },
      ],
    },
  },
  lora: {
    n: "07",
    title: "LoRa",
    subtitle:
      "SX1262 on the Grove cap, driven by RadioLib. Receive windows only by default; transmit stays behind the same arm-and-hold discipline as NFC.",
    status: "SX1262 · 915 MHz",
    commands: [
      { cmd: "LORA INIT", detail: "Reset and configure the SX1262: 915.0 MHz, SF9, BW125, CR4/5, +14 dBm." },
      { cmd: "LORA RX", detail: "20 second receive window. Every packet is summarised, the newest is kept." },
      { cmd: "LORA STATUS", detail: "Radio state, frequency, spreading factor and last packet metrics." },
      { cmd: "LORA STOP", detail: "Drop out of receive and idle the radio." },
    ],
    notes: [
      "915 MHz is the US ISM band; the firmware caps output at +14 dBm to stay inside Part 15 limits on a Grove antenna.",
      "SNR above 0 dB with RSSI near −110 dBm is a healthy long-range packet; negative SNR is still decodable down to about −20 dB.",
      "Transmit is not exposed on this desk. The bench is receive-only until the antenna and supply are characterised.",
    ],
    emptyHint:
      "No packet stored yet. Run LORA INIT then LORA RX in the Lab, or post the last packet summary to the telemetry endpoint.",
    curlSample: {
      state: "rx",
      freq_mhz: 915,
      sf: 9,
      bw_khz: 125,
      cr: 5,
      rssi: -108,
      snr: 6.25,
      len: 24,
      payload: "4e 48 3a 30 30 31 32 33 34 35 36 37 38 39",
      window_s: 20,
    },
  },
  gnss: {
    n: "08",
    title: "GNSS",
    subtitle:
      "NMEA over UART. The bench asks for a short fix window and keeps the last solution — satellites, dilution, and the timestamp the receiver reported.",
    status: "UART · NMEA 0183",
    commands: [
      { cmd: "GPS START", detail: "15 second UART probe: power the receiver, drain NMEA, keep the last valid fix." },
      { cmd: "GPS STATUS", detail: "Fix quality, satellite count, HDOP and the receiver's own UTC stamp." },
      { cmd: "GPS STOP", detail: "Stop the probe and release the UART." },
    ],
    notes: [
      "A cold start needs open sky; the first fix usually takes 30–60 s, longer indoors.",
      "HDOP under 2 is a good geometry. The desk shows the receiver's UTC, never the browser's clock.",
      "Position is only as good as the fix type: 2D means altitude is not solved.",
    ],
    emptyHint:
      "No fix stored yet. Run GPS START in the Lab with a clear view of the sky, or post the last solution to the telemetry endpoint.",
    curlSample: {
      state: "fix",
      fix: "3D",
      sats: 9,
      lat: 40.7128,
      lon: -74.006,
      alt_m: 12.4,
      hdop: 0.9,
      utc: "2026-12-04T08:19:02Z",
      speed_kn: 0.4,
    },
  },
  nfc: {
    n: "04",
    title: "NFC",
    subtitle:
      "Full 13.56 MHz bench on the ST25R3916: ISO14443-A/B, ISO15693, FeliCa, ISO7816-4 APDU and NDEF, with NFC-A/NFC-F emulation behind a physical arm.",
    status: "ST25R3916 · 13.56 MHz",
    commands: NFC_COMMANDS.map((command) => ({
      cmd: command.cmd,
      detail: command.detail,
    })),
    notes: [
      "Arming is physical: press BtnA on the device panel. The desk can start one operation inside that 30 second window, never widen it.",
      "Writes and emulation are the only armed verbs — scans, reads, dumps and APDUs stay read-only.",
      "The brownout is unresolved — keep brownout protection on and do not repeat writes back to back.",
    ],
  },
};

export function protocolCurl(key, kind, sample) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const body = JSON.stringify({ key: key || "YOUR_DEVICE_KEY", kind, payload: sample });
  return `curl -s -X POST "${origin}/functions/deviceTelemetry" \\\n  -H "Content-Type: application/json" \\\n  -d '${body}'`;
}