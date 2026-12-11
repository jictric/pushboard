// Every revealed week, newest first. One is open with all entries; your own
// can be changed from here, and the others see that you did.

import { amountNumber, dayLabel, esc, formatAmount } from "../format.js";
import { t } from "../i18n.js";
import { entryList, sumEntries } from "../model.js";
import { dot } from "../ui.js";
import { entryLabel } from "./week.js";

function openWeek(ctx, week, index) {
  const { members, weekData, standings, challenge } = ctx;
  const winner = standings.winners[index];
  const blocks = members
    .map((m) => {
      const entries = entryList(weekData[week.key]?.[m.id]);
      const rows = entries
        .map((e) => {
          const tag = e.removedAt ? t("removed") : e.editedAt ? t("edited") : "";
          const inner = `<span class="history-source">${esc(entryLabel(e, challenge))}${tag ? `<span class="tag">${tag}</span>` : ""}</span>
            <span class="d history-amount">${formatAmount(e.amount, challenge)}</span>`;
          const cls = `history-entry${e.removedAt ? " removed" : ""}`;
          return m.isMe && !e.removedAt
            ? `<button type="button" class="${cls}" data-action="edit-entry" data-week="${week.key}" data-id="${esc(e.id)}">${inner}</button>`
            : `<div class="${cls}">${inner}</div>`;
        })
        .join("");
      return `<div class="history-member">
        <div class="history-member-head">
          <span class="history-name">${dot(m.color)}${esc(m.label)}${winner === m ? `<span class="chip" style="background:${m.color}">${t("wonTheWeek")}</span>` : ""}</span>
          <span class="d history-total">${formatAmount(sumEntries(weekData[week.key]?.[m.id]), challenge)}</span>
        </div>
        ${rows || `<div class="history-entry muted">${t("nothingThisWeek")}</div>`}
      </div>`;
    })
    .join("");
  return `<div class="glass card history-open">
    <div class="history-open-head"><span class="d history-week">${t("weekN", { n: week.n })}</span><span class="muted">${esc(dayLabel(week.revealAt, challenge.timeZone))}</span></div>
    ${blocks}
    <button type="button" class="link replay" data-action="replay" data-arg="${week.key}">${t("replayReveal")}</button>
  </div>`;
}

function closedWeek(ctx, week, index) {
  const { members, standings, challenge } = ctx;
  const winner = standings.winners[index];
  let summary;
  if (members.length === 2) {
    summary = members
      .map((m) => {
        const value = standings.weekly[m.id][index];
        const strong = winner === m;
        return `<span class="closed-amount${strong ? " strong" : winner ? " soft" : ""}">${dot(m.color, 9)}${value ? `${amountNumber(value, challenge, { total: true })} ${esc(challenge.unit)}` : t("nothing")}</span>`;
      })
      .join("");
  } else {
    summary = winner
      ? `<span class="closed-amount strong">${dot(winner.color, 9)}${esc(t("won", { name: winner.label, me: winner.isMe }))}</span><span class="closed-amount soft">${formatAmount(standings.weekly[winner.id][index], challenge, { total: true })}</span>`
      : `<span class="closed-amount soft">${t("nobodyWon")}</span><span></span>`;
  }
  return `<button type="button" class="glass history-closed" data-action="history-open" data-arg="${week.key}" aria-label="${t("showWeek", { n: week.n })}">
    <span class="d closed-week">W${week.n}</span>${summary}
  </button>`;
}

export function renderHistory(ctx) {
  const { time, ui, challenge } = ctx;
  const weeks = time.revealed;
  if (!weeks.length) {
    const first = time.next;
    const when = first ? ` ${t("firstRevealOn", { day: dayLabel(first.revealAt, challenge.timeZone) })}` : "";
    return `<section class="screen history"><h1 class="d page-title">${t("history")}</h1><p class="hint">${t("historyEmpty")}${esc(when)}</p></section>`;
  }
  const openKey = weeks.some((w) => w.key === ui.historyOpen) ? ui.historyOpen : weeks.at(-1).key;
  const items = weeks
    .map((week, index) => ({ week, index }))
    .reverse()
    .map(({ week, index }) => (week.key === openKey ? openWeek(ctx, week, index) : closedWeek(ctx, week, index)))
    .join("");
  return `<section class="screen history"><h1 class="d page-title">${t("history")}</h1><div class="history-list">${items}</div></section>`;
}
