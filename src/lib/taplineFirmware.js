// Firmware sketch generated for the Device page. It is a complete M5Cardputer
// program: it polls the Tapline feed, pages through the quote tape on its own,
// rotates the news headline line, and banners a crossed price alert.

export const TAPE_SYMBOLS = ["SPY", "QQQ", "DIA", "GLD", "CL=F", "BTC-USD", "ETH-USD", "IWM"];

export function buildFirmware({ feedUrl, refreshSeconds = 15 }) {
  const seconds = Math.min(3600, Math.max(10, Number(refreshSeconds) || 15));

  return `// TAPELINE tape firmware - M5Cardputer (ESP32-S3)
// Libraries: M5Cardputer (or M5Unified), ArduinoJson 7; WiFi/HTTPClient come with the ESP32 core.
// Payload: d = quotes, n = headlines, al = crossed alerts. The tape repeats the symbols by itself.
#include <M5Cardputer.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <string.h>

const char *WIFI_SSID = "your-network";
const char *WIFI_PASS = "your-password";
const char *FEED_URL  = "${feedUrl}";

const uint32_t REFRESH_MS = ${seconds * 1000}UL;  // poll interval
const uint32_t PAGE_MS    = 4000;   // hold each page of rows
const uint32_t NEWS_MS    = 7000;   // hold each headline
const uint32_t ALERT_MS   = 30000;  // keep a crossed alert on screen
const uint8_t  ROWS       = 6;      // rows that fit a 240x135 panel
const uint8_t  MAX_Q      = 12;
const uint8_t  MAX_N      = 8;

struct Row { String sym; float price; float pct; };

Row rows[MAX_Q];
uint8_t rowCount = 0;
String news[MAX_N];
uint8_t newsCount = 0;
String alertLine;
uint8_t page = 0;
uint8_t headline = 0;
uint32_t lastFetch = 0;
uint32_t lastPage = 0;
uint32_t lastNews = 0;
uint32_t alertAt = 0;
bool live = false;

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  uint32_t started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 15000) delay(200);
}

bool fetchFeed() {
  if (WiFi.status() != WL_CONNECTED) connectWifi();
  if (WiFi.status() != WL_CONNECTED) { live = false; return false; }

  WiFiClientSecure client;
  client.setInsecure();  // pin the server with client.setCACert(root_ca) if you prefer

  HTTPClient http;
  http.setConnectTimeout(6000);
  http.setTimeout(9000);
  if (!http.begin(client, FEED_URL)) return false;

  int code = http.GET();
  if (code != 200) { http.end(); live = false; return false; }

  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, http.getString());
  http.end();
  if (err) { live = false; return false; }

  rowCount = 0;
  for (JsonObject q : doc["d"].as<JsonArray>()) {
    if (rowCount >= MAX_Q) break;
    rows[rowCount].sym = String((const char *)(q["s"] | "----"));
    rows[rowCount].price = q["p"] | 0.0f;
    rows[rowCount].pct = q["c"] | 0.0f;
    rowCount++;
  }

  newsCount = 0;
  for (JsonObject n : doc["n"].as<JsonArray>()) {
    if (newsCount >= MAX_N) break;
    const char *h = n["h"] | "";
    if (!h || !*h) continue;
    news[newsCount++] = String(h);
  }

  alertLine = "";
  JsonArray crossed = doc["al"].as<JsonArray>();
  if (!crossed.isNull() && crossed.size() > 0) {
    JsonObject a = crossed[0];
    const char *dir = (const char *)(a["c"] | "a");
    char buf[48];
    snprintf(buf, sizeof(buf), "ALERT %s %s %.2f",
             (const char *)(a["s"] | "----"),
             strcmp(dir, "b") == 0 ? "BELOW" : "ABOVE",
             (float)(a["p"] | 0.0f));
    alertLine = String(buf);
    alertAt = millis();
  }

  live = true;
  return true;
}

void draw() {
  auto &d = M5Cardputer.Display;
  d.fillScreen(TFT_BLACK);
  d.setTextSize(1);

  d.setCursor(2, 3);
  d.setTextColor(live ? TFT_ORANGE : TFT_DARKGREY);
  d.print(live ? "TAPELINE LIVE" : "TAPELINE RETRY");

  uint8_t pages = rowCount ? (rowCount + ROWS - 1) / ROWS : 1;
  char tag[12];
  snprintf(tag, sizeof(tag), "%u/%u", (unsigned)(page + 1), (unsigned)pages);
  d.setCursor(d.width() - 26, 3);
  d.setTextColor(TFT_DARKGREY);
  d.print(tag);
  d.drawFastHLine(0, 14, d.width(), TFT_DARKGREY);

  int y = 17;
  for (uint8_t i = 0; i < ROWS; i++) {
    uint8_t idx = page * ROWS + i;
    if (idx >= rowCount) break;
    d.setCursor(2, y);
    d.setTextColor(TFT_LIGHTGREY);
    d.print(rows[idx].sym);
    d.setCursor(62, y);
    d.setTextColor(TFT_WHITE);
    d.printf("%9.2f", rows[idx].price);
    d.setCursor(150, y);
    d.setTextColor(rows[idx].pct >= 0 ? TFT_GREEN : TFT_RED);
    d.printf("%+6.2f%%", rows[idx].pct);
    y += 12;
  }

  d.drawFastHLine(0, d.height() - 15, d.width(), TFT_DARKGREY);
  d.setCursor(2, d.height() - 12);
  if (alertLine.length()) {
    d.setTextColor(TFT_RED);
    d.print(alertLine.substring(0, 40));
  } else if (newsCount) {
    d.setTextColor(TFT_ORANGE);
    d.print(news[headline % newsCount].substring(0, 40));
  } else {
    d.setTextColor(TFT_DARKGREY);
    d.print("waiting for headlines");
  }
}

void setup() {
  auto cfg = M5.config();
  M5Cardputer.begin(cfg);
  M5Cardputer.Display.setRotation(1);
  M5Cardputer.Display.setBrightness(80);
  connectWifi();
  fetchFeed();
  draw();
  lastFetch = lastPage = lastNews = millis();
}

void loop() {
  M5Cardputer.update();
  uint32_t now = millis();

  if (now - lastFetch >= REFRESH_MS) {
    lastFetch = now;
    fetchFeed();
    uint8_t pages = rowCount ? (rowCount + ROWS - 1) / ROWS : 1;
    if (page >= pages) page = 0;
    draw();
  }

  uint8_t pages = rowCount ? (rowCount + ROWS - 1) / ROWS : 1;
  if (pages > 1 && now - lastPage >= PAGE_MS) {
    lastPage = now;
    page = (page + 1) % pages;
    draw();
  }

  if (now - lastNews >= NEWS_MS) {
    lastNews = now;
    if (newsCount) {
      headline = (headline + 1) % newsCount;
      draw();
    }
  }

  if (alertLine.length() && now - alertAt > ALERT_MS) {
    alertLine = "";
    draw();
  }

  delay(20);
}`;
}