// The current week: countdown to the reveal, who has logged, your entries.

import { countdown, dayLabel, esc, formatAmount, localDay, plural, timeLabel } from "../format.js";
import { entryList, sumEntries } from "../model.js";
import { ICONS, dot, gearButton, leaderPill } from "../ui.js";

// The days are what matter, so they get the big number. On the last day the
// hours take over. Called every second (app.js) to update the clock.
export function countdownInfo(ctx) {
  const { time, challenge, weeks, now } = ctx;
  const zone = challenge.timeZone;
  const starting = time.phase === "before";
  const target = starting ? weeks[0].start : time.open?.revealAt;
  if (!target) return null;
  const { days, hms } = countdown(target - now);
  const verb = starting ? "Starts" : "Reveal";
  if (days > 0) return { label: `${verb} in`, big: plural(days, "day"), rest: `and ${hms}` };
  const tomorrow = localDay(target, zone) !== localDay(now, zone);
  return { label: `${verb} ${tomorrow ? "tomorrow" : "today"} at ${timeLabel(target, zone)}`, big: hms, rest: "" };
}

function countdownBlock(ctx) {
  const info = countdownInfo(ctx);
  if (!info) return "";
  return `<div class="countdown-label" data-countdown="label">${esc(info.label)}</div>
    <div class="d countdown-big" data-countdown="big">${esc(info.big)}</div>
    <div class="d countdown-rest" data-countdown="rest"${info.rest ? "" : " hidden"}>${esc(info.rest)}</div>`;
}

function tiles(ctx) {
  const { members, checkins, time } = ctx;
  const week = time.open?.key;
  return `<div class="tiles">${members
    .map((m) => {
      const logged = Boolean(week && checkins[week]?.[m.id]);
      if (logged) {
        return `<div class="glass tile"><span class="tile-name">${dot(m.color)}${esc(m.label)}</span><span class="tile-state">${ICONS.check}Logged</span></div>`;
      }
      return `<div class="tile ${m.isMe ? "open" : "glass"}"><span class="tile-name">${dot(m.color)}${esc(m.label)}</span><span class="tile-state muted">Not yet</span></div>`;
    })
    .join("")}</div>`;
}

// What an entry is called in the list: its source, or when it was logged
// for a challenge without sources.
export function entryLabel(entry, challenge) {
  if (entry.source) return entry.source;
  if (!entry.createdAt) return "Entry";
  return `${dayLabel(entry.createdAt, challenge.timeZone).split(" ")[0]}, ${timeLabel(entry.createdAt, challenge.timeZone)}`;
}

function yourWeek(ctx) {
  const { challenge, ownOpen, checkins, time, me } = ctx;
  const entries = entryList(ownOpen).filter((e) => !e.removedAt);
  const checkedIn = Boolean(checkins[time.open.key]?.[me]);
  const add = `<button type="button" class="button" data-action="add-entry">${ICONS.plus}Add entry</button>`;

  if (entries.length) {
    const rows = entries
      .map(
        (e) => `<button type="button" class="entry-row" data-action="edit-entry" data-week="${time.open.key}" data-id="${esc(e.id)}">
          <span>${esc(entryLabel(e, challenge))}</span><span class="d entry-amount">${formatAmount(e.amount, challenge)}</span>
        </button>`,
      )
      .join("");
    return `<div class="glass card your-week">
        <div class="card-head"><span class="card-title">Your week</span><span class="d your-total">${formatAmount(sumEntries(ownOpen), challenge)}</span></div>
        ${rows}
        <div class="lock-line">${ICONS.lock}Only you can see this until the reveal</div>
      </div>
      <div class="actions">${add}</div>`;
  }

  if (checkedIn) {
    return `<div class="glass card your-week">
        <div class="card-title">Your week</div>
        <div class="d nothing">Nothing this week</div>
        <div class="hint">The others see your checkmark. Changed your mind? <button type="button" class="link" data-action="undo-checkin">Undo</button></div>
      </div>
      <div class="actions">${add}</div>`;
  }

  return `<div class="glass card your-week">
      <div class="card-title">Your week</div>
      <div class="d nothing">Nothing logged yet</div>
      <div class="hint">Forgot something from last week? Add it now, it counts for this week.</div>
    </div>
    <div class="actions two">${add}<button type="button" class="button outline" data-action="nothing-week">Nothing this week</button></div>`;
}

export function renderWeek(ctx) {
  const { challenge, time, weeks } = ctx;
  const head = `<div class="topbar">${leaderPill(ctx, { link: true })}${gearButton()}</div>
    <div class="challenge-name">${esc(challenge.name)}</div>`;

  if (time.phase === "over") {
    const last = weeks.at(-1);
    return `<section class="screen week">${head}
      <div class="d week-title">It's over</div>
      <p class="hint">The last week was revealed on ${esc(dayLabel(last.revealAt, challenge.timeZone))}. The board has the final standings.</p>
      <div class="actions"><a class="button" href="#board">See the final board</a></div>
    </section>`;
  }

  if (time.phase === "before") {
    return `<section class="screen week">${head}
      <div class="d week-title">Week 1 <span class="of">/ ${weeks.length}</span></div>
      ${countdownBlock(ctx)}
      <p class="hint">Entries open on ${esc(dayLabel(weeks[0].start, challenge.timeZone))} at ${timeLabel(weeks[0].start, challenge.timeZone)}.</p>
    </section>`;
  }

  return `<section class="screen week">${head}
    <div class="d week-title">Week ${time.open.n} <span class="of">/ ${weeks.length}</span></div>
    ${countdownBlock(ctx)}
    ${tiles(ctx)}
    ${yourWeek(ctx)}
  </section>`;
}
