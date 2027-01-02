# WEXP Desk · instrument design record

R03 carries forward the R02 desktop layout. Keep the original Base44 application and the embedded PHOSPHOR NEON interfaces independent. The terminal should be usable with a board, a USB cable and a local browser even when the network is down.

## Visual contract

| Element | Treatment | Purpose |
|---|---|---|
| Workspace | #080D19 canvas, #10182B panels, #2C3F59 dividers | Separate controls from readings without heavy borders |
| Terminal | #050A12 inset, #39FF88 received text | Make the board transcript the first thing the eye finds |
| Controls | #00E5FF headings and focus, #A69CFF secondary accent | Distinguish actions and selections from received bytes |
| Labels | #E3F0FA primary, #95A8BD muted, #F4D37E caution | Pair state colors with explicit wording |
| Type | 14px base, ui-monospace, SFMono-Regular, Consolas, monospace | Align offsets, hex, counters and columns without downloaded fonts |

Retain the identity, instrument tabs and connection state across views. At desktop width give the terminal the wide column and keep the searchable 26-mode directory beside it. Stack at 900px and compact at 420px. Keep horizontal scrolling within the byte pane on small displays.

## Interaction contract

- A directory click stages a choice. Only Send or Enter transmits. Distinguish selected mode, last observed board prompt, USB write and device response.
- Receive bytes once. Feed the raw ring before decoding, then update scrollback and board observations. Give inspection instruments no writer. Render device strings as text.
- The terminal is for following activity. Capture is for examining a fixed interval. Show the source and loss count beside the data. Never merge imported and live readings.
- Lab derives its counters from the active session. Flows and Fundamentals show dated local snapshots. Avoid fabricated telemetry, credentials in fixtures and automatic command retries.

## Physical acceptance before release

On each target record the firmware version, baud and ending. Verify one HELP press produces one command and a board response. Compare a known test stream against exported bytes including NUL and line endings. Check rollover beyond 64 KiB, unplug during output, then manually reconnect and check for stale history or replay. Test the narrow layout with a long capture. Keep private logs off the repository.

## Next instruments

Prioritize a read-only comparison of two captures and a timestamped trigger around the first matching byte sequence. Then add protocol-specific decoding only for documented board formats with known-good fixtures. These are proposed extensions. R03 samples USB serial bytes and cannot infer electrical levels or bus timing.
