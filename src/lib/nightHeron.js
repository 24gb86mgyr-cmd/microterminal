// Facts and commands for the Night Heron ADV firmware (M5Cardputer, PlatformIO).
// Source of truth: CLI6 Colony R04 release candidate. The source itself lives on
// the operator's machine; this module is the runbook the app renders.

export const NIGHT_HERON = {
  version: "Unified · R02.2",
  build: "Night Heron Unified R02.2",
  protocol: "CLI4 USB · 115200 8N1",
  env: "cardputer-adv",
  verified: "Instrument 03 · 20261203-160315",
  specs: [
    { label: "Build", value: "Night Heron Unified R02.2" },
    { label: "USB protocol", value: "CLI4 · 115200 8N1" },
    { label: "Board", value: "m5stack-stamps3 · 8 MB" },
    { label: "App slot", value: "0x10000 · 4 MB" },
    { label: "Platform", value: "pioarduino 55.03.37" },
    {
      label: "Libraries",
      value: "M5Cardputer 1.1.1 · M5UnitUnified 0.6.5 · M5Unit-NFC pinned · RadioLib 7.1.2",
    },
  ],
  modes: [
    "STANDALONE — local command terminal",
    "WIRELESS EXPANDER — C5 network utilities, direct / read only",
    "NFC — full 13.56 MHz protocol bench, Grove Port A",
    "LORA / GNSS — radio and positioning, RX / GNSS bench",
    "BLUETOOTH — passive BLE discovery",
    "DIAGNOSTICS — system, heap, uptime",
    "POWER — battery ADC estimate",
    "BUS — Grove I2C pin information",
    "NETWORK — Wi-Fi station setup, on demand",
    "CONSOLE — isolated local web, on demand",
    "SETTINGS — display timing and USB",
  ],
  live: [
    "HEALTH — reset reason, free heap, NFC guard, instrument states",
    "CHRONOS — boot-relative microseconds and last C5 frame timing",
    "NFC — ISO14443-A/B, ISO15693, FeliCa, APDU, NDEF; writes and emulation armed per hold",
    "BLE / LORA / GNSS — bounded passive benches",
    "POWER — battery voltage as a raw ADC estimate",
    "C5 — v6.7 read-only TCP diagnostics",
  ],
  deferred: ["FILES — workspace reads stay on the desktop Lab", "MARKET — the desktop Lab owns quotes and news"],
  notes: [
    "NFC is restricted by default: press BtnA on the device panel to arm exactly one write or emulation for 30 seconds. Enter scans and reads, W writes a block or the compiled NDEF, E emulates NFC-A or NFC-F. Scans, dumps and APDUs need no arm. C cancels, DEL leaves and disarms.",
    "The historical NFC brownout is unresolved. Keep brownout protection enabled and do not run NFC repeatedly if the device resets; probe I2C separately and check supply and cabling.",
    "Only the application partition is written by deploy.sh; it verifies the CLI4 and Instrument 03 manifests before the GO prompt. rollback.sh restores either baseline exactly.",
    "CHRONOS is boot-relative. It is not UTC and not exchange latency — the desk clock on this app is a separate measurement.",
    "No target binary ships with the source release. Native suites pass; PlatformIO compilation and physical acceptance are still required.",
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

    https://github.com/m5stack/M5Unit-NFC.git#471a6e02e8052264d39b3ac97005ce4de9d1cb91
    m5stack/M5UnitUnified @ 0.6.5
    m5stack/M5Utility @ 0.3.1
    m5stack/M5HAL @ 0.1.4

    jgromes/RadioLib @ 7.1.2
`;

export const BUILD_CMD = "bash build-only.sh";
export const UPLOAD_CMD = "pio run -e cardputer-adv -t upload";
export const DEPLOY_CMD = "bash deploy.sh instrument";
export const ROLLBACK_CMD = "bash rollback.sh instrument";
export const ROLLBACK_BASE_CMD = "bash rollback.sh cli4";
export const ESPTOOL_CMD = `esptool.py --chip esp32s3 -p /dev/cu.usbmodem1301 -b 460800 write_flash \\
  0x0 bootloader.bin 0x8000 partitions.bin 0x10000 firmware.bin`;