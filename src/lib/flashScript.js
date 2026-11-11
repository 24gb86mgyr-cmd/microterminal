// One-shot build+flash path for the Cardputer: installs arduino-cli, the ESP32
// core and the M5Cardputer library, writes the sketch, compiles it (leaving a
// .bin behind) and uploads it to the board.

export const BOARD_FQBN = "esp32:esp32:m5stack_cardputer";

export function buildFlashScript(sketch) {
  return `#!/usr/bin/env bash
# TAPELINE - build and flash the M5Cardputer in one go.
#   1. save this as flash.sh next to nothing in particular
#   2. chmod +x flash.sh
#   3. ./flash.sh            (or ./flash.sh /dev/cu.usbmodem1301)
set -e

BOARD=${BOARD_FQBN}
WORK="\${TMPDIR:-/tmp}/tapline"
BIN="$WORK/bin"
mkdir -p "$WORK/tapline" "$BIN"

# arduino-cli, only if it is not already on the PATH
if ! command -v arduino-cli >/dev/null 2>&1; then
  curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR="$HOME/.local/bin" sh
  export PATH="$HOME/.local/bin:$PATH"
fi

CORE_URL="https://espressif.github.io/arduino-esp32/package_esp32_index.json"
arduino-cli config init >/dev/null 2>&1 || true
arduino-cli config add board_manager.additional_urls "$CORE_URL"
arduino-cli core update-index
arduino-cli core install esp32:esp32
arduino-cli lib install M5Cardputer

cat > "$WORK/tapline/tapline.ino" <<'SKETCH'
${sketch}
SKETCH

PORT="\${1:-$(ls /dev/cu.usbmodem* /dev/ttyACM* 2>/dev/null | head -n1)}"
if [ -z "$PORT" ]; then
  echo "No board found. Plug the Cardputer in, then run: arduino-cli board list"
  exit 1
fi

arduino-cli compile --fqbn "$BOARD" --output-dir "$BIN" "$WORK/tapline"
arduino-cli upload --fqbn "$BOARD" -p "$PORT" "$WORK/tapline"

echo ""
echo "Flashed. Serial console: arduino-cli monitor -p $PORT -c baudrate=115200"
echo "Flashable binary kept at: $BIN/tapline.ino.merged.bin"
`;
}