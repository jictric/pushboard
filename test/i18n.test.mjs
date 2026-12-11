// Tests for public/js/i18n.js and the dates in public/js/format.js. Run with
// `npm run test:app`.

import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { STRINGS, language, setLanguage, t } from "../public/js/i18n.js";
import { dayLabel, parseAmount, weekdayLabel } from "../public/js/format.js";

// Every placeholder any text uses, filled in.
const VARS = {
  amount: "12 €",
  count: 2,
  day: "Sunday 4 April",
  email: "sam@example.com",
  from: "4 January",
  gap: "20 €",
  hms: "04:17:09",
  label: "Source",
  me: false,
  n: 3,
  name: "Sam",
  names: "Sam and Mia",
  parts: "Sam 12 €",
  starting: false,
  time: "18:00",
  to: "26 December 2027",
  tomorrow: false,
  weekday: "Sunday",
  weeks: 51,
  winner: "Sam",
};

afterEach(() => setLanguage("en"));

describe("i18n", () => {
  it("has every English text in German too, as the same kind", () => {
    const en = Object.keys(STRINGS.en).sort();
    const de = Object.keys(STRINGS.de).sort();
    assert.deepEqual(de, en);
    for (const key of en) {
      assert.equal(typeof STRINGS.de[key], typeof STRINGS.en[key], key);
    }
  });

  it("fills in every placeholder", () => {
    for (const lang of ["en", "de"]) {
      setLanguage(lang);
      for (const key of Object.keys(STRINGS.en)) {
        const text = t(key, VARS);
        assert.equal(typeof text, "string", `${lang} ${key}`);
        assert.ok(text.length > 0, `${lang} ${key}`);
        assert.doesNotMatch(text, /undefined|\[object/, `${lang} ${key}`);
      }
    }
  });

  it("starts in English and switches", () => {
    assert.equal(language(), "en");
    assert.equal(t("week"), "Week");
    setLanguage("de");
    assert.equal(t("week"), "Woche");
    assert.equal(t("leadsBy", { name: "Du", me: true, gap: "20 €" }), "Du führst mit 20 €");
    setLanguage("fr");
    assert.equal(language(), "de");
  });

  it("refuses a key it does not know", () => {
    assert.throws(() => t("noSuchText"));
  });

  it("writes dates and amount errors in the language", () => {
    const sunday = Date.UTC(2027, 3, 4, 16); // Sunday 4 April 2027, 18:00 in Berlin
    assert.equal(dayLabel(sunday, "Europe/Berlin"), "Sunday 4 April");
    assert.equal(weekdayLabel(sunday, "Europe/Berlin"), "Sunday");
    setLanguage("de");
    assert.equal(dayLabel(sunday, "Europe/Berlin"), "Sonntag, 4. April");
    assert.equal(weekdayLabel(sunday, "Europe/Berlin"), "Sonntag");
    assert.match(parseAmount("", { decimals: 2, maxAmount: 100, unit: "€" }).error, /Betrag/);
  });
});
