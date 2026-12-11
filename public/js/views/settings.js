// Settings: the challenge and its rules, switching challenges, the language,
// signing out.

import { dateLabel, esc, shortDateLabel, timeLabel, weekdayLabel } from "../format.js";
import { LANGUAGES, language, t } from "../i18n.js";
import { ICONS } from "../ui.js";

function period(challenge, weeks) {
  const zone = challenge.timeZone;
  const first = weeks[0];
  const last = weeks.at(-1);
  if (!first) return "";
  // The year once at the end, unless the challenge runs into the next one.
  const end = dateLabel(last.revealAt, zone);
  const begin = dateLabel(first.start, zone);
  const from = begin.slice(-4) === end.slice(-4) ? shortDateLabel(first.start, zone) : begin;
  return t("period", { from, to: end, weeks: weeks.length, weekday: weekdayLabel(first.revealAt, zone), time: timeLabel(first.revealAt, zone) });
}

function languageSwitch() {
  const current = language();
  const buttons = LANGUAGES.map(
    ([id, name]) =>
      `<button type="button" class="seg${id === current ? " on" : ""}" data-action="set-language" data-arg="${id}" lang="${id}" aria-pressed="${id === current}">${name}</button>`,
  ).join("");
  return `<div class="section-label">${t("language")}</div>
    <div class="glass segmented language">${buttons}</div>`;
}

// The screens Settings can go back to.
const BACK = new Set(["week", "board", "history"]);

// back: the screen Settings was opened from, where its back link goes.
export function renderSettings(ctx) {
  const { challenge, weeks, challenges, cid, user, members, back = "week" } = ctx;
  const me = members.find((m) => m.isMe);

  const others = Object.entries(challenges).filter(([id, c]) => id !== cid && c);
  const switcher = others.length
    ? `<div class="section-label">${t("otherChallenges")}</div>
       ${others
         .map(([id, c]) => `<button type="button" class="glass card switch" data-action="switch-challenge" data-arg="${esc(id)}"><span class="d switch-name">${esc(c.name)}</span><span class="muted">${t("show")}</span></button>`)
         .join("")}`
    : "";

  const rules = (challenge.rules ?? []).length
    ? `<div class="section-label">${t("rules")}</div>
       <ol class="glass card rules">${challenge.rules.map((rule) => `<li>${esc(rule)}</li>`).join("")}</ol>`
    : "";

  return `<section class="screen settings">
    <a class="back" href="#${back}">${ICONS.back}${t(BACK.has(back) ? back : "week")}</a>
    <h1 class="d page-title">${t("settings")}</h1>

    <div class="section-label">${t("challenge")}</div>
    <div class="glass card">
      <div class="d challenge-title">${esc(challenge.name)}</div>
      ${challenge.description ? `<p class="hint">${esc(challenge.description)}</p>` : ""}
      <p class="hint">${esc(period(challenge, weeks))}</p>
    </div>
    ${switcher}
    ${rules}
    ${languageSwitch()}

    <div class="section-label">${t("account")}</div>
    <div class="glass card account">
      <div><div class="account-name">${esc(me?.name ?? "")}</div><div class="muted small">${esc(user.email)}</div></div>
      <button type="button" class="button outline small" data-action="sign-out">${t("signOut")}</button>
    </div>
  </section>`;
}
