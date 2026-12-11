// Tests for database.rules.json against the Realtime Database emulator.
//
// Run with `npm run test:rules`, which starts the emulator around this file.
//
// The emulator's `now` is the real clock and cannot be set. So the test
// challenge is built around the moment each test starts: one week already
// revealed, one open, one still to come.

import { after, before, beforeEach, describe, it } from "node:test";
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { setLogLevel } from "firebase/app";

// Every refused write would otherwise print a warning.
setLogLevel("error");

const DAY = 24 * 60 * 60 * 1000;
const SERVER_TIME = { ".sv": "timestamp" };

// A time from the device instead of the server. A minute off, because the
// emulator runs on the same clock and could match Date.now() to the
// millisecond.
function deviceTime() {
  return Date.now() - 60 * 1000;
}

// alice and bob are members of c1. bob's email has several dots, which the
// rules have to turn into commas. carol is only in c2, dave in nothing.
// alice is also in c3, a challenge in km with one decimal and no source.
const USERS = {
  alice: { uid: "uid-alice", email: "alice@example.com" },
  bob: { uid: "uid-bob", email: "bob.the.builder@example.com" },
  carol: { uid: "uid-carol", email: "carol@example.com" },
  dave: { uid: "uid-dave", email: "dave@example.com" },
};

let testEnv;
let seededAt;

function as(name, { verified = true, email = USERS[name].email } = {}) {
  return testEnv
    .authenticatedContext(USERS[name].uid, { email, email_verified: verified })
    .database();
}

function anonymous() {
  return testEnv.unauthenticatedContext().database();
}

function entry(overrides = {}) {
  return { amount: 1250, source: "Tutoring", createdAt: SERVER_TIME, ...overrides };
}

async function withoutRules(write) {
  await testEnv.withSecurityRulesDisabled((context) => write(context.database()));
}

function challenge(members, weeks, { unit = "€", decimals = 2, source = { label: "Source" } } = {}) {
  return {
    name: "Test challenge",
    unit,
    decimals,
    ...(source && { source }),
    timeZone: "Europe/Berlin",
    maxAmount: 1000,
    members,
    weeks,
  };
}

async function seed() {
  const now = Date.now();
  seededAt = now;
  const weeks = {
    w01: { start: now - 14 * DAY, revealAt: now - 7 * DAY }, // revealed
    w02: { start: now - 7 * DAY, revealAt: now + 7 * DAY }, // open
    w03: { start: now + 7 * DAY, revealAt: now + 14 * DAY }, // not started
  };
  await withoutRules((db) =>
    db.ref().set({
      memberships: {
        "alice@example,com": { c1: "alice", c3: "alice" },
        "bob,the,builder@example,com": { c1: "bob" },
        "carol@example,com": { c2: "carol" },
      },
      challenges: {
        c1: challenge({ alice: { name: "Alice" }, bob: { name: "Bob" } }, weeks),
        c2: challenge({ carol: { name: "Carol" } }, weeks, { unit: "books", decimals: 0, source: { label: "Book" } }),
        c3: challenge({ alice: { name: "Alice" } }, weeks, { unit: "km", decimals: 1, source: null }),
      },
      checkins: {
        c1: {
          w01: { alice: now - 10 * DAY, bob: now - 10 * DAY },
          w02: { bob: now - DAY },
        },
        c3: {
          w01: { alice: now - 10 * DAY },
        },
      },
      entries: {
        c1: {
          w01: {
            alice: { a1: { amount: 5000, source: "Tutoring", createdAt: now - 10 * DAY } },
            bob: { b1: { amount: 2500, source: "Gardening", createdAt: now - 10 * DAY } },
          },
          w02: {
            bob: { b2: { amount: 1000, source: "Gardening", createdAt: now - DAY } },
          },
        },
        c3: {
          w01: {
            alice: { r1: { amount: 520, createdAt: now - 10 * DAY } },
          },
        },
      },
    }),
  );
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-pushboard",
    database: {
      rules: readFileSync(new URL("../database.rules.json", import.meta.url), "utf8"),
    },
  });
});

after(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearDatabase();
  await seed();
});

describe("access", () => {
  it("refuses everything to signed-out visitors", async () => {
    const db = anonymous();
    await assertFails(db.ref("challenges/c1").get());
    await assertFails(db.ref("checkins/c1").get());
    await assertFails(db.ref("entries/c1/w01").get());
    await assertFails(db.ref("memberships/alice@example,com").get());
  });

  it("lets members read their challenge and the checkmarks", async () => {
    await assertSucceeds(as("alice").ref("challenges/c1").get());
    await assertSucceeds(as("alice").ref("checkins/c1").get());
    await assertSucceeds(as("bob").ref("challenges/c1").get());
  });

  it("turns every dot of the email into a comma", async () => {
    await assertSucceeds(as("bob").ref("memberships/bob,the,builder@example,com").get());
    await assertSucceeds(as("bob").ref("checkins/c1").get());
  });

  it("ignores the case of the email", async () => {
    await assertSucceeds(as("alice", { email: "Alice@Example.com" }).ref("challenges/c1").get());
  });

  it("refuses members whose email is not verified", async () => {
    const db = as("alice", { verified: false });
    await assertFails(db.ref("challenges/c1").get());
    await assertFails(db.ref("checkins/c1").get());
    await assertFails(db.ref("memberships/alice@example,com").get());
  });

  it("refuses signed-in people who are not members", async () => {
    await assertFails(as("dave").ref("challenges/c1").get());
    await assertFails(as("dave").ref("checkins/c1").get());
    await assertFails(as("dave").ref("entries/c1/w01").get());
  });

  it("keeps each challenge to its own members", async () => {
    await assertFails(as("carol").ref("challenges/c1").get());
    await assertFails(as("alice").ref("challenges/c2").get());
  });

  it("refuses reading all challenges at once", async () => {
    await assertFails(as("alice").ref("challenges").get());
    await assertFails(as("alice").ref("entries").get());
  });

  it("shows each person only their own membership", async () => {
    await assertSucceeds(as("alice").ref("memberships/alice@example,com").get());
    await assertSucceeds(as("dave").ref("memberships/dave@example,com").get());
    await assertFails(as("alice").ref("memberships/bob,the,builder@example,com").get());
    await assertFails(as("alice").ref("memberships").get());
  });

  it("lets nobody in the app write challenges or memberships", async () => {
    await assertFails(as("alice").ref(`challenges/c1/weeks/w01/revealAt`).set(seededAt + DAY));
    await assertFails(as("alice").ref("challenges/c1/members/dave").set({ name: "Dave" }));
    await assertFails(as("dave").ref("memberships/dave@example,com/c1").set("dave"));
    await assertFails(as("alice").ref("memberships/alice@example,com/c2").set("alice"));
  });
});

describe("reading amounts", () => {
  it("shows every amount of a revealed week to all members", async () => {
    await assertSucceeds(as("alice").ref("entries/c1/w01").get());
    await assertSucceeds(as("alice").ref("entries/c1/w01/bob").get());
    await assertSucceeds(as("bob").ref("entries/c1/w01/alice").get());
  });

  it("shows only your own amounts in the open week", async () => {
    await assertSucceeds(as("bob").ref("entries/c1/w02/bob").get());
    await assertSucceeds(as("alice").ref("entries/c1/w02/alice").get());
    await assertFails(as("alice").ref("entries/c1/w02/bob").get());
    await assertFails(as("alice").ref("entries/c1/w02/bob/b2").get());
    await assertFails(as("alice").ref("entries/c1/w02").get());
  });

  it("does not open weeks that have not started", async () => {
    await assertFails(as("alice").ref("entries/c1/w03").get());
    await assertFails(as("alice").ref("entries/c1/w03/bob").get());
  });

  it("does not open weeks that do not exist", async () => {
    await assertFails(as("alice").ref("entries/c1/w99").get());
  });

  it("shows the checkmarks of the open week right away", async () => {
    const snapshot = await assertSucceeds(as("alice").ref("checkins/c1/w02").get());
    if (typeof snapshot.child("bob").val() !== "number") throw new Error("bob's checkmark missing");
  });
});

describe("check-ins", () => {
  it("lets members check in for the open week with the server time", async () => {
    await assertSucceeds(as("alice").ref("checkins/c1/w02/alice").set(SERVER_TIME));
  });

  it("refuses a time from the device", async () => {
    await assertFails(as("alice").ref("checkins/c1/w02/alice").set(deviceTime()));
    await assertFails(as("alice").ref("checkins/c1/w02/alice").set(true));
  });

  it("refuses checking in for someone else", async () => {
    await assertFails(as("alice").ref("checkins/c1/w02/bob").remove());
    await assertFails(as("bob").ref("checkins/c1/w02/alice").set(SERVER_TIME));
    await assertFails(as("dave").ref("checkins/c1/w02/dave").set(SERVER_TIME));
  });

  it("refuses revealed, future and unknown weeks", async () => {
    await assertFails(as("bob").ref("checkins/c1/w01/bob").remove());
    await assertFails(as("alice").ref("checkins/c1/w03/alice").set(SERVER_TIME));
    await assertFails(as("alice").ref("checkins/c1/w99/alice").set(SERVER_TIME));
  });

  it("refuses overwriting an existing check-in", async () => {
    await assertFails(as("bob").ref("checkins/c1/w02/bob").set(SERVER_TIME));
  });

  it("can be taken back while you have no entries in the week", async () => {
    const db = as("alice");
    await assertSucceeds(db.ref("checkins/c1/w02/alice").set(SERVER_TIME));
    await assertSucceeds(db.ref("checkins/c1/w02/alice").remove());
  });

  it("cannot be taken back while you have entries in the week", async () => {
    await assertFails(as("bob").ref("checkins/c1/w02/bob").remove());
  });

  it("can be taken back together with the last entry", async () => {
    await assertSucceeds(
      as("bob").ref().update({
        "entries/c1/w02/bob/b2": null,
        "checkins/c1/w02/bob": null,
      }),
    );
  });
});

describe("entries in the open week", () => {
  it("can be created together with the check-in", async () => {
    await assertSucceeds(
      as("alice").ref().update({
        "checkins/c1/w02/alice": SERVER_TIME,
        "entries/c1/w02/alice/a2": entry(),
      }),
    );
  });

  it("can be created alone once you are checked in", async () => {
    await assertSucceeds(as("bob").ref("entries/c1/w02/bob/b3").set(entry()));
  });

  it("cannot be created without a check-in", async () => {
    await assertFails(as("alice").ref("entries/c1/w02/alice/a2").set(entry()));
  });

  it("cannot be created for someone else", async () => {
    await assertFails(as("alice").ref("entries/c1/w02/bob/x").set(entry()));
    await assertFails(
      as("dave").ref().update({
        "checkins/c1/w02/dave": SERVER_TIME,
        "entries/c1/w02/dave/x": entry(),
      }),
    );
  });

  it("cannot go into a future, past or unknown week", async () => {
    const db = as("alice");
    for (const week of ["w03", "w01", "w99"]) {
      await assertFails(
        db.ref().update({
          [`checkins/c1/${week}/alice`]: SERVER_TIME,
          [`entries/c1/${week}/alice/a2`]: entry(),
        }),
      );
    }
    await assertFails(db.ref("entries/c1/w01/alice/a2").set(entry()));
  });

  it("need the server time as creation time", async () => {
    const db = as("bob");
    await assertFails(db.ref("entries/c1/w02/bob/b3").set(entry({ createdAt: deviceTime() })));
    await assertFails(db.ref("entries/c1/w02/bob/b3").set(entry({ createdAt: null })));
  });

  it("accept amounts from 0.01 up to the challenge maximum", async () => {
    const db = as("bob");
    await assertSucceeds(db.ref("entries/c1/w02/bob/min").set(entry({ amount: 1 })));
    await assertSucceeds(db.ref("entries/c1/w02/bob/max").set(entry({ amount: 100000 })));
  });

  it("refuse zero, negative, fractional, too large and non-number amounts", async () => {
    const db = as("bob");
    for (const amount of [0, -100, 12.5, 100001, "1250", null]) {
      await assertFails(db.ref("entries/c1/w02/bob/b3").set(entry({ amount })));
    }
  });

  it("accept sources of 1 to 40 characters", async () => {
    const db = as("bob");
    await assertSucceeds(db.ref("entries/c1/w02/bob/s1").set(entry({ source: "X" })));
    await assertSucceeds(db.ref("entries/c1/w02/bob/s2").set(entry({ source: "x".repeat(40) })));
  });

  it("refuse empty, too long, padded and non-text sources", async () => {
    const db = as("bob");
    for (const source of ["", "x".repeat(41), " Tutoring", "Tutoring ", 42, null]) {
      await assertFails(db.ref("entries/c1/w02/bob/b3").set(entry({ source })));
    }
  });

  it("refuse unknown fields", async () => {
    await assertFails(as("bob").ref("entries/c1/w02/bob/b3").set(entry({ note: "hi" })));
    await assertFails(as("bob").ref("entries/c1/w02/bob/b2/note").set("hi"));
  });

  it("can be changed without a trace", async () => {
    const db = as("bob");
    await assertSucceeds(db.ref("entries/c1/w02/bob/b2").update({ amount: 1500, source: "Garden" }));
  });

  it("refuse edited and removed markers before the reveal", async () => {
    const db = as("bob");
    await assertFails(db.ref("entries/c1/w02/bob/b2").update({ amount: 1500, editedAt: SERVER_TIME }));
    await assertFails(db.ref("entries/c1/w02/bob/b2").update({ removedAt: SERVER_TIME }));
    await assertFails(db.ref("entries/c1/w02/bob/b2/editedAt").set(SERVER_TIME));
    await assertFails(db.ref("entries/c1/w02/bob/b3").set(entry({ editedAt: SERVER_TIME })));
  });

  it("keep their creation time", async () => {
    await assertFails(as("bob").ref("entries/c1/w02/bob/b2/createdAt").set(SERVER_TIME));
  });

  it("can be deleted", async () => {
    await assertSucceeds(as("bob").ref("entries/c1/w02/bob/b2").remove());
  });

  it("cannot be changed or deleted by someone else", async () => {
    await assertFails(as("alice").ref("entries/c1/w02/bob/b2").update({ amount: 1 }));
    await assertFails(as("alice").ref("entries/c1/w02/bob/b2").remove());
  });
});

describe("entries after the reveal", () => {
  it("cannot be added", async () => {
    await assertFails(as("alice").ref("entries/c1/w01/alice/a2").set(entry()));
  });

  it("cannot be deleted", async () => {
    await assertFails(as("alice").ref("entries/c1/w01/alice/a1").remove());
  });

  it("can be changed only with the edited marker", async () => {
    const db = as("alice");
    await assertFails(db.ref("entries/c1/w01/alice/a1").update({ amount: 6000 }));
    await assertFails(db.ref("entries/c1/w01/alice/a1").update({ source: "Tutor" }));
    await assertFails(
      db.ref("entries/c1/w01/alice/a1").update({ amount: 6000, editedAt: deviceTime() }),
    );
    await assertSucceeds(
      db.ref("entries/c1/w01/alice/a1").update({ amount: 6000, editedAt: SERVER_TIME }),
    );
  });

  it("keep the edited marker once set", async () => {
    const db = as("alice");
    await db.ref("entries/c1/w01/alice/a1").update({ amount: 6000, editedAt: SERVER_TIME });
    await assertFails(db.ref("entries/c1/w01/alice/a1/editedAt").remove());
    await assertFails(db.ref("entries/c1/w01/alice/a1").update({ amount: 5000, editedAt: null }));
    await assertSucceeds(
      db.ref("entries/c1/w01/alice/a1").update({ amount: 7000, editedAt: SERVER_TIME }),
    );
  });

  it("can be removed, which keeps amount and source", async () => {
    const db = as("alice");
    await assertFails(db.ref("entries/c1/w01/alice/a1").update({ removedAt: deviceTime() }));
    await assertFails(
      db.ref("entries/c1/w01/alice/a1").update({ removedAt: SERVER_TIME, amount: 1 }),
    );
    await assertFails(
      db.ref("entries/c1/w01/alice/a1").update({ removedAt: SERVER_TIME, editedAt: SERVER_TIME }),
    );
    await assertSucceeds(db.ref("entries/c1/w01/alice/a1").update({ removedAt: SERVER_TIME }));
  });

  it("are frozen once removed", async () => {
    const db = as("alice");
    await db.ref("entries/c1/w01/alice/a1").update({ removedAt: SERVER_TIME });
    await assertFails(db.ref("entries/c1/w01/alice/a1/removedAt").remove());
    await assertFails(
      db.ref("entries/c1/w01/alice/a1").update({ amount: 1, editedAt: SERVER_TIME }),
    );
    await assertFails(db.ref("entries/c1/w01/alice/a1").remove());
  });

  it("cannot be changed by someone else", async () => {
    await assertFails(
      as("bob").ref("entries/c1/w01/alice/a1").update({ amount: 1, editedAt: SERVER_TIME }),
    );
    await assertFails(as("bob").ref("entries/c1/w01/alice/a1").update({ removedAt: SERVER_TIME }));
  });
});

describe("challenge settings", () => {
  // c1 has two decimals and a source, c2 (books) whole numbers and a source,
  // c3 (km) one decimal and no source.
  function create(name, cid, entryId, value) {
    return as(name).ref().update({
      [`checkins/${cid}/w02/${name}`]: SERVER_TIME,
      [`entries/${cid}/w02/${name}/${entryId}`]: { createdAt: SERVER_TIME, ...value },
    });
  }

  it("allow one decimal where the challenge has one", async () => {
    await assertFails(create("alice", "c3", "r2", { amount: 845 }));
    await assertSucceeds(create("alice", "c3", "r2", { amount: 840 }));
  });

  it("allow whole numbers only where the challenge has no decimals", async () => {
    await assertFails(create("carol", "c2", "k1", { amount: 150, source: "Dune" }));
    await assertSucceeds(create("carol", "c2", "k1", { amount: 200, source: "Dune" }));
  });

  it("refuse a source where the challenge has none", async () => {
    await assertFails(create("alice", "c3", "r2", { amount: 840, source: "Park" }));
  });

  it("need a source where the challenge has one", async () => {
    await assertFails(as("bob").ref("entries/c1/w02/bob/b3").set({ amount: 1250, createdAt: SERVER_TIME }));
  });

  it("let entries without a source be edited and removed after the reveal", async () => {
    const db = as("alice");
    await assertFails(db.ref("entries/c3/w01/alice/r1").update({ amount: 530 }));
    await assertFails(db.ref("entries/c3/w01/alice/r1").update({ source: "Park", editedAt: SERVER_TIME }));
    await assertSucceeds(db.ref("entries/c3/w01/alice/r1").update({ amount: 530, editedAt: SERVER_TIME }));
    await assertSucceeds(db.ref("entries/c3/w01/alice/r1").update({ removedAt: SERVER_TIME }));
  });
});

describe("writes above a single entry or check-in", () => {
  it("cannot wipe a whole member, week or challenge", async () => {
    const db = as("alice");
    await assertFails(db.ref("entries/c1/w01/alice").remove());
    await assertFails(db.ref("entries/c1/w02/bob").remove());
    await assertFails(db.ref("entries/c1/w01").remove());
    await assertFails(db.ref("entries/c1").remove());
    await assertFails(db.ref("checkins/c1/w01").remove());
    await assertFails(db.ref("checkins/c1").remove());
  });

  it("cannot replace your entries of a week in one go", async () => {
    await assertFails(
      as("bob").ref("entries/c1/w02/bob").set({ b9: { amount: 1, source: "X", createdAt: SERVER_TIME } }),
    );
  });
});

describe("the reveal moment", () => {
  it("opens the amounts and closes the week at revealAt", async () => {
    // Let the open week end in a moment.
    const revealAt = Date.now() + 3000;
    await withoutRules((db) =>
      db.ref("challenges/c1/weeks").update({
        "w02/revealAt": revealAt,
        "w03/start": revealAt,
      }),
    );

    const alice = as("alice");
    const bob = as("bob");
    await assertSucceeds(
      alice.ref().update({
        "checkins/c1/w02/alice": SERVER_TIME,
        "entries/c1/w02/alice/a2": entry(),
      }),
    );
    await assertFails(bob.ref("entries/c1/w02/alice").get());
    await assertFails(bob.ref("entries/c1/w02").get());

    await new Promise((resolve) => setTimeout(resolve, revealAt - Date.now() + 500));

    await assertSucceeds(bob.ref("entries/c1/w02/alice").get());
    await assertSucceeds(bob.ref("entries/c1/w02").get());
    await assertFails(alice.ref("entries/c1/w02/alice/a3").set(entry()));
    await assertFails(alice.ref("entries/c1/w02/alice/a2").update({ amount: 1 }));
    await assertFails(alice.ref("checkins/c1/w02/alice").remove());
    // The next week is open now.
    await assertSucceeds(
      alice.ref().update({
        "checkins/c1/w03/alice": SERVER_TIME,
        "entries/c1/w03/alice/a4": entry(),
      }),
    );
  });
});
