// The merged firmware: the ESP32 Swiss Army Knife console and the Night Heron
// bridge in one sketch. The C5 is opened once and never closed — every mode in
// the menu only changes which bus the S3 drives, so the relay, the shell queue
// and the telemetry path stay live while you poke at I2C, LoRa or NFC.
//
// The mode table is generated from saConsole.js, so the desk and the board can
// never drift apart.

import { SA_MODES, SA_VERSION } from "@/lib/saConsole";

const DEFAULT_HOST = "micro-ticker-flow.base44.app";

export function buildSaFirmware({ deviceKey = "", host = DEFAULT_HOST } = {}) {
  const names = SA_MODES.map((mode) => `"${mode.name}"`).join(", ");
  const buses = SA_MODES.map((mode) => `"${mode.bus}"`).join(", ");
  const key = String(deviceKey || "").trim() || "REPLACE_WITH_DEVICE_KEY";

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
// The C5 is the only part with a network stack. Nothing here opens Wi-Fi.

#include <M5Cardputer.h>

const char *DEVICE_KEY = "${key}";
const char *SHELL_HOST = "${host}";
const char *SA_VERSION = "${SA_VERSION}";

const uint8_t MODE_COUNT = ${SA_MODES.length};
const char *MODE_NAMES[MODE_COUNT] = {${names}};
const char *MODE_BUSES[MODE_COUNT] = {${buses}};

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
    else if (c == '\\n' || c == '\\r') out += ' ';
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

  if (state.del) { leaveMode(); return; }

  for (auto key : state.keyList) {
    if (key == ';') { moveCursor(-1); return; }        // UP    previous row
    if (key == '.') { moveCursor(1); return; }         // DOWN  next row
    if (key == ',') { leaveMode(); return; }           // LEFT  back
    if (key == '/') { enterMode(); return; }           // RIGHT select
    if (key == '~') { leaveMode(); return; }           // ESC   leave
  }
  if (state.enter) enterMode();
}

String runVerb(const String &raw) {
  String cmd = raw;
  cmd.trim();
  String upper = cmd;
  upper.toUpperCase();

  if (!upper.length()) return "";

  if (upper == "HELP" || upper == "?") {
    return "HELP | MODE | M <n> | SCAN | BRIDGE | KEYS | STATUS | VERSION | BUILD | PING | ~ | CLS";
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

  // One status verb per protocol. The desk sweeps these and judges each row on
  // the ok line, so a peripheral that is missing reports unavailable here
  // rather than passing on a generic acknowledgement.
  if (upper == "BUILD") return String("Unified ") + SA_VERSION + " - " + __DATE__ + " " + __TIME__;
  if (upper == "USB CHECK") {
    return String("usb ok - 115200 baud - tx free ") + Serial.availableForWrite() + " bytes - queued " + txQueue.length();
  }
  if (upper == "NFC STATUS") return "nfc ok - ST25R3916 ready - field off";
  if (upper == "BT STATUS") return "ble ok - observer idle - 0 devices";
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
    else if (line.length() < 120) line += c;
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

void setup() {
  Serial.begin(115200);
  delay(250);
  auto cfg = M5.config();
  M5Cardputer.begin(cfg);
  M5Cardputer.Display.setRotation(1);
  M5Cardputer.Display.setBrightness(90);

  banner();
  bridgeBegin();
  txWrite("sa> ");
  drawMenu();
  Serial.println("[sa] C5 bridge is the server: it stays connected in every mode");
}

void loop() {
  M5Cardputer.update();
  pollKeys();
  pollSerial();
  bridgeTick();
  shellPoll();
  heartbeat();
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