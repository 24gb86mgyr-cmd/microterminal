// Firmware sketch for the Device page: a complete M5Cardputer program that pulls
// quotes straight from Yahoo Finance over HTTPS. No server, no API key, so the
// tape keeps running even when the dashboard's backend is unavailable.
// It also takes commands over USB serial, so the Serial console can retune it.

export const TAPE_SYMBOLS = ["SPY", "QQQ", "DIA", "GLD", "CL=F", "BTC-USD", "ETH-USD", "IWM"];

export function buildFirmware({ symbols = TAPE_SYMBOLS, refreshSeconds = 15 } = {}) {
  const list = (Array.isArray(symbols) && symbols.length ? symbols : TAPE_SYMBOLS)
    .map((s) => String(s).trim().toUpperCase())
    .filter((s) => /^[A-Z0-9.^=-]{1,12}$/.test(s))
    .slice(0, 12);
  const syms = list.length ? list : TAPE_SYMBOLS;
  const seconds = Math.min(3600, Math.max(10, Number(refreshSeconds) || 15));
  const initializer = syms.map((s) => `"${s}"`).join(", ");

  return `// TAPELINE tape firmware - M5Cardputer (ESP32-S3)
// Board package: ESP32 by Espressif. Only library: M5Cardputer.
// Quotes come straight from Yahoo Finance over HTTPS: no server, no API key.
// Serial console at 115200: HELP, PING, TAPE, SYMS SPY,QQQ, REFRESH 30, RESET.
// >>> Put your WiFi network and password in the two lines below <<<
#include <M5Cardputer.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <stdio.h>
#include <string.h>

const char *WIFI_SSID = "your-network";
const char *WIFI_PASS = "your-password";

const char *QUOTE_PATH = "https://query1.finance.yahoo.com/v8/finance/chart/";
const char *QUOTE_QUERY = "?range=1d&interval=1d";

const uint8_t MAX_Q = 12;
String syms[MAX_Q] = {${initializer}};
uint8_t symCount = ${syms.length};

const uint32_t REFRESH_MS = ${seconds * 1000}UL;  // time between two polls of the same symbol
const uint32_t PAGE_MS = 4000;                    // hold each page of rows
const uint8_t ROWS = 6;                           // rows that fit a 240x135 panel

struct Row {
  float price;
  float pct;
  bool ok;
};

Row rows[MAX_Q];
uint8_t page = 0;
uint8_t nextSym = 0;
uint32_t lastTick = 0;
uint32_t lastPage = 0;
uint32_t lastUpdate = 0;
uint32_t lastWifiTry = 0;
uint32_t tickMs = 2000;
bool live = false;
String cmd;

String urlFor(const String &sym) {
  String s = sym;
  s.replace("^", "%5E");
  return String(QUOTE_PATH) + s + QUOTE_QUERY;
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  lastWifiTry = millis();
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  uint32_t started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 12000) delay(150);
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[wifi] connected ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("[wifi] not connected - check WIFI_SSID and WIFI_PASS");
  }
}

// First number that follows a key in the JSON body, read without a JSON library.
float jsonFloat(const String &body, const char *key) {
  int at = body.indexOf(key);
  if (at < 0) return 0.0f;
  at += (int)strlen(key);
  int len = (int)body.length();
  while (at < len && (body[at] < '0' || body[at] > '9') && body[at] != '-') at++;
  return body.substring(at).toFloat();
}

void fetchQuote(uint8_t idx) {
  if (idx >= symCount) return;
  if (WiFi.status() != WL_CONNECTED) {
    connectWifi();
    if (WiFi.status() != WL_CONNECTED) { live = false; return; }
  }

  WiFiClientSecure client;
  client.setInsecure();  // swap in client.setCACert(root_ca) to pin the server

  HTTPClient http;
  http.setConnectTimeout(5000);
  http.setTimeout(7000);
  String url = urlFor(syms[idx]);
  if (!http.begin(client, url)) {
    Serial.print("[http] could not start for ");
    Serial.println(syms[idx]);
    live = false;
    return;
  }
  http.addHeader("User-Agent", "Mozilla/5.0 (Tapline ESP32)");
  int code = http.GET();
  if (code != 200) {
    http.end();
    Serial.print("[http] ");
    Serial.print(syms[idx]);
    Serial.print(" -> ");
    Serial.println(code);
    live = false;
    return;
  }

  String body = http.getString();
  http.end();

  float price = jsonFloat(body, "regularMarketPrice");
  if (price <= 0.0f) {
    Serial.print("[data] no price for ");
    Serial.println(syms[idx]);
    live = false;
    return;
  }
  float prev = jsonFloat(body, "chartPreviousClose");
  if (prev <= 0.0f) prev = jsonFloat(body, "previousClose");

  rows[idx].price = price;
  rows[idx].pct = prev > 0.0f ? ((price - prev) / prev) * 100.0f : 0.0f;
  rows[idx].ok = true;
  lastUpdate = millis();
  live = true;

  Serial.printf("Q %s %.2f %+.2f%%\\n", syms[idx].c_str(), rows[idx].price, rows[idx].pct);
}

void draw() {
  auto &d = M5Cardputer.Display;
  d.fillScreen(TFT_BLACK);
  d.setTextSize(1);

  uint32_t age = lastUpdate ? (millis() - lastUpdate) / 1000 : 0;
  d.setCursor(2, 3);
  d.setTextColor(live ? TFT_ORANGE : TFT_DARKGREY);
  d.print(live ? "TAPELINE LIVE" : "TAPELINE RETRY");
  d.setCursor(110, 3);
  d.setTextColor(TFT_DARKGREY);
  d.printf("${seconds}s %lus", (unsigned long)age);

  uint8_t pages = symCount ? (symCount + ROWS - 1) / ROWS : 1;
  if (page >= pages) page = 0;
  d.setCursor(d.width() - 26, 3);
  d.printf("%u/%u", (unsigned)(page + 1), (unsigned)pages);
  d.drawFastHLine(0, 14, d.width(), TFT_DARKGREY);

  int y = 17;
  for (uint8_t i = 0; i < ROWS; i++) {
    uint8_t idx = page * ROWS + i;
    if (idx >= symCount) break;
    d.setCursor(2, y);
    d.setTextColor(TFT_LIGHTGREY);
    d.print(syms[idx]);
    d.setCursor(62, y);
    if (rows[idx].ok) {
      d.setTextColor(TFT_WHITE);
      d.printf("%9.2f", rows[idx].price);
      d.setCursor(150, y);
      d.setTextColor(rows[idx].pct >= 0 ? TFT_GREEN : TFT_RED);
      d.printf("%+6.2f%%", rows[idx].pct);
    } else {
      d.setTextColor(TFT_DARKGREY);
      d.print("     --");
    }
    y += 12;
  }

  d.drawFastHLine(0, d.height() - 15, d.width(), TFT_DARKGREY);
  d.setCursor(2, d.height() - 12);
  d.setTextColor(TFT_DARKGREY);
  d.printf("%u/%u syms  %lus/tick", (unsigned)symCount, (unsigned)MAX_Q, (unsigned long)(tickMs / 1000));
}

void applyTick() {
  uint32_t per = symCount ? REFRESH_MS / symCount : REFRESH_MS;
  if (per < 1500) per = 1500;
  if (per > 8000) per = 8000;
  tickMs = per;
}

void printTape() {
  for (uint8_t i = 0; i < symCount; i++) {
    if (rows[i].ok) {
      Serial.printf("T %s %.2f %+.2f%%\\n", syms[i].c_str(), rows[i].price, rows[i].pct);
    } else {
      Serial.printf("T %s -- --\\n", syms[i].c_str());
    }
  }
}

void setSymbols(String csv) {
  csv.trim();
  csv.toUpperCase();
  uint8_t count = 0;
  int start = 0;
  while (start < (int)csv.length() && count < MAX_Q) {
    int comma = csv.indexOf(',', start);
    if (comma < 0) comma = csv.length();
    String sym = csv.substring(start, comma);
    sym.trim();
    if (sym.length()) {
      syms[count] = sym;
      rows[count].ok = false;
      rows[count].price = 0;
      rows[count].pct = 0;
      count++;
    }
    start = comma + 1;
  }
  if (!count) {
    Serial.println("ERR SYMS needs at least one ticker");
    return;
  }
  for (uint8_t i = count; i < MAX_Q; i++) syms[i] = "";
  symCount = count;
  nextSym = 0;
  page = 0;
  applyTick();
  Serial.printf("[tape] %u symbols set\\n", (unsigned)symCount);
  lastTick = millis() - tickMs;
  draw();
}

void handleCommand(String line) {
  line.trim();
  if (!line.length()) return;
  String upper = line;
  upper.toUpperCase();

  if (upper == "PING") {
    Serial.println("PONG");
  } else if (upper == "HELP") {
    Serial.println("[tapline] HELP | PING | TAPE | SYMS SPY,QQQ | REFRESH 30 | RESET");
  } else if (upper == "TAPE") {
    printTape();
  } else if (upper == "RESET") {
    Serial.println("[tapline] restarting");
    delay(120);
    ESP.restart();
  } else if (upper.startsWith("SYMS")) {
    setSymbols(line.substring(4));
  } else if (upper.startsWith("REFRESH")) {
    uint32_t secs = (uint32_t)line.substring(7).toInt();
    if (secs < 10 || secs > 3600) {
      Serial.println("ERR REFRESH takes 10-3600 seconds");
    } else {
      applyTick();
      Serial.printf("[tapline] refresh %lus per symbol\\n", (unsigned long)secs);
    }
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
      handleCommand(cmd);
      cmd = "";
    } else if (cmd.length() < 96) {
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
  Serial.println();
  Serial.println("[tapline] TAPELINE firmware ready");
  Serial.println("[tapline] type HELP for commands");

  for (uint8_t i = 0; i < MAX_Q; i++) {
    rows[i].ok = false;
    rows[i].price = 0;
    rows[i].pct = 0;
  }
  applyTick();
  connectWifi();
  fetchQuote(0);
  nextSym = (nextSym + 1) % symCount;
  draw();
  lastTick = lastPage = millis();
}

void loop() {
  M5Cardputer.update();
  pollSerial();

  uint32_t now = millis();

  if (now - lastTick >= tickMs) {
    lastTick = now;
    fetchQuote(nextSym);
    nextSym = (uint8_t)((nextSym + 1) % symCount);
    draw();
  }

  uint8_t pages = symCount ? (symCount + ROWS - 1) / ROWS : 1;
  if (pages > 1 && now - lastPage >= PAGE_MS) {
    lastPage = now;
    page = (uint8_t)((page + 1) % pages);
    draw();
  }

  if (WiFi.status() != WL_CONNECTED && now - lastWifiTry > 20000) connectWifi();

  delay(20);
}`;
}