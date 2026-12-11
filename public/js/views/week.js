// The current week: countdown to the reveal, who has logged, your entries.

import { countdown, dayLabel, esc, formatAmount, localDay, timeLabel, weekdayLabel } from "../format.js";
import { t } from "../i18n.js";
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
  if (days > 0) return { label: t("countdownIn", { starting }), big: t("days", { n: days }), rest: t("andRest", { hms }) };
  const tomorrow = localDay(target, zone) !== localDay(now, zone);
  return { label: t("countdownAt", { starting, tomorrow, time: timeLabel(target, zone) }), big: hms, rest: "" };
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
        return `<div class="glass tile"><span class="tile-name">${dot(m.color)}${esc(m.label)}</span><span class="tile-state">${ICONS.check}${t("logged")}</span></div>`;
      }
      return `<div class="tile ${m.isMe ? "open" : "glass"}"><span class="tile-name">${dot(m.color)}${esc(m.label)}</span><span class="tile-state muted">${t("notYet")}</span></div>`;
    })
    .join("")}</div>`;
}

// What an entry is called in the list: its source, or when it was logged
// for a challenge without sources.
export function entryLabel(entry, challenge) {
  if (entry.source) return entry.source;
  if (!entry.createdAt) return t("entry");
  return `${weekdayLabel(entry.createdAt, challenge.timeZone)}, ${timeLabel(entry.createdAt, challenge.timeZone)}`;
}

function yourWeek(ctx) {
  const { challenge, ownOpen, checkins, time, me } = ctx;
  const entries = entryList(ownOpen).filter((e) => !e.removedAt);
  const checkedIn = Boolean(checkins[time.open.key]?.[me]);
  const add = `<button type="button" class="button" data-action="add-entry">${ICONS.plus}${t("addEntry")}</button>`;

  if (entries.length) {
    const rows = entries
      .map(
        (e) => `<button type="button" class="entry-row" data-action="edit-entry" data-week="${time.open.key}" data-id="${esc(e.id)}">
          <span>${esc(entryLabel(e, challenge))}</span><span class="d entry-amount">${formatAmount(e.amount, challenge)}</span>
        </button>`,
      )
      .join("");
    return `<div class="glass card your-week">
        <div class="card-head"><span class="card-title">${t("yourWeek")}</span><span class="d your-total">${formatAmount(sumEntries(ownOpen), challenge)}</span></div>
        ${rows}
        <div class="lock-line">${ICONS.lock}${t("onlyYou")}</div>
      </div>
      <div class="actions">${add}</div>`;
  }

  if (checkedIn) {
    return `<div class="glass card your-week">
        <div class="card-title">${t("yourWeek")}</div>
        <div class="d nothing">${t("nothingThisWeek")}</div>
        <div class="hint">${t("checkmarkSeen")} <button type="button" class="link" data-action="undo-checkin">${t("undo")}</button></div>
      </div>
      <div class="actions">${add}</div>`;
  }

  return `<div class="glass card your-week">
      <div class="card-title">${t("yourWeek")}</div>
      <div class="d nothing">${t("nothingLoggedYet")}</div>
      <div class="hint">${t("forgot")}</div>
    </div>
    <div class="actions two">${add}<button type="button" class="button outline" data-action="nothing-week">${t("nothingThisWeek")}</button></div>`;
}

export function renderWeek(ctx) {
  const { challenge, time, weeks } = ctx;
  const head = `<div class="topbar">${leaderPill(ctx, { link: true })}${gearButton()}</div>
    <div class="challenge-name">${esc(challenge.name)}</div>`;

  if (time.phase === "over") {
    const last = weeks.at(-1);
    return `<section class="screen week">${head}
      <div class="d week-title">${t("over")}</div>
      <p class="hint">${esc(t("overHint", { day: dayLabel(last.revealAt, challenge.timeZone) }))}</p>
      <div class="actions"><a class="button" href="#board">${t("finalBoard")}</a></div>
    </section>`;
  }

  if (time.phase === "before") {
    return `<section class="screen week">${head}
      <div class="d week-title">${t("weekN", { n: 1 })} <span class="of">/ ${weeks.length}</span></div>
      ${countdownBlock(ctx)}
      <p class="hint">${esc(t("entriesOpen", { day: dayLabel(weeks[0].start, challenge.timeZone), time: timeLabel(weeks[0].start, challenge.timeZone) }))}</p>
    </section>`;
  }

  return `<section class="screen week">${head}
    <div class="d week-title">${t("weekN", { n: time.open.n })} <span class="of">/ ${weeks.length}</span></div>
    ${countdownBlock(ctx)}
    ${tiles(ctx)}
    ${yourWeek(ctx)}
  </section>`;
}
