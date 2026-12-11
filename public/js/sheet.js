// ---------------------------------------------------------------------------
// The sheet for adding, changing and removing an entry
//
// Built once when it opens and then left alone, so typing is never
// interrupted by the rest of the app re-rendering behind it.
// ---------------------------------------------------------------------------

import { esc, inputValue, parseAmount, timeLabel, weekdayLabel } from "./format.js";
import { t } from "./i18n.js";
import { ICONS } from "./ui.js";

let current = null;

export function closeSheet() {
  current?.close();
}

function joinNames(names) {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} ${t("and")} ${names.at(-1)}`;
}

function note({ challenge, members, week, entry, revealed }) {
  if (entry && revealed) return t("noteRevealed", { n: week.n });
  if (entry) return t("noteBefore");
  const zone = challenge.timeZone;
  const when = { weekday: weekdayLabel(week.revealAt, zone), time: timeLabel(week.revealAt, zone) };
  const others = members.filter((m) => !m.isMe).map((m) => m.name);
  if (!others.length) return t("noteAlone", { n: week.n, ...when });
  return t("noteOthers", { names: joinNames(others), count: others.length, ...when });
}

// onSubmit({ amount, source }) and onDelete() return promises; the sheet
// closes right away and the app reports a failed write.
export function openSheet({ challenge, members, week, entry = null, revealed = false, suggestions = [], onSubmit, onDelete }) {
  closeSheet();
  const opener = document.activeElement;
  const hasSource = Boolean(challenge.source);
  const placeholder = inputValue(0, challenge.decimals);

  const root = document.createElement("div");
  root.className = "sheet-layer";
  root.innerHTML = `
    <div class="sheet-backdrop" data-sheet="close"></div>
    <form class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" novalidate>
      <div class="grabber" aria-hidden="true"></div>
      <div class="sheet-head">
        <button type="button" class="link" data-sheet="close">${t("cancel")}</button>
        <h2 id="sheet-title">${entry ? t("changeEntry") : t("newEntry")}</h2>
        <span></span>
      </div>
      <div class="field">
        <label for="sheet-amount">${t("amount")}</label>
        <div class="amount-row">
          <input id="sheet-amount" class="d" name="amount" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="${esc(placeholder)}" value="${entry ? esc(inputValue(entry.amount, challenge.decimals)) : ""}">
          <span class="d unit">${esc(challenge.unit)}</span>
        </div>
      </div>
      ${
        hasSource
          ? `<div class="field">
        <label for="sheet-source">${esc(challenge.source.label)}</label>
        <input id="sheet-source" class="text-input" name="source" maxlength="40" autocomplete="off" enterkeyhint="done" placeholder="${esc(challenge.source.hint ?? "")}" value="${esc(entry?.source ?? "")}">
        ${suggestions.length ? `<div class="chips">${suggestions.slice(0, 6).map((s) => `<button type="button" class="chip-button" data-source="${esc(s)}">${esc(s)}</button>`).join("")}</div>` : ""}
      </div>`
          : ""
      }
      <p class="error" role="alert" hidden></p>
      <p class="sheet-note">${ICONS.lock}<span>${esc(note({ challenge, members, week, entry, revealed }))}</span></p>
      <button type="submit" class="button primary">${entry ? t("save") : t("addToWeek", { n: week.n })}</button>
      ${entry ? `<button type="button" class="link danger" data-sheet="delete">${revealed ? t("removeEntry") : t("deleteEntry")}</button>` : ""}
    </form>`;
  document.body.append(root);
  document.body.classList.add("sheet-open");

  const form = root.querySelector("form");
  const amount = root.querySelector("#sheet-amount");
  const source = root.querySelector("#sheet-source");
  const error = root.querySelector(".error");
  const deleteButton = root.querySelector('[data-sheet="delete"]');

  const showError = (message) => {
    error.textContent = message;
    error.hidden = !message;
  };

  const markChip = () => {
    const value = source?.value.trim().toLowerCase();
    root.querySelectorAll(".chip-button").forEach((chip) => {
      chip.classList.toggle("on", chip.dataset.source.toLowerCase() === value);
    });
  };
  markChip();

  const close = () => {
    document.removeEventListener("keydown", onKey);
    root.classList.add("closing");
    document.body.classList.remove("sheet-open");
    setTimeout(() => root.remove(), 180);
    current = null;
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };
  const onKey = (event) => {
    if (event.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey);

  let confirmDelete = false;
  root.addEventListener("click", (event) => {
    const target = event.target.closest("[data-sheet], [data-source]");
    if (!target) return;
    if (target.dataset.source !== undefined) {
      source.value = target.dataset.source;
      markChip();
      showError("");
      return;
    }
    if (target.dataset.sheet === "close") close();
    if (target.dataset.sheet === "delete") {
      if (!confirmDelete) {
        confirmDelete = true;
        target.textContent = revealed ? t("confirmRemove") : t("confirmDelete");
        return;
      }
      close();
      onDelete();
    }
  });
  source?.addEventListener("input", () => {
    markChip();
    showError("");
  });
  amount.addEventListener("input", () => showError(""));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const parsed = parseAmount(amount.value, challenge);
    if (parsed.error) {
      showError(parsed.error);
      amount.focus({ preventScroll: true });
      return;
    }
    let sourceValue;
    if (hasSource) {
      sourceValue = source.value.trim().replace(/\s+/g, " ");
      if (!sourceValue) {
        showError(t("sourceMissing", { label: challenge.source.label }));
        source.focus({ preventScroll: true });
        return;
      }
    }
    if (entry && parsed.value === entry.amount && (sourceValue ?? null) === (entry.source ?? null)) {
      close();
      return;
    }
    close();
    onSubmit({ amount: parsed.value, source: sourceValue });
  });

  // Straight to the keyboard for a new entry. This runs inside the tap that
  // opened the sheet, which iOS needs before it shows the keyboard.
  if (!entry) amount.focus({ preventScroll: true });
  current = { close };
  return close;
}
