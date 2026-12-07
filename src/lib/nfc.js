// The NFC bench contract for the M5Unit NFC (ST25R3916) on the Cardputer's Grove
// Port A. Grounded in the ST25R3916 datasheet (reader: ISO14443A/B, ISO15693,
// FeliCa, ISO18092; emulation: NFC-A/NFC-F) and the M5Unit-NFC host library.

export const NFC_IC = {
  chip: "ST25R3916",
  module: "M5Unit NFC · U216 · Grove Port A · I2C 0x50",
  carrier: "13.56 MHz · ISO/IEC 18092 (NFCIP-1) device",
  stack: "M5UnitUnified 0.6.5 · M5Unit-NFC (ST25R3916)",
  desk: "POST /functions/deviceTelemetry · kind=nfc",
};

// One row per protocol the bench answers to. `emulate` is the host stack's
// ability to present a card, not the chip's — the ST25R3916 emulates NFC-A and
// NFC-F only.
export const NFC_PROTOCOLS = [
  {
    id: "a",
    nfc: "NFC-A",
    standard: "ISO/IEC 14443-A",
    tags: "MIFARE Classic 1K/4K · Ultralight · NTAG213/215/216 · MIFARE Plus · DESFire (ISO-DEP)",
    detect: true,
    read: true,
    write: true,
    emulate: true,
    note: "REQA/WUPA, cascade levels 1–3, SAK type resolution, RATS into ISO-DEP.",
  },
  {
    id: "b",
    nfc: "NFC-B",
    standard: "ISO/IEC 14443-B",
    tags: "Type 4B cards · ISO-DEP transport",
    detect: true,
    read: true,
    write: true,
    emulate: false,
    note: "REQB/WUPB, ATTRIB, CID-addressed ISO-DEP APDUs. No bank-card data is read.",
  },
  {
    id: "v",
    nfc: "NFC-V",
    standard: "ISO/IEC 15693",
    tags: "ICODE SLI/SLIX/SLIX2 · Tag-it · ST25DV",
    detect: true,
    read: true,
    write: true,
    emulate: false,
    note: "Inventory, 8-byte UID, system information, 4-byte block read/write, Type 5 NDEF.",
  },
  {
    id: "f",
    nfc: "NFC-F",
    standard: "JIS X 6319-4",
    tags: "FeliCa Standard · Lite · Lite-S",
    detect: true,
    read: true,
    write: true,
    emulate: true,
    note: "Polling at system code 0xFFFF, request service, 16-byte block read/write, Type 3 NDEF.",
  },
  {
    id: "apdu",
    nfc: "ISO-DEP",
    standard: "ISO/IEC 7816-4",
    tags: "SELECT · READ BINARY · application APDUs",
    detect: false,
    read: true,
    write: true,
    emulate: false,
    note: "APDU exchange over the active ISO-DEP session; SW1SW2 comes back with every response.",
  },
  {
    id: "dep",
    nfc: "NFC-DEP",
    standard: "ISO/IEC 18092",
    tags: "Passive and active initiator/target",
    detect: false,
    read: false,
    write: false,
    emulate: false,
    note: "Chip-level: the ST25R3916 speaks NFCIP-1, but this host stack exposes no P2P endpoint. The verb reports the capability instead of faking a link.",
  },
];

export const NFC_COMMANDS = [
  { cmd: "NFC INFO", detail: "Reader identity, RF field state and the last PICC on the bench." },
  {
    cmd: "NFC ARM",
    detail: "Opens one write or emulation for 30 s from the desk. BtnA on the board does the same.",
    armed: true,
  },
  {
    cmd: "NFC SCAN [A|B|F|V|ALL]",
    detail: "Inventory one family, or all four. Each PICC is identified and the last one stays active.",
  },
  { cmd: "NFC SELECT <uid>", detail: "Cascade-select one PICC from the last scan and open its ISO-DEP session." },
  { cmd: "NFC READ <block>", detail: "Read one block on the active PICC — 16 B on A/F, 4–32 B on V." },
  { cmd: "NFC DUMP", detail: "Walk the whole user area of the active PICC and print it as hex." },
  {
    cmd: "NFC WRITE <block> <hex>",
    detail: "One block write on the active PICC. Armed: one operation per physical 30 s hold.",
    armed: true,
  },
  { cmd: "NFC APDU <hex>", detail: "Raw ISO 7816-4 command over ISO-DEP; the response ends with SW1 SW2." },
  { cmd: "NFC NDEF", detail: "Decode the NDEF message on a Type 2 or Type 5 tag as text." },
  {
    cmd: "NFC NDEF WRITE <text>",
    detail: "Writes one text record to an empty, formatted Type 2 tag. Armed, one per hold.",
    armed: true,
  },
  {
    cmd: "NFC EMU [A|F]",
    detail: "Presents the compiled NFC-A / NFC-F profile for 20 s. Armed, one per hold.",
    armed: true,
  },
  { cmd: "NFC P2P", detail: "Reports the NFCIP-1 capability of the chip and the host-stack limitation." },
  { cmd: "NFC CANCEL", detail: "Drops the RF field, deactivates the PICC and disarms." },
];

export const NFC_SAMPLE = {
  operation: "NFC SCAN ALL",
  protocol: "A",
  uid: "04:A2:19:5C:81:00:00",
  type: "NTAG_213",
  atqa_sak: "0044/00",
  blocks: 45,
  ndef: "nightheron://tape/NVDA",
  apdu_sw: "9000",
  reads: 1,
};

export function protocolLabel(id) {
  const row = NFC_PROTOCOLS.find((item) => item.id === id);
  return row ? row.nfc : "—";
}