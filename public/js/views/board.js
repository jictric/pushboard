// The board: who leads, the totals and the three panes behind tabs.
// Two people get a head-to-head, more get a standings list.

import { amountNumber, dayLabel, esc, formatAmount, timeLabel } from "../format.js";
import { sourcesPane, totalChart, wonChart } from "../charts.js";
import { t } from "../i18n.js";
import { dot, gearButton, leaderPill } from "../ui.js";

// Long numbers get smaller type, so two of them still fit side by side.
function duelSize(number) {
  return number.length <= 5 ? 58 : number.length <= 7 ? 48 : 40;
}

function duel(ctx) {
  const { members, standings, challenge } = ctx;
  const side = (m, right) => {
    const number = amountNumber(standings.totals[m.id], challenge, { total: true });
    const name = right ? `${esc(m.label)}${dot(m.color)}` : `${dot(m.color)}${esc(m.label)}`;
    return `<div class="duel-side${right ? " right" : ""}">
      <div class="who">${name}</div>
      <div class="duel-number"><span class="d" style="font-size:${duelSize(number)}px">${number}</span><span class="d unit"> ${esc(challenge.unit)}</span></div>
    </div>`;
  };
  const [a, b] = members;
  const sum = standings.totals[a.id] + standings.totals[b.id];
  const pa = sum ? Math.round((standings.totals[a.id] / sum) * 100) : 50;
  const split = sum
    ? `<div class="split">
        <div style="flex:${standings.totals[a.id] || 0.0001} 1 0;background:${a.color}">${pa} %</div>
        <div class="right" style="flex:${standings.totals[b.id] || 0.0001} 1 0;background:${b.color}">${100 - pa} %</div>
      </div>`
    : `<div class="split empty"><div>${t("nothingRevealed")}</div></div>`;
  return `<div class="duel">${side(a, false)}${side(b, true)}</div>${split}`;
}

function standingsList(ctx) {
  const { standings, challenge } = ctx;
  const top = standings.ranked[0]?.total || 1;
  const compact = standings.ranked.length > 4 ? " compact" : "";
  const rows = standings.ranked
    .map(({ member: m, total }, i) => {
      const leads = standings.leader === m;
      const gap = standings.ranked[0].total - total;
      return `<div class="standing${compact}">
        <span class="d rank">${i + 1}</span>
        <span class="standing-mid">
          <span class="standing-name${m.isMe ? " me" : ""}">${dot(m.color)}${esc(m.label)}${leads ? `<span class="chip" style="background:${m.color}">${t("leads")}</span>` : ""}</span>
          <span class="track"><span style="width:${Math.round((total / top) * 100)}%;background:${m.color}"></span></span>
        </span>
        <span class="standing-right">
          <span class="d standing-total">${formatAmount(total, challenge, { total: true })}</span>
          ${i > 0 && gap > 0 ? `<span class="standing-gap">−${formatAmount(gap, challenge, { total: true })}</span>` : ""}
        </span>
      </div>`;
    })
    .join("");
  return `<div class="glass card standings">${rows}</div>`;
}

function together(ctx) {
  const { standings, challenge, time } = ctx;
  const last = time.revealed.at(-1);
  const week = last
    ? `<div class="together-week">
        <div><span class="d together-plus">+${amountNumber(standings.lastWeek, challenge, { total: true })}</span><span class="d unit-small"> ${esc(challenge.unit)}</span></div>
        <div class="muted">${t("inWeek", { n: last.n, best: standings.bestWeek })}</div>
      </div>`
    : "";
  return `<div class="glass card together">
    <div>
      <div class="label">${t("together")}</div>
      <div class="together-total"><span class="d">${amountNumber(standings.teamTotal, challenge, { total: true })}</span><span class="d unit"> ${esc(challenge.unit)}</span></div>
    </div>
    ${week}
  </div>`;
}

function panes(ctx) {
  const { time, challenge, ui, weeks } = ctx;
  if (!time.revealed.length) {
    const first = time.next ?? weeks[0];
    const when = first ? ` ${t("firstRevealAt", { day: dayLabel(first.revealAt, challenge.timeZone), time: timeLabel(first.revealAt, challenge.timeZone) })}` : "";
    return `<div class="pane empty-pane">${t("boardEmpty")}${esc(when)}</div>`;
  }
  const tabs = [["total", t("total")], ["won", t("weeksWon")], ...(challenge.source ? [["sources", t("sources")]] : [])];
  const tab = tabs.some(([id]) => id === ui.boardTab) ? ui.boardTab : "total";
  const buttons = tabs
    .map(([id, label]) => `<button type="button" class="seg${id === tab ? " on" : ""}" data-action="board-tab" data-arg="${id}" aria-pressed="${id === tab}">${label}</button>`)
    .join("");
  const pane = tab === "won" ? wonChart(ctx) : tab === "sources" ? sourcesPane(ctx) : totalChart(ctx);
  return `<div class="glass segmented" style="grid-template-columns:repeat(${tabs.length}, minmax(0, 1fr))">${buttons}</div>
    <div class="pane">${pane}</div>`;
}

export function renderBoard(ctx) {
  const twoUp = ctx.members.length === 2;
  const name = twoUp ? "" : `<span class="topbar-name">${esc(ctx.challenge.name)}</span>`;
  return `<section class="screen board${twoUp ? "" : " group"}">
    <div class="topbar">${leaderPill(ctx)}<span class="topbar-right">${name}${gearButton()}</span></div>
    ${twoUp ? duel(ctx) : standingsList(ctx)}
    ${together(ctx)}
    ${panes(ctx)}
  </section>`;
}
