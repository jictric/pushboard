// ---------------------------------------------------------------------------
// Numbers, units, dates and escaping
//
// No DOM and no Firebase in here, so the tests can import it in Node.
//
// Amounts are stored as hundredths of the challenge unit, whatever the unit:
// 1250 is 12.50 €, 840 is 8.4 km. Numbers are shown in the device's number
// format (4.460 € on a German phone), dates in the app's language (Sunday
// 4 April, Sonntag, 4. April).
// ---------------------------------------------------------------------------

import { dateLocale, t } from "./i18n.js";

const DEVICE_LOCALE = typeof navigator === "undefined" ? "en-GB" : navigator.language;

export function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatNumber(hundredths, digits, locale = DEVICE_LOCALE) {
  return (hundredths / 100).toLocaleString(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

// Totals and other big figures leave out the cents: 2.340 € rather than
// 2.340,00 €. Units with fewer decimals keep them: 414,3 km.
export function digitsFor(challenge, { total = false } = {}) {
  if (total && challenge.decimals === 2) return 0;
  return challenge.decimals;
}

export function formatAmount(hundredths, challenge, { total = false, locale } = {}) {
  return `${amountNumber(hundredths, challenge, { total, locale })} ${challenge.unit}`;
}

// The number alone, for big type with the unit set smaller next to it. A
// total below one unit keeps its decimals, so 0,40 € never shows as 0 €.
export function amountNumber(hundredths, challenge, { total = false, locale } = {}) {
  let digits = digitsFor(challenge, { total });
  if (digits === 0 && hundredths !== 0 && Math.abs(hundredths) < 100) digits = challenge.decimals;
  return formatNumber(hundredths, digits, locale);
}

// For an input field: no thousands separator, so it parses back.
export function inputValue(hundredths, decimals, locale = DEVICE_LOCALE) {
  return (hundredths / 100).toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  });
}

// "12,50", "12.5" or "12" into hundredths. Either a comma or a point works as
// the decimal mark, so it does not matter which keyboard someone has. A
// thousands separator does not: "1.000" could mean one or a thousand, so it
// is refused instead of guessed.
export function parseAmount(text, { decimals, maxAmount, unit }, locale = DEVICE_LOCALE) {
  const value = String(text ?? "").replace(/\s/g, "");
  if (!value) return { error: t("enterAmount") };
  const match = /^(\d+)(?:[.,](\d*))?$/.exec(value);
  if (!match) return { error: t("enterNumber") };
  const [, whole, fraction = ""] = match;
  if (fraction.length > 2) return { error: t("noThousands") };
  const significant = fraction.replace(/0+$/, "");
  if (significant.length > decimals) {
    if (decimals === 0) return { error: t("wholeNumbers") };
    return { error: t("maxDecimals", { n: decimals }) };
  }
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (hundredths === 0) return { error: t("moreThanZero") };
  if (hundredths > maxAmount * 100) {
    return { error: t("maxAmount", { amount: `${formatNumber(maxAmount * 100, 0, locale)} ${unit}` }) };
  }
  return { value: hundredths };
}

const formatters = new Map();

function format(ms, timeZone, options, locale = dateLocale()) {
  const key = `${locale}|${timeZone}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { timeZone, ...options });
    formatters.set(key, formatter);
  }
  return formatter.format(ms);
}

// "Sunday 4 April", "Sonntag, 4. April"
export function dayLabel(ms, timeZone) {
  return format(ms, timeZone, { weekday: "long", day: "numeric", month: "long" });
}

// "4 April 2027"
export function dateLabel(ms, timeZone) {
  return format(ms, timeZone, { day: "numeric", month: "long", year: "numeric" });
}

// "4 April"
export function shortDateLabel(ms, timeZone) {
  return format(ms, timeZone, { day: "numeric", month: "long" });
}

// "Sunday"
export function weekdayLabel(ms, timeZone) {
  return format(ms, timeZone, { weekday: "long" });
}

// "18:00"
export function timeLabel(ms, timeZone) {
  return format(ms, timeZone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

// "2027-04-04", to tell whether two moments fall on the same local day.
export function localDay(ms, timeZone) {
  return format(ms, timeZone, { year: "numeric", month: "2-digit", day: "2-digit" }, "en-CA");
}

// { days: 2, hms: "04:17:09" } for the time left.
export function countdown(msLeft) {
  const seconds = Math.max(0, Math.floor(msLeft / 1000));
  const pad = (n) => String(n).padStart(2, "0");
  return {
    days: Math.floor(seconds / 86400),
    hms: `${pad(Math.floor((seconds % 86400) / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`,
  };
}
