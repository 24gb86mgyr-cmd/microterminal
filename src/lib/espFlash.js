// Small helpers around the flasher. The bootloader protocol itself (reset
// sequences, chip detection, stub upload, compressed writes, MD5 verification)
// is Espressif's own esptool-js; this file only holds what is specific to the
// Night Heron board and the safety checks that run before anything is written.
import CryptoJS from "crypto-js";

// The app image sits here on the standard 8 MB layout. The bootloader and the
// partition table are never touched, so a bad image cannot stop the board from
// entering download mode again.
export const APP_OFFSET = 0x10000;

// Ignored by a native-USB board (the S3 talks at USB speed regardless) but the
// serial API wants a number.
export const BAUD = 115200;

// Espressif's own USB, plus the common USB-UART bridges on dev boards. Passed to
// the browser's port prompt so the Mac's list shows boards, not Bluetooth ports.
export const USB_SERIAL_FILTERS = [0x303a, 0x10c4, 0x1a86, 0x0403].map((usbVendorId) => ({ usbVendorId }));

const IMAGE_MAGIC = 0xe9;
const CHIP_ID_ESP32S3 = 9;

// Refuse anything that is not an ESP32-S3 application image before the board is
// touched: a wrong file is the one mistake a flasher cannot undo afterwards.
export function checkAppImage(bytes) {
  if (!bytes || bytes.length < 32) throw new Error("The image is empty or too small to be firmware.");
  if (bytes[0] !== IMAGE_MAGIC) {
    throw new Error("That file is not an ESP firmware image — it does not start with the 0xE9 marker.");
  }
  // The extended image header carries the chip the image was built for.
  const chipId = bytes[12] | (bytes[13] << 8);
  if (chipId !== CHIP_ID_ESP32S3) {
    throw new Error(`That image was built for a different chip (id ${chipId}); the Cardputer needs an ESP32-S3 image.`);
  }
}

// Hex MD5 of the image, used by esptool-js to confirm the flash holds exactly
// the bytes that were sent.
export function md5Hex(image) {
  return CryptoJS.MD5(CryptoJS.lib.WordArray.create(image)).toString();
}
