// A PlatformIO flasher for macOS, generated with the sketch already inside it.
//
// The sketch is written to src/nightheron.ino and stays a .ino: PlatformIO runs
// the same preprocessing the Arduino IDE does, generating the prototypes, so no
// function has to be reordered to build outside the IDE. That is the whole
// reason this path is error free where a hand-converted main.cpp is not.

export const PIO_INI = `; NIGHT HERON - PlatformIO project for the M5Cardputer (ESP32-S3).
; The sketch is a .ino, so PlatformIO compiles it exactly as the Arduino IDE does.
[env:cardputer]
platform = espressif32
board = m5stack-stamps3
framework = arduino
monitor_speed = 115200
; Serial has to be the USB port on the S3, or the console prints to the Grove UART.
build_flags =
  -DARDUINO_USB_CDC_ON_BOOT=1
  -DARDUINO_USB_MODE=1
lib_deps =
  m5stack/M5Cardputer
  h2zero/NimBLE-Arduino@^1.4.3
  m5stack/M5UnitUnified@^0.6.5
  m5stack/M5Utility@^0.3.1
  m5stack/M5HAL@^0.1.4
  https://github.com/m5stack/M5Unit-NFC.git#471a6e02e8052264d39b3ac97005ce4de9d1cb91
`;

export function buildPioFlasher({ sketch, tag = "nightheron" }) {
  const binName = `${tag}.bin`;

  return `#!/usr/bin/env bash
# NIGHT HERON - macOS flasher (PlatformIO)
#   1. save this as flash.sh
#   2. chmod +x flash.sh
#   3. ./flash.sh                  (or ./flash.sh /dev/cu.usbmodem1301)
#
# Self-contained: it writes its own platformio.ini and sketch, installs
# PlatformIO if it is missing, compiles, flashes the Cardputer over USB and
# leaves ${binName} beside itself with its SHA-256.
set -euo pipefail

TAG="${tag}"
HERE="$(cd "$(dirname "$0")" && pwd)"
PROJ="$HERE/.nightheron"
BIN="$HERE/${binName}"

say() { echo "$*"; }
die() { echo ""; echo "  x $*"; echo ""; exit 1; }

# --- 1. PlatformIO -----------------------------------------------------------
PIO="$(command -v pio || true)"
if [ -z "$PIO" ] && [ -x "$HOME/.platformio/penv/bin/pio" ]; then
  PIO="$HOME/.platformio/penv/bin/pio"
fi
if [ -z "$PIO" ]; then
  command -v python3 >/dev/null 2>&1 || die "python3 is missing. Run: xcode-select --install   then re-run this script."
  say "PlatformIO is not installed yet - installing it once, about a minute."
  TMP_PIO="\${TMPDIR:-/tmp}/get-platformio.py"
  curl -fsSL -o "$TMP_PIO" https://raw.githubusercontent.com/platformio/platformio-core-installer/master/get-platformio.py || die "Could not download the PlatformIO installer. Check the connection, then run: brew install platformio"
  python3 "$TMP_PIO" || die "The PlatformIO installer failed. Run: brew install platformio"
  PIO="$HOME/.platformio/penv/bin/pio"
fi
[ -x "$PIO" ] || die "PlatformIO is installed but pio cannot run. Run: brew install platformio"
say "PlatformIO $("$PIO" --version)"

# --- 2. the board ------------------------------------------------------------
PORT="\${1:-\${NH_PORT:-}}"
if [ -z "$PORT" ]; then
  PORT="$(ls /dev/cu.usbmodem* /dev/cu.wchusbserial* /dev/cu.usbserial* 2>/dev/null | head -n1 || true)"
fi
if [ -z "$PORT" ]; then
  say ""
  say "No Cardputer on USB."
  say "  plug it in with a USB-C data cable, then run ./flash.sh again"
  say "  still nothing? hold the side G0 button while plugging it in, then re-run"
  die "no serial port"
fi
say "Port $PORT"

# --- 3. the project ----------------------------------------------------------
mkdir -p "$PROJ/src"

cat > "$PROJ/platformio.ini" <<'PIOINI'
${PIO_INI}PIOINI

cat > "$PROJ/src/nightheron.ino" <<'SKETCH'
${sketch}
SKETCH

# --- 4. compile and flash ----------------------------------------------------
cd "$PROJ"
say ""
say "Compiling and flashing - the first run downloads the ESP32 toolchain, about 3 minutes."
"$PIO" run -e cardputer -t upload --upload-port "$PORT" || die "The build or the upload failed - the first error line above says why."

# --- 5. keep the binary for publishing ---------------------------------------
cp "$PROJ/.pio/build/cardputer/firmware.bin" "$BIN"
say ""
say "  ok  flashed"
say "  ok  serial console: $PIO device monitor --port $PORT --baud 115200"
say "  ok  release binary: $BIN"
say "      sha256 $(shasum -a 256 "$BIN" | cut -d' ' -f1)"
say "      upload that file on the Firmware page to publish it"
`;
}