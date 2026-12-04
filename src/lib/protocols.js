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

export const PROTOCOLS = {
  ble: {
    n: "05",
    title: "BLE",
    subtitle:
      "Passive discovery run on the C5's NimBLE host. Advertisements only — no pairing, no bonding, nothing retained beyond the last scan.",
    status: "C5 · NIMBLE OBSERVER",
    commands: [
      { cmd: "BLE SCAN", detail: "5 second passive window. Results live in RAM until the next scan." },
      { cmd: "BLE STATUS", detail: "Summary of the last window: devices seen, unique addresses, strongest RSSI." },
      { cmd: "BLE CANCEL", detail: "Close the window early. Nothing is written to flash." },
    ],
    notes: [
      "Run it from the Lab over USB — the S3 forwards the verb to the C5 and streams the reply back.",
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
      "NFC-A on the Grove reader: read-only scans, plus exactly one armed write or emulation per 30 second hold.",
    status: "GROVE · NFC-A",
    commands: [
      { cmd: "NFC SCAN", detail: "Start a read-only scan. The UID and any NDEF text are kept." },
      { cmd: "NFC STATUS", detail: "Result of the last scan, or the state of an armed operation." },
      { cmd: "NFC NDEF", detail: "The decoded NDEF record from the last tag." },
      { cmd: "NFC PROBE", detail: "Grove rail and cap ACK probe — run it after a brownout." },
      { cmd: "NFC WRITE TEST", detail: "Writes the compiled test NDEF to an empty, formatted NTAG213." },
      { cmd: "NFC EMU TEST", detail: "Emulates the original NDEF profile for 20 seconds." },
      { cmd: "NFC CANCEL", detail: "Close the reader session and disarm." },
    ],
    notes: [
      "Arming is physical: press A on the device panel. The desk can start an operation inside that window, never widen it.",
      "The brownout is unresolved — keep brownout protection on and do not repeat writes back to back.",
    ],
  },
};

export function protocolCurl(key, kind, sample) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const body = JSON.stringify({ key: key || "YOUR_DEVICE_KEY", kind, payload: sample });
  return `curl -s -X POST "${origin}/functions/deviceTelemetry" \\\n  -H "Content-Type: application/json" \\\n  -d '${body}'`;
}