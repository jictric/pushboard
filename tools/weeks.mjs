// ---------------------------------------------------------------------------
// The week table of a challenge
//
// A week runs from its start up to its reveal time, and that reveal time is
// where the next week starts. The table is computed once, when a challenge
// is created, and stored with the challenge. The database rules and the app
// only compare the current time with these numbers, so daylight saving time
// is dealt with here and nowhere else: in Europe/Berlin, the weeks around
// the last Sunday of March and October are an hour shorter or longer.
//
// Where the challenge starts or ends in the middle of a week, that week is
// shorter. A part shorter than minWeekHours is not worth a reveal of its
// own and joins the neighbouring week instead.
// ---------------------------------------------------------------------------

export const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const LOCAL_FORMAT = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/;

// "2027-01-04 18:00" as the milliseconds of that wall clock time read as
// UTC. "24:00" is the end of the day, the same as 00:00 of the next one.
function wallClockMs(text) {
  const match = LOCAL_FORMAT.exec(String(text));
  if (!match) throw new Error(`"${text}" is not a time like "2027-01-04 18:00".`);
  const [year, month, day, hour, minute] = match.slice(1).map(Number);

  const midnight = Date.UTC(year, month - 1, day);
  const date = new Date(midnight);
  const dayExists =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  const timeExists = (hour < 24 && minute < 60) || (hour === 24 && minute === 0);
  if (!dayExists || !timeExists) throw new Error(`"${text}" is not a valid date and time.`);

  return midnight + hour * HOUR + minute * 60 * 1000;
}

const formatters = new Map();

function formatterFor(timeZone) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

function partsAt(ms, timeZone) {
  return Object.fromEntries(formatterFor(timeZone).formatToParts(ms).map((part) => [part.type, part.value]));
}

// The wall clock in timeZone at the moment ms, read as UTC.
function wallClockAt(ms, timeZone) {
  const p = partsAt(ms, timeZone);
  return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
}

// The moment at which the wall clock in timeZone shows the given local time,
// e.g. localToUtc("2027-01-10 18:00", "Europe/Berlin").
//
// The first guess uses the offset at a nearby moment. If a daylight saving
// switch lies in between, the second pass corrects it. A local time that the
// switch skips (02:30 on the last Sunday of March in Berlin) does not exist
// and is refused. One that happens twice (02:30 in October) gets one of them.
export function localToUtc(text, timeZone) {
  const wanted = wallClockMs(text);
  let ms = wanted - (wallClockAt(wanted, timeZone) - wanted);
  ms = wanted - (wallClockAt(ms, timeZone) - ms);
  if (wallClockAt(ms, timeZone) !== wanted) {
    throw new Error(`"${text}" does not exist in ${timeZone}: daylight saving time skips it.`);
  }
  return ms;
}

// "Sun 2027-01-10 18:00" for the moment ms, in timeZone.
export function formatLocal(ms, timeZone) {
  const p = partsAt(ms, timeZone);
  return `${p.weekday} ${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

// The weeks of a challenge, in order:
// [{ key: "w01", start, revealAt }, ...], times in milliseconds (UTC).
//
// start and end are local times in timeZone, like "2027-01-04 00:00".
// revealDay is a weekday name, revealTime a local time like "18:00".
export function buildWeeks({ start, end, timeZone, revealDay, revealTime, minWeekHours = 24 }) {
  const startMs = localToUtc(start, timeZone);
  const endMs = localToUtc(end, timeZone);
  if (startMs >= endMs) throw new Error("The challenge has to end after it starts.");

  const weekday = WEEKDAYS.indexOf(String(revealDay).toLowerCase());
  if (weekday < 0) throw new Error(`"${revealDay}" is not a weekday. Use one of: ${WEEKDAYS.join(", ")}.`);
  if (!/^\d{2}:\d{2}$/.test(String(revealTime))) {
    throw new Error(`"${revealTime}" is not a time like "18:00".`);
  }
  if (!(typeof minWeekHours === "number" && minWeekHours >= 0)) {
    throw new Error("minWeekHours has to be a number of hours, 0 or more.");
  }

  // Every reveal time strictly between start and end. Going through the
  // calendar day by day, not in steps of 7 * 24 hours, keeps each of them
  // at the same local time across daylight saving switches.
  const reveals = [];
  const firstDay = wallClockMs(`${String(start).slice(0, 10)} 00:00`);
  for (let day = firstDay; ; day += DAY) {
    if (new Date(day).getUTCDay() !== weekday) continue;
    const revealAt = localToUtc(`${new Date(day).toISOString().slice(0, 10)} ${revealTime}`, timeZone);
    if (revealAt >= endMs) break;
    if (revealAt > startMs) reveals.push(revealAt);
  }

  // A short part at either end joins its neighbour.
  const bounds = [startMs, ...reveals, endMs];
  const minLength = minWeekHours * HOUR;
  if (bounds.length > 2 && bounds[1] - bounds[0] < minLength) bounds.splice(1, 1);
  if (bounds.length > 2 && bounds.at(-1) - bounds.at(-2) < minLength) bounds.splice(-2, 1);

  const count = bounds.length - 1;
  const digits = Math.max(2, String(count).length);
  const weeks = [];
  for (let i = 0; i < count; i++) {
    weeks.push({ key: `w${String(i + 1).padStart(digits, "0")}`, start: bounds[i], revealAt: bounds[i + 1] });
  }
  return weeks;
}
