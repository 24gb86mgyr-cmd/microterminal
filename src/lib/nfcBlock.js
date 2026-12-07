// The NFC bench, folded into the unified firmware. Emitted as one block so the
// sketch stays a single file, and brought up lazily: the M5Unit NFC sits on the
// same Grove pins as the C5 bridge, so the UART keeps the port until the first
// NFC verb is typed.
//
// The block answers the same grammar the standalone bench did, minus its own
// Wi-Fi: readings go back through the C5 that already holds the network.

export function buildNfcBlock() {
  return `
// --------------------------------------------------------------------- the NFC
// ST25R3916 on Grove Port A (I2C). Reader: ISO14443-A/B, ISO15693 (NFC-V),
// FeliCa (NFC-F), ISO7816-4 APDU over ISO-DEP, NDEF Type 2/5. Emulation: NFC-A
// and NFC-F, host driven. ISO/IEC 18092 P2P is a chip capability only - this
// host stack exposes no endpoint, so the verb says so instead of faking a link.
//
// Grove is shared with the C5 bridge: the reader is claimed on the first NFC
// verb, not at boot. Unplug the C5 lead (or move the NFC unit) before using it.
//
// Optional: the NFC bench needs M5UnitUnified + M5UnitUnifiedNFC (Library
// Manager). Without them the sketch still builds, and every NFC verb answers
// "unavailable" instead of stopping the compile at this include.
#if __has_include(<M5UnitUnified.h>) && __has_include(<M5UnitUnifiedNFC.h>)
#define NH_NFC_LIB 1
#include <M5UnitUnified.h>
#include <M5UnitUnifiedNFC.h>
#include <M5Utility.h>
#include <wiring/m5_unit_unified_wiring.hpp>

using namespace m5::nfc;

m5::unit::UnitUnified NfcUnits;
m5::unit::UnitNFC nfcUnit{};
NFCLayerA nfcA{nfcUnit};
NFCLayerB nfcB{nfcUnit};
NFCLayerF nfcF{nfcUnit};
NFCLayerV nfcV{nfcUnit};
EmulationLayerA nfcEmuA{nfcUnit};
EmulationLayerF nfcEmuF{nfcUnit};

const uint32_t NFC_HOLD_MS = 30000;
const uint32_t NFC_EMU_MS = 20000;

bool nfcReady = false;
bool nfcEmulating = false;
bool nfcEmuIsF = false;
uint32_t nfcArmedUntil = 0;
uint32_t nfcEmuUntil = 0;
char nfcFamily = '-';
String nfcUid;
String nfcType;
String nfcNdef;
String nfcSw;
uint16_t nfcAtqa = 0;
uint8_t nfcSak = 0;
uint16_t nfcBlocks = 0;
uint8_t nfcMemory[180];
uint8_t nfcMemoryF[256];
m5::nfc::a::PICC nfcPiccA{};
m5::nfc::f::PICC nfcPiccF{};

String nfcHex(const uint8_t *p, uint16_t n) {
  String s;
  char b[4];
  for (uint16_t i = 0; i < n; i++) {
    snprintf(b, sizeof(b), "%02X", p[i]);
    if (i) s += ':';
    s += b;
  }
  return s;
}

uint16_t nfcParseHex(const String &in, uint8_t *out, uint16_t max) {
  uint16_t n = 0;
  int i = 0;
  while (i < (int)in.length() && n < max) {
    while (i < (int)in.length() && in[i] == ' ') i++;
    char b[3] = {0, 0, 0};
    if (i < (int)in.length()) b[0] = in[i++];
    if (i < (int)in.length()) b[1] = in[i++];
    if (!b[0]) break;
    out[n++] = (uint8_t)strtol(b, nullptr, 16);
  }
  return n;
}

String nfcTrim(String s) {
  while (s.endsWith("\\n")) s.remove(s.length() - 1);
  return s;
}

bool nfcArmed() { return (int32_t)(nfcArmedUntil - millis()) > 0; }

void nfcArm() { nfcArmedUntil = millis() + NFC_HOLD_MS; }

// One write or emulation per arm, then the guard closes itself.
bool nfcGuard(const char *verb, String &out) {
  if (!nfcArmed()) {
    out += String("ERR ") + verb + " needs an arm - run NFC ARM or press BtnA\\n";
    return false;
  }
  nfcArmedUntil = 0;
  return true;
}

// The reading rides back through the C5, which already holds the network. Eight
// fields is the ingest limit, so ATQA and SAK travel as one pair.
void nfcPost(const String &op) {
  String body = String("{\\"key\\":\\"") + DEVICE_KEY + "\\",\\"kind\\":\\"nfc\\",\\"payload\\":{";
  body += "\\"operation\\":\\"" + op + "\\",";
  body += "\\"protocol\\":\\"" + String(nfcFamily) + "\\",";
  body += "\\"uid\\":\\"" + nfcUid + "\\",";
  body += "\\"type\\":\\"" + nfcType + "\\",";
  body += "\\"atqa_sak\\":\\"" + String(nfcAtqa, HEX) + "/" + String(nfcSak, HEX) + "\\",";
  body += "\\"blocks\\":" + String(nfcBlocks) + ",";
  body += "\\"ndef\\":\\"" + jsonEscape(nfcNdef) + "\\",";
  body += "\\"apdu_sw\\":\\"" + nfcSw + "\\"}}";
  String out;
  c5Post("/functions/deviceTelemetry", body, out);
}

bool nfcBegin() {
  if (nfcReady) return true;
  nfcReady = m5::unit::wiring::i2cClass(NfcUnits, nfcUnit, M5.In_I2C) && NfcUnits.begin();
  return nfcReady;
}

// ---- ISO/IEC 14443-A --------------------------------------------------------
bool nfcScanA(String &out) {
  m5::nfc::a::PICC p{};
  if (!nfcA.detect(p, 200)) return false;
  nfcA.select(p);
  nfcA.identify(p);
  nfcA.activate(p);
  nfcPiccA = p;
  nfcFamily = 'A';
  nfcUid = p.uidAsString().c_str();
  nfcType = p.typeAsString().c_str();
  nfcAtqa = p.atqa;
  nfcSak = p.sak;
  nfcBlocks = p.blocks;
  out += String("A ") + nfcUid + " | " + nfcType + " | ATQA " + String(nfcAtqa, HEX) + " SAK " +
         String(nfcSak, HEX) + " | " + (unsigned)nfcBlocks + " blocks | user " + (unsigned)p.userAreaSize() + " B\\n";
  return true;
}

// ---- ISO/IEC 14443-B --------------------------------------------------------
bool nfcScanB(String &out) {
  m5::nfc::b::PICC p{};
  if (!nfcB.detect(p, 0x00, 200)) return false;
  nfcB.select(p);
  nfcFamily = 'B';
  nfcUid = nfcHex(p.uid, 4);
  nfcType = "ISO14443B";
  nfcAtqa = 0;
  nfcSak = 0;
  nfcBlocks = 0;
  out += String("B ") + nfcUid + " | ISO-DEP ready\\n";
  return true;
}

// ---- JIS X 6319-4 (NFC-F) ---------------------------------------------------
bool nfcScanF(String &out) {
  m5::nfc::f::PICC p{};
  if (!nfcF.detect(p, 200)) return false;
  nfcF.activate(p);
  nfcPiccF = p;
  nfcFamily = 'F';
  nfcUid = nfcHex(p.idm, 8);
  nfcType = "FeliCa";
  nfcAtqa = 0;
  nfcSak = 0;
  nfcBlocks = 0;
  out += String("F ") + nfcUid + " | polling 0xFFFF\\n";
  return true;
}

// ---- ISO/IEC 15693 (NFC-V) --------------------------------------------------
bool nfcScanV(String &out) {
  m5::nfc::v::PICC p{};
  if (!nfcV.detect(p, 200)) return false;
  nfcV.activate(p);
  nfcFamily = 'V';
  nfcUid = nfcHex(p.uid, 8);
  nfcType = "ISO15693";
  nfcAtqa = 0;
  nfcSak = 0;
  nfcBlocks = p.blocks;
  out += String("V ") + nfcUid + " | DSFID " + String(p.dsfID, HEX) + " | " + (unsigned)p.blocks + " blocks x " +
         (unsigned)p.block_size + " B\\n";
  return true;
}

// ---- Reads, dumps, writes ---------------------------------------------------
bool nfcReadBlock(uint16_t block, String &out) {
  uint8_t rx[32] = {0};
  uint16_t len = 0;
  bool ok = false;
  if (nfcFamily == 'A') {
    ok = nfcA.read16(rx, (uint8_t)block);
    len = ok ? 16 : 0;
  } else if (nfcFamily == 'F') {
    m5::nfc::f::block_t b = (m5::nfc::f::block_t)block;
    ok = nfcF.read16(rx, &b, 1);
    len = ok ? 16 : 0;
  } else if (nfcFamily == 'V') {
    ok = nfcV.readBlock(rx, block);
    len = ok ? 4 : 0;
  }
  if (!ok) {
    out += String("ERR read block ") + block + " failed - scan a tag first\\n";
    return false;
  }
  out += String("R ") + block + " " + nfcHex(rx, len) + "\\n";
  return true;
}

void nfcDump(String &out) {
  if (nfcFamily == 'A') {
    uint8_t rx[16];
    for (uint8_t page = 0; page < 45; page += 4) {
      if (!nfcA.read16(rx, page)) break;
      out += String(page) + " " + nfcHex(rx, 16) + "\\n";
    }
  } else if (nfcFamily == 'V') {
    uint8_t rx[32];
    for (uint16_t block = 0; block < nfcBlocks && block < 64; block++) {
      if (!nfcV.readBlock(rx, block)) break;
      out += String(block) + " " + nfcHex(rx, 4) + "\\n";
    }
  } else if (nfcFamily == 'F') {
    uint8_t rx[16];
    for (uint16_t block = 0; block < 16; block++) {
      m5::nfc::f::block_t b = (m5::nfc::f::block_t)block;
      if (!nfcF.read16(rx, &b, 1)) break;
      out += String(block) + " " + nfcHex(rx, 16) + "\\n";
    }
  } else {
    out += "ERR dump needs an active A, F or V PICC\\n";
  }
}

bool nfcWriteBlock(uint16_t block, const uint8_t *tx, uint16_t len, String &out) {
  bool ok = false;
  if (nfcFamily == 'A') {
    ok = nfcA.write16((uint8_t)block, tx, 4);
  } else if (nfcFamily == 'F') {
    m5::nfc::f::block_t b = (m5::nfc::f::block_t)block;
    ok = nfcF.write16(b, tx, 16);
  } else if (nfcFamily == 'V') {
    ok = nfcV.writeBlock(block, tx, len);
  }
  out += String(ok ? "W" : "ERR") + " write " + block + "\\n";
  return ok;
}

// ---- ISO/IEC 7816-4 APDU ----------------------------------------------------
bool nfcApdu(const uint8_t *tx, uint16_t len, String &out) {
  uint8_t rx[512];
  uint16_t rxLen = sizeof(rx);
  m5::nfc::isodep::IsoDEP *dep = nfcFamily == 'B' ? nfcB.isoDEP() : nfcA.isoDEP();
  if (!dep) {
    out += "ERR no ISO-DEP session - scan a Type A or B card\\n";
    return false;
  }
  if (!dep->transceiveAPDU(rx, rxLen, tx, len)) {
    out += "ERR APDU failed\\n";
    return false;
  }
  nfcSw = rxLen >= 2 ? nfcHex(rx + rxLen - 2, 2) : String("----");
  out += String("APDU ") + (rxLen > 2 ? nfcHex(rx, rxLen - 2) : String("-")) + " SW " + nfcSw + "\\n";
  return true;
}

// ---- NDEF -------------------------------------------------------------------
void nfcBuildType2(const char *text) {
  memset(nfcMemory, 0, sizeof(nfcMemory));
  const uint8_t uid[7] = {0x04, 0xA2, 0x19, 0x5C, 0x81, 0x00, 0x00};
  memcpy(nfcMemory, uid, 3);
  nfcMemory[3] = 0x88;
  memcpy(nfcMemory + 4, uid + 3, 4);
  nfcMemory[8] = 0x48;
  nfcMemory[12] = 0xE1;
  nfcMemory[13] = 0x10;
  nfcMemory[14] = 0x12;
  nfcMemory[15] = 0x00;
  uint16_t t = (uint16_t)strlen(text);
  if (t > 96) t = 96;
  uint8_t *p = nfcMemory + 16;
  p[0] = 0x03;
  p[1] = (uint8_t)(t + 7);
  p[2] = 0xD1;
  p[3] = 0x01;
  p[4] = (uint8_t)(t + 3);
  p[5] = 0x54;
  p[6] = 0x02;
  p[7] = 0x65;
  p[8] = 0x6E;
  memcpy(p + 9, text, t);
  p[9 + t] = 0xFE;
  nfcPiccA.emulate(m5::nfc::a::Type::NTAG_213, uid, 7);
}

bool nfcNdefType2(String &text) {
  uint8_t buf[64];
  for (uint8_t i = 0; i < 4; i++) {
    if (!nfcA.read16(buf + i * 16, (uint8_t)(4 + i * 4))) return false;
  }
  for (uint8_t i = 0; i < 40; i++) {
    if (buf[i] != 0x03) continue;
    uint8_t len = buf[i + 1];
    if (!len) return false;
    uint8_t *rec = buf + i + 2;
    uint8_t typeLen = rec[1];
    uint8_t payLen = rec[2];
    if (rec[3] != 0x54 || payLen < 3 || payLen > 36) return false;
    uint8_t *payload = rec + 3 + typeLen;
    uint8_t langLen = payload[0] & 0x3F;
    text = "";
    for (uint8_t k = 1 + langLen; k < payLen; k++) text += (char)payload[k];
    return true;
  }
  return false;
}

bool nfcNdefType5(String &text) {
  uint8_t buf[64];
  for (uint8_t i = 0; i < 8; i++) {
    if (!nfcV.readBlock(buf + i * 4, i)) return false;
  }
  for (uint8_t i = 0; i < 40; i++) {
    if (buf[i] != 0x03) continue;
    uint8_t len = buf[i + 1];
    if (!len || len > 40) return false;
    uint8_t *rec = buf + i + 2;
    uint8_t typeLen = rec[1];
    uint8_t payLen = rec[2];
    if (rec[3] != 0x54 || payLen < 3 || payLen > 36) return false;
    uint8_t *payload = rec + 3 + typeLen;
    uint8_t langLen = payload[0] & 0x3F;
    text = "";
    for (uint8_t k = 1 + langLen; k < payLen; k++) text += (char)payload[k];
    return true;
  }
  return false;
}

bool nfcReadNdef(String &out) {
  String text;
  bool ok = false;
  if (nfcFamily == 'A') ok = nfcNdefType2(text);
  if (nfcFamily == 'V') ok = nfcNdefType5(text);
  if (!ok) {
    out += "ERR no NDEF text on the active PICC\\n";
    return false;
  }
  nfcNdef = text;
  out += String("NDEF ") + text + "\\n";
  return true;
}

bool nfcWriteNdef(const String &text, String &out) {
  if (nfcFamily != 'A') {
    out += "ERR NDEF WRITE is compiled for a Type 2 tag on NFC-A\\n";
    return false;
  }
  nfcBuildType2(text.c_str());
  bool ok = true;
  for (uint8_t page = 4; page < 16; page++) {
    if (!nfcA.write16(page, nfcMemory + page * 4, 4)) {
      ok = false;
      break;
    }
  }
  out += String(ok ? "W" : "ERR") + " NDEF WRITE " + text + "\\n";
  if (ok) nfcNdef = text;
  return ok;
}

// ---- Emulation ---------------------------------------------------------------
bool nfcStartEmuA(const String &text, String &out) {
  nfcBuildType2(text.c_str());
  nfcEmuA.setExpiredTime(NFC_EMU_MS);
  if (!nfcEmuA.begin(nfcPiccA, nfcMemory, sizeof(nfcMemory))) {
    out += "ERR emulation did not start\\n";
    return false;
  }
  nfcEmulating = true;
  nfcEmuIsF = false;
  nfcEmuUntil = millis() + NFC_EMU_MS;
  out += String("EMU A ") + text + " for " + (unsigned long)(NFC_EMU_MS / 1000) + "s\\n";
  return true;
}

bool nfcStartEmuF(String &out) {
  memset(nfcMemoryF, 0, sizeof(nfcMemoryF));
  const uint8_t idm[8] = {0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08};
  memcpy(nfcPiccF.idm, idm, 8);
  memset(nfcPiccF.pmm, 0, 8);
  nfcPiccF.emulation_sc = 0xFFFF;
  nfcEmuF.setExpiredTime(NFC_EMU_MS);
  if (!nfcEmuF.begin(nfcPiccF, nfcMemoryF, sizeof(nfcMemoryF))) {
    out += "ERR emulation did not start\\n";
    return false;
  }
  nfcEmulating = true;
  nfcEmuIsF = true;
  nfcEmuUntil = millis() + NFC_EMU_MS;
  out += String("EMU F ") + nfcHex(idm, 8) + " for " + (unsigned long)(NFC_EMU_MS / 1000) + "s\\n";
  return true;
}

void nfcStopEmu() {
  if (!nfcEmulating) return;
  nfcEmuIsF ? nfcEmuF.end() : nfcEmuA.end();
  nfcEmulating = false;
}

// The window closes on its own so the field never stays up unattended.
void nfcTick() {
  if (M5Cardputer.BtnA.wasPressed() && !nfcEmulating) {
    nfcArm();
    txWrite("[nfc] armed 30 s - one write or emulation\\r\\n");
  }
  if (!nfcEmulating) return;
  if (nfcEmuIsF) nfcEmuF.update();
  else nfcEmuA.update();
  if ((int32_t)(nfcEmuUntil - millis()) <= 0) {
    nfcStopEmu();
    txWrite("[nfc] emulation window closed\\r\\n");
  }
}

String nfcVerb(const String &line) {
  String cmd = line;
  cmd.trim();
  String up = cmd;
  up.toUpperCase();
  String out;

  if (up == "NFC INFO" || up == "NFC STATUS") {
    return String("nfc ") + (nfcReady ? "ready" : "not initialised") + " - ST25R3916 - field " +
           (nfcEmulating ? "emulating" : "off") + " - family " + String(nfcFamily) + " - uid " +
           (nfcUid.length() ? nfcUid : String("-")) + " - armed " + (nfcArmed() ? "YES" : "NO");
  }

  if (up == "NFC ARM") {
    nfcArm();
    return String("nfc armed ") + (unsigned long)(NFC_HOLD_MS / 1000) + "s - one write or emulation";
  }

  if (up == "NFC P2P") {
    return "nfc ISO/IEC 18092 NFC-DEP is a chip capability - this host stack exposes no P2P endpoint, nothing is linked";
  }

  if (!nfcBegin()) {
    return "nfc unavailable - no ST25R3916 on Grove Port A (the C5 bridge holds the same pins)";
  }

  if (up == "NFC CANCEL") {
    nfcStopEmu();
    nfcA.deactivate();
    nfcB.deactivate();
    nfcF.deactivate();
    nfcV.deactivate();
    nfcArmedUntil = 0;
    nfcFamily = '-';
    return "nfc cancelled - field down, disarmed";
  }

  if (up.startsWith("NFC SCAN")) {
    String arg = up.substring(8);
    arg.trim();
    bool any = false;
    if (arg == "A" || arg == "ALL" || !arg.length()) any = nfcScanA(out) || any;
    if (arg == "B" || arg == "ALL") any = nfcScanB(out) || any;
    if (arg == "F" || arg == "ALL") any = nfcScanF(out) || any;
    if (arg == "V" || arg == "ALL") any = nfcScanV(out) || any;
    if (!any) return "nfc none - no card answered";
    nfcPost(String("NFC SCAN ") + (arg.length() ? arg : String("A")));
    return nfcTrim(out);
  }

  if (up.startsWith("NFC SELECT")) {
    String want = up.substring(10);
    want.trim();
    want.replace(":", "");
    String have = nfcUid;
    have.replace(":", "");
    if (!want.length() || want == have) return String("nfc ") + nfcUid + " active on family " + String(nfcFamily);
    return "ERR that UID is not the active PICC - scan again";
  }

  if (up.startsWith("NFC READ")) {
    nfcReadBlock((uint16_t)up.substring(8).toInt(), out);
    return nfcTrim(out);
  }

  if (up == "NFC DUMP") {
    nfcDump(out);
    nfcPost("NFC DUMP");
    return nfcTrim(out);
  }

  if (up.startsWith("NFC WRITE")) {
    String rest = cmd.substring(9);
    rest.trim();
    int sp = rest.indexOf(' ');
    if (sp < 0) return "ERR NFC WRITE <block> <hex>";
    uint16_t block = (uint16_t)rest.substring(0, sp).toInt();
    uint8_t tx[32] = {0};
    uint16_t len = nfcParseHex(rest.substring(sp + 1), tx, sizeof(tx));
    if (!len) return "ERR no payload bytes";
    if (!nfcGuard("NFC WRITE", out)) return nfcTrim(out);
    if (nfcWriteBlock(block, tx, len, out)) nfcPost("NFC WRITE");
    return nfcTrim(out);
  }

  if (up.startsWith("NFC APDU")) {
    uint8_t tx[260] = {0};
    uint16_t len = nfcParseHex(cmd.substring(8), tx, sizeof(tx));
    if (!len) return "ERR NFC APDU <hex>";
    if (nfcApdu(tx, len, out)) nfcPost("NFC APDU");
    return nfcTrim(out);
  }

  if (up == "NFC NDEF") {
    if (nfcReadNdef(out)) nfcPost("NFC NDEF");
    return nfcTrim(out);
  }

  if (up.startsWith("NFC NDEF WRITE")) {
    String text = cmd.substring(14);
    text.trim();
    if (!text.length()) return "ERR NFC NDEF WRITE <text>";
    if (!nfcGuard("NFC NDEF WRITE", out)) return nfcTrim(out);
    if (nfcWriteNdef(text, out)) nfcPost("NFC NDEF WRITE");
    return nfcTrim(out);
  }

  if (up.startsWith("NFC EMU")) {
    String rest = cmd.substring(7);
    rest.trim();
    String fam = rest;
    String text = "nightheron://tape";
    int sp = rest.indexOf(' ');
    if (sp > 0) {
      fam = rest.substring(0, sp);
      text = rest.substring(sp + 1);
    }
    fam.trim();
    fam.toUpperCase();
    if (!nfcGuard("NFC EMU", out)) return nfcTrim(out);
    if (fam == "F") nfcStartEmuF(out);
    else nfcStartEmuA(text, out);
    nfcPost(String("NFC EMU ") + (fam == "F" ? "F" : "A"));
    return nfcTrim(out);
  }

  return String("ERR unknown NFC verb - INFO | ARM | SCAN [A|B|F|V|ALL] | SELECT | READ | DUMP | WRITE | APDU | NDEF | EMU [A|F] | P2P | CANCEL");
}

#else
#define NH_NFC_LIB 0
// No NFC library in this toolchain: the console keeps every other verb, and NFC
// says so plainly rather than pretending a card was read.
bool nfcReady = false;
String nfcVerb(const String &line) {
  String up = line;
  up.trim();
  up.toUpperCase();
  if (up == "NFC INFO" || up == "NFC STATUS") {
    return "nfc unavailable - M5UnitUnified is not installed in this toolchain (Library Manager: M5UnitUnified, M5UnitUnifiedNFC)";
  }
  return "ERR nfc unavailable - install M5UnitUnified to use the ST25R3916 bench";
}
void nfcTick() {}
#endif
`;
}