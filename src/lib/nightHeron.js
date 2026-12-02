// Facts and commands for the Night Heron ADV firmware (M5Cardputer, PlatformIO).
// The source itself lives on the operator's machine; this module is the runbook.

export const NIGHT_HERON = {
  version: "0.0.3",
  env: "cardputer-adv",
  specs: [
    { label: "Board", value: "m5stack-stamps3" },
    { label: "Flash", value: "8 MB" },
    { label: "App slot", value: "0x10000 · 4 MB" },
    { label: "Platform", value: "pioarduino 55.03.37" },
    { label: "Monitor", value: "115200" },
    { label: "Libraries", value: "M5Cardputer 1.1.1 · M5Unified 0.3.0 · M5GFX 0.3.0 · ArduinoJson 7.4.2" },
  ],
  live: [
    "MARKET — S&P 500, DJIA, NASDAQ, refreshed every 5 minutes while open",
    "SYSTEM — heap, flash size, reset reason, uptime",
    "POWER — battery voltage as a raw ADC estimate",
  ],
  placeholders: ["WEXP", "NFC", "RADIO", "BLE", "BUS", "FILES"],
  notes: [
    "Radio is on only while MARKET fetches: WiFi drops after each cycle, no background polling.",
    "TLS validates against the public roots bundled in MarketRoots.h — no insecure fallback. CA rotation means editing that file.",
    "Quotes come from the unofficial Yahoo chart endpoint. A 429 stops the cycle instead of retrying; cached values keep an asterisk.",
    "WiFi credentials are compiled into flash. Keep src/MarketConfig.h out of any published source or build.",
  ],
};

export const PLATFORMIO_INI = `[env:cardputer-adv]
platform = https://github.com/pioarduino/platform-espressif32/releases/download/55.03.37/platform-espressif32.zip
board = m5stack-stamps3
framework = arduino
board_build.flash_size = 8MB
board_build.partitions = partitions/standalone.csv
monitor_speed = 115200
build_flags =
    -DARDUINO_USB_CDC_ON_BOOT=1
lib_deps =
    m5stack/M5Cardputer @ 1.1.1
    m5stack/M5Unified @ 0.3.0
    m5stack/M5GFX @ 0.3.0
    bblanchon/ArduinoJson @ 7.4.2
`;

export const CONFIG_EXAMPLE = `#pragma once
#define NH_WIFI_SSID ""
#define NH_WIFI_PASSWORD ""
`;

export const BUILD_CMD = "bash build-only.sh";
export const UPLOAD_CMD = "pio run -e cardputer-adv -t upload";
export const ESPTOOL_CMD = `esptool.py --chip esp32s3 -p /dev/cu.usbmodem1301 -b 460800 write_flash \\
  0x0 bootloader.bin 0x8000 partitions.bin 0x10000 firmware.bin`;