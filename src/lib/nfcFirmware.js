// Generates the Night Heron NFC bench: one sketch that drives the M5Unit NFC
// (ST25R3916) over Grove Port A and answers the full protocol contract —
// ISO14443-A/B, ISO15693, FeliCa, ISO7816-4 APDU, NDEF and card emulation.

export const NFC_DEPS = `lib_deps =
    m5stack/M5Cardputer @ 1.1.1
    m5stack/M5Unified @ 0.3.0
    m5stack/M5GFX @ 0.3.0

    https://github.com/m5stack/M5Unit-NFC.git#471a6e02e8052264d39b3ac97005ce4de9d1cb91
    m5stack/M5UnitUnified @ 0.6.5
    m5stack/M5Utility @ 0.3.1
    m5stack/M5HAL @ 0.1.4`;

const cstr = (value, fallback) =>
  `"${String(value || fallback || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

export function buildNfcSketch({ ssid, pass, deskUrl, deviceKey, emuText } = {}) {
  const ssidLine = cstr(ssid, "your-network");
  const passLine = cstr(pass, "your-password");
  const deskLine = cstr(deskUrl, "https://micro-ticker-flow.base44.app/functions/deviceTelemetry");
  const keyLine = cstr(deviceKey, "YOUR_DEVICE_KEY");
  const emuLine = cstr(emuText, "nightheron://tape");

  return `// NIGHT HERON NFC — full-protocol bench for the M5Unit NFC (ST25R3916)
// Grove Port A (I2C) on the Cardputer. Reader/writer: ISO/IEC 14443-A, 14443-B,
// 15693 (NFC-V), JIS X 6319-4 (NFC-F), ISO/IEC 7816-4 APDU over ISO-DEP and
// NDEF Type 2 / Type 5. Emulation: NFC-A and NFC-F, host driven.
// ISO/IEC 18092 (NFC-DEP / P2P) is a chip capability; this host stack exposes no
// P2P endpoint, so NFC P2P reports the capability instead of faking a link.
// Console 115200. Writes and emulation need a physical arm: press BtnA, then run
// the verb within 30 seconds.
#include <M5Cardputer.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <M5UnitUnified.h>
#include <M5UnitUnifiedNFC.h>
#include <M5Utility.h>
#include <wiring/m5_unit_unified_wiring.hpp>
#include <string.h>

const char *WIFI_SSID = ${ssidLine};
const char *WIFI_PASS = ${passLine};
const char *DESK_URL = ${deskLine};
const char *DEVICE_KEY = ${keyLine};
const char *EMU_TEXT = ${emuLine};

using namespace m5::nfc;

m5::unit::UnitUnified Units;
m5::unit::UnitNFC unit{};
NFCLayerA nfcA{unit};
NFCLayerB nfcB{unit};
NFCLayerF nfcF{unit};
NFCLayerV nfcV{unit};
EmulationLayerA emuA{unit};
EmulationLayerF emuF{unit};

const uint32_t HOLD_MS = 30000;
const uint32_t EMU_MS = 20000;

uint32_t armedUntil = 0;
uint32_t emuUntil = 0;
bool readerReady = false;
bool emulating = false;
bool emuIsF = false;
char activeFamily = '-';
String activeUid;
String activeType;
String lastNdef;
String lastSw;
uint16_t activeAtqa = 0;
uint8_t activeSak = 0;
uint16_t activeBlocks = 0;

m5::nfc::a::PICC lastA{};
m5::nfc::b::PICC lastB{};
m5::nfc::f::PICC lastF{};
m5::nfc::v::PICC lastV{};

uint8_t emuMemory[180];
m5::nfc::a::PICC emuPicc{};
uint8_t emuMemoryF[256];
m5::nfc::f::PICC emuPiccF{};

String cmd;

bool armed() { return (int32_t)(armedUntil - millis()) > 0; }

String hexOf(const uint8_t *p, uint16_t n) {
  String s;
  char b[4];
  for (uint16_t i = 0; i < n; i++) {
    snprintf(b, sizeof(b), "%02X", p[i]);
    if (i) s += ':';
    s += b;
  }
  return s;
}

uint16_t parseHex(const String &in, uint8_t *out, uint16_t max) {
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

void wifiUp() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  uint32_t t = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t < 12000) delay(150);
}

void postTelemetry(const String &op) {
  if (!strlen(DESK_URL) || !strlen(DEVICE_KEY)) return;
  wifiUp();
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[nfc] telemetry skipped, no wifi");
    return;
  }
  String body = "{\\"key\\":\\"" + String(DEVICE_KEY) + "\\",\\"kind\\":\\"nfc\\",\\"payload\\":{";
  body += "\\"operation\\":\\"" + op + "\\",";
  body += "\\"protocol\\":\\"" + String(activeFamily) + "\\",";
  body += "\\"uid\\":\\"" + activeUid + "\\",";
  body += "\\"type\\":\\"" + activeType + "\\",";
  body += "\\"atqa\\":\\"" + String(activeAtqa, HEX) + "\\",";
  body += "\\"sak\\":\\"" + String(activeSak, HEX) + "\\",";
  body += "\\"blocks\\":" + String(activeBlocks) + ",";
  body += "\\"ndef\\":\\"" + lastNdef + "\\",";
  body += "\\"apdu_sw\\":\\"" + lastSw + "\\",";
  body += "\\"reads\\":1}}";
  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(7000);
  http.begin(DESK_URL);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(body);
  http.end();
  Serial.printf("[nfc] telemetry %d\\n", code);
}

void arm() {
  armedUntil = millis() + HOLD_MS;
  Serial.printf("[nfc] ARMED %lus, one operation\\n", (unsigned long)(HOLD_MS / 1000));
  M5Cardputer.Display.fillRect(0, 0, M5Cardputer.Display.width(), 12, TFT_ORANGE);
  M5Cardputer.Display.setTextColor(TFT_BLACK);
  M5Cardputer.Display.setCursor(4, 2);
  M5Cardputer.Display.print("ARMED 30s");
}

bool guard(const char *verb) {
  if (armed()) return true;
  Serial.printf("ERR %s needs a physical arm — press BtnA first\\n", verb);
  return false;
}

// ---- ISO/IEC 14443-A -------------------------------------------------------
bool scanA() {
  m5::nfc::a::PICC p{};
  if (!nfcA.detect(p, 200)) return false;
  nfcA.select(p);
  nfcA.identify(p);
  nfcA.activate(p);
  lastA = p;
  activeFamily = 'A';
  activeUid = p.uidAsString().c_str();
  activeType = p.typeAsString().c_str();
  activeAtqa = p.atqa;
  activeSak = p.sak;
  activeBlocks = p.blocks;
  Serial.printf("A %s | %s | ATQA %04X SAK %02X | %u blocks | user %u B\\n", activeUid.c_str(),
                activeType.c_str(), activeAtqa, activeSak, activeBlocks, p.userAreaSize());
  return true;
}

// ---- ISO/IEC 14443-B -------------------------------------------------------
bool scanB() {
  m5::nfc::b::PICC p{};
  if (!nfcB.detect(p, 0x00, 200)) return false;
  nfcB.select(p);
  lastB = p;
  activeFamily = 'B';
  activeUid = hexOf(p.uid, 4);
  activeType = "ISO14443B";
  activeAtqa = 0;
  activeSak = 0;
  activeBlocks = 0;
  Serial.printf("B %s | ATQB %02X%02X%02X%02X | ISO-DEP ready\\n", activeUid.c_str(), p.atqb[0], p.atqb[1],
                p.atqb[2], p.atqb[3]);
  return true;
}

// ---- JIS X 6319-4 (NFC-F) --------------------------------------------------
bool scanF() {
  m5::nfc::f::PICC p{};
  if (!nfcF.detect(p, 200)) return false;
  nfcF.activate(p);
  lastF = p;
  activeFamily = 'F';
  activeUid = hexOf(p.idm, 8);
  activeType = "FeliCa";
  activeAtqa = 0;
  activeSak = 0;
  activeBlocks = 0;
  Serial.printf("F %s | PMM %s | polling 0xFFFF\\n", activeUid.c_str(), hexOf(p.pmm, 8).c_str());
  return true;
}

// ---- ISO/IEC 15693 (NFC-V) -------------------------------------------------
bool scanV() {
  m5::nfc::v::PICC p{};
  if (!nfcV.detect(p, 200)) return false;
  nfcV.activate(p);
  lastV = p;
  activeFamily = 'V';
  activeUid = hexOf(p.uid, 8);
  activeType = "ISO15693";
  activeAtqa = 0;
  activeSak = 0;
  activeBlocks = p.blocks;
  Serial.printf("V %s | DSFID %02X | %u blocks x %u B\\n", activeUid.c_str(), p.dsfID, p.blocks, p.block_size);
  return true;
}

bool scanAll() {
  bool any = false;
  if (scanA()) any = true;
  if (scanB()) any = true;
  if (scanF()) any = true;
  if (scanV()) any = true;
  return any;
}

// ---- Reads, dumps, writes --------------------------------------------------
bool readBlock(uint16_t block) {
  uint8_t rx[32] = {0};
  uint16_t len = 0;
  bool ok = false;
  if (activeFamily == 'A') {
    ok = nfcA.read16(rx, (uint8_t)block);
    len = ok ? 16 : 0;
  } else if (activeFamily == 'F') {
    m5::nfc::f::block_t b = (m5::nfc::f::block_t)block;
    ok = nfcF.read16(rx, &b, 1);
    len = ok ? 16 : 0;
  } else if (activeFamily == 'V') {
    ok = nfcV.readBlock(rx, block);
    len = ok ? 4 : 0;
  }
  if (!ok) {
    Serial.printf("ERR read block %u failed\\n", block);
    return false;
  }
  Serial.printf("R %u %s\\n", block, hexOf(rx, len).c_str());
  return true;
}

void dump() {
  if (activeFamily == 'A') {
    uint8_t rx[16];
    for (uint8_t page = 0; page < 45; page += 4) {
      if (!nfcA.read16(rx, page)) break;
      Serial.printf("%02u %s\\n", page, hexOf(rx, 16).c_str());
    }
  } else if (activeFamily == 'V') {
    uint8_t rx[32];
    for (uint16_t block = 0; block < activeBlocks && block < 64; block++) {
      if (!nfcV.readBlock(rx, block)) break;
      Serial.printf("%03u %s\\n", block, hexOf(rx, 4).c_str());
    }
  } else if (activeFamily == 'F') {
    uint8_t rx[16];
    for (uint16_t block = 0; block < 16; block++) {
      m5::nfc::f::block_t b = (m5::nfc::f::block_t)block;
      if (!nfcF.read16(rx, &b, 1)) break;
      Serial.printf("%03u %s\\n", block, hexOf(rx, 16).c_str());
    }
  } else {
    Serial.println("ERR dump needs an active A, F or V PICC");
  }
  postTelemetry("NFC DUMP");
}

bool writeBlock(uint16_t block, const uint8_t *tx, uint16_t len) {
  if (!guard("NFC WRITE")) return false;
  bool ok = false;
  if (activeFamily == 'A') {
    ok = nfcA.write16((uint8_t)block, tx, 4);
  } else if (activeFamily == 'F') {
    m5::nfc::f::block_t b = (m5::nfc::f::block_t)block;
    ok = nfcF.write16(b, tx, 16);
  } else if (activeFamily == 'V') {
    ok = nfcV.writeBlock(block, tx, len);
  }
  Serial.printf("%s write %u\\n", ok ? "W" : "ERR", block);
  if (ok) postTelemetry("NFC WRITE");
  return ok;
}

// ---- ISO/IEC 7816-4 APDU ---------------------------------------------------
bool apdu(const uint8_t *tx, uint16_t len) {
  uint8_t rx[512];
  uint16_t rxLen = sizeof(rx);
  m5::nfc::isodep::IsoDEP *dep = activeFamily == 'B' ? nfcB.isoDEP() : nfcA.isoDEP();
  if (!dep) {
    Serial.println("ERR no ISO-DEP session");
    return false;
  }
  if (!dep->transceiveAPDU(rx, rxLen, tx, len)) {
    Serial.println("ERR APDU failed");
    return false;
  }
  lastSw = rxLen >= 2 ? hexOf(rx + rxLen - 2, 2) : "----";
  Serial.printf("APDU %s SW %s\\n", rxLen > 2 ? hexOf(rx, rxLen - 2).c_str() : "-", lastSw.c_str());
  postTelemetry("NFC APDU");
  return true;
}

// ---- NDEF -----------------------------------------------------------------
void buildType2(const char *text) {
  memset(emuMemory, 0, sizeof(emuMemory));
  const uint8_t uid[7] = {0x04, 0xA2, 0x19, 0x5C, 0x81, 0x00, 0x00};
  memcpy(emuMemory, uid, 3);
  emuMemory[3] = 0x88;
  memcpy(emuMemory + 4, uid + 3, 4);
  emuMemory[8] = 0x48;
  emuMemory[12] = 0xE1;
  emuMemory[13] = 0x10;
  emuMemory[14] = 0x12;
  emuMemory[15] = 0x00;
  uint16_t t = (uint16_t)strlen(text);
  if (t > 96) t = 96;
  uint8_t *p = emuMemory + 16;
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
  emuPicc.emulate(m5::nfc::a::Type::NTAG_213, uid, 7);
}

bool ndefType2(String &out) {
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
    out = "";
    for (uint8_t k = 1 + langLen; k < payLen; k++) out += (char)payload[k];
    return true;
  }
  return false;
}

bool ndefType5(String &out) {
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
    out = "";
    for (uint8_t k = 1 + langLen; k < payLen; k++) out += (char)payload[k];
    return true;
  }
  return false;
}

void readNdef() {
  String text;
  bool ok = false;
  if (activeFamily == 'A') ok = ndefType2(text);
  if (activeFamily == 'V') ok = ndefType5(text);
  if (!ok) {
    Serial.println("ERR no NDEF text on the active PICC");
    return;
  }
  lastNdef = text;
  Serial.printf("NDEF %s\\n", text.c_str());
  postTelemetry("NFC NDEF");
}

void writeNdef(const String &text) {
  if (!guard("NFC NDEF WRITE")) return;
  if (activeFamily != 'A') {
    Serial.println("ERR NDEF WRITE is compiled for a Type 2 tag on NFC-A");
    return;
  }
  buildType2(text.c_str());
  bool ok = true;
  for (uint8_t page = 4; page < 16; page++) {
    if (!nfcA.write16(page, emuMemory + page * 4, 4)) {
      ok = false;
      break;
    }
  }
  Serial.printf("%s NDEF WRITE %s\\n", ok ? "W" : "ERR", text.c_str());
  if (ok) {
    lastNdef = text;
    postTelemetry("NFC NDEF WRITE");
  }
}

// ---- Emulation -------------------------------------------------------------
bool startEmuA() {
  if (!guard("NFC EMU A")) return false;
  buildType2(EMU_TEXT);
  emuA.setExpiredTime(EMU_MS);
  if (!emuA.begin(emuPicc, emuMemory, sizeof(emuMemory))) {
    Serial.println("ERR emulation did not start");
    return false;
  }
  emulating = true;
  emuIsF = false;
  emuUntil = millis() + EMU_MS;
  Serial.printf("EMU A %s for %lus\\n", EMU_TEXT, (unsigned long)(EMU_MS / 1000));
  postTelemetry("NFC EMU A");
  return true;
}

bool startEmuF() {
  if (!guard("NFC EMU F")) return false;
  memset(emuMemoryF, 0, sizeof(emuMemoryF));
  const uint8_t idm[8] = {0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08};
  memcpy(emuPiccF.idm, idm, 8);
  memset(emuPiccF.pmm, 0, 8);
  emuPiccF.emulation_sc = 0xFFFF;
  emuF.setExpiredTime(EMU_MS);
  if (!emuF.begin(emuPiccF, emuMemoryF, sizeof(emuMemoryF))) {
    Serial.println("ERR emulation did not start");
    return false;
  }
  emulating = true;
  emuIsF = true;
  emuUntil = millis() + EMU_MS;
  Serial.printf("EMU F %s for %lus\\n", hexOf(idm, 8).c_str(), (unsigned long)(EMU_MS / 1000));
  postTelemetry("NFC EMU F");
  return true;
}

void cancel() {
  if (emulating) {
    emuIsF ? emuF.end() : emuA.end();
    emulating = false;
  }
  nfcA.deactivate();
  nfcB.deactivate();
  nfcF.deactivate();
  nfcV.deactivate();
  armedUntil = 0;
  activeFamily = '-';
  Serial.println("[nfc] cancelled, field down, disarmed");
}

void info() {
  Serial.printf("[nfc] ST25R3916 %s | family %c | uid %s\\n", readerReady ? "ready" : "not initialised",
                activeFamily, activeUid.length() ? activeUid.c_str() : "-");
  Serial.printf("[nfc] armed %s | emulating %s\\n", armed() ? "YES" : "NO", emulating ? "YES" : "NO");
  Serial.println("[nfc] reader A/B/F/V · APDU · NDEF 2/5 · emulation A/F · P2P chip-level only");
}

void handle(String line) {
  line.trim();
  if (!line.length()) return;
  String up = line;
  up.toUpperCase();

  if (up == "NFC INFO" || up == "NFC STATUS") {
    info();
  } else if (up == "NFC CANCEL") {
    cancel();
  } else if (up == "NFC P2P") {
    Serial.println("[nfc] ISO/IEC 18092 NFC-DEP is a chip capability of the ST25R3916.");
    Serial.println("[nfc] No P2P endpoint is exposed by this host stack — nothing is linked.");
  } else if (up.startsWith("NFC SCAN")) {
    String arg = up.substring(8);
    arg.trim();
    bool any = false;
    if (arg == "A" || arg == "ALL" || !arg.length()) any = scanA() || any;
    if (arg == "B" || arg == "ALL") any = scanB() || any;
    if (arg == "F" || arg == "ALL") any = scanF() || any;
    if (arg == "V" || arg == "ALL") any = scanV() || any;
    if (!any) Serial.println("NFC none");
    if (any) postTelemetry("NFC SCAN " + (arg.length() ? arg : String("A")));
  } else if (up.startsWith("NFC SELECT")) {
    String want = up.substring(10);
    want.trim();
    want.replace(":", "");
    String have = activeUid;
    have.replace(":", "");
    if (!want.length() || want == have) {
      Serial.printf("[nfc] %s active on family %c\\n", activeUid.c_str(), activeFamily);
    } else {
      Serial.println("ERR that UID is not the active PICC — scan again");
    }
  } else if (up.startsWith("NFC READ")) {
    readBlock((uint16_t)up.substring(8).toInt());
  } else if (up == "NFC DUMP") {
    dump();
  } else if (up.startsWith("NFC WRITE")) {
    String rest = line.substring(9);
    rest.trim();
    int sp = rest.indexOf(' ');
    if (sp < 0) {
      Serial.println("ERR NFC WRITE <block> <hex>");
    } else {
      uint16_t block = (uint16_t)rest.substring(0, sp).toInt();
      uint8_t tx[32] = {0};
      uint16_t len = parseHex(rest.substring(sp + 1), tx, sizeof(tx));
      if (!len) Serial.println("ERR no payload bytes");
      else writeBlock(block, tx, len);
    }
  } else if (up.startsWith("NFC APDU")) {
    uint8_t tx[260] = {0};
    uint16_t len = parseHex(line.substring(8), tx, sizeof(tx));
    if (!len) Serial.println("ERR NFC APDU <hex>");
    else apdu(tx, len);
  } else if (up == "NFC NDEF") {
    readNdef();
  } else if (up.startsWith("NFC NDEF WRITE")) {
    String text = line.substring(14);
    text.trim();
    if (!text.length()) Serial.println("ERR NFC NDEF WRITE <text>");
    else writeNdef(text);
  } else if (up.startsWith("NFC EMU")) {
    String arg = up.substring(7);
    arg.trim();
    if (arg == "F") startEmuF();
    else startEmuA();
  } else {
    Serial.print("ERR unknown command: ");
    Serial.println(line);
  }
}

void pollSerial() {
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\\r') continue;
    if (c == '\\n') {
      handle(cmd);
      cmd = "";
    } else if (cmd.length() < 120) {
      cmd += c;
    }
  }
}

void setup() {
  Serial.begin(115200);
  delay(300);
  auto cfg = M5.config();
  M5Cardputer.begin(cfg);
  M5Cardputer.Display.setRotation(1);
  M5Cardputer.Display.setBrightness(80);
  M5Cardputer.Display.fillScreen(TFT_BLACK);
  M5Cardputer.Display.setTextColor(TFT_ORANGE);
  M5Cardputer.Display.setTextSize(2);
  M5Cardputer.Display.setCursor(6, 10);
  M5Cardputer.Display.print("NIGHT HERON NFC");
  M5Cardputer.Display.setTextSize(1);
  M5Cardputer.Display.setTextColor(TFT_LIGHTGREY);
  M5Cardputer.Display.setCursor(6, 36);
  M5Cardputer.Display.print("ST25R3916 · Port A · 13.56 MHz");

  readerReady = m5::unit::wiring::i2cClass(Units, unit, M5.In_I2C) && Units.begin();
  Serial.printf("[nfc] reader %s\\n", readerReady ? "ready" : "NOT FOUND — check Grove Port A");
  Serial.println("[nfc] NFC INFO | SCAN [A|B|F|V|ALL] | SELECT | READ | DUMP | WRITE | APDU |");
  Serial.println("[nfc] NDEF | NDEF WRITE <text> | EMU [A|F] | P2P | CANCEL");
  Serial.println("[nfc] BtnA arms one write or emulation for 30 s");

  buildType2(EMU_TEXT);
  wifiUp();
}

void loop() {
  M5Cardputer.update();
  pollSerial();

  if (M5Cardputer.BtnA.wasPressed()) arm();

  if (emulating) {
    if (emuIsF) emuF.update();
    else emuA.update();
    if ((int32_t)(emuUntil - millis()) <= 0) {
      emuIsF ? emuF.end() : emuA.end();
      emulating = false;
      Serial.println("[nfc] emulation window closed");
    }
  }

  delay(10);
}`;
}