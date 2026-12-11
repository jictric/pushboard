// ---------------------------------------------------------------------------
// The app: signing in, keeping the data in sync, routing and taps
//
// Data flows one way. Firebase listeners (data.js) write into `state`, every
// change schedules update(), and update() works out the screen from scratch
// (model.js) and renders it (views/). The sheet and the reveal are overlays
// with their own small life, so typing or a running reveal is never
// interrupted by a re-render behind them.
//
// Routes: #week (the start), #board, #history, #settings. Week, Board and
// History sit side by side in one strip, so a swipe can move between them
// (swipe.js); Settings stands on its own.
// ---------------------------------------------------------------------------

import {
  addEntry,
  checkIn,
  connect,
  deleteEntry,
  editEntry,
  onUser,
  serverNow,
  signInForDevelopment,
  signInWithGoogle,
  signOutUser,
  undoCheckIn,
  watchChallenge,
  watchCheckins,
  watchMemberships,
  watchOwnWeek,
  watchWeek,
} from "./data.js";
import { timeLabel } from "./format.js";
import { language, setLanguage, t } from "./i18n.js";
import { memberList, sourceBreakdown, sourceSuggestions, standings, timeline, weekList } from "./model.js";
import { closeReveal, openReveal } from "./reveal.js";
import { closeSheet, openSheet } from "./sheet.js";
import { createPager } from "./swipe.js";
import { leaderInfo, tabbar } from "./ui.js";
import { renderBoard } from "./views/board.js";
import { renderHistory } from "./views/history.js";
import { renderSettings } from "./views/settings.js";
import { renderError, renderLoading, renderNotMember, renderSetupMissing, renderSignIn } from "./views/signin.js";
import { countdownInfo, renderWeek } from "./views/week.js";

const ROUTES = new Set(["week", "board", "history", "settings"]);
// The screens of the strip, in the order of the tab bar.
const PAGES = ["week", "board", "history"];
const PLAIN_GLOW = "rgba(255, 255, 255, 0.09)";
const RETRY = 3000;

const root = document.getElementById("app");
let config = null;

const state = {
  user: undefined, // undefined until Firebase knows, then a user or null
  memberships: undefined, // { <challenge id>: <member id> }
  challenges: {}, // <challenge id>: challenge, or null when unreadable
  cid: null, // the challenge on screen
  checkins: undefined,
  weekData: {}, // revealed weeks: { <week>: { <member>: { <entry id>: entry } } }
  ownOpen: undefined, // your own entries of the open week
  ownKey: null,
  booted: false, // everything was loaded once for this challenge
  signInError: "",
  fatal: "",
  ui: { boardTab: "total", historyOpen: null },
};

// Firebase listeners, each a function that stops it.
const subs = {
  memberships: null,
  challenges: new Map(),
  cid: null,
  checkins: null,
  weeks: new Map(),
  own: null,
  ownKey: null,
  retryAt: new Map(),
};

const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Private browsing: forgetting is fine.
    }
  },
};

function route() {
  const id = location.hash.slice(1);
  return ROUTES.has(id) ? id : "week";
}

// ---------------------------------------------------------------------------
// Listeners
// ---------------------------------------------------------------------------

function stopChallengeData() {
  subs.checkins?.();
  subs.checkins = null;
  for (const stop of subs.weeks.values()) stop();
  subs.weeks.clear();
  subs.own?.();
  subs.own = null;
  subs.ownKey = null;
  subs.retryAt.clear();
  subs.cid = null;
  Object.assign(state, { checkins: undefined, weekData: {}, ownOpen: undefined, ownKey: null, booted: false });
  state.ui = { boardTab: state.ui.boardTab, historyOpen: null };
}

function stopAll() {
  stopChallengeData();
  subs.memberships?.();
  subs.memberships = null;
  for (const stop of subs.challenges.values()) stop();
  subs.challenges.clear();
  Object.assign(state, { memberships: undefined, challenges: {}, cid: null });
}

// A refused read is retried a little later: at the moment of a reveal the
// server clock can be a moment behind ours.
function refused(key) {
  return (error) => {
    console.warn(`Read refused: ${key}`, error?.message ?? error);
    subs.retryAt.set(key, Date.now() + RETRY);
    if (key === "checkins") subs.checkins = null;
    else if (key === "own") {
      subs.own = null;
      subs.ownKey = null;
    } else subs.weeks.delete(key);
    setTimeout(schedule, RETRY + 50);
  };
}

const waiting = (key) => (subs.retryAt.get(key) ?? 0) > Date.now();

function syncChallenges() {
  const ids = Object.keys(state.memberships ?? {});
  for (const [id, stop] of subs.challenges) {
    if (!ids.includes(id)) {
      stop();
      subs.challenges.delete(id);
      delete state.challenges[id];
    }
  }
  for (const id of ids) {
    if (subs.challenges.has(id)) continue;
    subs.challenges.set(
      id,
      watchChallenge(
        id,
        (value) => {
          state.challenges[id] = value;
          schedule();
        },
        () => {
          state.challenges[id] = null;
          schedule();
        },
      ),
    );
  }
}

// Listens to what the challenge on screen needs right now: the check-ins,
// every revealed week, and your own entries of the open week.
function syncChallengeData(now) {
  const cid = state.cid;
  if (subs.cid !== cid) stopChallengeData();
  const challenge = cid && state.challenges[cid];
  if (!challenge) return;
  subs.cid = cid;
  const me = state.memberships[cid];
  const time = timeline(weekList(challenge), now);

  if (!subs.checkins && !waiting("checkins")) {
    subs.checkins = watchCheckins(
      cid,
      (value) => {
        state.checkins = value ?? {};
        schedule();
      },
      refused("checkins"),
    );
  }

  for (const week of time.revealed) {
    if (subs.weeks.has(week.key) || waiting(week.key)) continue;
    subs.weeks.set(
      week.key,
      watchWeek(
        cid,
        week.key,
        (value) => {
          state.weekData[week.key] = value ?? {};
          schedule();
        },
        refused(week.key),
      ),
    );
  }

  const openKey = time.open?.key ?? null;
  if (subs.ownKey !== openKey) {
    subs.own?.();
    subs.own = null;
    subs.ownKey = null;
    state.ownOpen = undefined;
    state.ownKey = null;
  }
  if (openKey && !subs.own && !waiting("own")) {
    subs.ownKey = openKey;
    subs.own = watchOwnWeek(
      cid,
      openKey,
      me,
      (value) => {
        state.ownOpen = value ?? {};
        state.ownKey = openKey;
        schedule();
      },
      refused("own"),
    );
  }
}

// The challenge on screen: the one picked last, else one that is running.
function pickChallenge(now) {
  const ids = Object.keys(state.memberships ?? {}).sort();
  if (ids.includes(state.cid)) return state.cid;
  const stored = storage.get("pushboard:challenge");
  if (ids.includes(stored) && state.challenges[stored]) return stored;
  const readable = ids.filter((id) => state.challenges[id]);
  return readable.find((id) => timeline(weekList(state.challenges[id]), now).phase === "open") ?? readable[0] ?? null;
}

// ---------------------------------------------------------------------------
// From state to screen
// ---------------------------------------------------------------------------

function buildContext(now) {
  const cid = state.cid;
  const challenge = state.challenges[cid];
  if (!challenge) return null;
  const me = state.memberships[cid];
  const members = memberList(challenge, me);
  const weeks = weekList(challenge);
  const full = timeline(weeks, now);

  // A week counts as revealed on screen once its entries are here, so the
  // totals never show a revealed week as empty.
  const revealed = [];
  for (const week of full.revealed) {
    if (!(week.key in state.weekData)) break;
    revealed.push(week);
  }
  const ownReady = !full.open || state.ownKey === full.open.key;
  const ready = state.checkins !== undefined && revealed.length === full.revealed.length && ownReady;
  if (ready) state.booted = true;
  if (!state.booted) return null;

  const time = { ...full, revealed };
  return {
    cid,
    challenge,
    challenges: state.challenges,
    me,
    members,
    weeks,
    time,
    now,
    standings: standings(members, revealed, state.weekData),
    sources: challenge.source ? sourceBreakdown(members, revealed, state.weekData) : {},
    checkins: state.checkins ?? {},
    ownOpen: ownReady ? (state.ownOpen ?? {}) : {},
    weekData: state.weekData,
    ui: state.ui,
    user: state.user,
  };
}

let lastHtml = "";
let lastRoute = "";
let lastCtx = null;
// Where Settings goes back to: the screen its gear was tapped on.
let lastMain = "week";

// Re-renders only what changed, keeping the scroll position and the focus.
// Only the screen area (.view) scrolls, never the page.
function paint(screen, { tabs = "", glow = PLAIN_GLOW, title = "" } = {}) {
  root.style.setProperty("--glow", glow);
  document.title = title ? `${title} · pushboard` : "pushboard";
  const html = `<main class="view">${screen}</main>${tabs}`;
  if (html === lastHtml) return;
  const current = route();
  const sameRoute = current === lastRoute;
  const scroll = root.querySelector(".view")?.scrollTop ?? 0;
  const focus = focusSelector(document.activeElement);
  root.innerHTML = html;
  lastHtml = html;
  lastRoute = current;
  lastPages = null;
  if (sameRoute && scroll) root.querySelector(".view").scrollTop = scroll;
  if (focus) root.querySelector(focus)?.focus({ preventScroll: true });
}

// The html of each screen in the strip and of its tab bar, while it is up.
let lastPages = null;
let lastTabs = "";

const pager = createPager(root, {
  count: PAGES.length,
  go: (index) => {
    if (route() !== PAGES[index]) location.hash = `#${PAGES[index]}`;
  },
});

// Week, Board and History, side by side. Each screen keeps its own scroll
// position and is only re-rendered when it changed; the ones not on screen
// are inert, so taps, the keyboard and screen readers skip them.
function paintPages(screens, current, { tabs, glow, title }) {
  root.style.setProperty("--glow", glow);
  document.title = `${title} · pushboard`;
  let strip = root.querySelector(":scope > .pager > .pages");
  if (!lastPages || !strip) {
    const views = PAGES.map((id) => `<main class="view" data-page="${id}"></main>`).join("");
    root.innerHTML = `<div class="pager"><div class="pages">${views}</div></div>${tabs}`;
    strip = root.querySelector(".pages");
    lastPages = {};
    lastTabs = tabs;
    lastHtml = "";
    lastRoute = "";
  }
  const focused = document.activeElement;
  PAGES.forEach((id, i) => {
    if (lastPages[id] === screens[id]) return;
    const view = strip.children[i];
    const scroll = view.scrollTop;
    const focus = view.contains(focused) ? focusSelector(focused) : null;
    view.innerHTML = screens[id];
    lastPages[id] = screens[id];
    if (scroll) view.scrollTop = scroll;
    if (focus) view.querySelector(focus)?.focus({ preventScroll: true });
  });
  if (tabs !== lastTabs) {
    const bar = root.querySelector(":scope > .tabbar");
    const focus = bar.contains(focused) ? focusSelector(focused) : null;
    bar.outerHTML = tabs;
    lastTabs = tabs;
    if (focus) root.querySelector(`:scope > .tabbar ${focus}`)?.focus({ preventScroll: true });
  }
  pager.show(PAGES.indexOf(current));
}

function focusSelector(el) {
  if (!(el instanceof HTMLElement) || !root.contains(el)) return null;
  const attrs = ["action", "arg", "id", "week"]
    .filter((name) => el.dataset[name] !== undefined)
    .map((name) => `[data-${name}="${CSS.escape(el.dataset[name])}"]`)
    .join("");
  if (attrs) return attrs;
  const href = el.getAttribute("href");
  return href ? `a[href="${CSS.escape(href)}"]` : null;
}

function render(now) {
  lastCtx = null;
  if (state.fatal) return paint(renderError({ message: state.fatal }));
  if (state.user === undefined) return paint(renderLoading());
  if (!state.user) return paint(renderSignIn({ error: state.signInError, devAccounts: config?.emulator ? config.devAccounts : null }));
  if (state.memberships === undefined) return paint(renderLoading());
  const ids = Object.keys(state.memberships);
  if (!ids.length) return paint(renderNotMember({ email: state.user.email }));
  if (ids.some((id) => !(id in state.challenges))) return paint(renderLoading());

  const ctx = buildContext(now);
  if (!ctx) return paint(renderLoading());
  lastCtx = ctx;
  const id = route();
  const look = { glow: leaderInfo(ctx).glow, title: t(id) };
  if (id === "settings") {
    paint(renderSettings({ ...ctx, back: lastMain }), look);
    return ctx;
  }
  lastMain = id;
  paintPages({ week: renderWeek(ctx), board: renderBoard(ctx), history: renderHistory(ctx) }, id, { ...look, tabs: tabbar(id) });
  return ctx;
}

let pending = 0;
function schedule() {
  if (!pending) pending = setTimeout(update, 16);
}

function update() {
  clearTimeout(pending);
  pending = 0;
  const now = serverNow();
  try {
    if (state.user && state.memberships) {
      state.cid = pickChallenge(now);
      syncChallengeData(now);
    }
    const ctx = render(now);
    if (ctx) autoReveal(ctx);
  } catch (error) {
    console.error(error);
    state.fatal = error?.message ?? String(error);
    paint(renderError({ message: state.fatal }));
  }
}

// ---------------------------------------------------------------------------
// The clock: the countdown ticks, and a reveal or a new week re-renders
// ---------------------------------------------------------------------------

function timelineKey(now) {
  const challenge = state.challenges[state.cid];
  if (!challenge) return "";
  const time = timeline(weekList(challenge), now);
  return `${time.phase}|${time.revealed.length}|${time.open?.key ?? ""}`;
}

let lastTimeline = "";
function tick() {
  const now = serverNow();
  const key = timelineKey(now);
  if (key !== lastTimeline) {
    lastTimeline = key;
    update();
    return;
  }
  // Week sits next to the other screens and can be swiped into view, so its
  // countdown keeps ticking while another screen is up.
  if (!lastCtx || route() === "settings") return;
  const info = countdownInfo({ ...lastCtx, now });
  if (!info) return;
  for (const el of root.querySelectorAll("[data-countdown]")) {
    const value = info[el.dataset.countdown];
    if (el.textContent !== value) el.textContent = value;
    el.hidden = !value;
  }
}

// ---------------------------------------------------------------------------
// The reveal plays by itself once for every week nobody has seen on this
// device yet; History can replay any week.
// ---------------------------------------------------------------------------

const overlayOpen = () => document.body.classList.contains("reveal-open") || document.body.classList.contains("sheet-open");

function autoReveal(ctx) {
  if (overlayOpen() || document.hidden || route() === "settings") return;
  const last = ctx.time.revealed.at(-1);
  if (!last) return;
  const key = `pushboard:${ctx.cid}:seen`;
  const seen = storage.get(key);
  if (seen && seen >= last.key) return;
  storage.set(key, last.key);
  playReveal(ctx, last.key);
}

function playReveal(ctx, weekKey) {
  const index = ctx.time.revealed.findIndex((w) => w.key === weekKey);
  if (index < 0) return;
  openReveal({
    challenge: ctx.challenge,
    members: ctx.members,
    standings: ctx.standings,
    week: ctx.time.revealed[index],
    index,
    onBoard: () => {
      if (route() !== "board") location.hash = "#board";
    },
  });
}

// ---------------------------------------------------------------------------
// Writes. Firebase applies them on screen at once and sends them when it can;
// if the rules refuse one, a toast says so.
// ---------------------------------------------------------------------------

let toastTimer = 0;
function toast(message) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 5000);
}

async function save(write, { week, open }) {
  try {
    await write;
  } catch (error) {
    console.error(error);
    const zone = state.challenges[state.cid]?.timeZone;
    if (open && week.revealAt <= serverNow()) {
      toast(t("notSavedClosed", { n: week.n, time: timeLabel(week.revealAt, zone) }));
    } else {
      toast(t("notSaved"));
    }
  }
}

function newEntry(ctx) {
  const week = ctx.time.open;
  if (!week) return;
  const { cid, me } = ctx;
  openSheet({
    challenge: ctx.challenge,
    members: ctx.members,
    week,
    suggestions: suggestions(ctx),
    onSubmit: ({ amount, source }) =>
      save(addEntry({ cid, week: week.key, me, amount, source, checkedIn: Boolean(ctx.checkins[week.key]?.[me]) }), { week, open: true }),
  });
}

function changeEntry(ctx, weekKey, id) {
  const week = ctx.weeks.find((w) => w.key === weekKey);
  if (!week) return;
  const { cid, me } = ctx;
  const revealed = week.revealAt <= serverNow();
  const open = ctx.time.open?.key === weekKey;
  const entry = open ? state.ownOpen?.[id] : state.weekData[weekKey]?.[me]?.[id];
  if (!entry || (!revealed && !open)) return;
  openSheet({
    challenge: ctx.challenge,
    members: ctx.members,
    week,
    entry: { id, ...entry },
    revealed,
    suggestions: suggestions(ctx),
    onSubmit: ({ amount, source }) => save(editEntry({ cid, week: weekKey, me, id, amount, source, revealed }), { week, open }),
    onDelete: () => save(deleteEntry({ cid, week: weekKey, me, id, revealed }), { week, open }),
  });
}

function suggestions(ctx) {
  if (!ctx.challenge.source) return [];
  return sourceSuggestions([...ctx.time.revealed.map((w) => state.weekData[w.key]?.[ctx.me]), state.ownOpen]);
}

// ---------------------------------------------------------------------------
// Taps
// ---------------------------------------------------------------------------

function signInFailed(error) {
  const code = error?.code ?? "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
  console.error(error);
  state.signInError =
    code === "auth/popup-blocked"
      ? t("popupBlocked")
      : code === "auth/network-request-failed"
        ? t("offline")
        : t("signInFailed");
  schedule();
}

const actions = {
  "board-tab": (arg) => {
    state.ui.boardTab = arg;
    update();
  },
  "history-open": (arg) => {
    state.ui.historyOpen = arg;
    update();
  },
  "add-entry": (_, ctx) => ctx && newEntry(ctx),
  "edit-entry": (_, ctx, el) => ctx && changeEntry(ctx, el.dataset.week, el.dataset.id),
  "nothing-week": (_, ctx) => {
    const week = ctx?.time.open;
    if (week) save(checkIn({ cid: ctx.cid, week: week.key, me: ctx.me }), { week, open: true });
  },
  "undo-checkin": (_, ctx) => {
    const week = ctx?.time.open;
    if (week) save(undoCheckIn({ cid: ctx.cid, week: week.key, me: ctx.me }), { week, open: true });
  },
  replay: (arg, ctx) => ctx && playReveal(ctx, arg),
  "sign-in": () => {
    state.signInError = "";
    signInWithGoogle().catch(signInFailed);
  },
  "sign-in-dev": (arg) => signInForDevelopment(arg).catch(signInFailed),
  "sign-out": () => signOutUser(),
  // A popup with the account picker replaces the signed-in account.
  "switch-account": () => (config.emulator ? signOutUser() : signInWithGoogle().catch(signInFailed)),
  "set-language": (arg) => {
    setLanguage(arg);
    document.documentElement.lang = language();
    update();
  },
  "switch-challenge": (arg) => {
    state.cid = arg;
    storage.set("pushboard:challenge", arg);
    if (route() === "week") update();
    else location.hash = "#week";
  },
  reload: () => location.reload(),
};

root.addEventListener("click", (event) => {
  const el = event.target.closest("[data-action]");
  if (!el || !root.contains(el)) return;
  const action = actions[el.dataset.action];
  if (!action) return;
  event.preventDefault();
  action(el.dataset.arg, lastCtx, el);
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

// On the iPhone home screen the app covers the whole screen, but iOS lays it
// out a status bar's height too short (WebKit bug 237961): 100%, 100vh and
// inset: 0 all stop above the bottom edge. There the screen's own size is the
// right height for --screen. Everywhere else the CSS value stands.
function fitScreen() {
  if (!navigator.standalone) return;
  const portrait = innerHeight >= innerWidth;
  const short = Math.min(screen.width, screen.height);
  const long = Math.max(screen.width, screen.height);
  // Only when the app is as wide as the screen, not in a smaller iPad window.
  const fullScreen = innerWidth === (portrait ? short : long);
  document.documentElement.style.setProperty("--screen", fullScreen ? `${portrait ? long : short}px` : "");
}

// When the keyboard opens for an entry, iOS pans the whole screen up to make
// room, and the app and the sheet slide away with it. --pan moves them back
// by as much, and --visible fits the sheet into what is left above the
// keyboard (see .app and .sheet-layer in app.css). Only while typing, so
// zooming in with two fingers still works as usual.
function followKeyboard() {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const style = document.documentElement.style;
  const typing = document.activeElement?.matches?.("input, textarea") ?? false;
  const keyboard = typing && viewport.height < innerHeight - 120;
  if (typing && viewport.offsetTop > 0) style.setProperty("--pan", `${Math.round(viewport.offsetTop)}px`);
  else style.removeProperty("--pan");
  if (keyboard) style.setProperty("--visible", `${Math.round(viewport.height)}px`);
  else style.removeProperty("--visible");
}

async function boot() {
  document.documentElement.lang = language();
  fitScreen();
  addEventListener("resize", fitScreen);
  window.visualViewport?.addEventListener("resize", followKeyboard);
  window.visualViewport?.addEventListener("scroll", followKeyboard);
  document.addEventListener("focusin", followKeyboard);
  document.addEventListener("focusout", () => setTimeout(followKeyboard, 0));
  paint(renderLoading());
  try {
    config = (await import("../config.js")).default;
  } catch {
    config = null;
  }
  if (!config?.firebase) {
    paint(renderSetupMissing());
    return;
  }

  connect(config);

  // Local development: ?as=alice@example.com signs in as that made-up
  // account, so several people can be tried side by side.
  const as = config.emulator ? new URLSearchParams(location.search).get("as") : null;
  let triedAs = false;

  onUser((user) => {
    if (as && user?.email !== as && !triedAs) {
      triedAs = true;
      signInForDevelopment(as).catch((error) => {
        state.user = null;
        signInFailed(error);
      });
      return;
    }
    if (user?.uid === state.user?.uid && user) return;
    closeSheet();
    closeReveal();
    stopAll();
    state.user = user;
    state.signInError = "";
    if (user) {
      subs.memberships = watchMemberships(
        user.email,
        (value) => {
          state.memberships = value ?? {};
          syncChallenges();
          schedule();
        },
        () => {
          state.memberships = {};
          schedule();
        },
      );
    }
    update();
  });

  window.addEventListener("hashchange", () => {
    closeSheet();
    update();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) update();
  });
  setInterval(tick, 1000);
}

boot();
