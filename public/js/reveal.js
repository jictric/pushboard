// ---------------------------------------------------------------------------
// The reveal: about ten seconds of suspense on Sunday evening
//
// Intro, 3-2-1, then everyone's amount counts up at the same pace. Whoever
// has less stops on the way; the highest keeps counting alone and wins the
// week (model.js: revealTiming, revealCounter). The totals, the chart and the
// floodlight follow the counters live, so a change of leader happens on
// screen: it floods once in the new leader's colour and the light at the top
// turns to them. Skip jumps to the end.
// ---------------------------------------------------------------------------

import { esc, formatAmount, timeLabel, weekdayLabel } from "./format.js";
import { t } from "./i18n.js";
import { revealCounter, revealTiming } from "./model.js";
import { dot, rgba } from "./ui.js";

const INTRO = 1200;
const COUNT_STEP = 800;
const COUNT_START = INTRO + 3 * COUNT_STEP + 500;

let current = null;

export function closeReveal() {
  current?.close();
}

// The one with the most, or null on a tie or when nobody has anything.
function leaderOf(members, values) {
  let best = null;
  let tie = false;
  members.forEach((m, i) => {
    if (best === null || values[i] > values[best]) {
      best = i;
      tie = false;
    } else if (values[i] === values[best]) tie = true;
  });
  return best === null || tie || values[best] <= 0 ? null : members[best];
}

function chartPath(points, max) {
  const x = (i) => (points.length === 1 ? 175 : 6 + (i * 338) / (points.length - 1));
  const y = (v) => 78 - (72 * v) / max;
  return {
    d: points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" "),
    end: { x: x(points.length - 1), y: y(points.at(-1)) },
  };
}

export function openReveal({ challenge, members, standings, week, index, onClose, onBoard }) {
  closeReveal();
  const values = members.map((m) => standings.weekly[m.id][index]);
  const before = members.map((m) => (index > 0 ? standings.cumulative[m.id][index - 1] : 0));
  const history = members.map((m) => standings.cumulative[m.id].slice(0, index));
  const finalTotals = members.map((m, i) => before[i] + values[i]);
  const chartMax = Math.max(1, ...finalTotals) * 1.05;
  const timing = revealTiming(values);
  const leaderBefore = leaderOf(members, before);
  const twoUp = members.length === 2;
  const zone = challenge.timeZone;
  const weekday = weekdayLabel(week.revealAt, zone);
  const time = timeLabel(week.revealAt, zone);

  const root = document.createElement("div");
  root.className = `reveal${twoUp ? "" : " group"}`;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", t("revealOf", { n: week.n }));
  root.innerHTML = `
    <div class="reveal-glow on" data-glow="none" style="background:radial-gradient(140% 58% at 50% -12%, rgba(255,255,255,0.09), rgba(7,7,7,0) 64%)"></div>
    ${members.map((m) => `<div class="reveal-glow" data-glow="${esc(m.id)}" style="background:radial-gradient(140% 58% at 50% -12%, ${rgba(m.color, 0.4)}, rgba(7,7,7,0) 64%)"></div>`).join("")}
    <div class="reveal-flood"></div>
    <div class="reveal-body">
      <button type="button" class="skip" data-reveal="skip">${t("skip")}</button>
      <div class="reveal-intro">
        <div class="reveal-kicker">${esc(weekday)}, ${esc(time)}</div>
        <div class="d reveal-intro-week">${t("weekN", { n: week.n })}</div>
        <div class="reveal-kicker">${t("numbersIn")}</div>
      </div>
      <div class="reveal-count" hidden>
        <div class="reveal-question">${t("whoTook", { n: week.n })}</div>
        <div class="d reveal-digit">3</div>
      </div>
      <div class="reveal-main" hidden>
        <div class="reveal-head"><span class="d reveal-week">${t("weekN", { n: week.n })}</span><span class="pill revealed" hidden>${t("revealed")}</span></div>
        <div class="reveal-section">
          <div class="label">${t("thisWeek")}</div>
          ${members
            .map(
              (m) => `<div class="glass reveal-row" data-row="${esc(m.id)}">
                <div class="reveal-who">
                  <div class="reveal-name">${dot(m.color)}${esc(m.label)}</div>
                  <div class="reveal-status"><span class="chip" hidden style="background:${m.color}"></span><span class="reveal-note"></span></div>
                </div>
                <div class="d reveal-amount">${formatAmount(0, challenge)}</div>
              </div>`,
            )
            .join("")}
          <div class="reveal-line"><span class="label">${t("togetherThisWeek")}</span><span class="d reveal-team">+${formatAmount(0, challenge)}</span></div>
        </div>
        <div class="reveal-section">
          ${
            twoUp
              ? `<div class="reveal-line"><span class="label">${t("overall")}</span><span class="label">${t("together")} <span class="d reveal-overall-team"></span></span></div>
                 <div class="glass reveal-totals">${members.map((m) => `<div><div class="reveal-name small">${dot(m.color, 9)}${esc(m.label)}</div><div class="d reveal-total" data-total="${esc(m.id)}"></div></div>`).join("")}</div>`
              : ""
          }
          <div class="reveal-lead"></div>
        </div>
        ${
          twoUp
            ? `<svg class="reveal-chart" viewBox="0 0 350 84" role="img" aria-label="${t("chartAdding", { n: week.n })}">
                <line x1="0" y1="78" x2="350" y2="78" stroke="#444444" stroke-width="1"/>
                ${members.map((m) => `<path data-path="${esc(m.id)}" fill="none" stroke="${m.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}
                ${members.map((m) => `<circle data-end="${esc(m.id)}" r="4.5" fill="${m.color}" stroke="#070707" stroke-width="2"/>`).join("")}
              </svg>`
            : ""
        }
        <div class="reveal-done" hidden>
          <button type="button" class="button" data-reveal="board">${t("seeBoard")}</button>
          <button type="button" class="link" data-reveal="replay">${t("replay")}</button>
        </div>
      </div>
      <p class="visually-hidden" aria-live="polite" data-reveal="summary"></p>
    </div>`;
  document.body.append(root);
  document.body.classList.add("reveal-open");

  const $ = (selector) => root.querySelector(selector);
  const rows = members.map((m) => {
    const row = root.querySelector(`[data-row="${CSS.escape(m.id)}"]`);
    return { row, amount: row.querySelector(".reveal-amount"), chip: row.querySelector(".chip"), note: row.querySelector(".reveal-note") };
  });
  const glows = Object.fromEntries([...root.querySelectorAll("[data-glow]")].map((el) => [el.dataset.glow, el]));

  let start = 0;
  let skipped = false;
  let frame = 0;
  let lastLeader;
  let shown = { phase: "", digit: 0, stopped: new Set(), done: false };

  const setGlow = (leader) => {
    for (const [id, el] of Object.entries(glows)) el.classList.toggle("on", id === (leader?.id ?? "none"));
  };

  const flood = (color) => {
    const layer = $(".reveal-flood");
    layer.style.background = `radial-gradient(120% 80% at 50% 30%, ${rgba(color, 0.55)}, rgba(7,7,7,0) 75%)`;
    layer.classList.remove("go");
    void layer.offsetWidth;
    layer.classList.add("go");
  };

  function render(now) {
    const since = skipped ? Infinity : now - start;
    const phase = since < INTRO ? "intro" : since < COUNT_START - 500 ? "count" : "main";
    if (phase !== shown.phase) {
      shown.phase = phase;
      $(".reveal-intro").hidden = phase !== "intro";
      $(".reveal-count").hidden = phase !== "count";
      $(".reveal-main").hidden = phase !== "main";
    }
    if (phase === "count") {
      const digit = 3 - Math.min(2, Math.floor((since - INTRO) / COUNT_STEP));
      if (digit !== shown.digit) {
        shown.digit = digit;
        const el = $(".reveal-digit");
        el.textContent = String(digit);
        el.classList.remove("pop");
        void el.offsetWidth;
        el.classList.add("pop");
      }
    }

    const el = skipped ? Infinity : since - COUNT_START;
    const counter = phase === "main" ? revealCounter(timing, el) : 0;
    const stopped = el >= timing.t1;
    const landed = el >= timing.t1 + timing.t2;
    const tops = values.filter((v) => v === timing.high).length;

    const counted = values.map((v) => Math.min(v, counter));
    members.forEach((m, i) => {
      const r = rows[i];
      const value = values[i];
      r.amount.textContent = formatAmount(counted[i], challenge);
      const isTop = value === timing.high && timing.high > 0;
      let chip = "";
      let note = "";
      let border = "";
      let muted = false;
      if (phase === "main" && el > 0) {
        if (landed && isTop) {
          chip = tops > 1 ? t("tied") : t("winsWeek", { n: week.n });
          border = tops > 1 ? "" : m.color;
        } else if (!isTop && counter >= value) {
          note = value === 0 ? t("nothingLogged") : t("final");
          muted = true;
          if (!shown.stopped.has(m.id)) {
            shown.stopped.add(m.id);
            if (!skipped) {
              r.row.classList.remove("thud");
              void r.row.offsetWidth;
              r.row.classList.add("thud");
            }
          }
        } else if (stopped && isTop && tops === 1) {
          note = t("stillCounting");
          border = m.color;
          r.note.classList.add("breathe");
        }
      }
      if (note !== t("stillCounting")) r.note.classList.remove("breathe");
      if (chip && r.chip.hidden) {
        r.chip.hidden = false;
        r.chip.textContent = chip;
        r.chip.style.background = tops > 1 ? "#F5F5F5" : m.color;
        if (!skipped) r.chip.classList.add("pop");
      } else if (!chip) r.chip.hidden = true;
      r.note.textContent = note;
      r.amount.classList.toggle("muted", muted);
      r.row.style.borderColor = border || "";
    });

    const team = counted.reduce((sum, v) => sum + v, 0);
    $(".reveal-team").textContent = `+${formatAmount(team, challenge)}`;
    const totals = members.map((_, i) => before[i] + counted[i]);
    if (twoUp) {
      members.forEach((m, i) => {
        root.querySelector(`[data-total="${CSS.escape(m.id)}"]`).textContent = formatAmount(totals[i], challenge, { total: true });
        const path = chartPath([...history[i], totals[i]], chartMax);
        root.querySelector(`[data-path="${CSS.escape(m.id)}"]`).setAttribute("d", path.d);
        const end = root.querySelector(`[data-end="${CSS.escape(m.id)}"]`);
        end.setAttribute("cx", path.end.x.toFixed(1));
        end.setAttribute("cy", path.end.y.toFixed(1));
      });
      $(".reveal-overall-team").textContent = formatAmount(totals[0] + totals[1], challenge, { total: true });
    }

    // The lead, live.
    const leader = leaderOf(members, totals);
    if (leader !== lastLeader) {
      const flipped = leader && leader !== leaderBefore;
      if (flipped && lastLeader !== undefined && !skipped) flood(leader.color);
      setGlow(leader);
      lastLeader = leader;
    }
    const lead = $(".reveal-lead");
    const flipped = leader && leader !== leaderBefore;
    let text;
    if (!leader) {
      if (totals.every((v) => v === 0)) text = t("nothingLoggedYet");
      else text = twoUp ? t("allSquare") : t("tiedForLead");
    } else {
      const sorted = [...totals].sort((a, b) => b - a);
      const gap = formatAmount(sorted[0] - (sorted[1] ?? 0), challenge, { total: true });
      if (flipped && !landed) text = t("takesLead", { name: leader.label, me: leader.isMe });
      else if (flipped) text = t("newLeader", { name: leader.label, gap });
      else text = t("leadsBy", { name: leader.label, me: leader.isMe, gap });
    }
    const kind = flipped ? "flipped" : "same";
    if (lead.dataset.kind !== kind || lead.dataset.text !== text) {
      if (lead.dataset.kind !== kind && kind === "flipped" && !skipped) {
        lead.classList.remove("pop");
        void lead.offsetWidth;
        lead.classList.add("pop");
      }
      lead.dataset.kind = kind;
      lead.dataset.text = text;
      lead.className = `reveal-lead ${kind}${lead.classList.contains("pop") ? " pop" : ""}`;
      lead.style.background = flipped ? leader.color : "";
      lead.innerHTML = flipped ? esc(text) : `${dot(leader?.color ?? "#8A8A8A", 9)}${esc(text)}`;
    }

    const done = phase === "main" && el >= timing.t1 + timing.t2 + 1000;
    if (done !== shown.done) {
      shown.done = done;
      $(".reveal-done").hidden = !done;
      $(".pill.revealed").hidden = !done;
      $('[data-reveal="skip"]').hidden = done;
      if (done) {
        const parts = members.map((m, i) => `${m.label} ${formatAmount(values[i], challenge)}`).join(", ");
        const winner = tops === 1 && timing.high > 0 ? members[values.indexOf(timing.high)] : null;
        $('[data-reveal="summary"]').textContent = t("summary", { n: week.n, parts, winner: winner?.label, me: winner?.isMe });
      }
    }
    if (!done) frame = requestAnimationFrame(render);
  }

  const play = (skip) => {
    cancelAnimationFrame(frame);
    skipped = skip;
    start = performance.now();
    lastLeader = undefined;
    shown = { phase: "", digit: 0, stopped: new Set(), done: false };
    rows.forEach((r) => {
      r.chip.hidden = true;
      r.chip.classList.remove("pop");
      r.row.classList.remove("thud");
    });
    setGlow(leaderBefore);
    frame = requestAnimationFrame(render);
  };

  const close = () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("keydown", onKey);
    root.remove();
    document.body.classList.remove("reveal-open");
    current = null;
    onClose?.();
  };
  const onKey = (event) => {
    if (event.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey);

  root.addEventListener("click", (event) => {
    const action = event.target.closest("[data-reveal]")?.dataset.reveal;
    if (action === "skip") play(true);
    if (action === "replay") play(false);
    if (action === "board") {
      close();
      onBoard?.();
    }
  });

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  play(Boolean(reduced));
  current = { close };
  return close;
}
