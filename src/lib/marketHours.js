// NYSE session clock, always read in New York time whatever the viewer's zone.
//
// Regular session 09:30-16:00 ET. Extended hours: pre-market 04:00-09:30,
// after-hours 16:00-20:00. Outside those windows, on weekends and on exchange
// holidays the market is simply closed (before this, 00:00-04:00 read as "pre-mkt").
//
// Holiday lists cover calendar year 2026 and must be extended each year; verify
// against https://www.nyse.com/markets/hours-calendars. A date missing from the
// lists is treated as a normal trading day.

const NYSE_CLOSED = new Set([
  "2026-01-01", // New Year's Day
  "2026-01-19", // Martin Luther King Jr. Day
  "2026-02-16", // Washington's Birthday
  "2026-04-03", // Good Friday
  "2026-05-25", // Memorial Day
  "2026-06-19", // Juneteenth
  "2026-07-03", // Independence Day (observed)
  "2026-09-07", // Labor Day
  "2026-11-26", // Thanksgiving Day
  "2026-12-25", // Christmas Day
]);

// 13:00 ET early closes.
const NYSE_EARLY_CLOSE = new Set(["2026-11-27", "2026-12-24"]);

function easternClock(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return {
    iso: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: get("weekday"),
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

// -> { open: boolean, label: "Open" | "Pre-mkt" | "Aft-hrs" | "Closed" }
export function marketState(date = new Date()) {
  const { iso, weekday, minutes } = easternClock(date);
  if (weekday === "Sat" || weekday === "Sun" || NYSE_CLOSED.has(iso)) {
    return { open: false, label: "Closed" };
  }

  const early = NYSE_EARLY_CLOSE.has(iso);
  const close = early ? 13 * 60 : 16 * 60;
  const afterHoursEnd = early ? 17 * 60 : 20 * 60;

  if (minutes >= 9 * 60 + 30 && minutes < close) return { open: true, label: "Open" };
  if (minutes >= 4 * 60 && minutes < 9 * 60 + 30) return { open: false, label: "Pre-mkt" };
  if (minutes >= close && minutes < afterHoursEnd) return { open: false, label: "Aft-hrs" };
  return { open: false, label: "Closed" };
}

// Plain-language form of a state, for sentences.
export function sessionPhrase(state) {
  if (state.label === "Open") return "NY market open";
  if (state.label === "Pre-mkt") return "NY pre-market";
  if (state.label === "Aft-hrs") return "NY after hours";
  return "NY market closed";
}
