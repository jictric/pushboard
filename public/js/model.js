// ---------------------------------------------------------------------------
// What the screens show, worked out from the raw data
//
// Pure functions: no DOM, no Firebase, no clock of their own. The current
// time is always passed in (server time, see data.js). The tests import this
// file in Node.
//
// The data, as the database has it (see database.rules.json):
//   challenge   challenges/<id>: name, unit, decimals, members, weeks, ...
//   checkins    checkins/<id>: { w01: { <member>: time }, ... }
//   weekData    entries/<id>/<week> for every revealed week:
//               { w01: { <member>: { <entry id>: entry } }, ... }
// ---------------------------------------------------------------------------

import { t } from "./i18n.js";

// Colours follow the person, never the rank, and are the same on everyone's
// screen: the members in the order of their ids take the colours in turn.
// You are listed first, in your own colour.
export const COLORS = ["#E8742A", "#3C97EE", "#2FB59A", "#C46FD8", "#E2B93B", "#E8607A"];
export const NEUTRAL = "#8A8A8A";

export function memberList(challenge, me) {
  const ids = Object.keys(challenge.members ?? {}).sort();
  const members = ids.map((id, i) => ({
    id,
    name: challenge.members[id].name,
    label: id === me ? t("you") : challenge.members[id].name,
    color: COLORS[i] ?? NEUTRAL,
    isMe: id === me,
  }));
  return [...members.filter((m) => m.isMe), ...members.filter((m) => !m.isMe)];
}

// [{ key: "w01", n: 1, start, revealAt }, ...] in order.
export function weekList(challenge) {
  return Object.entries(challenge.weeks ?? {})
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, week], i) => ({ key, n: i + 1, start: week.start, revealAt: week.revealAt }));
}

// Where the challenge stands at the moment now.
//   phase     "before" the first week, "open" during a week, "over" after
//             the last reveal
//   open      the week that takes entries now, or null
//   revealed  the weeks whose amounts everyone can see
export function timeline(weeks, now) {
  const revealed = weeks.filter((week) => week.revealAt <= now);
  const open = weeks.find((week) => week.start <= now && now < week.revealAt) ?? null;
  let phase = "over";
  if (weeks.length && now < weeks[0].start) phase = "before";
  else if (open) phase = "open";
  return { phase, open, revealed, next: weeks.find((week) => week.revealAt > now) ?? null };
}

// Entries of one member in one week, oldest first, as [{ id, ...entry }].
export function entryList(entries) {
  return Object.entries(entries ?? {})
    .map(([id, entry]) => ({ id, ...entry }))
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

// A removed entry stays visible in the history but no longer counts.
export function sumEntries(entries) {
  return Object.values(entries ?? {}).reduce((sum, entry) => (entry.removedAt ? sum : sum + entry.amount), 0);
}

// Totals, the running total per week, the leader and the winner of every
// revealed week.
export function standings(members, revealed, weekData) {
  const weekly = {};
  const cumulative = {};
  const totals = {};
  for (const member of members) {
    let running = 0;
    weekly[member.id] = [];
    cumulative[member.id] = [];
    for (const week of revealed) {
      const sum = sumEntries(weekData[week.key]?.[member.id]);
      running += sum;
      weekly[member.id].push(sum);
      cumulative[member.id].push(running);
    }
    totals[member.id] = running;
  }

  // Ties keep the member order, so the list does not jump around.
  const ranked = members
    .map((member, order) => ({ member, total: totals[member.id], order }))
    .sort((a, b) => b.total - a.total || a.order - b.order);
  const first = ranked[0];
  const second = ranked[1];
  const leader = first && first.total > 0 && (!second || first.total > second.total) ? first.member : null;
  const gap = first && second ? first.total - second.total : 0;

  const teamWeekly = revealed.map((_, i) => members.reduce((sum, member) => sum + weekly[member.id][i], 0));
  const teamTotal = teamWeekly.reduce((sum, value) => sum + value, 0);

  // The most that week wins it. Nobody wins a week that nobody logged or
  // that ends in a tie at the top.
  const winners = revealed.map((_, i) => {
    let best = null;
    let tie = false;
    for (const member of members) {
      const value = weekly[member.id][i];
      if (!best || value > weekly[best.id][i]) {
        best = member;
        tie = false;
      } else if (value === weekly[best.id][i]) {
        tie = true;
      }
    }
    return best && !tie && weekly[best.id][i] > 0 ? best : null;
  });
  const wins = Object.fromEntries(members.map((member) => [member.id, winners.filter((w) => w === member).length]));

  const lastWeek = teamWeekly.at(-1) ?? 0;
  return {
    weekly,
    cumulative,
    totals,
    ranked,
    leader,
    gap,
    teamWeekly,
    teamTotal,
    lastWeek,
    bestWeek: teamWeekly.length > 1 && lastWeek > 0 && lastWeek === Math.max(...teamWeekly),
    winners,
    wins,
  };
}

// The same source counts as one, whatever the capitals: "ebay" and "eBay".
function sourceKey(name) {
  return String(name).trim().toLowerCase();
}

// Per member: [{ name, amount }] for every source, biggest first.
export function sourceBreakdown(members, revealed, weekData) {
  return Object.fromEntries(
    members.map((member) => {
      const sums = new Map();
      for (const week of revealed) {
        for (const entry of Object.values(weekData[week.key]?.[member.id] ?? {})) {
          if (entry.removedAt || !entry.source) continue;
          const key = sourceKey(entry.source);
          const current = sums.get(key) ?? { name: entry.source, amount: 0 };
          current.amount += entry.amount;
          sums.set(key, current);
        }
      }
      return [member.id, [...sums.values()].sort((a, b) => b.amount - a.amount)];
    }),
  );
}

// The sources someone used before, most used first, spelled as they wrote
// them last. Offered as one-tap choices when adding an entry.
export function sourceSuggestions(entryLists) {
  const seen = new Map();
  for (const entries of entryLists) {
    for (const entry of Object.values(entries ?? {})) {
      if (!entry.source) continue;
      const key = sourceKey(entry.source);
      const current = seen.get(key) ?? { name: entry.source, count: 0, last: 0 };
      current.count += 1;
      if ((entry.createdAt ?? 0) >= current.last) {
        current.last = entry.createdAt ?? 0;
        current.name = entry.source;
      }
      seen.set(key, current);
    }
  }
  return [...seen.values()].sort((a, b) => b.count - a.count || b.last - a.last).map((s) => s.name);
}

// ---------------------------------------------------------------------------
// The reveal: all amounts count up together at the same pace. Whoever has
// less stops on the way; the highest keeps counting alone and wins the week.
// ---------------------------------------------------------------------------

// Both count together for t1 up to the second highest value; the winner
// runs on alone for t2, longer when the gap is bigger.
export function revealTiming(values) {
  const sorted = [...values].sort((a, b) => b - a);
  const high = sorted[0] ?? 0;
  const second = sorted[1] ?? 0;
  const t1 = second > 0 ? 3800 : 700;
  const t2 = high > second ? 1600 + 1200 * Math.min(1, (high - second) / high) : 0;
  return { high, second, t1, t2 };
}

// The shared counter after el milliseconds. It speeds up a little while
// everybody counts, then the winner carries on from the same speed and eases
// into the final value.
export function revealCounter({ high, second, t1, t2 }, el) {
  let v;
  if (el <= 0) v = 0;
  else if (el < t1) {
    const s = el / t1;
    v = (second * (s + s * s)) / 2;
  } else if (el < t1 + t2) {
    const s = (el - t1) / t2;
    const m0 = Math.min(((1.5 * second) / t1) * t2, 3 * (high - second));
    v = second + m0 * (s * s * s - 2 * s * s + s) + (high - second) * (3 * s * s - 2 * s * s * s);
  } else v = high;
  return Math.min(high, Math.round(v));
}
