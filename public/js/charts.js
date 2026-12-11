// ---------------------------------------------------------------------------
// The board's three panes as SVG and HTML strings: the running total, the
// weeks won and the sources.
//
// Colours belong to the people (see model.js); text stays in the text
// colours. Two people get their names at the line ends, more get a legend.
// ---------------------------------------------------------------------------

import { esc, formatNumber, amountNumber } from "./format.js";
import { t } from "./i18n.js";

const MUTED = "#A3A3A3";
const GRID = "#262626";
const AXIS = "#444444";
const FONT = "Inter Tight, system-ui, sans-serif";

// A round step for about `count` gridlines up to max.
function niceStep(max, count = 2) {
  const raw = Math.max(max, 1) / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const f = raw / magnitude;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * magnitude;
}

function text(x, y, value, { anchor = "start", size = 13, weight = 400, fill = MUTED } = {}) {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}" font-family="${FONT}">${esc(value)}</text>`;
}

function legend(members) {
  return `<div class="legend">${members
    .map((m) => `<span><span class="legend-line" style="background:${m.color}"></span>${esc(m.label)}</span>`)
    .join("")}</div>`;
}

export function totalChart(ctx) {
  const { members, standings, time } = ctx;
  const weeks = time.revealed.length;
  const twoUp = members.length <= 2;
  const height = twoUp ? 200 : 172;
  const L = 44;
  const R = twoUp ? 300 : 340;
  const T = 12;
  const B = height - 24;
  const max = Math.max(1, ...members.map((m) => standings.totals[m.id]));
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const x = (i) => (weeks === 1 ? (L + R) / 2 : L + (i * (R - L)) / (weeks - 1));
  const y = (v) => B - ((B - T) * v) / top;

  let grid = "";
  for (let v = 0; v <= top + 1e-9; v += step) {
    grid += `<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${R}" y2="${y(v).toFixed(1)}" stroke="${v === 0 ? AXIS : GRID}" stroke-width="1"/>`;
    grid += text(L - 8, y(v) + 4, formatNumber(v, 0), { anchor: "end" });
  }
  grid += text(L, height - 4, t("weekN", { n: 1 }));
  if (weeks > 1) grid += text(R, height - 4, String(weeks), { anchor: "end" });

  // Draw the leader last, so their line is on top.
  const order = [...members].sort((a, b) => standings.totals[a.id] - standings.totals[b.id]);
  let lines = "";
  for (const m of order) {
    const points = standings.cumulative[m.id].map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`);
    if (weeks > 1) {
      lines += `<path d="M${points.join(" L")}" fill="none" stroke="${m.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    lines += `<circle cx="${x(weeks - 1).toFixed(1)}" cy="${y(standings.totals[m.id]).toFixed(1)}" r="5" fill="${m.color}" stroke="#070707" stroke-width="2"/>`;
  }

  // Names at the line ends, pushed apart when they would overlap.
  let labels = "";
  if (twoUp) {
    const ends = members
      .map((m) => ({ m, y: y(standings.totals[m.id]) }))
      .sort((a, b) => a.y - b.y);
    if (ends.length === 2 && ends[1].y - ends[0].y < 16) {
      const mid = (ends[0].y + ends[1].y) / 2;
      ends[0].y = mid - 8;
      ends[1].y = mid + 8;
    }
    labels = ends.map(({ m, y: ly }) => text(x(weeks - 1) + 12, ly + 5, m.label, { size: 14, weight: 600, fill: "#F5F5F5" })).join("");
  }

  return `${twoUp ? "" : legend(members)}<svg class="chart" viewBox="0 0 350 ${height}" role="img" aria-label="${t("chartTotal", { weeks })}">${grid}${lines}${labels}</svg>`;
}

function tally(members, wins) {
  if (members.length === 2) {
    const [a, b] = members;
    return `<div class="tally-two">
      <span>${`<span class="square" style="background:${a.color}"></span>`}${esc(a.label)} <span class="d tally-num">${wins[a.id]}</span></span>
      <span class="muted">${t("weeksWonLower")}</span>
      <span><span class="d tally-num">${wins[b.id]}</span> ${esc(b.label)}<span class="square" style="background:${b.color}"></span></span>
    </div>`;
  }
  const sorted = [...members].sort((a, b) => wins[b.id] - wins[a.id]);
  return `<div class="tally-grid">${sorted
    .map(
      (m) =>
        `<div><div class="tally-name"><span class="dot" style="width:10px;height:10px;background:${m.color}"></span>${esc(m.label)}</div><div class="d tally-num">${wins[m.id]}</div></div>`,
    )
    .join("")}</div>`;
}

export function wonChart(ctx) {
  const { members, standings, time } = ctx;
  const weeks = time.revealed.length;

  if (members.length !== 2) {
    // One cell per week in the winner's colour, with their initial.
    const cells = standings.winners
      .map((w, i) =>
        w
          ? `<div class="win-cell" style="background:${w.color}" title="${esc(t("weekWinner", { n: i + 1, name: w.label }))}">${esc(w.label[0])}</div>`
          : `<div class="win-cell none" title="${t("weekNobody", { n: i + 1 })}">–</div>`,
      )
      .join("");
    // Up to 17 cells a row, so a whole year still fits in three rows.
    const rows = Math.ceil(weeks / 17);
    const columns = rows > 1 ? Math.ceil(weeks / rows) : Math.max(weeks, 6);
    return `${tally(members, standings.wins)}<div class="win-strip${rows > 1 ? " dense" : ""}" style="grid-template-columns:repeat(${columns}, minmax(0, 1fr))">${cells}</div>
      ${rows > 1 ? "" : `<div class="axis-row"><span>${t("weekN", { n: 1 })}</span><span>${weeks > 1 ? weeks : ""}</span></div>`}`;
  }

  // Two people: up for the first, down for the second, as tall as the margin.
  const [a, b] = members;
  const diffs = standings.weekly[a.id].map((v, i) => v - standings.weekly[b.id][i]);
  const biggest = Math.max(1, ...diffs.map(Math.abs));
  const slot = 330 / Math.max(weeks, 1);
  const width = Math.max(3, Math.min(18, slot * 0.62));
  const bars = diffs
    .map((d, i) => {
      const h = d === 0 ? 2 : Math.max(3, (Math.abs(d) / biggest) * 62);
      const x = 10 + slot * i + (slot - width) / 2;
      const y = d > 0 ? 73 - h : d < 0 ? 75 : 73;
      const fill = d > 0 ? a.color : d < 0 ? b.color : "#5A5A5A";
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${width.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(3, width / 2).toFixed(1)}" fill="${fill}"/>`;
    })
    .join("");
  return `${tally(members, standings.wins)}
    <svg class="chart" viewBox="0 0 350 160" role="img" aria-label="${t("chartWon")}">
      ${bars}
      <line x1="0" y1="74" x2="350" y2="74" stroke="${AXIS}" stroke-width="1"/>
      ${text(5, 156, t("weekN", { n: 1 }))}${weeks > 1 ? text(345, 156, String(weeks), { anchor: "end" }) : ""}
    </svg>`;
}

export function sourcesPane(ctx) {
  const { members, sources, challenge } = ctx;
  const perMember = members.length > 2 ? 2 : 3;
  const columns = members
    .map((m) => {
      const list = sources[m.id] ?? [];
      const top = list[0]?.amount ?? 1;
      const rows = list.length
        ? list
            .slice(0, perMember)
            .map(
              (s) => `<div class="source-row">
                <div class="source-head"><span class="source-name">${esc(s.name)}</span><span class="d source-amount">${amountNumber(s.amount, challenge, { total: true })} ${esc(challenge.unit)}</span></div>
                <div class="track"><div style="width:${Math.max(2, Math.round((s.amount / top) * 100))}%;background:${m.color}"></div></div>
              </div>`,
            )
            .join("")
        : `<div class="muted">${t("nothingYet")}</div>`;
      const more = list.length > perMember ? `<div class="muted small">${t("more", { n: list.length - perMember })}</div>` : "";
      const head = `<div class="source-who"><span class="dot" style="width:9px;height:9px;background:${m.color}"></span>${esc(m.label)}</div>`;
      return `<div class="source-col">${head}${rows}${more}</div>`;
    })
    .join("");
  return `<div class="sources">${columns}</div>`;
}
