// Tests for tools/weeks.mjs. Run with `npm run test:weeks`.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildWeeks, formatLocal, localToUtc } from "../tools/weeks.mjs";

const BERLIN = "Europe/Berlin";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function weeks(overrides = {}) {
  return buildWeeks({
    start: "2027-01-04 00:00",
    end: "2027-12-26 18:00",
    timeZone: BERLIN,
    revealDay: "sunday",
    revealTime: "18:00",
    ...overrides,
  });
}

function local(ms) {
  return formatLocal(ms, BERLIN);
}

describe("localToUtc", () => {
  it("knows winter and summer time", () => {
    assert.equal(localToUtc("2027-01-04 00:00", BERLIN), Date.UTC(2027, 0, 3, 23));
    assert.equal(localToUtc("2027-07-01 12:00", BERLIN), Date.UTC(2027, 6, 1, 10));
  });

  it("handles the days of the switch", () => {
    assert.equal(localToUtc("2027-03-28 18:00", BERLIN), Date.UTC(2027, 2, 28, 16));
    assert.equal(localToUtc("2027-10-31 18:00", BERLIN), Date.UTC(2027, 9, 31, 17));
  });

  it("reads 24:00 as the end of the day", () => {
    assert.equal(localToUtc("2027-12-31 24:00", BERLIN), localToUtc("2028-01-01 00:00", BERLIN));
  });

  it("refuses a time skipped by daylight saving time", () => {
    assert.throws(() => localToUtc("2027-03-28 02:30", BERLIN), /does not exist/);
  });

  it("refuses malformed and impossible times", () => {
    for (const text of ["2027-1-4 00:00", "2027-01-04", "2027-02-30 10:00", "2027-01-04 24:30", "2027-01-04 18:60"]) {
      assert.throws(() => localToUtc(text, BERLIN), Error, text);
    }
  });

  it("refuses an unknown time zone", () => {
    assert.throws(() => localToUtc("2027-01-04 00:00", "Europe/Nowhere"));
  });
});

describe("buildWeeks for Side income 2027", () => {
  const table = weeks();

  it("has 51 weeks, numbered from w01", () => {
    assert.equal(table.length, 51);
    assert.equal(table[0].key, "w01");
    assert.equal(table[50].key, "w51");
  });

  it("starts on Monday, January 4, and ends with the reveal on December 26", () => {
    assert.equal(local(table[0].start), "Mon 2027-01-04 00:00");
    assert.equal(local(table[0].revealAt), "Sun 2027-01-10 18:00");
    assert.equal(local(table[50].revealAt), "Sun 2027-12-26 18:00");
  });

  it("reveals every week on Sunday at 18:00, Berlin time", () => {
    for (const week of table) assert.match(local(week.revealAt), /^Sun .* 18:00$/);
  });

  it("starts every week where the one before was revealed", () => {
    for (let i = 1; i < table.length; i++) assert.equal(table[i].start, table[i - 1].revealAt);
  });

  it("follows daylight saving time instead of counting 7 x 24 hours", () => {
    const lengths = table.map((week) => (week.revealAt - week.start) / HOUR);
    const toSummer = table.find((week) => local(week.revealAt) === "Sun 2027-03-28 18:00");
    const toWinter = table.find((week) => local(week.revealAt) === "Sun 2027-10-31 18:00");
    assert.equal((toSummer.revealAt - toSummer.start) / HOUR, 167);
    assert.equal((toWinter.revealAt - toWinter.start) / HOUR, 169);
    assert.equal(lengths[0], 6 * 24 + 18);
    const regular = lengths.filter((hours) => hours === 168).length;
    assert.equal(regular, 51 - 3);
  });
});

describe("buildWeeks at the edges of a challenge", () => {
  it("gives a start in the middle of the week a shorter first week", () => {
    const table = weeks({ start: "2027-01-01 00:00" });
    assert.equal(local(table[0].start), "Fri 2027-01-01 00:00");
    assert.equal(local(table[0].revealAt), "Sun 2027-01-03 18:00");
    assert.equal(table.length, 52);
  });

  it("gives an end in the middle of the week a shorter last week, revealed at the end", () => {
    const table = weeks({ start: "2027-01-01 00:00", end: "2027-12-31 24:00" });
    const last = table.at(-1);
    assert.equal(table.length, 53);
    assert.equal(local(last.start), "Sun 2027-12-26 18:00");
    assert.equal(local(last.revealAt), "Sat 2028-01-01 00:00");
  });

  it("adds a first part shorter than 24 hours to the next week", () => {
    const table = weeks({ start: "2027-01-03 12:00" });
    assert.equal(local(table[0].start), "Sun 2027-01-03 12:00");
    assert.equal(local(table[0].revealAt), "Sun 2027-01-10 18:00");
  });

  it("adds a last part shorter than 24 hours to the week before", () => {
    const table = weeks({ end: "2027-12-26 23:59" });
    assert.equal(local(table.at(-1).start), "Sun 2027-12-19 18:00");
    assert.equal(local(table.at(-1).revealAt), "Sun 2027-12-26 23:59");
    assert.equal(table.length, 51);
  });

  it("keeps a part of exactly 24 hours as a week of its own", () => {
    const table = weeks({ start: "2027-01-02 18:00" });
    assert.equal(local(table[0].start), "Sat 2027-01-02 18:00");
    assert.equal(local(table[0].revealAt), "Sun 2027-01-03 18:00");
  });

  it("takes minWeekHours from the challenge", () => {
    assert.equal(local(weeks({ start: "2027-01-03 12:00", minWeekHours: 0 })[0].revealAt), "Sun 2027-01-03 18:00");
    assert.equal(local(weeks({ start: "2027-01-01 00:00", minWeekHours: 72 })[0].revealAt), "Sun 2027-01-10 18:00");
  });

  it("gives a full first week to a start right at the reveal time", () => {
    const table = weeks({ start: "2027-01-03 18:00" });
    assert.equal(table[0].revealAt - table[0].start, 7 * DAY);
  });

  it("makes a challenge shorter than a week one single week", () => {
    const table = weeks({ start: "2027-01-04 00:00", end: "2027-01-06 00:00" });
    assert.deepEqual(table, [
      { key: "w01", start: localToUtc("2027-01-04 00:00", BERLIN), revealAt: localToUtc("2027-01-06 00:00", BERLIN) },
    ]);
    assert.equal(weeks({ start: "2027-01-03 12:00", end: "2027-01-10 23:00" }).length, 1);
  });

  it("numbers with three digits from 100 weeks on", () => {
    const table = weeks({ start: "2027-01-04 00:00", end: "2029-01-01 00:00" });
    assert.ok(table.length >= 100);
    assert.equal(table[0].key, "w001");
  });

  it("refuses an end before the start and unknown weekdays", () => {
    assert.throws(() => weeks({ end: "2027-01-04 00:00" }), /end after it starts/);
    assert.throws(() => weeks({ revealDay: "sundy" }), /not a weekday/);
    assert.throws(() => weeks({ revealTime: "6pm" }), /not a time/);
  });
});
