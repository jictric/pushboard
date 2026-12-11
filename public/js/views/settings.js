// Settings: the challenge and its rules, switching challenges, signing out.

import { dateLabel, esc, plural, shortDateLabel, timeLabel } from "../format.js";
import { ICONS } from "../ui.js";

function period(challenge, weeks) {
  const zone = challenge.timeZone;
  const first = weeks[0];
  const last = weeks.at(-1);
  if (!first) return "";
  const day = String(challenge.reveal?.day ?? "");
  const weekday = day ? day[0].toUpperCase() + day.slice(1) : "";
  // The year once at the end, unless the challenge runs into the next one.
  const end = dateLabel(last.revealAt, zone);
  const begin = dateLabel(first.start, zone);
  const from = begin.slice(-4) === end.slice(-4) ? shortDateLabel(first.start, zone) : begin;
  return `${from} to ${end}, ${plural(weeks.length, "week")}. Revealed every ${weekday} at ${timeLabel(first.revealAt, zone)}.`;
}

const BACK = { week: "Week", board: "Board", history: "History" };

// back: the screen Settings was opened from, where its back link goes.
export function renderSettings(ctx) {
  const { challenge, weeks, challenges, cid, user, members, back = "week" } = ctx;
  const me = members.find((m) => m.isMe);

  const others = Object.entries(challenges).filter(([id, c]) => id !== cid && c);
  const switcher = others.length
    ? `<div class="section-label">Your other challenges</div>
       ${others
         .map(([id, c]) => `<button type="button" class="glass card switch" data-action="switch-challenge" data-arg="${esc(id)}"><span class="d switch-name">${esc(c.name)}</span><span class="muted">Show</span></button>`)
         .join("")}`
    : "";

  const rules = (challenge.rules ?? []).length
    ? `<div class="section-label">The rules</div>
       <ol class="glass card rules">${challenge.rules.map((rule) => `<li>${esc(rule)}</li>`).join("")}</ol>`
    : "";

  return `<section class="screen settings">
    <a class="back" href="#${back}">${ICONS.back}${BACK[back] ?? "Week"}</a>
    <h1 class="d page-title">Settings</h1>

    <div class="section-label">Challenge</div>
    <div class="glass card">
      <div class="d challenge-title">${esc(challenge.name)}</div>
      ${challenge.description ? `<p class="hint">${esc(challenge.description)}</p>` : ""}
      <p class="hint">${esc(period(challenge, weeks))}</p>
    </div>
    ${switcher}
    ${rules}

    <div class="section-label">Account</div>
    <div class="glass card account">
      <div><div class="account-name">${esc(me?.name ?? "")}</div><div class="muted small">${esc(user.email)}</div></div>
      <button type="button" class="button outline small" data-action="sign-out">Sign out</button>
    </div>
  </section>`;
}
