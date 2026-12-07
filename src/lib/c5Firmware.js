// The C5's own firmware: the server half of the pair. It holds Wi-Fi, relays
// the S3's framed POSTs over UART, posts its own telemetry, and — new here —
// runs a BLE slave so this desk can reach the same relay over Web Bluetooth when
// USB is not in reach. The UART framing is byte-for-byte what saFirmware's
// c5Post() expects, so the two halves cannot drift.

import { C5_CMD, C5_INFO, C5_NAME, C5_REPLY, C5_SERVICE } from "@/lib/c5Transport";

const DEFAULT_BASE = "https://micro-ticker-flow.base44.app";

export function buildC5Firmware({
  deviceKey = "",
  ssid = "",
  pass = "",
  baseUrl = "",
  refreshSeconds = 15,
} = {}) {
  const key = String(deviceKey || "").trim() || "REPLACE_WITH_DEVICE_KEY";
  const network = String(ssid || "").trim() || "REPLACE_WITH_SSID";
  const secret = String(pass || "").trim();
  const base = String(baseUrl || "").trim().replace(/\/+$/, "") || DEFAULT_BASE;
  const seconds = Math.min(3600, Math.max(10, Math.round(Number(refreshSeconds) || 15)));
  const cstr = (value) => JSON.stringify(String(value ?? ""));

  return `// NIGHT HERON C5 - the always-on half at 10.0.0.92
// Board: ESP32-C5. Needs the ESP32 Arduino core that ships ESP32-C5 support
// (3.1 or newer) and NimBLE-Arduino 1.4.x. Build it as its own project: the
// Cardputer sketch is a different target.
//
// Two jobs, one loop:
//   server  Wi-Fi + HTTPS. The S3 frames a POST over UART1, this relays it to
//           the app and hands the body back unchanged.
//   slave   BLE peripheral ${C5_NAME}: CMD write, REPLY notify, INFO read. This desk
//           reaches the same relay over Web Bluetooth when USB is not in reach.
//
// UART1 115200, RX 4 / TX 5 - change the two pins to match your carrier board:
//   S3 -> C5 :  NET POST <path> <bytes>\\n<json body>
//   C5 -> S3 :  #BODY <bytes>\\n<json>\\n#END      (or #ERR <reason>)
//
// BLE service ${C5_SERVICE}:
//   CMD   write   STATUS | FEED | PING | NET <path> <json>
//   REPLY notify  the answer, chunked at 170 bytes
//   INFO  read    fw|ip|rssi
//
// Wi-Fi credentials and the device key below are baked from this desk's Device
// record. Rotate the key there and re-export — this file carries the secret.

#include <WiFi.h>
#include <HTTPClient.h>
#include <NimBLEDevice.h>

const char *FW = "C5-R02.2";
const char *WIFI_SSID = ${cstr(network)};
const char *WIFI_PASS = ${cstr(secret)};
const char *BASE_URL = ${cstr(base)};
const char *DEVICE_KEY = ${cstr(key)};
const char *BLE_NAME = ${cstr(C5_NAME)};
const char *BLE_SERVICE = ${cstr(C5_SERVICE)};
const char *BLE_CMD = ${cstr(C5_CMD)};
const char *BLE_REPLY = ${cstr(C5_REPLY)};
const char *BLE_INFO = ${cstr(C5_INFO)};

const uint32_t HEARTBEAT_MS = 15000UL;   // matches the desk's own cadence
const uint32_t FEED_MS = ${seconds * 1000}UL;

HardwareSerial S3(1);
NimBLECharacteristic *replyCh = nullptr;
NimBLECharacteristic *infoCh = nullptr;
bool bleUp = false;

// UART state machine: a command line, then exactly <bytes> of body. The body is
// raw, so it can never be mistaken for a command even when it contains newlines.
String rxLine;
String body;
String pendingPath;
long pendingLen = 0;
bool readingBody = false;

String cache;          // last deviceFeed body, kept for the BLE FEED verb
uint32_t lastFeedAt = 0;
uint32_t lastUartAt = 0;
uint32_t relays = 0;
uint32_t relayErrors = 0;

// ---------------------------------------------------------------- the server
String post(const String &path, const String &payload, int &code) {
  code = 0;
  if (WiFi.status() != WL_CONNECTED) return "";
  HTTPClient http;
  if (!http.begin(String(BASE_URL) + path)) return "";
  http.addHeader("Content-Type", "application/json");
  // The S3 gives each relay 5 s before it gives up, so this timeout has to sit
  // inside that window rather than outlast it.
  http.setTimeout(4000);
  code = http.POST(payload);
  String out = code > 0 ? http.getString() : "";
  http.end();
  return out;
}

void deliver(const String &path, const String &payload) {
  int code = 0;
  String out = post(path, payload, code);
  if (code <= 0) {
    relayErrors++;
    S3.print("#ERR ");
    S3.println(WiFi.status() == WL_CONNECTED ? "http" : "wifi");
    return;
  }
  relays++;
  if (path.endsWith("/deviceFeed") && out.length()) {
    cache = out;
    lastFeedAt = millis();
  }
  S3.printf("#BODY %u\\n", (unsigned)out.length());
  S3.print(out);
  S3.print("\\n#END\\n");
}

void command(const String &line) {
  if (!line.startsWith("NET POST ")) return;
  int space = line.indexOf(' ', 9);
  if (space < 0) return;
  pendingPath = line.substring(9, space);
  pendingLen = line.substring(space + 1).toInt();
  if (pendingLen <= 0) {
    deliver(pendingPath, "{}");
    return;
  }
  body = "";
  body.reserve(pendingLen + 4);
  readingBody = true;
}

void feedByte(uint8_t c) {
  if (readingBody) {
    body += (char)c;
    if ((long)body.length() >= pendingLen) {
      readingBody = false;
      deliver(pendingPath, body);
      body = "";
    }
    return;
  }
  if (c == '\\n') {
    command(rxLine);
    rxLine = "";
  } else if (c != '\\r' && rxLine.length() < 400) {
    rxLine += (char)c;
  }
}

// ----------------------------------------------------------------- the slave
void reply(const String &text) {
  if (!bleUp || !replyCh || !text.length()) return;
  replyCh->setValue((uint8_t *)text.c_str(), text.length());
  replyCh->notify();
}

// A FEED body is bigger than one notification, so it leaves in 170-byte slices
// and the desk reassembles them.
void replyChunks(const String &text) {
  for (uint16_t i = 0; i < text.length(); i += 170) {
    uint16_t end = i + 170 < text.length() ? i + 170 : text.length();
    reply(text.substring(i, end));
  }
}

void c5Verb(const String &raw) {
  String text = raw;
  text.trim();
  if (!text.length()) return;
  String upper = text;
  upper.toUpperCase();

  if (upper == "PING") {
    reply("PONG c5");
    return;
  }

  if (upper == "STATUS") {
    bool online = WiFi.status() == WL_CONNECTED;
    reply(String("c5 ") + (online ? "online" : "offline") + " - ip " +
          (online ? WiFi.localIP().toString() : String("0.0.0.0")) + " - rssi " + (online ? WiFi.RSSI() : 0) +
          " - relays " + relays + " - errors " + relayErrors +
          " - feed " + (lastFeedAt ? String((millis() - lastFeedAt) / 1000) + "s" : String("none")));
    return;
  }

  if (upper == "FEED") {
    if (!cache.length()) {
      reply("C5 ERR no feed cached yet");
      return;
    }
    replyChunks(cache);
    return;
  }

  if (upper.startsWith("NET ")) {
    int space = text.indexOf(' ', 4);
    String path = space > 0 ? text.substring(4, space) : text.substring(4);
    String payload = space > 0 ? text.substring(space + 1) : String("{}");
    int code = 0;
    String out = post(path, payload, code);
    if (code <= 0) {
      reply(String("C5 ERR http ") + code);
      return;
    }
    if (path.endsWith("/deviceFeed") && out.length()) {
      cache = out;
      lastFeedAt = millis();
    }
    relays++;
    replyChunks(out.length() ? out : String("C5 OK empty"));
    return;
  }

  reply("C5 ERR unknown verb - STATUS | FEED | PING | NET <path> <json>");
}

class CmdCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *c) override {
    c5Verb(String(c->getValue().c_str()));
  }
};

void bleBegin() {
  NimBLEDevice::init(BLE_NAME);
  NimBLEDevice::setMTU(185);
  NimBLEServer *server = NimBLEDevice::createServer();
  NimBLEService *svc = server->createService(BLE_SERVICE);
  NimBLECharacteristic *cmd = svc->createCharacteristic(BLE_CMD, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  cmd->setCallbacks(new CmdCallbacks());
  replyCh = svc->createCharacteristic(BLE_REPLY, NIMBLE_PROPERTY::NOTIFY);
  infoCh = svc->createCharacteristic(BLE_INFO, NIMBLE_PROPERTY::READ);
  infoCh->setValue(String(FW) + "|0.0.0.0|0");
  svc->start();

  NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(BLE_SERVICE);
  adv->setName(BLE_NAME);
  adv->start();
  bleUp = true;
}

// ------------------------------------------------------------------- wiring
void wifiBegin() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  uint32_t started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 15000) delay(200);
  Serial.printf("[c5] wifi %s - ip %s\\n",
                WiFi.status() == WL_CONNECTED ? "up" : "down",
                WiFi.localIP().toString().c_str());
}

// One reading every 15 s is what makes the desk's C5 card live rather than a
// guess: state, address, signal, heap and whether the S3 is still talking.
void heartbeat() {
  static uint32_t last = 0;
  if (millis() - last < HEARTBEAT_MS) return;
  last = millis();

  bool online = WiFi.status() == WL_CONNECTED;
  bool s3 = lastUartAt && millis() - lastUartAt < 60000;

  String payload = String("{\\"key\\":\\"") + DEVICE_KEY + "\\",\\"kind\\":\\"c5\\",\\"payload\\":{\\"state\\":\\"" +
                   (online ? "online" : "offline") + "\\",\\"band\\":\\"2.4 GHz\\",\\"channel\\":" +
                   (online ? WiFi.channel() : 0) + ",\\"ip\\":\\"" +
                   (online ? WiFi.localIP().toString() : String("0.0.0.0")) + "\\",\\"rssi\\":" +
                   (online ? WiFi.RSSI() : 0) + ",\\"uptime_s\\":" + (millis() / 1000) +
                   ",\\"heap_free\\":" + ESP.getFreeHeap() + ",\\"ble\\":" + (bleUp ? "true" : "false") +
                   ",\\"ieee802154\\":false,\\"s3_link\\":\\"" + (s3 ? "uart" : "idle") +
                   "\\",\\"fw\\":\\"" + FW + "\\"}}";

  int code = 0;
  post("/functions/deviceTelemetry", payload, code);

  if (bleUp && infoCh) {
    infoCh->setValue(String(FW) + "|" + (online ? WiFi.localIP().toString() : String("0.0.0.0")) + "|" +
                     (online ? WiFi.RSSI() : 0));
  }
}

void setup() {
  Serial.begin(115200);
  delay(200);
  S3.setRxBufferSize(4096);          // a feed body must not overrun the UART
  S3.begin(115200, SERIAL_8N1, 4, 5);
  wifiBegin();
  bleBegin();
  Serial.println("[c5] relay ready - NET POST on UART1, ${C5_NAME} advertising");
}

void loop() {
  while (S3.available()) {
    lastUartAt = millis();
    feedByte((uint8_t)S3.read());
  }
  heartbeat();
  delay(1);
}
`;
}

export const C5_SKETCH_NAME = "c5_relay.ino";