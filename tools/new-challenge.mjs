// ---------------------------------------------------------------------------
// Turns a challenge file into data for the Realtime Database.
//
//   npm run challenge -- challenges/side-income-2027.json
//
// Start from one of the examples: challenges/side-income.example.json (€, with
// sources) or challenges/run-club.example.json (km, no source). Files in
// challenges/ hold real email addresses and are ignored by git, except the
// examples.
//
// Prints the week table and writes two files to out/ (also ignored by git):
//
//   <id>.import.json   The whole tree, for "Import JSON" at the root of an
//                      empty database in the Firebase console. Careful: an
//                      import replaces everything at the node you import into.
//
//   <id>.update.json   The same data as a multi-path update that only adds
//                      or replaces this challenge and its memberships:
//                      npx firebase database:update / out/<id>.update.json --project <project-id>
// ---------------------------------------------------------------------------

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildWeeks, formatLocal } from "./weeks.mjs";

const ID = /^[a-z0-9][a-z0-9-]{0,49}$/;
const MEMBER_ID = /^[a-z0-9][a-z0-9_-]{0,29}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function text(value, field, { min = 1, max }) {
  if (typeof value !== "string" || value.trim().length < min || value.length > max) {
    fail(`"${field}" has to be a text of ${min} to ${max} characters.`);
  }
  return value.trim();
}

// The key a membership is stored under. The rules build the same key from
// the email in the sign-in token: lower case, every "." replaced by ",".
function emailKey(email) {
  return email.toLowerCase().replaceAll(".", ",");
}

function readSpec(path) {
  if (!path) fail("Usage: npm run challenge -- challenges/<file>.json");
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    fail(`Could not read ${path}: ${error.message}`);
  }
}

function buildChallenge(spec) {
  if (!ID.test(spec.id ?? "")) {
    fail('"id" has to be lower case letters, digits and dashes, like "side-income-2027".');
  }

  const maxAmount = spec.maxAmount;
  if (!Number.isInteger(maxAmount) || maxAmount < 1) {
    fail('"maxAmount" has to be a whole number of at least 1: the largest amount of one entry.');
  }

  const decimals = spec.decimals;
  if (![0, 1, 2].includes(decimals)) {
    fail('"decimals" has to be 0, 1 or 2: how many decimal places an amount can have, like 2 for € or 1 for km.');
  }

  // A source tells entries apart, like "Tutoring" and "eBay" for income. A
  // challenge like "km run" has none: "source": null.
  if (spec.source === undefined) {
    fail('"source" is missing. Use null if entries have no source, or { "label": "Source", "hint": "e.g. tutoring" }.');
  }
  let source = null;
  if (spec.source !== null) {
    if (typeof spec.source !== "object" || Array.isArray(spec.source)) {
      fail('"source" has to be null or { "label": "...", "hint": "..." }.');
    }
    source = { label: text(spec.source.label, "source.label", { max: 20 }) };
    if (spec.source.hint !== undefined) source.hint = text(spec.source.hint, "source.hint", { max: 40 });
  }

  if (!Array.isArray(spec.rules) || spec.rules.some((rule) => typeof rule !== "string" || !rule.trim())) {
    fail('"rules" has to be a list of texts. It can be empty.');
  }

  if (!Array.isArray(spec.members) || spec.members.length === 0) fail('"members" needs at least one member.');
  const members = {};
  const memberships = {};
  for (const member of spec.members) {
    if (!MEMBER_ID.test(member.id ?? "")) {
      fail(`Member id "${member.id}" has to be lower case letters, digits, "-" and "_".`);
    }
    if (members[member.id]) fail(`Member id "${member.id}" appears twice.`);
    const email = String(member.email ?? "").trim().toLowerCase();
    if (!EMAIL.test(email) || /[#$[\]/]/.test(email)) fail(`"${member.email}" is not an email address that works here.`);
    const key = emailKey(email);
    if (memberships[key]) fail(`${email} appears twice.`);
    members[member.id] = { name: text(member.name, `name of ${member.id}`, { max: 30 }) };
    memberships[key] = member.id;
  }

  const reveal = spec.reveal ?? {};
  let weeks;
  try {
    weeks = buildWeeks({
      start: spec.start,
      end: spec.end,
      timeZone: spec.timeZone,
      revealDay: reveal.day,
      revealTime: reveal.time,
      minWeekHours: spec.minWeekHours ?? 24,
    });
  } catch (error) {
    fail(error.message);
  }

  const challenge = {
    name: text(spec.name, "name", { max: 60 }),
    description: text(spec.description ?? "", "description", { min: 0, max: 300 }),
    unit: text(spec.unit, "unit", { max: 10 }),
    decimals,
    ...(source && { source }),
    timeZone: spec.timeZone,
    start: weeks[0].start,
    end: weeks.at(-1).revealAt,
    reveal: { day: String(reveal.day).toLowerCase(), time: reveal.time },
    maxAmount,
    rules: spec.rules.map((rule) => rule.trim()),
    members,
    weeks: Object.fromEntries(weeks.map(({ key, start, revealAt }) => [key, { start, revealAt }])),
  };

  return { challenge, memberships, weeks };
}

function printWeeks(spec, challenge, weeks) {
  const hours = (ms) => {
    const total = Math.round(ms / (60 * 60 * 1000));
    const days = Math.floor(total / 24);
    const rest = total % 24;
    return rest ? `${days} d ${rest} h` : `${days} d`;
  };
  const day = challenge.reveal.day;
  const places = ["no decimals", "1 decimal", "2 decimals"][challenge.decimals];
  const source = challenge.source ? `source labelled "${challenge.source.label}"` : "no source";
  console.log(`\n${spec.name} (${spec.id}), ${spec.timeZone}`);
  console.log(`Entries in ${challenge.unit} with ${places}, up to ${challenge.maxAmount} each, ${source}`);
  console.log(`${weeks.length} weeks, reveal every ${day[0].toUpperCase()}${day.slice(1)} at ${spec.reveal.time}\n`);
  for (const week of weeks) {
    const from = formatLocal(week.start, spec.timeZone);
    const to = formatLocal(week.revealAt, spec.timeZone);
    console.log(`  ${week.key}  ${from}  ->  ${to}   ${hours(week.revealAt - week.start)}`);
  }
}

const path = process.argv[2];
const spec = readSpec(path);
const { challenge, memberships, weeks } = buildChallenge(spec);

const tree = {
  challenges: { [spec.id]: challenge },
  memberships: Object.fromEntries(Object.entries(memberships).map(([key, memberId]) => [key, { [spec.id]: memberId }])),
};
const update = {
  [`challenges/${spec.id}`]: challenge,
  ...Object.fromEntries(
    Object.entries(memberships).map(([key, memberId]) => [`memberships/${key}/${spec.id}`, memberId]),
  ),
};

mkdirSync("out", { recursive: true });
writeFileSync(`out/${spec.id}.import.json`, `${JSON.stringify(tree, null, 2)}\n`);
writeFileSync(`out/${spec.id}.update.json`, `${JSON.stringify(update, null, 2)}\n`);

printWeeks(spec, challenge, weeks);
console.log(`
Wrote out/${spec.id}.import.json and out/${spec.id}.update.json.

Empty database: in the Firebase console, open Realtime Database > Data,
choose "Import JSON" in the menu at the root and pick the .import.json file.

Database with data already in it: an import would replace it. Use instead
  npx firebase database:update / out/${spec.id}.update.json --project <project-id>
`);
