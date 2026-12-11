// ---------------------------------------------------------------------------
// The sheet for adding, changing and removing an entry
//
// Built once when it opens and then left alone, so typing is never
// interrupted by the rest of the app re-rendering behind it.
// ---------------------------------------------------------------------------

import { dayLabel, esc, inputValue, parseAmount, timeLabel } from "./format.js";
import { ICONS } from "./ui.js";

let current = null;

export function closeSheet() {
  current?.close();
}

function joinNames(names) {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function note({ challenge, members, week, entry, revealed }) {
  if (entry && revealed) return `Week ${week.n} is revealed. The others will see that you changed this entry.`;
  if (entry) return "Changes before the reveal leave no trace.";
  const zone = challenge.timeZone;
  const when = `${dayLabel(week.revealAt, zone).split(" ")[0]} at ${timeLabel(week.revealAt, zone)}`;
  const others = members.filter((m) => !m.isMe).map((m) => m.name);
  if (!others.length) return `Counts for week ${week.n}, revealed ${when}.`;
  const verb = others.length === 1 ? "sees" : "see";
  return `${joinNames(others)} ${verb} a checkmark now and the ${others.length === 1 ? "amount" : "numbers"} on ${when}.`;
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
        <button type="button" class="link" data-sheet="close">Cancel</button>
        <h2 id="sheet-title">${entry ? "Change entry" : "New entry"}</h2>
        <span></span>
      </div>
      <div class="field">
        <label for="sheet-amount">Amount</label>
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
      <button type="submit" class="button primary">${entry ? "Save" : `Add to week ${week.n}`}</button>
      ${entry ? `<button type="button" class="link danger" data-sheet="delete">${revealed ? "Remove entry" : "Delete entry"}</button>` : ""}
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
        target.textContent = revealed ? "Tap again to remove. It stays visible as removed." : "Tap again to delete";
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
      amount.focus();
      return;
    }
    let sourceValue;
    if (hasSource) {
      sourceValue = source.value.trim().replace(/\s+/g, " ");
      if (!sourceValue) {
        showError(`Enter a ${challenge.source.label.toLowerCase()}.`);
        source.focus();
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
  if (!entry) amount.focus();
  current = { close };
  return close;
}
