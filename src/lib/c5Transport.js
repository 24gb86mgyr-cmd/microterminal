// The C5's own BLE contract. Separate service from the S3's NH-TAPE: this one
// carries commands and replies to the relay, not tape rows, so the desk can
// reach the server at 10.0.0.92 without USB or a second Wi-Fi client.

export const C5_NAME = "NH-C5";
export const C5_HOST = "10.0.0.92";

export const C5_SERVICE = "6e1f0011-6e1f-4a02-9a3e-1d3c2f4b5a01";
export const C5_CMD = "6e1f0012-6e1f-4a02-9a3e-1d3c2f4b5a01";
export const C5_REPLY = "6e1f0013-6e1f-4a02-9a3e-1d3c2f4b5a01";
export const C5_INFO = "6e1f0014-6e1f-4a02-9a3e-1d3c2f4b5a01";

// What the panel offers as one-tap verbs.
export const C5_VERBS = [
  { verb: "STATUS", hint: "Wi-Fi, IP, relays, feed age" },
  { verb: "FEED", hint: "Last tape body from the C5 cache" },
  { verb: "PING", hint: "Liveness of the BLE slave" },
];