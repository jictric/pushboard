// The screens before the app: loading, signing in, not a member, setup
// missing.

import { esc } from "../format.js";

function frame(body) {
  return `<section class="screen center">
    <div class="d wordmark">pushboard</div>
    ${body}
  </section>`;
}

export function renderLoading() {
  return frame(`<p class="hint" aria-live="polite">Loading…</p>`);
}

// In local development (tools/dev.mjs) there are made-up accounts to sign in
// with instead of Google.
export function renderSignIn({ error, devAccounts }) {
  const dev = devAccounts?.length
    ? `<div class="dev-accounts"><p class="hint">Local development: sign in as</p>${devAccounts
        .map((email) => `<button type="button" class="button outline small" data-action="sign-in-dev" data-arg="${esc(email)}">${esc(email)}</button>`)
        .join("")}</div>`
    : "";
  return frame(`
    <p class="tagline">A tiny leaderboard for friends who push each other.</p>
    <button type="button" class="button primary" data-action="sign-in">Sign in with Google</button>
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
    ${dev}`);
}

export function renderNotMember({ email }) {
  return frame(`
    <p class="tagline">You're signed in as ${esc(email)}, but this account isn't part of a challenge yet.</p>
    <p class="hint">Ask whoever set up pushboard to add this address.</p>
    <button type="button" class="button outline" data-action="switch-account">Use another account</button>`);
}

export function renderSetupMissing() {
  return frame(`
    <p class="tagline">This copy of pushboard isn't set up yet.</p>
    <p class="hint">config.js is missing. The README explains how to create it.</p>`);
}

export function renderError({ message }) {
  return frame(`
    <p class="tagline">Something went wrong.</p>
    <p class="hint">${esc(message)}</p>
    <button type="button" class="button outline" data-action="reload">Try again</button>`);
}
