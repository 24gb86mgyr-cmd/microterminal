// The BLE half of the firmware: a GATT peripheral that streams the tape, plus
// the receiver sketch for a second board. Both are generated from the same UUIDs
// the desk connects with, so the three sides cannot drift apart.

import { BLE_CMD, BLE_FRAME, BLE_INFO, BLE_NAME, BLE_SERVICE } from "@/lib/bleTransport";

// Injected into the R02.2 sketch. NimBLE-Arduino 1.4 signatures.
export function buildBleBlock() {
  return `// ------------------------------------------------------------ BLE direct link
// The tape leaves the board over BLE, not HTTP. A second M5Stack - or this desk,
// through Web Bluetooth - connects straight to the Cardputer and reads the same
// rows the screen draws. No Wi-Fi, no C5, no bridge in the path.
//
//   service ${BLE_SERVICE}
//     FRAME notify  board -> peer, one JSON object per notification
//     CMD   write   peer -> board: one tape row, a headline, or a verb
//     INFO  read    version and tape count
//
// A peer that writes {"s":"SPY","p":599.12,"c":0.42} puts that row on the screen
// here, so a phone or a second board can drive the tape with no network at all.
//
// Optional: if NimBLE is not in the toolchain the sketch still builds, and BLE
// answers "unavailable" instead of failing the whole firmware.

#if __has_include(<NimBLEDevice.h>)
#define NH_BLE_LIB 1
#include <NimBLEDevice.h>

const char *BLE_NAME = "${BLE_NAME}";
const char *BLE_SERVICE = "${BLE_SERVICE}";
const char *BLE_FRAME = "${BLE_FRAME}";
const char *BLE_CMD = "${BLE_CMD}";
const char *BLE_INFO = "${BLE_INFO}";

NimBLEServer *bleServer = nullptr;
NimBLECharacteristic *bleFrame = nullptr;
NimBLECharacteristic *bleCmd = nullptr;
bool bleUp = false;
uint8_t blePeers = 0;
uint32_t bleFramesOut = 0;
uint32_t bleLastPush = 0;
String bleLastCmd;

// Quotes and line breaks would break the frame, so they become spaces.
String bleText(const String &in, uint16_t max) {
  String out;
  for (uint16_t i = 0; i < in.length() && out.length() < max; i++) {
    char c = in[i];
    out += (c == '"' || c == '\\\\' || c == '\\n' || c == '\\r') ? ' ' : c;
  }
  return out;
}

void blePush(const String &line) {
  if (!bleUp || !blePeers || !bleFrame || !line.length()) return;
  bleFrame->setValue((uint8_t *)line.c_str(), line.length());
  bleFrame->notify();
  bleFramesOut++;
}

String bleRow(uint8_t i) {
  char buf[112];
  snprintf(buf, sizeof(buf), "{\\"s\\":\\"%s\\",\\"p\\":%.2f,\\"c\\":%.2f}", tape[i].sym.c_str(), tape[i].price, tape[i].pct);
  return String(buf);
}

// The whole tape goes out as one notification per row: a peer that joins late
// gets the full screen, not just the next tick.
void blePushTape() {
  bleLastPush = millis();
  if (!blePeers) return;
  for (uint8_t i = 0; i < tapeCount; i++) blePush(bleRow(i));
  if (headline.length()) {
    blePush(String("{\\"h\\":\\"") + bleText(headline, 90) + "\\",\\"src\\":\\"" + bleText(headlineSrc, 24) + "\\"}");
  }
}

void bleApplyRow(const String &obj) {
  String sym = jsonField(obj, "s");
  float price = jsonNum(obj, "p");
  if (!sym.length() || price <= 0) return;
  for (uint8_t i = 0; i < tapeCount; i++) {
    if (tape[i].sym == sym) {
      tape[i].price = price;
      tape[i].pct = jsonNum(obj, "c");
      lastFeed = millis();
      feedOk = true;
      return;
    }
  }
  if (tapeCount >= 12) return;
  tape[tapeCount].sym = sym;
  tape[tapeCount].price = price;
  tape[tapeCount].pct = jsonNum(obj, "c");
  tapeCount++;
  lastFeed = millis();
  feedOk = true;
}

// The CMD characteristic is polled, not overridden. The write-callback signature
// changed between NimBLE-Arduino 1.x and 2.x, and a mismatched override compiles
// into a method that never fires - which looks alive and silently does nothing.
void bleHandleWrite(const String &text) {
  if (!text.length()) return;
  if (text.indexOf("\\"h\\":") >= 0) {
    String h = jsonField(text, "h");
    if (h.length()) {
      headline = h;
      headlineSrc = jsonField(text, "src");
      scrollX = 0;
    }
  } else if (text.indexOf("\\"s\\":") >= 0) {
    bleApplyRow(text);
  } else {
    String out = runVerb(text);
    if (out.length()) blePush(out);
    txWrite(String("[ble] ") + text + " -> " + out + "\\r\\n");
  }
  if (tapeView) drawTape();
  blePushTape();
}

// Peers are read from the server rather than counted by a connect callback, for
// the same reason: getConnectedCount() is the same call in every NimBLE version.
void bleRefreshPeers() {
  if (!bleUp || !bleServer) { blePeers = 0; return; }
  uint8_t now = (uint8_t)bleServer->getConnectedCount();
  if (now > blePeers) blePushTape();
  blePeers = now;
}

void bleBegin() {
  if (bleUp) return;
  NimBLEDevice::init(BLE_NAME);
  NimBLEDevice::setMTU(185);
  bleServer = NimBLEDevice::createServer();
  NimBLEService *svc = bleServer->createService(BLE_SERVICE);
  bleFrame = svc->createCharacteristic(BLE_FRAME, NIMBLE_PROPERTY::NOTIFY);
  bleCmd = svc->createCharacteristic(BLE_CMD, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  NimBLECharacteristic *info = svc->createCharacteristic(BLE_INFO, NIMBLE_PROPERTY::READ);
  String infoValue = String(SA_VERSION) + "|" + String((unsigned)tapeCount);
  info->setValue((uint8_t *)infoValue.c_str(), infoValue.length());
  svc->start();
  NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(BLE_SERVICE);
  adv->setName(BLE_NAME);
  adv->start();
  bleUp = true;
  Serial.println("[ble] NH-TAPE advertising - FRAME notify, CMD write");
}

void bleEnd() {
  if (bleUp) NimBLEDevice::deinit(true);
  bleUp = false;
  blePeers = 0;
  bleFrame = nullptr;
  bleCmd = nullptr;
  bleServer = nullptr;
}

void bleTick() {
  if (!bleUp) return;
  bleRefreshPeers();
  if (bleCmd) {
    String incoming = String(bleCmd->getValue().c_str());
    if (incoming.length() && incoming != bleLastCmd) {
      bleLastCmd = incoming;
      bleHandleWrite(incoming);
    }
  }
  if (!blePeers) return;
  if (millis() - bleLastPush < FEED_MS) return;
  blePushTape();
}

#else
#define NH_BLE_LIB 0
// No NimBLE in this toolchain: BLE reports unavailable, everything else is
// untouched.
const char *BLE_NAME = "${BLE_NAME}";
bool bleUp = false;
uint8_t blePeers = 0;
uint32_t bleFramesOut = 0;
void bleBegin() {}
void bleEnd() {}
void bleTick() {}
#endif

`;
}

// The receiver: a second Cardputer that scans for NH-TAPE, subscribes to FRAME
// and draws the rows it is told. No Wi-Fi credentials anywhere in it.
export function buildBlePeer() {
  return `// NH / BLE PEER - the receiving half of the direct link.
// Flash this on a second Cardputer (or any ESP32-S3 with a display you adapt):
// it finds the transmitting board by service UUID, subscribes to FRAME and
// draws the tape it is streamed. Nothing here joins Wi-Fi.
//
//   service ${BLE_SERVICE}
//     FRAME notify  one JSON object per row, or the chyron

#include <M5Cardputer.h>
#include <NimBLEDevice.h>

static const char *SERVICE = "${BLE_SERVICE}";
static const char *FRAME = "${BLE_FRAME}";
static const char *WANT = "${BLE_NAME}";

struct Row {
  String sym;
  float price;
  float pct;
};

Row rows[12];
uint8_t count = 0;
String headline;
String headlineSrc;
bool linked = false;
NimBLEClient *client = nullptr;
NimBLEAdvertisedDevice target;
unsigned long lastTry = 0;

String field(const String &body, const char *key) {
  String needle = String("\\"") + key + "\\"";
  int at = body.indexOf(needle);
  if (at < 0) return "";
  at = body.indexOf(':', at + (int)needle.length());
  if (at < 0) return "";
  at = body.indexOf('"', at);
  if (at < 0) return "";
  int end = body.indexOf('"', at + 1);
  if (end < 0) return "";
  return body.substring(at + 1, end);
}

float number(const String &body, const char *key) {
  String needle = String("\\"") + key + "\\"";
  int at = body.indexOf(needle);
  if (at < 0) return 0.0f;
  at = body.indexOf(':', at + (int)needle.length());
  if (at < 0) return 0.0f;
  return body.substring(at + 1).toFloat();
}

void draw() {
  auto &d = M5Cardputer.Display;
  d.fillScreen(TFT_BLACK);
  d.setTextSize(1);
  d.setCursor(2, 2);
  d.setTextColor(0x7A1E);
  d.print("NH / BLE PEER");
  d.setCursor(d.width() - 40, 2);
  d.setTextColor(linked ? TFT_GREEN : TFT_DARKGREY);
  d.print(linked ? "LINK" : "SCAN");
  d.drawFastHLine(0, 13, d.width(), 0x39E7);

  if (!count) {
    d.setCursor(2, 20);
    d.setTextColor(TFT_DARKGREY);
    d.print(linked ? String("linked - waiting for the first row") : String("scanning for ") + WANT);
  }
  for (uint8_t i = 0; i < count && i < 6; i++) {
    int y = 17 + i * 12;
    d.setCursor(2, y);
    d.setTextColor(TFT_LIGHTGREY);
    d.print(rows[i].sym);
    d.setCursor(66, y);
    d.setTextColor(TFT_WHITE);
    d.printf("%9.2f", rows[i].price);
    d.setCursor(150, y);
    d.setTextColor(rows[i].pct >= 0 ? TFT_GREEN : TFT_RED);
    d.printf("%+6.2f%%", rows[i].pct);
  }

  d.drawFastHLine(0, d.height() - 18, d.width(), 0x39E7);
  d.setCursor(2, d.height() - 12);
  d.setTextColor(TFT_DARKGREY);
  d.print(headline.length() ? headline : "no headline yet");
}

void apply(const String &line) {
  if (line.indexOf("\\"h\\":") >= 0) {
    String h = field(line, "h");
    if (h.length()) {
      headline = h;
      headlineSrc = field(line, "src");
    }
  } else if (line.indexOf("\\"s\\":") >= 0) {
    String sym = field(line, "s");
    float price = number(line, "p");
    if (!sym.length() || price <= 0) return;
    for (uint8_t i = 0; i < count; i++) {
      if (rows[i].sym == sym) {
        rows[i].price = price;
        rows[i].pct = number(line, "c");
        return;
      }
    }
    if (count >= 12) return;
    rows[count].sym = sym;
    rows[count].price = price;
    rows[count].pct = number(line, "c");
    count++;
  }
}

class NotifyCallbacks : public NimBLERemoteCharacteristicCallbacks {
  void onNotify(NimBLERemoteCharacteristic *c, uint8_t *data, size_t len) override {
    apply(String((const char *)data).substring(0, len));
    draw();
  }
};

bool link() {
  NimBLEScan *scan = NimBLEDevice::getScan();
  scan->setActiveScan(true);
  scan->start(5);
  NimBLEScanResults *found = scan->getResults();
  bool have = false;
  for (int i = 0; found && i < found->getCount(); i++) {
    NimBLEAdvertisedDevice dev = found->getDevice(i);
    if (dev.isAdvertisingService(NimBLEUUID(SERVICE))) {
      target = dev;
      have = true;
      break;
    }
  }
  scan->clearResults();
  if (!have) return false;

  client = NimBLEDevice::createClient();
  if (!client->connect(&target)) {
    NimBLEDevice::deleteClient(client);
    client = nullptr;
    return false;
  }
  NimBLERemoteService *svc = client->getService(SERVICE);
  if (!svc) return false;
  NimBLERemoteCharacteristic *ch = svc->getCharacteristic(FRAME);
  if (!ch) return false;
  ch->subscribe(true, new NotifyCallbacks());
  return true;
}

void setup() {
  Serial.begin(115200);
  delay(200);
  auto cfg = M5.config();
  M5Cardputer.begin(cfg);
  M5Cardputer.Display.setRotation(1);
  M5Cardputer.Display.setBrightness(90);
  NimBLEDevice::init("NH-PEER");
  draw();
}

void loop() {
  M5Cardputer.update();
  if (client && client->isConnected()) {
    if (!linked) {
      linked = true;
      draw();
    }
  } else {
    if (linked) {
      linked = false;
      draw();
    }
    if (millis() - lastTry > 5000) {
      lastTry = millis();
      linked = link();
      draw();
    }
  }
  delay(20);
}
`;
}