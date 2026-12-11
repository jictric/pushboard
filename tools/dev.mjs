// ---------------------------------------------------------------------------
// Local development: the app against the Firebase emulators
//
//   npm run dev          then open http://localhost:5173
//   npm run dev:reveal   the same, but the open week is revealed two minutes
//                        after the start, to watch a reveal happen live
//
// Runs inside `firebase emulators:exec` (see package.json), so the emulators
// stop when this does, and the database rules are the real ones. Every start
// fills the emulator with made-up people and two challenges that are twelve
// weeks in: a duel in euros with sources, and a run club of four in km.
//
// Sign in with one of the made-up accounts on the sign-in screen, or open
// http://localhost:5173/?as=bob@example.com to be someone right away. Two
// browser windows with different ?as= show both sides at once.
//
// Nothing here touches a real Firebase project.
// ---------------------------------------------------------------------------

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { buildWeeks, formatLocal } from "./weeks.mjs";

const PORT = 5173;
const PROJECT = "demo-pushboard";
const NAMESPACE = `${PROJECT}-default-rtdb`;
const DATABASE = `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? "127.0.0.1:9000"}`;
const TIME_ZONE = "Europe/Berlin";
const PUBLIC = resolve("public");
const DAY = 24 * 60 * 60 * 1000;

const PEOPLE = {
  alice: { name: "Alice", email: "alice@example.com" },
  bob: { name: "Bob", email: "bob@example.com" },
  carol: { name: "Carol", email: "carol@example.com" },
  dave: { name: "Dave", email: "dave@example.com" },
};
// Signed in, but in no challenge.
const OUTSIDER = "eve@example.com";

function option(name) {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
}

// The same numbers on every start, so screens look the same each time.
function random(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const emailKey = (email) => email.toLowerCase().replaceAll(".", ",");
const localDate = (ms) => formatLocal(ms, TIME_ZONE).split(" ")[1];

// Weekly reveals on Sunday at 18:00, or, with --reveal-in, on today's
// weekday a few minutes from now.
function schedule(now) {
  const minutes = Number(option("--reveal-in"));
  if (!minutes) return { day: "sunday", time: "18:00" };
  const [weekday, , time] = formatLocal(now + minutes * 60 * 1000, TIME_ZONE).split(" ");
  const day = { Sun: "sunday", Mon: "monday", Tue: "tuesday", Wed: "wednesday", Thu: "thursday", Fri: "friday", Sat: "saturday" }[weekday];
  return { day, time };
}

function challenge(spec, now) {
  const reveal = schedule(now);
  const weeks = buildWeeks({
    start: `${localDate(now - 12 * 7 * DAY - 3 * DAY)} 00:00`,
    end: `${localDate(now + 30 * 7 * DAY)} ${reveal.time}`,
    timeZone: TIME_ZONE,
    revealDay: reveal.day,
    revealTime: reveal.time,
  });
  return {
    weeks,
    data: {
      name: spec.name,
      description: spec.description,
      unit: spec.unit,
      decimals: spec.decimals,
      ...(spec.source && { source: spec.source }),
      timeZone: TIME_ZONE,
      start: weeks[0].start,
      end: weeks.at(-1).revealAt,
      reveal,
      maxAmount: spec.maxAmount,
      rules: spec.rules,
      members: Object.fromEntries(spec.members.map((id) => [id, { name: PEOPLE[id].name }])),
      weeks: Object.fromEntries(weeks.map(({ key, start, revealAt }) => [key, { start, revealAt }])),
    },
  };
}

// Entries for every week up to now. pick(member, week, rnd) gives
// [[amount, source], ...] or [] for "nothing this week".
function fill(cid, spec, weeks, now, pick, seed) {
  const rnd = random(seed);
  const entries = {};
  const checkins = {};
  let n = 0;
  for (const week of weeks) {
    if (week.start > now) break;
    const open = week.revealAt > now;
    const until = Math.min(week.revealAt, now);
    for (const member of spec.members) {
      const list = pick(member, week, rnd, open);
      if (list === null) continue; // not logged (yet)
      const times = list.map(() => week.start + rnd() * (until - week.start)).sort((a, b) => a - b);
      checkins[week.key] ??= {};
      checkins[week.key][member] = Math.floor(times[0] ?? week.start + rnd() * (until - week.start));
      list.forEach(([amount, source, mark], i) => {
        n += 1;
        const entry = { amount, createdAt: Math.floor(times[i]), ...(source && { source }) };
        if (mark === "edited") entry.editedAt = week.revealAt + 3600 * 1000;
        if (mark === "removed") entry.removedAt = week.revealAt + 7200 * 1000;
        entries[week.key] ??= {};
        entries[week.key][member] ??= {};
        entries[week.key][member][`dev${String(n).padStart(4, "0")}`] = entry;
      });
    }
  }
  return { entries: { [cid]: entries }, checkins: { [cid]: checkins } };
}

function seed(now) {
  const duel = {
    id: "side-income",
    name: "Side income",
    description: "Who earns more on the side?",
    unit: "€",
    decimals: 2,
    source: { label: "Source", hint: "e.g. tutoring, eBay" },
    maxAmount: 100000,
    rules: [
      "Money from your regular job doesn't count.",
      "Every euro has to come from something you built or do independently.",
      "Revenue counts. If you put real money into a project, enter only what is left after those costs.",
    ],
    members: ["alice", "bob"],
  };
  const club = {
    id: "run-club",
    name: "Run club",
    description: "Kilometres run, any pace.",
    unit: "km",
    decimals: 1,
    maxAmount: 300,
    rules: ["Runs only, no cycling.", "Treadmill counts."],
    members: ["alice", "bob", "carol", "dave"],
  };

  const a = challenge(duel, now);
  const b = challenge(club, now);
  const revealed = (weeks) => weeks.filter((w) => w.revealAt <= now).length;

  // The duel: Bob leads until the last reveal, then Alice takes it over, so
  // the reveal that plays on the first visit shows a change of leader.
  const SOURCES = { alice: ["Tutoring", "Gardening", "eBay"], bob: ["Web design", "Bike repair", "Flea market"] };
  const lastDuel = revealed(a.weeks) - 1;
  const sums = { alice: 0, bob: 0 };
  const duelWeek = (member, i, rnd, open) => {
    if (open) return member === "alice" ? [[25000, "Tutoring"], [9000, "Gardening"]] : null;
    if (i === lastDuel - 1) {
      // Bob goes into the last reveal at least 150 € ahead.
      if (member === "alice") return [[19000, "Tutoring"], [6000, "eBay", "edited"]];
      return [[Math.max(20000, sums.alice + 25000 - sums.bob + 15000), "Web design"], [4500, "Flea market", "removed"]];
    }
    if (i === lastDuel) {
      // And Alice wins the week by enough to lead by 120,50 €.
      if (member === "bob") return [[18000, "Web design"]];
      const amount = sums.bob - sums.alice + 18000 + 12050;
      const tutoring = Math.round((amount * 0.7) / 100) * 100;
      return [[tutoring, "Tutoring"], [amount - tutoring, "eBay"]];
    }
    if (rnd() < 0.08) return [];
    const count = 1 + Math.floor(rnd() * 2.4);
    return Array.from({ length: count }, () => {
      const amount = (member === "bob" ? 60 : 40) + Math.floor(rnd() * 180);
      return [amount * 100 + (rnd() < 0.3 ? 50 : 0), SOURCES[member][Math.floor(rnd() * rnd() * 3)]];
    });
  };
  const duelPick = (member, week, rnd, open) => {
    const list = duelWeek(member, a.weeks.indexOf(week), rnd, open);
    for (const [amount, , mark] of list ?? []) if (mark !== "removed") sums[member] += amount;
    return list;
  };
  const duelData = fill(duel.id, duel, a.weeks, now, duelPick, 7);

  // The run club: four people, about 30 km a week each.
  const clubPick = (member, week, rnd, open) => {
    if (open) return member === "bob" ? [[820], [1150]] : member === "carol" ? [] : null;
    const runs = 2 + Math.floor(rnd() * 3);
    const pace = { alice: 9, bob: 7, carol: 10, dave: 8 }[member];
    return Array.from({ length: runs }, () => [Math.round((pace + rnd() * 6) * 10) * 10]);
  };
  const clubData = fill(club.id, club, b.weeks, now, clubPick, 11);

  const memberships = {};
  for (const spec of [duel, club]) {
    for (const id of spec.members) {
      const key = emailKey(PEOPLE[id].email);
      memberships[key] ??= {};
      memberships[key][spec.id] = id;
    }
  }

  return {
    challenges: { [duel.id]: a.data, [club.id]: b.data },
    memberships,
    checkins: { ...duelData.checkins, ...clubData.checkins },
    entries: { ...duelData.entries, ...clubData.entries },
  };
}

async function fillDatabase() {
  const now = Date.now();
  const response = await fetch(`${DATABASE}/.json?ns=${NAMESPACE}`, {
    method: "PUT",
    // The emulator's admin access: it skips the rules, like the console.
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify(seed(now)),
  });
  if (!response.ok) throw new Error(`Filling the database emulator failed: ${response.status} ${await response.text()}`);
}

// The app's config.js, for the emulators. A real public/config.js, if there
// is one, is never served here.
const CONFIG = `export default ${JSON.stringify(
  {
    emulator: true,
    devAccounts: [...Object.values(PEOPLE).map((p) => p.email), OUTSIDER],
    firebase: {
      apiKey: "demo-key",
      authDomain: `${PROJECT}.firebaseapp.com`,
      databaseURL: `https://${NAMESPACE}.firebaseio.com`,
      projectId: PROJECT,
    },
  },
  null,
  2,
)};\n`;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

function serve() {
  const server = createServer(async (request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
      response.end(body);
    };
    let path;
    try {
      path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    } catch {
      return send(400, TYPES[".txt"], "Bad request");
    }
    if (path === "/config.js") return send(200, TYPES[".js"], CONFIG);
    if (path.endsWith("/")) path += "index.html";
    const file = resolve(PUBLIC, `.${path}`);
    if (!file.startsWith(PUBLIC + sep)) return send(404, TYPES[".txt"], "Not found");
    try {
      send(200, TYPES[extname(file)] ?? "application/octet-stream", await readFile(file));
    } catch {
      send(404, TYPES[".txt"], "Not found");
    }
  });
  return new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(PORT, "127.0.0.1", done);
  });
}

await fillDatabase();
await serve();
console.log(`
pushboard is running at http://localhost:${PORT}

  Sign in as one of the made-up people, or open
  http://localhost:${PORT}/?as=alice@example.com   (also bob, carol, dave; eve is in no challenge)

  Ctrl+C stops it and the emulators.
`);
