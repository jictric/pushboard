// Tests for public/js/model.js and public/js/format.js. Run with `npm run test:app`.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  memberList,
  revealCounter,
  revealTiming,
  sourceBreakdown,
  sourceSuggestions,
  standings,
  sumEntries,
  timeline,
  weekList,
} from "../public/js/model.js";
import { countdown, formatAmount, parseAmount } from "../public/js/format.js";

const EURO = { unit: "€", decimals: 2, maxAmount: 100000 };
const KM = { unit: "km", decimals: 1, maxAmount: 300 };
const BOOKS = { unit: "books", decimals: 0, maxAmount: 50 };

function challenge(members, weeks = 3) {
  return {
    ...EURO,
    members: Object.fromEntries(members.map((id) => [id, { name: id[0].toUpperCase() + id.slice(1) }])),
    weeks: Object.fromEntries(
      Array.from({ length: weeks }, (_, i) => [`w0${i + 1}`, { start: i * 100, revealAt: (i + 1) * 100 }]),
    ),
  };
}

describe("parseAmount", () => {
  it("takes a comma or a point as the decimal mark", () => {
    assert.deepEqual(parseAmount("12,50", EURO, "de-DE"), { value: 1250 });
    assert.deepEqual(parseAmount("12.5", EURO, "de-DE"), { value: 1250 });
    assert.deepEqual(parseAmount(" 7 ", EURO, "de-DE"), { value: 700 });
    assert.deepEqual(parseAmount("8,4", KM, "de-DE"), { value: 840 });
    assert.deepEqual(parseAmount("8,40", KM, "de-DE"), { value: 840 });
    assert.deepEqual(parseAmount("3", BOOKS, "de-DE"), { value: 300 });
  });

  it("refuses more decimals than the challenge has", () => {
    assert.match(parseAmount("8,45", KM, "de-DE").error, /1 decimal place/);
    assert.match(parseAmount("1,5", BOOKS, "de-DE").error, /Whole numbers/);
  });

  it("refuses a thousands separator instead of guessing", () => {
    assert.match(parseAmount("1.000", EURO, "de-DE").error, /thousands/);
    assert.ok(parseAmount("1.000,50", EURO, "de-DE").error);
  });

  it("refuses empty, zero, negative and too much", () => {
    assert.ok(parseAmount("", EURO, "de-DE").error);
    assert.ok(parseAmount("0,00", EURO, "de-DE").error);
    assert.ok(parseAmount("-5", EURO, "de-DE").error);
    assert.ok(parseAmount("abc", EURO, "de-DE").error);
    assert.match(parseAmount("301", KM, "de-DE").error, /At most 300 km/);
    assert.deepEqual(parseAmount("300", KM, "de-DE"), { value: 30000 });
  });
});

describe("formatAmount", () => {
  it("shows the challenge's decimals, and totals without cents", () => {
    assert.equal(formatAmount(1250, EURO, { locale: "de-DE" }), "12,50 €");
    assert.equal(formatAmount(234050, EURO, { total: true, locale: "de-DE" }), "2.341 €");
    assert.equal(formatAmount(41430, KM, { total: true, locale: "de-DE" }), "414,3 km");
  });
});

describe("countdown", () => {
  it("splits the time left into days and a clock", () => {
    assert.deepEqual(countdown((((2 * 24 + 4) * 60 + 17) * 60 + 9) * 1000), { days: 2, hms: "04:17:09" });
    assert.deepEqual(countdown(-5000), { days: 0, hms: "00:00:00" });
  });
});

describe("memberList", () => {
  it("puts you first, and everyone has the same colour on every screen", () => {
    const members = ["sam", "alice", "mia"];
    const asSam = memberList(challenge(members), "sam");
    const asMia = memberList(challenge(members), "mia");
    assert.deepEqual(asSam.map((m) => [m.id, m.label]), [["sam", "You"], ["alice", "Alice"], ["mia", "Mia"]]);
    assert.deepEqual(asMia.map((m) => [m.id, m.label]), [["mia", "You"], ["alice", "Alice"], ["sam", "Sam"]]);
    const colours = (list) => Object.fromEntries(list.map((m) => [m.id, m.color]));
    assert.deepEqual(colours(asSam), colours(asMia));
    assert.deepEqual(colours(asSam), { alice: "#E8742A", mia: "#3C97EE", sam: "#2FB59A" });
  });
});

describe("timeline", () => {
  const weeks = weekList(challenge(["a"]));

  it("knows before, open and over", () => {
    assert.equal(timeline(weeks, -1).phase, "before");
    assert.equal(timeline(weeks, 150).phase, "open");
    assert.equal(timeline(weeks, 150).open.key, "w02");
    assert.deepEqual(timeline(weeks, 150).revealed.map((w) => w.key), ["w01"]);
    assert.equal(timeline(weeks, 300).phase, "over");
  });

  it("opens the next week at the moment of a reveal", () => {
    assert.equal(timeline(weeks, 100).open.key, "w02");
    assert.deepEqual(timeline(weeks, 100).revealed.map((w) => w.key), ["w01"]);
  });
});

describe("standings", () => {
  const c = challenge(["you", "sam"]);
  const members = memberList(c, "you");
  const weeks = weekList(c);
  const data = {
    w01: { you: { a: { amount: 100 } }, sam: { b: { amount: 300 } } },
    w02: { you: { a: { amount: 500 }, c: { amount: 999, removedAt: 5 } }, sam: { b: { amount: 100 } } },
    w03: { you: { a: { amount: 200 } }, sam: { b: { amount: 200 } } },
  };

  it("leaves removed entries out", () => {
    assert.equal(sumEntries(data.w02.you), 500);
  });

  it("adds up, ranks and finds the leader and the gap", () => {
    const s = standings(members, weeks, data);
    assert.deepEqual(s.totals, { you: 800, sam: 600 });
    assert.deepEqual(s.cumulative.you, [100, 600, 800]);
    assert.equal(s.leader.id, "you");
    assert.equal(s.gap, 200);
    assert.equal(s.teamTotal, 1400);
    assert.deepEqual(s.teamWeekly, [400, 600, 400]);
  });

  it("gives nobody a tied week", () => {
    const s = standings(members, weeks, data);
    assert.deepEqual(s.winners.map((w) => w?.id ?? null), ["sam", "you", null]);
    assert.deepEqual(s.wins, { you: 1, sam: 1 });
  });

  it("has no leader on a level score", () => {
    const s = standings(members, weeks.slice(2), data);
    assert.equal(s.leader, null);
  });
});

describe("sources", () => {
  it("adds up per source, whatever the capitals", () => {
    const c = challenge(["you"]);
    const members = memberList(c, "you");
    const data = {
      w01: { you: { a: { amount: 100, source: "eBay" }, b: { amount: 50, source: "ebay" }, c: { amount: 400, source: "Tutoring" } } },
    };
    assert.deepEqual(sourceBreakdown(members, weekList(c).slice(0, 1), data).you, [
      { name: "Tutoring", amount: 400 },
      { name: "eBay", amount: 150 },
    ]);
  });

  it("suggests the most used first, spelled as last written", () => {
    const suggestions = sourceSuggestions([
      { a: { source: "ebay", createdAt: 1 }, b: { source: "Tutoring", createdAt: 2 } },
      { c: { source: "eBay", createdAt: 3 } },
    ]);
    assert.deepEqual(suggestions, ["eBay", "Tutoring"]);
  });
});

describe("reveal counter", () => {
  it("counts together, then the winner alone, and never goes back", () => {
    const timing = revealTiming([42000, 18000]);
    assert.equal(timing.t1, 3800);
    let last = 0;
    for (let el = 0; el <= timing.t1 + timing.t2 + 100; el += 10) {
      const v = revealCounter(timing, el);
      assert.ok(v >= last, `went back at ${el}`);
      last = v;
    }
    assert.equal(revealCounter(timing, timing.t1), 18000);
    assert.equal(last, 42000);
  });

  it("ends together on a tie", () => {
    const timing = revealTiming([500, 500]);
    assert.equal(timing.t2, 0);
    assert.equal(revealCounter(timing, timing.t1), 500);
  });
});
