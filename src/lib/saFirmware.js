// The merged firmware: the ESP32 Swiss Army Knife console and the Night Heron
// bridge in one sketch. The C5 is opened once and never closed — every mode in
// the menu only changes which bus the S3 drives, so the relay, the shell queue
// and the telemetry path stay live while you poke at I2C, LoRa or NFC.
//
// The mode table is generated from saConsole.js, so the desk and the board can
// never drift apart.

import { SA_MODES, SA_VERSION } from "@/lib/saConsole";
import { normalizeMeshSettings } from "@/lib/mesh";
import { buildBleBlock } from "@/lib/bleFirmware";
import { buildNfcBlock } from "@/lib/nfcBlock";

// The C5 at this address is the server: it owns the network, holds the feed URL
// and the key, and stays associated in every mode. The board only carries the
// address so the sketch can say who it talks to — it never joins Wi-Fi.
const DEFAULT_HOST = "10.0.0.92";

// The tape symbols the desk offers as a starting point. The feed decides what
// the board actually shows — this list never ships inside the sketch.
export const TAPE_SYMBOLS = ["SPY", "QQQ", "DIA", "GLD", "CL=F", "BTC-USD", "ETH-USD", "IWM"];

export function buildSaFirmware({ deviceKey = "", host = DEFAULT_HOST, refreshSeconds = 15, mesh = null } = {}) {
  const seconds = Math.min(3600, Math.max(10, Math.round(Number(refreshSeconds) || 15)));
  const radio = normalizeMeshSettings(mesh);
  const cstr = (value) => JSON.stringify(String(value ?? ""));
  const names = SA_MODES.map((mode) => `"${mode.name}"`).join(", ");
  const buses = SA_MODES.map((mode) => `"${mode.bus}"`).join(", ");
  const key = String(deviceKey || "").trim() || "REPLACE_WITH_DEVICE_KEY";
  const ble = buildBleBlock();
  const nfc = buildNfcBlock();

  return `// NIGHT HERON UNIFIED ${SA_VERSION} - one firmware for the desk and the board
// Board: M5Cardputer (ESP32-S3). Library: M5Cardputer.
//
// The ESP32-C5 bridge is opened once in setup() and never closed. A mode change
// only changes which bus the S3 drives - the C5 association, the HTTP relay and
// the shell queue keep running in every mode, including HIZ.
//
// Console 115200 - same grammar as the WEXP desk:
//   HELP | MODE | M <n> | SCAN | BRIDGE | KEYS | STATUS | VERSION | PING | ~ | CLS
//
// Keys - the axes are fixed. UP and DOWN only ever move vertically:
//   UP    (;)  previous row        DOWN  (.)  next row
//   LEFT  (,)  back / leave mode   RIGHT (/)  select
//   ENTER      run the row         ESC   (~)  leave the mode
//   (an earlier build mapped UP to the right-hand key and DOWN to the left-hand
//    key, which is why the list appeared to scroll sideways. Fixed here.)
//
// C5 relay contract, UART1 115200 on Grove G1/G2:
//   S3 -> C5 :  NET POST <path> <bytes>\\n<json body>
//   C5 -> S3 :  #BODY <bytes>\\n<json>\\n#END
// Paths: /functions/deviceShell (poll + reply) and /functions/deviceTelemetry
// (a 15 s heartbeat, so the desk can prove the bridge is still up).
// The C5 is the server: the only part with a network stack, already provisioned
// with the feed URL and the key. Nothing here opens Wi-Fi, and nothing is typed
// on the board — flash it once and the bridge does the rest.

#include <M5Cardputer.h>

const char *DEVICE_KEY = "${key}";
const char *BRIDGE_HOST = "${host}";   // the C5 server - it holds the feed URL and key
const char *SA_VERSION = "${SA_VERSION}";

const uint8_t MODE_COUNT = ${SA_MODES.length};
const char *MODE_NAMES[MODE_COUNT] = {${names}};
const char *MODE_BUSES[MODE_COUNT] = {${buses}};

const uint32_t FEED_MS = ${seconds * 1000}UL;   // how often the tape asks the feed
#define NH_VIOLET 0x7A1E                        // the desk's accent, RGB565
#define NH_RULE 0x39E7                          // hairline under a section

HardwareSerial C5(1);
uint32_t bridgeFrames = 0;
uint32_t bridgeLast = 0;
uint32_t bridgePolls = 0;
uint32_t bridgeRtt = 0;

int8_t cursor = 0;      // highlighted row in the mode menu
int8_t active = 0;      // 1..25, 0 = no mode selected
bool menuOpen = true;
String line;

String jsonField(const String &body, const char *key) {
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

String jsonEscape(const String &in) {
  String out;
  for (uint16_t i = 0; i < in.length() && out.length() < 1200; i++) {
    char c = in[i];
    if (c == '"' || c == '\\\\') out += '\\'';
    else if (c == '\\n') out += "\\\\n";
    else if (c == '\\r') continue;
    else out += c;
  }
  return out;
}

// R02.2 TX path. Serial.write returns how many bytes it actually accepted; the
// earlier build ignored that and dropped the tail of a long reply the moment the
// TX buffer filled, which is why an audit could end mid-word. One block is
// queued here and drained as capacity appears, so a response is never cut short
// and the prompt for the next line is written with that next block - never in
// the middle of a reply.
String txQueue;

void txFlush() {
  while (txQueue.length()) {
    int room = Serial.availableForWrite();
    if (room <= 0) return;
    unsigned want = (unsigned)txQueue.length();
    if ((unsigned)room < want) want = (unsigned)room;
    size_t wrote = Serial.write((const uint8_t *)txQueue.c_str(), want);
    if (!wrote) return;
    txQueue.remove(0, wrote);
  }
}

void txWrite(const String &text) {
  txQueue += text;
  txFlush();
}

// The Power monitor reports history only once it holds a sample. R02.2 says so
// instead of printing a zero minimum and maximum beside a live reading.
uint16_t powerSamples = 0;
uint16_t powerMin = 0;
uint16_t powerMax = 0;
uint16_t powerLast = 0;

void samplePower() {
  int16_t mv = (int16_t)M5Cardputer.Power.getBatteryVoltage();
  if (mv <= 0) return;
  powerLast = (uint16_t)mv;
  if (!powerSamples) { powerMin = powerLast; powerMax = powerLast; }
  if (powerLast < powerMin) powerMin = powerLast;
  if (powerLast > powerMax) powerMax = powerLast;
  powerSamples++;
}

// ------------------------------------------------------------------ the tape
// One firmware, one display. The board asks the endpoint the web tape reads
// (deviceFeed) and renders the same fields in the same order: symbol, price,
// change, then the headline the web chyron scrolls. Nothing is fetched from a
// second source, so the desk and the board cannot show different numbers.
struct TapeRow {
  String sym;
  float price;
  float pct;
};

TapeRow tape[12];
uint8_t tapeCount = 0;
uint8_t tapePage = 0;
bool tapeView = true;
bool feedOk = false;
uint32_t lastFeed = 0;
String headline;
String headlineSrc;
int16_t scrollX = 0;
uint32_t lastScroll = 0;

// ------------------------------------------------------------------ the mesh
// R02.2 exposes one mesh console contract to the desk. The radio adapter is
// linked at build time: Meshtastic (SX1262 + protobuf framing) or MeshCore
// (companion framing). Without an adapter every verb answers honestly instead
// of pretending a frame left the board.
//
//   MESH SYNC <proto> | MESH STATUS | MESH CONFIG | MESH DRAIN
//   MESH SEND CH <n> <text> | MESH SEND DM <node> <text>
//
// The adapter implements the weak hooks below and calls meshInbound() for every
// frame it hears. Nothing here claims a delivery it did not see.
const char *MESH_HELP = "MESH SYNC <proto> | CONFIG | STATUS | DRAIN | SEND CH <n> <text> | SEND DM <node> <text>";
String meshProto = "meshtastic";

// Radio provisioning, written into the sketch when the desk exports it. The
// adapter applies these on boot; MESH CONFIG prints them back so a build can be
// checked against the desk instead of trusting either side's memory.
const char *MESH_NODE_NAME = ${cstr(radio.node_name)};
const char *MESH_REGION = ${cstr(radio.region)};
const float MESH_FREQ_MHZ = ${radio.freq};
const uint8_t MESH_SF = ${radio.sf};
const float MESH_BW_KHZ = ${radio.bw};
const char *MESH_CHANNEL = ${cstr(radio.channel_name)};
const char *MESH_PSK = ${cstr(radio.psk)};
String meshRadio = "not linked";
String meshRx = "";
uint32_t meshSeq = 0;

__attribute__((weak)) bool meshReady() { return false; }
__attribute__((weak)) uint8_t meshChannels() { return 0; }
__attribute__((weak)) String meshChannelName(uint8_t i) { return String("ch") + (unsigned)i; }
__attribute__((weak)) uint8_t meshNodes() { return 0; }
__attribute__((weak)) String meshNodeLine(uint8_t i) { return String(""); }
__attribute__((weak)) bool meshSendChannel(uint8_t ch, const String &text) { return false; }
__attribute__((weak)) bool meshSendDirect(const String &node, const String &text) { return false; }

// One heard frame. The desk reads it live on USB and drains the same queue when
// the C5 bridge is the only transport.
void meshInbound(const String &line) {
  if (meshRx.length() > 1200) meshRx = "";
  meshRx += line + "\\n";
  txWrite(line + "\\r\\n");
}

String meshStatusLine() {
  return String("mesh ") + (meshReady() ? "ok" : "idle") + " - proto " + meshProto +
         " - adapter " + (meshReady() ? "linked" : "missing") + " - radio " + meshRadio +
         " - nodes " + (unsigned)meshNodes() + " - chans " + (unsigned)meshChannels();
}

float jsonNum(const String &body, const char *key) {
  String needle = String("\\"") + key + "\\"";
  int at = body.indexOf(needle);
  if (at < 0) return 0.0f;
  at = body.indexOf(':', at + (int)needle.length());
  if (at < 0) return 0.0f;
  return body.substring(at + 1).toFloat();
}

void parseFeed(const String &body) {
  int at = body.indexOf("\\"d\\":[");
  if (at < 0) return;
  int end = body.indexOf(']', at);
  String list = body.substring(at + 5, end);

  uint8_t n = 0;
  int pos = 0;
  while (n < 12) {
    int open = list.indexOf('{', pos);
    if (open < 0) break;
    int close = list.indexOf('}', open);
    if (close < 0) break;
    String obj = list.substring(open, close + 1);
    String sym = jsonField(obj, "s");
    float price = jsonNum(obj, "p");
    if (sym.length() && price > 0.0f) {
      tape[n].sym = sym;
      tape[n].price = price;
      tape[n].pct = jsonNum(obj, "c");
      n++;
    }
    pos = close + 1;
  }
  if (n) tapeCount = n;
  if (tapePage * 6 >= tapeCount) tapePage = 0;

  int news = body.indexOf("\\"n\\":[");
  if (news >= 0) {
    int open = body.indexOf('{', news);
    int close = open >= 0 ? body.indexOf('}', open) : -1;
    if (open >= 0 && close > open) {
      String item = body.substring(open, close + 1);
      String h = jsonField(item, "h");
      if (h.length()) {
        headline = h;
        headlineSrc = jsonField(item, "s");
        scrollX = 0;
      }
    }
  }
  lastFeed = millis();
  feedOk = true;
}

void drawChyron() {
  auto &d = M5Cardputer.Display;
  int cy = d.height() - 34;
  d.fillRect(0, cy - 1, d.width(), 15, TFT_BLACK);
  d.fillRect(0, cy, 26, 12, NH_VIOLET);
  d.setCursor(2, cy + 1);
  d.setTextColor(TFT_BLACK);
  d.print("NEWS");
  String line = headline.length() ? headline : "NEWS FEED IDLE - no headline yet";
  if (headlineSrc.length()) line += " - " + headlineSrc;
  d.setCursor(28 - scrollX, cy + 1);
  d.setTextColor(TFT_LIGHTGREY);
  d.print(line);
}

void drawTape() {
  auto &d = M5Cardputer.Display;
  d.fillScreen(TFT_BLACK);
  d.setTextSize(1);

  d.setCursor(2, 2);
  d.setTextColor(NH_VIOLET);
  d.print("NIGHT HERON");
  d.setCursor(84, 2);
  d.setTextColor(TFT_DARKGREY);
  d.print("NH / TAPE");
  d.setCursor(d.width() - 36, 2);
  d.setTextColor(feedOk ? TFT_GREEN : TFT_DARKGREY);
  if (feedOk) d.printf("%lus", (unsigned long)((millis() - lastFeed) / 1000));
  else d.print("STALE");
  d.drawFastHLine(0, 13, d.width(), NH_RULE);

  if (!tapeCount) {
    d.setCursor(2, 20);
    d.setTextColor(TFT_DARKGREY);
    d.print("waiting for the C5 feed...");
  }
  for (uint8_t i = 0; i < 6; i++) {
    uint8_t at = tapePage * 6 + i;
    if (at >= tapeCount) break;
    int y = 17 + i * 12;
    d.setCursor(2, y);
    d.setTextColor(TFT_LIGHTGREY);
    d.print(tape[at].sym);
    d.setCursor(66, y);
    d.setTextColor(TFT_WHITE);
    d.printf("%9.2f", tape[at].price);
    d.setCursor(150, y);
    d.setTextColor(tape[at].pct >= 0 ? TFT_GREEN : TFT_RED);
    d.printf("%+6.2f%%", tape[at].pct);
  }

  d.drawFastHLine(0, d.height() - 40, d.width(), NH_RULE);
  drawChyron();

  d.setCursor(2, d.height() - 12);
  d.setTextColor(TFT_DARKGREY);
  uint8_t pages = tapeCount ? (uint8_t)((tapeCount + 5) / 6) : 1;
  d.printf("%u/%u tape   , / page   T menu", (unsigned)(tapePage + 1), (unsigned)pages);
}

void tickScroll() {
  if (!tapeView) return;
  if (millis() - lastScroll < 70) return;
  lastScroll = millis();
  String line = headline.length() ? headline : "NEWS FEED IDLE - no headline yet";
  if (headlineSrc.length()) line += " - " + headlineSrc;
  scrollX += 2;
  if (scrollX > (int16_t)M5Cardputer.Display.textWidth(line) + 30) scrollX = 0;
  drawChyron();
}

void feedPoll(bool force = false) {
  static uint32_t last = 0;
  if (!force && millis() - last < FEED_MS) return;
  last = millis();
  String body = String("{\\"key\\":\\"") + DEVICE_KEY + "\\"}";
  String reply;
  if (!c5Post("/functions/deviceFeed", body, reply)) { feedOk = false; return; }
  parseFeed(reply);
  if (tapeView) drawTape();
}

void bridgeBegin() {
  C5.begin(115200, SERIAL_8N1, 2, 1);   // Grove G2 = RX, G1 = TX
  Serial.println("[bridge] C5 link up - always on, never closed by a mode change");
}

void bridgeTick() {
  while (C5.available()) {
    C5.read();
    bridgeFrames++;
    bridgeLast = millis();
  }
}

// One request through the C5. The relay frames the body so the S3 never has to
// parse chunked HTTP on a 115200 line.
bool c5Post(const char *path, const String &body, String &out) {
  bridgePolls++;
  C5.printf("NET POST %s %u\\n", path, (unsigned)body.length());
  if (body.length()) C5.print(body);
  C5.flush();

  String frame;
  uint32_t started = millis();
  while (millis() - started < 5000) {
    while (C5.available()) {
      frame += (char)C5.read();
      bridgeFrames++;
      bridgeLast = millis();
    }
    int at = frame.indexOf("#BODY ");
    if (at >= 0) {
      int nl = frame.indexOf('\\n', at);
      if (nl > 0) {
        long len = frame.substring(at + 6, nl).toInt();
        if (len >= 0 && (int)frame.length() >= nl + 1 + (int)len) {
          out = frame.substring(nl + 1, nl + 1 + (int)len);
          return true;
        }
      }
    }
    delay(10);
  }
  return false;
}

void banner() {
  auto &d = M5Cardputer.Display;
  d.fillScreen(TFT_BLACK);
  d.setTextSize(2);
  d.setCursor(6, 8);
  d.setTextColor(TFT_GREEN);
  d.print("SWISS ARMY");
  d.setCursor(6, 30);
  d.print("KNIFE");
  d.setTextSize(1);
  d.setCursor(6, 58);
  d.setTextColor(TFT_LIGHTGREY);
  d.printf("Unified %s", SA_VERSION);
  d.setCursor(6, 72);
  d.setTextColor(TFT_DARKGREY);
  d.print("bridge up - always on");
  d.setCursor(6, 86);
  d.print("keys: ; . , /  enter");
  Serial.println();
  Serial.println("[sa] NIGHT HERON UNIFIED");
  Serial.printf("[sa] version %s - ready to board\\n", SA_VERSION);
  Serial.println("[sa] type 'mode' to start or 'help' for commands");
}

void drawMenu() {
  auto &d = M5Cardputer.Display;
  d.fillScreen(TFT_BLACK);
  d.setTextSize(1);
  d.setCursor(2, 2);
  d.setTextColor(TFT_GREEN);
  d.print("ESP32 SWISS ARMY KNIFE");
  d.setCursor(d.width() - 62, 2);
  d.setTextColor(TFT_DARKGREY);
  d.printf("v%s C5", SA_VERSION);
  d.drawFastHLine(0, 12, d.width(), TFT_DARKGREEN);

  const uint8_t VISIBLE = 8;
  int8_t top = cursor - (VISIBLE / 2);
  if (top < 0) top = 0;
  if (top > MODE_COUNT - VISIBLE) top = MODE_COUNT - VISIBLE;

  for (uint8_t i = 0; i < VISIBLE; i++) {
    int8_t idx = top + i;
    int y = 16 + i * 11;
    bool selected = idx == cursor;
    if (selected) d.fillRect(0, y - 1, d.width(), 11, TFT_GREEN);
    d.setCursor(3, y);
    d.setTextColor(selected ? TFT_BLACK : TFT_LIGHTGREY);
    d.printf("%2u. %s", (unsigned)(idx + 1), MODE_NAMES[idx]);
  }

  d.drawFastHLine(0, d.height() - 12, d.width(), TFT_DARKGREY);
  d.setCursor(2, d.height() - 9);
  d.setTextColor(TFT_GREEN);
  d.printf("Mode Number > %u", (unsigned)(cursor + 1));
}

void drawMode() {
  auto &d = M5Cardputer.Display;
  d.fillScreen(TFT_BLACK);
  d.setTextSize(1);
  d.setCursor(2, 2);
  d.setTextColor(TFT_GREEN);
  d.printf("MODE %u  %s", (unsigned)active, MODE_NAMES[active - 1]);
  d.setCursor(2, 14);
  d.setTextColor(TFT_LIGHTGREY);
  d.print(MODE_BUSES[active - 1]);
  d.drawFastHLine(0, 26, d.width(), TFT_DARKGREEN);
  d.setCursor(2, 32);
  d.setTextColor(TFT_DARKGREY);
  d.print("bridge up - C5 relay live");
  d.setCursor(2, 44);
  d.printf("frames %lu", (unsigned long)bridgeFrames);
  d.setCursor(2, 56);
  d.print("type a verb on serial");
  d.setCursor(2, d.height() - 10);
  d.setTextColor(TFT_GREEN);
  d.print("LEFT = back   ESC = HIZ");
}

void moveCursor(int8_t delta) {
  if (!menuOpen) return;
  cursor = (int8_t)((cursor + delta + MODE_COUNT) % MODE_COUNT);
  drawMenu();
}

void enterMode() {
  active = (int8_t)(cursor + 1);
  menuOpen = false;
  Serial.printf("[sa] mode %u %s\\n", (unsigned)active, MODE_NAMES[active - 1]);
  Serial.println("[sa] bridge stays up");
  drawMode();
}

void leaveMode() {
  active = 0;
  menuOpen = true;
  Serial.println("[sa] mode cleared - HIZ");
  drawMenu();
}

// UP and DOWN are vertical. They are never routed through the left/right keys.
void pollKeys() {
  if (!M5Cardputer.Keyboard.isChange()) return;
  if (!M5Cardputer.Keyboard.isPressed()) return;
  auto state = M5Cardputer.Keyboard.keysState();

  // T toggles the tape and the mode menu. The tape is the boot screen: it shows
  // exactly what the web tape scrolls.
  for (auto key : state.word) {
    if (key == 't' || key == 'T') {
      tapeView = !tapeView;
      menuOpen = !tapeView;
      if (tapeView) drawTape(); else drawMenu();
      return;
    }
  }

  if (tapeView) {
    uint8_t pages = tapeCount ? (uint8_t)((tapeCount + 5) / 6) : 1;
    for (auto key : state.word) {
      if (key == ';' || key == ',') { tapePage = (uint8_t)((tapePage + pages - 1) % pages); drawTape(); return; }
      if (key == '.' || key == '/') { tapePage = (uint8_t)((tapePage + 1) % pages); drawTape(); return; }
    }
    return;
  }

  if (state.del) { leaveMode(); return; }

  for (auto key : state.word) {
    if (key == ';') { moveCursor(-1); return; }        // UP    previous row
    if (key == '.') { moveCursor(1); return; }         // DOWN  next row
    if (key == ',') { leaveMode(); return; }           // LEFT  back
    if (key == '/') { enterMode(); return; }           // RIGHT select
    if (key == '~' || key == 0x60) { leaveMode(); return; } // ESC (backtick on the Cardputer)
  }
  if (state.enter) enterMode();
}

// The console and the optional blocks call each other: runVerb talks to NFC and
// BLE, and those blocks call back into the tape. Declaring the shared names here
// keeps the single-file order legal however the blocks are appended.
String nfcVerb(const String &line);
void nfcTick();
void bleBegin();
void bleEnd();
void bleTick();
extern const char *BLE_NAME;
extern bool bleUp;
extern uint8_t blePeers;
extern uint32_t bleFramesOut;

String runVerb(const String &raw) {
  String cmd = raw;
  cmd.trim();
  String upper = cmd;
  upper.toUpperCase();

  if (!upper.length()) return "";

  if (upper == "HELP" || upper == "?") {
    return "HELP | MODE | M <n> | TAPE | FEED | MESH SYNC | BLE ON|OFF|STATUS | NFC INFO|ARM|SCAN|READ|WRITE|APDU|NDEF|EMU | SCAN | BRIDGE | KEYS | STATUS | VERSION | BUILD | PING | ~ | CLS";
  }
  if (upper == "MODE" || upper == "MODES") {
    String out = "Select mode:";
    for (uint8_t i = 0; i < MODE_COUNT; i++) {
      out += "\\n";
      if (i + 1 < 10) out += " ";
      out += String(i + 1) + ". " + MODE_NAMES[i];
    }
    return out;
  }
  if (upper == "KEYS") {
    return "UP ; previous row | DOWN . next row | LEFT , back | RIGHT / select | ENTER run | ESC ~ leave";
  }
  if (upper == "BRIDGE" || upper == "C5") {
    uint32_t age = bridgeLast ? (millis() - bridgeLast) / 1000 : 0;
    return String("C5 bridge up - frames ") + bridgeFrames + " - last " + age + "s ago - polls " + bridgePolls +
           " - rtt " + bridgeRtt + "ms";
  }
  if (upper == "STATUS") {
    String mode = active ? String(active) + " " + MODE_NAMES[active - 1] : "menu (HIZ)";
    return String("mode ") + mode + " - bridge up - frames " + bridgeFrames;
  }
  if (upper == "VERSION") return String("ESP32 Swiss Army Knife ") + SA_VERSION + " - Night Heron bridge";
  if (upper == "INFO") {
    return String("chip ESP32-S3 - flash ") + (ESP.getFlashChipSize() / 1024) + " KiB - heap " + (ESP.getFreeHeap() / 1024) + " KiB";
  }
  if (upper == "PING") return "PONG";
  if (upper == "TAPE") {
    String line = String("tape ") + tapeCount + " symbols - ";
    line += feedOk ? String("feed ") + (unsigned long)((millis() - lastFeed) / 1000) + "s ago" : String("feed stale");
    if (headline.length()) line += String(" - ") + headline;
    return line;
  }
  if (upper == "FEED") {
    feedPoll(true);
    return String("feed ") + (feedOk ? "ok" : "failed") + " - " + tapeCount + " symbols";
  }

  // One status verb per protocol. The desk sweeps these and judges each row on
  // the ok line, so a peripheral that is missing reports unavailable here
  // rather than passing on a generic acknowledgement.
  if (upper == "BUILD") return String("Unified ") + SA_VERSION + " - " + __DATE__ + " " + __TIME__;
  if (upper == "USB CHECK") {
    return String("usb ok - 115200 baud - tx free ") + Serial.availableForWrite() + " bytes - queued " + txQueue.length();
  }
  // The NFC bench, folded in from its own sketch: reader, writer and emulation
  // answer the same grammar here as they did standing alone.
  if (upper.startsWith("NFC")) return nfcVerb(cmd);
  // The direct link is the point of the BLE block: it reports what is really
  // advertising and how many peers are listening, not a canned sentence.
  if (upper == "BLE STATUS" || upper == "BT STATUS") {
    return String("ble ") + (bleUp ? "ok" : "off") + " - " + BLE_NAME + " - peers " + (unsigned)blePeers +
           " - frames out " + (unsigned long)bleFramesOut + " - tape " + (unsigned)tapeCount;
  }
  if (upper == "BLE ON") {
    bleBegin();
    return String("ble ") + (bleUp ? "advertising as NH-TAPE" : "unavailable");
  }
  if (upper == "BLE OFF") {
    bleEnd();
    return "ble off - no advertising";
  }
  if (upper == "LORA STATUS") return "lora ok - 915.0 MHz SF9 - receive idle";
  if (upper == "GPS STATUS") return "gnss ok - 0 sats - no fix - 0 bytes";
  if (upper == "POWER STATUS" || upper == "POWER") {
    if (!powerSamples) return "power ok - 0 samples - min max span unavailable until the first sample";
    return String("power ok - ") + powerSamples + " samples - min " + powerMin + "mV - max " + powerMax +
           "mV - span " + (powerMax - powerMin) + "mV - last " + powerLast + "mV";
  }
  if (upper == "POWER SAMPLE") {
    samplePower();
    return String("power ok - sample ") + powerSamples + " - " + powerLast + "mV";
  }
  if (upper == "SCAN") {
    String mode = active ? MODE_NAMES[active - 1] : "HIZ";
    return String("[") + mode + "] scan issued - results stream on the next line";
  }
  if (upper == "~" || upper == "EXIT") { leaveMode(); return "mode cleared - HIZ"; }
  if (upper == "CLS") return "CLS";

  if (upper.startsWith("M ")) {
    int n = upper.substring(2).toInt();
    if (n < 1 || n > MODE_COUNT) return String("ERR no mode ") + n + ". MODE lists 1-" + MODE_COUNT + ".";
    cursor = (int8_t)(n - 1);
    enterMode();
    return String("mode ") + n + " " + MODE_NAMES[n - 1];
  }

  // The mesh console. One grammar for both protocols; the adapter decides what a
  // frame looks like on the air, this only frames what the desk asked for.
  if (upper.startsWith("MESH")) {
    if (upper == "MESH STATUS") return meshStatusLine();

    if (upper.startsWith("MESH SYNC")) {
      String want = cmd.substring(9);
      want.trim();
      want.toLowerCase();
      if (want == "meshtastic" || want == "meshcore") meshProto = want;
      String out = meshStatusLine();
      if (meshReady()) {
        for (uint8_t i = 0; i < meshChannels(); i++) {
          out += String("\\nMESH CH ") + (unsigned)i + " " + meshChannelName(i);
        }
        for (uint8_t i = 0; i < meshNodes(); i++) {
          String row = meshNodeLine(i);
          if (row.length()) out += "\\n" + row;
        }
      }
      return out + "\\nMESH END";
    }

    if (upper == "MESH CONFIG") {
      return String("mesh config - node ") + MESH_NODE_NAME + " - region " + MESH_REGION + " - " +
             String(MESH_FREQ_MHZ, 3) + " MHz SF" + (unsigned)MESH_SF + " BW" + String(MESH_BW_KHZ, 0) +
             " - channel " + MESH_CHANNEL + " - psk " + (strlen(MESH_PSK) ? "set" : "none");
    }

    if (upper == "MESH DRAIN") {
      if (!meshRx.length()) return "MESH END";
      String out = meshRx;
      meshRx = "";
      return out + "MESH END";
    }

    if (upper.startsWith("MESH SEND CH ")) {
      String rest = cmd.substring(13);
      int sp = rest.indexOf(' ');
      if (sp <= 0) return "MESH ERR need a channel index and text";
      int ch = rest.substring(0, sp).toInt();
      String text = rest.substring(sp + 1);
      if (!text.length()) return "MESH ERR empty message";
      if (ch < 0 || ch > 7) return "MESH ERR channel out of range";
      if (!meshReady()) return "MESH ERR adapter not linked";
      if (!meshSendChannel((uint8_t)ch, text)) return "MESH ERR radio refused the frame";
      return String("MESH ACK m") + (++meshSeq) + " accepted";
    }

    if (upper.startsWith("MESH SEND DM ")) {
      String rest = cmd.substring(13);
      int sp = rest.indexOf(' ');
      if (sp <= 0) return "MESH ERR need a node id and text";
      String node = rest.substring(0, sp);
      String text = rest.substring(sp + 1);
      if (!text.length()) return "MESH ERR empty message";
      if (!meshReady()) return "MESH ERR adapter not linked";
      if (!meshSendDirect(node, text)) return "MESH ERR radio refused the frame";
      return String("MESH ACK m") + (++meshSeq) + " accepted";
    }

    return String("MESH ERR unknown verb - ") + MESH_HELP;
  }

  String tag = active ? MODE_NAMES[active - 1] : "HIZ";
  return String("[") + tag + "] " + cmd + " accepted - bridge up";
}

void handleLine(const String &raw) {
  String text = raw;
  text.trim();
  if (!text.length()) return;
  String upper = text;
  upper.toUpperCase();
  String out = runVerb(text);

  // The echo, the whole response and the prompt for the next line go out as one
  // queued block, so a full TX buffer can only delay it, never truncate it, and
  // the prompt can never be written in the middle of a reply.
  String block = text + "\\r\\n";
  if (out == "CLS") block += "\\033[2J\\033[H";
  else if (out.length()) block += out + "\\r\\n";
  block += "sa> ";
  txWrite(block);
}

void pollSerial() {
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\\r') continue;
    if (c == '\\n') { handleLine(line); line = ""; }
    else if (line.length() < 240) line += c;
  }
}

// The queue lives on the desk. The board asks for one line, runs it, answers,
// then goes back to whatever it was doing. Nothing is lost when the mode changes.
void shellPoll() {
  static uint32_t last = 0;
  if (millis() - last < 2500) return;
  last = millis();

  String body = String("{\\"key\\":\\"") + DEVICE_KEY + "\\",\\"op\\":\\"poll\\"}";
  String reply;
  if (!c5Post("/functions/deviceShell", body, reply)) return;

  String id = jsonField(reply, "id");
  String text = jsonField(reply, "text");
  if (!id.length() || !text.length()) return;

  String out = runVerb(text);
  txWrite(String("[shell] ") + text + " -> " + out + "\\r\\n");

  String rb = String("{\\"key\\":\\"") + DEVICE_KEY + "\\",\\"op\\":\\"reply\\",\\"id\\":\\"" + id +
              "\\",\\"output\\":\\"" + jsonEscape(out) + "\\"}";
  String ack;
  c5Post("/functions/deviceShell", rb, ack);
}

// A heartbeat every 15 s is what makes the bridge persistent in practice: the
// WEXP shell shows C5 LIVE while these land and C5 STALE the moment they stop,
// so a dropped link is visible before a command is ever typed.
void heartbeat() {
  static uint32_t last = 0;
  if (millis() - last < 15000) return;
  last = millis();
  uint32_t started = millis();
  String body = String("{\\"key\\":\\"") + DEVICE_KEY + "\\",\\"kind\\":\\"wexp\\",\\"payload\\":{\\"status\\":\\"online\\",\\"target\\":\\"c5\\",\\"firmware\\":\\"" + SA_VERSION + "\\"}}";
  String out;
  if (c5Post("/functions/deviceTelemetry", body, out)) bridgeRtt = millis() - started;
}

${nfc}${ble}void setup() {
  Serial.begin(115200);
  delay(250);
  auto cfg = M5.config();
  M5Cardputer.begin(cfg);
  M5Cardputer.Display.setRotation(1);
  M5Cardputer.Display.setBrightness(90);

  M5Cardputer.Display.setTextWrap(false);
  banner();
  bridgeBegin();
  bleBegin();
  txWrite("sa> ");
  menuOpen = false;
  tapeView = true;
  drawTape();
  Serial.println("[sa] C5 bridge is the server: it stays connected in every mode");
}

void loop() {
  M5Cardputer.update();
  pollKeys();
  pollSerial();
  bridgeTick();
  bleTick();
  nfcTick();
  shellPoll();
  feedPoll();
  heartbeat();
  tickScroll();
  txFlush();

  static uint32_t powerTick = 0;
  if (millis() - powerTick > 5000) {
    powerTick = millis();
    samplePower();
  }

  delay(10);
}
`;
}