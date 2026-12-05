// One-shot build path for the Cardputer: installs arduino-cli, the ESP32 core and
// the M5Cardputer library, writes the sketch and compiles it. By default it also
// uploads; with binOnly it stops at the compiled binary.

export const BOARD_FQBN = "esp32:esp32:m5stack_cardputer";

export function buildFlashScript(sketch, { binOnly = false, tag = "nightheron" } = {}) {
  const binName = `${tag}.bin`;
  const finish = binOnly
    ? `arduino-cli compile --fqbn "$BOARD" --output-dir "$BIN" "$WORK/nightheron"
cp "$BIN/nightheron.ino.merged.bin" "$BIN/${binName}"

echo ""
echo "Release binary: $BIN/${binName}"
shasum -a 256 "$BIN/${binName}"
echo "Upload that file on the Firmware page to publish it."
echo "Flash it: esptool.py --chip esp32s3 -p /dev/cu.usbmodem1301 -b 460800 write_flash 0x0 \\"$BIN/${binName}\\""
echo "Or upload straight from arduino-cli: arduino-cli upload --fqbn $BOARD -p /dev/cu.usbmodem1301 $WORK/nightheron"`
    : `PORT="\${1:-$(ls /dev/cu.usbmodem* /dev/ttyACM* 2>/dev/null | head -n1)}"
if [ -z "$PORT" ]; then
  echo "No board found. Plug the Cardputer in, then run: arduino-cli board list"
  exit 1
fi

arduino-cli compile --fqbn "$BOARD" --output-dir "$BIN" "$WORK/nightheron"
arduino-cli upload --fqbn "$BOARD" -p "$PORT" "$WORK/nightheron"
cp "$BIN/nightheron.ino.merged.bin" "$BIN/${binName}"

echo ""
echo "Flashed. Serial console: arduino-cli monitor -p $PORT -c baudrate=115200"
echo "Release binary kept at: $BIN/${binName}"
shasum -a 256 "$BIN/${binName}"`;

  const usage = binOnly
    ? `#   3. ./flash.sh            (compiles; the binary is kept, nothing is uploaded)`
    : `#   3. ./flash.sh            (or ./flash.sh /dev/cu.usbmodem1301)`;

  return `#!/usr/bin/env bash
# NIGHT HERON - build${binOnly ? "" : " and flash"} the M5Cardputer${binOnly ? " and keep the binary" : " in one go"}.
#   1. save this as flash.sh
#   2. chmod +x flash.sh
${usage}
set -e

BOARD=${BOARD_FQBN}
WORK="\${TMPDIR:-/tmp}/nightheron"
BIN="$WORK/bin"
mkdir -p "$WORK/nightheron" "$BIN"

# arduino-cli, only if it is not already on the PATH
if ! command -v arduino-cli >/dev/null 2>&1; then
  curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR="$HOME/.local/bin" sh
  export PATH="$HOME/.local/bin:$PATH"
fi

CORE_URL="https://espressif.github.io/arduino-esp32/package_esp32_index.json"
arduino-cli config init >/dev/null 2>&1 || true
arduino-cli config add board_manager.additional_urls "$CORE_URL" || true
arduino-cli core update-index
arduino-cli core install esp32:esp32
arduino-cli lib install M5Cardputer M5Unified M5GFX

cat > "$WORK/nightheron/nightheron.ino" <<'SKETCH'
${sketch}
SKETCH

${finish}
`;
}