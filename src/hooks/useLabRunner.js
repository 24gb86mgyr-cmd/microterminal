import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { fmtChange, fmtPct, fmtPrice, fmtTime } from "@/lib/format";
import {
  ALIASES,
  DICT,
  HELP_TEXT,
  LAB_VERSION,
  MOAT_WEIGHT_TEXT,
  S3_COMMANDS,
  S3_SWEEP,
  S3_SWEEP_EXPECT,
  USB_HELP,
  bridgeStats,
  expandAlias,
  moatScore,
} from "@/lib/lab";
import { NIGHT_HERON } from "@/lib/nightHeron";

const MAX_ENTRIES = 400;
const USB_FAILED =
  "USB not verified. Close the port with USB DISCONNECT, then Connect Cardputer USB. Check power if a brownout occurred.";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function apiError(error) {
  return error?.response?.data?.error || error?.message || "The request failed.";
}

function stamp() {
  return new Date().toLocaleString("en-US");
}

function metricValue(metric) {
  const value = metric.value;
  if (typeof value !== "number") return "—";
  if (metric.format === "pct") return `${value.toFixed(2)}%`;
  if (metric.format === "millions") return `${value.toFixed(1)}M`;
  return value.toFixed(2);
}

// The Lab command contract: local commands, S3 passthrough, and the app's data functions.
export default function useLabRunner({ device, serial, samples, onSession }) {
  const [entries, setEntries] = useState(() => [
    { id: 0, tone: "sys", text: `NIGHT HERON LAB ${LAB_VERSION}` },
    {
      id: 1,
      tone: "sys",
      text: "Live USB output, stored instrument readings and app data only. No synthetic replies. Type HELP.",
    },
  ]);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(2);
  const seenRef = useRef(0);

  const push = useCallback((tone, text) => {
    setEntries((prev) => [...prev, { id: nextId.current++, tone, text }].slice(-MAX_ENTRIES));
  }, []);

  const session = useCallback(
    (text) => {
      if (onSession) onSession(text);
    },
    [onSession]
  );

  // Read what the board answered after a point in the log. Scanning the lines
  // rather than waiting for one line means a boot banner arriving in the same
  // read as PONG still verifies the handshake.
  const readAfter = useCallback(
    async (from, pattern, timeout = 3000) => {
      const started = Date.now();
      while (Date.now() - started < timeout) {
        const all = serial?.linesRef?.current || [];
        const slice = all
          .slice(from)
          .filter((line) => line && !line.startsWith("> ") && !line.startsWith("sa> "));
        const hit = slice.find((line) => pattern.test(line));
        if (hit) return hit;
        await wait(80);
      }
      return "";
    },
    [serial]
  );

  // The report's handshake: close and reopen the port the user already chose,
  // then make the board answer PING before a single command is trusted.
  const verifyUsb = useCallback(async () => {
    if (!serial?.connected) return "";
    await serial.disconnect();
    await serial.connect();
    const from = serial?.linesRef?.current?.length || 0;
    if (!(await serial.send("PING"))) return "";
    return readAfter(from, /PONG/i, 3000);
  }, [readAfter, serial]);

  // Stream anything the board writes after the port opens.
  useEffect(() => {
    const lines = serial?.lines || [];
    if (lines.length < seenRef.current) seenRef.current = 0;
    const fresh = lines.slice(seenRef.current);
    seenRef.current = lines.length;
    if (!serial?.connected) return;
    fresh.forEach((line) => {
      if (!line || line.startsWith("> ") || line.startsWith("sa> ")) return;
      if (line.startsWith("[connected") || line.startsWith("[disconnected") || line.startsWith("[port ")) return;
      push("s3", line);
    });
  }, [serial?.lines, serial?.connected, push]);

  const run = useCallback(
    async (raw) => {
      const command = String(raw || "").trim();
      if (!command || busy) return;
      const upper = expandAlias(command);
      push("in", `NH> ${upper}`);
      session(`LAB ${upper}`.slice(0, 60));
      setBusy(true);

      const fail = (text) => {
        push("err", text);
        push("sys", "Review the reported error before retry.");
        session("Request failed");
      };

      const firmware =
        device?.telemetry?.health?.data?.build ||
        device?.telemetry?.wexp?.data?.firmware ||
        device?.telemetry?.network?.data?.firmware ||
        NIGHT_HERON.build;

      const sendS3 = async (text) => {
        if (!serial?.connected) {
          fail(USB_FAILED);
          return false;
        }
        const ok = await serial.send(text);
        if (!ok) fail("The port did not accept the command.");
        return ok;
      };

      try {
        if (upper === "HELP") {
          push("out", HELP_TEXT);
        } else if (upper === "CLEAR") {
          setEntries([]);
        } else if (upper === "USB") {
          push("out", USB_HELP);
        } else if (upper === "USB STATUS") {
          if (serial?.blocked) {
            push("out", "[LAB] This preview frame blocks USB serial. Open the Lab in its own tab, then connect.");
          } else if (serial?.connected) {
            push("out", `[LAB] Port open · ${serial.baud} baud · output streams in this tab.`);
          } else {
            push("out", "[LAB] USB DISCONNECTED. Use Connect Cardputer USB to select the port.");
          }
        } else if (upper === "USB DISCONNECT") {
          if (!serial?.connected) {
            push("out", "[LAB] No port is open.");
          } else {
            await serial.disconnect();
            push("out", "[LAB] Port closed.");
          }
        } else if (upper === "USB CHECK" || upper === "USB VERIFY") {
          if (!serial?.connected) {
            fail(USB_FAILED);
          } else {
            push("s3", "[LIVE S3 USB] Closing and reopening the selected port, then verifying identity.");
            const pong = await verifyUsb();

            if (!pong) {
              fail(
                "The board did not answer PING after the port reopened. Nothing is replayed — export the raw log, then USB DISCONNECT and Connect Cardputer USB."
              );
            } else if (upper === "USB VERIFY") {
              push("out", `[LAB] Identity verified · ${pong.trim()}`);
            } else {
              push("out", `[LAB] Identity verified · ${pong.trim()}`);
              push("s3", "[LIVE S3 USB] Sweep started — each step must answer before the next is sent.");
              let completed = 0;

              for (const step of S3_SWEEP) {
                const from = serial?.linesRef?.current?.length || 0;
                if (!(await serial.send(step))) {
                  fail(`${step} could not be written. The audit stopped at ${completed}/${S3_SWEEP.length}.`);
                  break;
                }
                const answer = await readAfter(from, S3_SWEEP_EXPECT[step] || /\S/, 3000);
                if (!answer) {
                  // Never replay an interrupted step: a second write lands in the
                  // middle of a reply the board is still sending.
                  fail(
                    `${step} did not answer within 3 s. The audit stopped at ${completed}/${S3_SWEEP.length} and the step is not replayed. Export the raw USB log now, then USB to re-verify.`
                  );
                  break;
                }
                completed += 1;
              }

              if (completed === S3_SWEEP.length) {
                push(
                  "out",
                  `[LAB] ${completed}/${S3_SWEEP.length} steps answered — audit complete through ${S3_SWEEP[S3_SWEEP.length - 1]}.`
                );
              }
            }
          }
        } else if (upper === "SIM") {
          push("out", "[LAB] SIM holds no synthetic replies. Values are live USB output, stored readings, or app data.");
        } else if (upper === "STATUS") {
          const wexp = device?.telemetry?.wexp;
          const stats = bridgeStats(samples || []);
          push(
            "out",
            [
              `[LAB] Lab ${LAB_VERSION} · ${serial?.connected ? "S3 USB VERIFIED" : "S3 USB DISCONNECTED"} · ${firmware}`,
              `C5: ${wexp ? wexp.data?.status || "READING STORED" : "NO REQUEST"}${
                wexp?.data?.target ? ` · ${wexp.data.target}` : ""
              }${typeof wexp?.data?.rtt_ms === "number" ? ` · ${wexp.data.rtt_ms} ms` : ""}`,
              `Last stored response: ${wexp ? fmtTime(wexp.at) : "—"} · recorded checks ${stats.verified}/${stats.total}`,
              "Finnhub: served by the lab backend, key stored server-side",
              `Watchlist: ${(device?.symbols || []).join(", ") || "—"}`,
            ].join("\n")
          );
        } else if (upper === "BRIDGE HISTORY") {
          if (!samples?.length) {
            push("out", "[LAB] No samples recorded yet. The Lab records one heartbeat every 15 s while it is open.");
          } else {
            const stats = bridgeStats(samples);
            push(
              "out",
              `[LAB] ${stats.verified}/${stats.total} verified checks · ${
                stats.median === null ? "—" : `${Math.round(stats.median)} ms`
              } median · recorded samples only`
            );
            samples.slice(0, 12).forEach((sample) => {
              push(
                "s3",
                `${new Date(sample.at).toLocaleString("en-US")} · ${sample.ok ? "online" : "failed"} · ${
                  sample.ok ? `${sample.ms} ms` : "—"
                } · failures ${stats.failures}`
              );
            });
          }
        } else if (upper === "FILES") {
          push("out", "[LAB] FILES reads the local lab workspace on disk. The browser cannot open ~/.nightheron-lab/workspace — use the local lab for file reads.");
        } else if (upper.startsWith("MOAT SCORE")) {
          const values = upper
            .slice("MOAT SCORE".length)
            .trim()
            .split(/[\s,]+/)
            .filter(Boolean)
            .map(Number);
          const score = moatScore(values);
          if (!score) {
            fail("MOAT SCORE needs five values from 0 to 5, e.g. MOAT SCORE 5 4 4 3 5.");
          } else {
            push("out", `[LAB] Weighted score ${score.weighted}/5 · ${score.pct}%\n${MOAT_WEIGHT_TEXT}`);
          }
        } else if (upper === "ALIASES") {
          const rows = Object.entries(ALIASES)
            .filter(([alias]) => alias !== "?" && alias !== "LS")
            .map(([alias, name]) => `${alias} = ${name}`);
          push("out", ["[FW] shortcuts · Unified R02.2", ...rows].join("\n"));
        } else if (upper === "DICT" || upper.startsWith("DICT ")) {
          const term = upper.slice(4).trim();
          const rows = DICT.filter(
            (entry) => !term || entry.name.includes(term) || (entry.alias && entry.alias.includes(term))
          );
          if (!rows.length) {
            push("out", "No dictionary matches.");
          } else {
            push(
              "out",
              rows.map((entry) => `${entry.name}${entry.alias ? ` / ${entry.alias}` : ""}\n  ${entry.detail}`).join("\n")
            );
          }
        } else if (upper.startsWith("HEX ")) {
          const value = Number(upper.slice(4).trim());
          if (!Number.isInteger(value) || value < 0) {
            fail("HEX takes a whole decimal number, e.g. HEX 255.");
          } else {
            push("out", `0x${value.toString(16).toUpperCase()}`);
          }
        } else if (upper.startsWith("DEC ")) {
          const digits = upper.slice(4).trim().replace(/^0X/, "");
          if (!/^[0-9A-F]{1,8}$/.test(digits)) {
            fail("DEC takes hexadecimal digits, e.g. DEC FF.");
          } else {
            push("out", String(parseInt(digits, 16)));
          }
        } else if (upper === "NEWS") {
          if (!device?.device_key) {
            fail("No device key yet — open Device bridge to create one.");
          } else {
            const res = await base44.functions.invoke("deviceFeed", { key: device.device_key });
            const headlines = (res.data && res.data.n) || [];
            if (!headlines.length) {
              push("out", "[LAB] No headlines returned.");
            } else {
              push("out", `[MARKET] headlines · ${stamp()}`);
              headlines.slice(0, 8).forEach((item) => {
                push("out", `· ${item.h}${item.s ? ` — ${item.s}` : ""}${item.t ? ` · ${fmtTime(item.t * 1000)}` : ""}`);
              });
            }
          }
        } else if (upper.startsWith("QUOTE ")) {
          const symbol = upper.slice(6).trim();
          const res = await base44.functions.invoke("marketQuotes", { symbols: [symbol] });
          const quote = res.data && res.data.quotes && res.data.quotes[0];
          if (!quote) {
            fail(`No quote returned for ${symbol}.`);
          } else {
            push(
              "out",
              `[MARKET] ${quote.symbol} · ${quote.name}\n${fmtPrice(quote.price)} · ${fmtChange(quote.change)} (${fmtPct(
                quote.change_pct
              )}) · ${quote.currency} · prev close ${fmtPrice(quote.previous_close)}`
            );
          }
        } else if (upper.startsWith("SEARCH ")) {
          const q = command.slice(7).trim().slice(0, 24);
          const res = await base44.functions.invoke("labLookup", { op: "search", q });
          const data = res.data || {};
          if (data.error) {
            fail(data.error);
          } else {
            const results = data.results || [];
            push(
              "out",
              `[FINNHUB] search ${q}${data.class_filter ? ` · class ${data.class_filter} only` : ""} · retrieved ${stamp()}`
            );
            if (!results.length) push("out", "No matches.");
            results.forEach((row) => push("out", `${row.symbol} | ${row.description} | ${row.type}`));
          }
        } else if (upper.startsWith("PROFILE ")) {
          const symbol = upper.slice(8).trim();
          const res = await base44.functions.invoke("labLookup", { op: "profile", symbol });
          const data = res.data || {};
          if (data.error) {
            fail(data.error);
          } else {
            const profile = data.profile || {};
            push(
              "out",
              [
                `[FINNHUB] profile ${symbol} · verified as ${data.resolved || symbol} · retrieved ${stamp()}`,
                profile.name,
                `${profile.exchange || "—"} · ${profile.industry || "—"} · ${profile.country || "—"}`,
                `Market cap ${
                  typeof profile.market_cap_musd === "number" ? `$${Math.round(profile.market_cap_musd)}M` : "—"
                } · shares ${typeof profile.shares_m === "number" ? `${profile.shares_m}M` : "—"} · IPO ${profile.ipo || "—"}`,
              ].join("\n")
            );
          }
        } else if (upper.startsWith("METRICS ")) {
          const symbol = upper.slice(8).trim();
          const res = await base44.functions.invoke("companyMetrics", { symbol });
          const data = res.data || {};
          if (data.error) {
            fail(data.error);
          } else {
            const groups = data.groups || [];
            const flat = groups.flatMap((group) => group.metrics.map((metric) => ({ ...metric, group: group.title })));
            if (!flat.length) {
              fail(`No fundamentals returned for ${symbol}.`);
            } else {
              push(
                "out",
                `[FINNHUB] metrics ${symbol} · verified as ${data.resolved || symbol} · ${flat.length} reported fields across ${groups.length} groups`
              );
              ["P/E (TTM)", "Return on equity", "Net margin", "Revenue growth (YoY)", "Beta"].forEach((label) => {
                const metric = flat.find((item) => item.label === label);
                if (metric) push("out", `${label}: ${metricValue(metric)}`);
              });
            }
          }
        } else if (upper === "FLOW TANKERS") {
          const res = await base44.functions.invoke("labPublicData", { dataset: "flow" });
          const data = res.data || {};
          push("out", `[PUBLIC DATA] IMF PortWatch / daily chokepoints · retrieved ${stamp()}`);
          push("sys", "AIS-derived aggregate counts, not cargo tonnage or direction. Not a price forecast.");
          (data.rows || []).forEach((row) => {
            push(
              "out",
              `${row.name} · ${data.as_of}\n  7d avg ${row.avg7 ?? "—"} | prior 28d ${row.avg28 ?? "—"} | delta ${
                row.delta === null || row.delta === undefined ? "—" : `${row.delta}%`
              } (${row.days7 ?? 0}/7, ${row.days28 ?? 0}/28 days)`
            );
          });
        } else if (upper.startsWith("MACRO")) {
          const series = (upper.split(" ")[1] || "DFII10").trim();
          const res = await base44.functions.invoke("labPublicData", { dataset: "macro", series });
          const data = res.data || {};
          if (data.error) {
            fail(data.error);
          } else {
            const unit = data.unit === "%" ? "%" : "";
            const previous =
              data.previous !== null && data.previous !== undefined
                ? ` (prev ${data.previous}${unit} on ${data.previous_date}${
                    typeof data.delta === "number" ? `, ${data.delta > 0 ? "+" : ""}${data.delta}` : ""
                  })`
                : "";
            push("out", `[FRED] ${data.series} · ${data.label}\n${data.date} · ${data.value}${unit}${previous}`);
            push(
              "sys",
              `${data.publisher || "Federal Reserve Board"} · ${data.observations} observations in ${
                data.window_days
              } d · read from ${data.source === "fed-page" ? "the release page" : "FRED"} · retrieved ${stamp()}`
            );
          }
        } else if (upper.startsWith("WEXP")) {
          const sub = upper.slice(4).trim();
          if (!sub) {
            push("out", "WEXP STATUS · PING · INFO · VERSION · MEMORY · NETINFO · CHANNEL · UPTIME · CAPS");
          } else if (serial?.connected) {
            await serial.send(`WEXP ${sub}`);
          } else {
            const reading = device?.telemetry?.wexp;
            if (!reading) {
              fail(
                "No C5 reading stored and no USB session. Connect the Cardputer USB, or POST a wexp reading to deviceTelemetry."
              );
            } else {
              push("out", `[STORED C5] ${sub} · last reading ${fmtTime(reading.at)}`);
              Object.entries(reading.data || {}).forEach(([key, value]) => push("s3", `${key}: ${value}`));
            }
          }
        } else if (upper.startsWith("S3 ")) {
          await sendS3(command.slice(3).trim());
        } else if (S3_COMMANDS.includes(upper)) {
          await sendS3(command);
        } else if (serial?.connected) {
          // The merged console accepts far more verbs than the desk documents:
          // anything unrecognised is handed to the board instead of being refused.
          await sendS3(command);
        } else {
          fail(`${upper} is not in the supported command contract. Type HELP.`);
        }
      } catch (error) {
        fail(apiError(error));
      } finally {
        setBusy(false);
      }
    },
    [busy, device, push, samples, serial, session]
  );

  return { entries, run, busy, clear: () => setEntries([]) };
}