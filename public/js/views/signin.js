// The screens before the app: loading, signing in, not a member, setup
// missing.

import { esc } from "../format.js";
import { t } from "../i18n.js";

function frame(body) {
  return `<section class="screen center">
    <div class="d wordmark">pushboard</div>
    ${body}
  </section>`;
}

export function renderLoading() {
  return frame(`<p class="hint" aria-live="polite">${t("loading")}</p>`);
}

// In local development (tools/dev.mjs) there are made-up accounts to sign in
// with instead of Google.
export function renderSignIn({ error, devAccounts }) {
  const dev = devAccounts?.length
    ? `<div class="dev-accounts"><p class="hint">${t("devSignIn")}</p>${devAccounts
        .map((email) => `<button type="button" class="button outline small" data-action="sign-in-dev" data-arg="${esc(email)}">${esc(email)}</button>`)
        .join("")}</div>`
    : "";
  return frame(`
    <p class="tagline">${t("tagline")}</p>
    <button type="button" class="button primary" data-action="sign-in">${t("signIn")}</button>
    ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
    ${dev}`);
}

export function renderNotMember({ email }) {
  return frame(`
    <p class="tagline">${esc(t("notMember", { email }))}</p>
    <p class="hint">${t("askOwner")}</p>
    <button type="button" class="button outline" data-action="switch-account">${t("otherAccount")}</button>`);
}

export function renderSetupMissing() {
  return frame(`
    <p class="tagline">${t("setupMissing")}</p>
    <p class="hint">${t("setupHint")}</p>`);
}

export function renderError({ message }) {
  return frame(`
    <p class="tagline">${t("wentWrong")}</p>
    <p class="hint">${esc(message)}</p>
    <button type="button" class="button outline" data-action="reload">${t("tryAgain")}</button>`);
}
