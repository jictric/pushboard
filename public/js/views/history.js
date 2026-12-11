// Every revealed week, newest first. One is open with all entries; your own
// can be changed from here, and the others see that you did.

import { amountNumber, dayLabel, esc, formatAmount } from "../format.js";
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
          const tag = e.removedAt ? "Removed" : e.editedAt ? "Edited" : "";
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
          <span class="history-name">${dot(m.color)}${esc(m.label)}${winner === m ? `<span class="chip" style="background:${m.color}">Won the week</span>` : ""}</span>
          <span class="d history-total">${formatAmount(sumEntries(weekData[week.key]?.[m.id]), challenge)}</span>
        </div>
        ${rows || `<div class="history-entry muted">Nothing this week</div>`}
      </div>`;
    })
    .join("");
  return `<div class="glass card history-open">
    <div class="history-open-head"><span class="d history-week">Week ${week.n}</span><span class="muted">${esc(dayLabel(week.revealAt, challenge.timeZone))}</span></div>
    ${blocks}
    <button type="button" class="link replay" data-action="replay" data-arg="${week.key}">Replay the reveal</button>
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
        return `<span class="closed-amount${strong ? " strong" : winner ? " soft" : ""}">${dot(m.color, 9)}${value ? `${amountNumber(value, challenge, { total: true })} ${esc(challenge.unit)}` : "Nothing"}</span>`;
      })
      .join("");
  } else {
    summary = winner
      ? `<span class="closed-amount strong">${dot(winner.color, 9)}${esc(winner.label)} won</span><span class="closed-amount soft">${formatAmount(standings.weekly[winner.id][index], challenge, { total: true })}</span>`
      : `<span class="closed-amount soft">Nobody won</span><span></span>`;
  }
  return `<button type="button" class="glass history-closed" data-action="history-open" data-arg="${week.key}" aria-label="Show week ${week.n}">
    <span class="d closed-week">W${week.n}</span>${summary}
  </button>`;
}

export function renderHistory(ctx) {
  const { time, ui, challenge } = ctx;
  const weeks = time.revealed;
  if (!weeks.length) {
    const first = time.next;
    const when = first ? ` The first reveal is on ${dayLabel(first.revealAt, challenge.timeZone)}.` : "";
    return `<section class="screen history"><h1 class="d page-title">History</h1><p class="hint">Revealed weeks show up here.${esc(when)}</p></section>`;
  }
  const openKey = weeks.some((w) => w.key === ui.historyOpen) ? ui.historyOpen : weeks.at(-1).key;
  const items = weeks
    .map((week, index) => ({ week, index }))
    .reverse()
    .map(({ week, index }) => (week.key === openKey ? openWeek(ctx, week, index) : closedWeek(ctx, week, index)))
    .join("");
  return `<section class="screen history"><h1 class="d page-title">History</h1><div class="history-list">${items}</div></section>`;
}
