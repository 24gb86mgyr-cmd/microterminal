# NIGHT HERON — WEXP Desk R03

A local, standalone desktop serial console, combining the useful parts of the
user-owned Microterminal **WEXP**, **Serial** and **Lab** pages, plus offline
Flows and Fundamentals snapshot viewers. It is independent of the Base44
SDK/login/queue. It is not an alternate P4 command interpreter or a replacement
for the embedded PHOSPHOR NEON terminals.

## Launch on macOS

Extract the archive into Downloads. Open Terminal:

```sh
cd ~/Downloads/nh-desk-r03
python3 serve.py
```

If another desk is already using 8765, run `python3 serve.py --port 8766 --open` instead. Use the URL printed in Terminal. Run only one monitor per USB port. Ctrl+C stops this server. Disconnect the browser session before closing.

The default address is **http://127.0.0.1:8765/**. Use a regular desktop Chrome/Edge tab (not an
embedded preview). No npm or Python dependencies, no cloud account, no secret
keys, no external fonts or assets. The server accepts only loopback HTTP and
serves only the listed static assets. No HTTP command endpoint.

1. Close any other serial monitor using the target port.
2. Connect the board to the Mac via a data-capable USB cable.
3. Select **P4 / WEXP-32**, **115200**, **LF**, then **Connect USB**.
4. In the browser chooser, select the correct USB serial/JTAG device.
   Do not assume one particular port name identifies the board.
5. Stage HELP or type HELP. Click Send once. Look for a real board response.
6. Try PING and confirm the board response. Disconnect manually.
7. Repeat separately with the ADV profile if desired. On disconnect, the
   command history is cleared. Connection selection is always explicit.

The WEXP mode directory matches the inspected P4 source's 26 modes exactly.
Only the mode switch and HELP are staged for unimplemented modes. The selected
catalog item is not assumed to be the actual firmware mode. Commands are not
sent when a mode card is clicked. Actual firmware responses are authoritative.
The ADV diagnostic command names are derived from the original Lab dictionary;
their existence and output must be checked on the actual ADV release.
No command is synthesized as if it came from the device.

## Capture a fault

1. In WEXP / Serial, pause the view and filter for a literal phrase such as `RESET 19`. The filter ignores case. Resume to see the latest output. Pausing, filtering and folding affect only the display.
2. Open Capture and freeze RX. The live ring keeps receiving in the background. It holds the most recent 65,536 bytes before UTF-8 decoding. The evicted count gives the first retained offset since the last capture reset.
3. Search the frozen bytes for case-sensitive text or for hex pairs such as `0D 0A`. Enter and Shift+Enter cycle through hits, including matches crossing 256-byte pages. Save .bin exports exactly the frozen window. Save log in the terminal exports the latest decoded history, even when paused.
4. Open a local file of 1–65,536 bytes to inspect it offline. There is no replay path. Returning to live drops the inspection copy. Clearing the terminal leaves Capture intact. Clearing Capture drops both its snapshot and live ring. Selecting a new port clears both panes before opening it, even if opening fails. Export first.

For a quick offline check, run `python3 -c 'from pathlib import Path; Path("sample.bin").write_bytes(b"DEMO\x00OK\r\n")'` in a fresh folder. Open sample.bin in Capture and search Hex for `00 4F 4B`. Expect one match at offset 4.

See [DESIGN.md](DESIGN.md) for the visual conventions and instrument roadmap.

## Design and safety

* Real Web Serial, one active selected port. No reconnect to the first
  remembered device, command queue, background scans, automatic retry, or
  writes on connect. The server never accesses hardware.
* One printable ASCII command at a time, maximum 240 bytes before EOL; longer,
  multiline and control-character input is rejected rather than truncated.
  P4 source accepts up to 512; the desk deliberately uses a smaller common cap.
  CR, LF, CRLF are selectable. The board remains responsible for execution and
  authorization. A successful browser write does not prove hardware execution.
* On write error/deadline the session is revoked, pending delivery is marked
  uncertain and the port is closed if possible. No replay. If the browser's OS
  driver refuses to settle an I/O or close, reconnect stays disabled; close the
  tab and reconnect explicitly after the device recovers.
* Local text scrollback bounded to 800 lines / 2048 code points per line, with a
  line-limit indication; limited ANSI CSI and string handling, not a complete
  VT100 implementation. USB is a line console, not an SSH client. Logs and
  command history stay in memory only; explicit local download can contain
  confidential board output. Do not type credentials; common connection-key
  commands are blocked, but this is not a general-purpose secret detector.
* Lab measures actual serial session counters / timestamp, stages one
  diagnostic at a time and inspects UTF-8 locally. It does not simulate live
  NFC/BLE/LoRa/GNSS state; advanced device instruments are deferred.
* Direct USB **desktop tool only**. It does not implement A1 ADV-to-P4 wireless
  keyboard pairing, TLS or session protocol. Those remain a separate firmware
  workstream and are not modified here.

## Data imports

Flows accepts JSON objects of the original labPublicData `flow` result shape:
`{as_of, rows:[{name,avg7,avg28,days7,days28}]}`. It preserves the six original
weights, calculates deltas from the supplied averages, requires 7/28 day
counts, unique name matches and positive baseline, and marks missing/partial
coverage. Counts cannot independently prove date uniqueness; this version
does not fetch or validate daily raw rows. The source averages may be rounded.
The score is still an experimental heuristic, not a predictive model.

Fundamentals accepts JSON objects in the original companyMetrics result shape:
`{symbol,resolved,updated_at,groups:[{title,metrics:[{label,value,format}]}]}`.
Exact symbol identity and finite metrics required. Values and format are shown
without inventing currencies/units. Both tabs are import-only in R03, not
live-data adapters, and no market data or API keys are requested. The original
Base44 app still owns its market/weather/etc. services.

## Source provenance

* User-owned Microterminal export: micro-terminal-4218c138.zip,
  SHA-256 261d79f155761d53b637d1dd8fedfc8b42eabf94fcf28d384b25cebfbb776d23.
  Examined src/pages/{Wexp,Serial,Lab,Flows,Fundamentals}.jsx, hooks/useSerialPort.js,
  lib/{saConsole,lab,flows}.js and base44/functions/{labPublicData,companyMetrics}/entry.ts.
* P4 mode directory and command syntax inspected in ARGUS's local adapter draft
  (commit c766a4b570915b3e85eeccf0e08f3e333ccf7031; not proof of deployed identity).
* The user-provided aesthetic is retained as inspiration (deep navy, cyan,
  phosphorescent green); no firmware skin assets are changed.

## Tests and gates

```sh
node --test test.mjs
python3 -m unittest test_server
python3 ui_smoke.py   # requires Playwright and Chromium
```

19 Node tests and two HTTP tests passed. Chromium with a simulated Web Serial port verified selection versus reported mode, pending capability labels, folding and unchanged decoded log export, one HELP write, disconnect, snapshot imports and narrow layout. No hardware was exercised. Run NH_CHROMIUM=/path/to/chromium python3 ui_smoke.py with Playwright installed to select an existing browser binary.

Board mode reflects the last recognized P4 prompt or directory/selection report. Stage MODES and explicitly send to request detailed listings. Listed capabilities reflect firmware descriptions only. The optional BLE fold affects display only. Export retains the last 262144 UTF-16 code units of decoded received text since clear or connect, including control sequences. Treat exported data as untrusted and private.
