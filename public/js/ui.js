// ---------------------------------------------------------------------------
// Pieces every screen uses: icons, the tab bar, the leader pill and the
// floodlight colour.
//
// Screens are plain HTML strings. Anything that comes from the database
// (names, sources, rules) goes through esc() first.
// ---------------------------------------------------------------------------

import { NEUTRAL } from "./model.js";
import { esc, formatAmount } from "./format.js";
import { t } from "./i18n.js";

const svg = (body, size = 24, width = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  board: svg('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3"/>'),
  week: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>'),
  history: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  gear: svg(
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    22,
  ),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18, 2.5),
  check: svg('<path d="M20 6 9 17l-5-5"/>', 16, 3),
  lock: svg('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 15),
  back: svg('<path d="m15 18-6-6 6-6"/>', 20, 2.4),
};

export function dot(color, size = 10) {
  return `<span class="dot" style="width:${size}px;height:${size}px;background:${color}"></span>`;
}

export function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// Who leads, as the pill at the top says it, and the colour of the light.
export function leaderInfo(ctx) {
  const { standings, members, time, challenge } = ctx;
  if (!time.revealed.length) return { text: t("nothingRevealed"), color: NEUTRAL, glow: "rgba(255, 255, 255, 0.09)" };
  const leader = standings.leader;
  if (leader) {
    const gap = formatAmount(standings.gap, challenge, { total: true });
    const text =
      members.length === 1
        ? t("soFar", { amount: formatAmount(standings.teamTotal, challenge, { total: true }) })
        : t("leadsBy", { name: leader.label, me: leader.isMe, gap });
    return { text, color: leader.color, glow: rgba(leader.color, 0.4) };
  }
  let text = t("tiedForLead");
  if (standings.teamTotal === 0) text = t("nothingLoggedYet");
  else if (members.length === 2) text = t("allSquareAt", { amount: formatAmount(standings.totals[members[0].id], challenge, { total: true }) });
  return { text, color: NEUTRAL, glow: "rgba(255, 255, 255, 0.10)" };
}

export function leaderPill(ctx, { link = false } = {}) {
  const { text, color } = leaderInfo(ctx);
  const inner = `${dot(color, 9)}<span>${esc(text)}</span>`;
  return link ? `<a class="pill" href="#board">${inner}</a>` : `<span class="pill">${inner}</span>`;
}

export function gearButton() {
  return `<a class="icon-button" href="#settings" aria-label="${t("settings")}">${ICONS.gear}</a>`;
}

const TABS = [
  ["week", ICONS.week],
  ["board", ICONS.board],
  ["history", ICONS.history],
];

export function tabbar(route) {
  const items = TABS.map(
    ([id, icon]) =>
      `<a class="tab-item${route === id ? " on" : ""}" href="#${id}"${route === id ? ' aria-current="page"' : ""}>${icon}<span>${t(id)}</span></a>`,
  ).join("");
  return `<nav class="tabbar" aria-label="${t("sections")}">${items}</nav>`;
}
