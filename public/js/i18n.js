// ---------------------------------------------------------------------------
// The interface language: English or German
//
// Picked in the settings and kept per device, English until then. What comes
// from the challenge (its name, rules, members and sources) stays as it was
// written. Dates follow the language, numbers the device (see format.js).
//
// No DOM needed, so format.js and the tests can import it in Node.
// ---------------------------------------------------------------------------

const KEY = "pushboard:language";
const LOCALES = { en: "en-GB", de: "de-DE" };

export const LANGUAGES = [
  ["en", "English"],
  ["de", "Deutsch"],
];

function stored() {
  try {
    return globalThis.localStorage?.getItem(KEY);
  } catch {
    return null;
  }
}

let current = stored() === "de" ? "de" : "en";

export function language() {
  return current;
}

// For dates and times.
export function dateLocale() {
  return LOCALES[current];
}

export function setLanguage(lang) {
  if (!(lang in LOCALES)) return;
  current = lang;
  try {
    globalThis.localStorage?.setItem(KEY, lang);
  } catch {
    // Private browsing: the choice lasts until the page is closed.
  }
}

const en = {
  // Tabs and screens
  week: "Week",
  board: "Board",
  history: "History",
  settings: "Settings",
  sections: "Sections",
  you: "You",

  // The leader pill and the lead in the reveal
  nothingRevealed: "Nothing revealed yet",
  nothingLoggedYet: "Nothing logged yet",
  soFar: ({ amount }) => `${amount} so far`,
  leadsBy: ({ name, me, gap }) => `${name} ${me ? "lead" : "leads"} by ${gap}`,
  tiedForLead: "Tied for the lead",
  allSquare: "All square",
  allSquareAt: ({ amount }) => `All square at ${amount}`,
  takesLead: ({ name, me }) => `${name} ${me ? "take" : "takes"} the lead`,
  newLeader: ({ name, gap }) => `New leader: ${name}, by ${gap}`,

  // Week
  weekN: ({ n }) => `Week ${n}`,
  days: ({ n }) => `${n} ${n === 1 ? "day" : "days"}`,
  andRest: ({ hms }) => `and ${hms}`,
  countdownIn: ({ starting }) => (starting ? "Starts in" : "Reveal in"),
  countdownAt: ({ starting, tomorrow, time }) => `${starting ? "Starts" : "Reveal"} ${tomorrow ? "tomorrow" : "today"} at ${time}`,
  logged: "Logged",
  notYet: "Not yet",
  entry: "Entry",
  addEntry: "Add entry",
  yourWeek: "Your week",
  onlyYou: "Only you can see this until the reveal",
  nothingThisWeek: "Nothing this week",
  checkmarkSeen: "The others see your checkmark. Changed your mind?",
  undo: "Undo",
  forgot: "Forgot something from last week? Add it now, it counts for this week.",
  over: "It's over",
  overHint: ({ day }) => `The last week was revealed on ${day}. The board has the final standings.`,
  finalBoard: "See the final board",
  entriesOpen: ({ day, time }) => `Entries open on ${day} at ${time}.`,

  // Board
  leads: "Leads",
  together: "Together",
  inWeek: ({ n, best }) => `in week ${n}${best ? ", best yet" : ""}`,
  boardEmpty: "The board fills up with every reveal.",
  firstRevealAt: ({ day, time }) => `The first reveal is on ${day} at ${time}.`,
  total: "Total",
  weeksWon: "Weeks won",
  weeksWonLower: "weeks won",
  sources: "Sources",
  chartTotal: ({ weeks }) => `Running total per person, week 1 to ${weeks}`,
  chartWon: "Winner of each week, and by how much",
  weekWinner: ({ n, name }) => `Week ${n}: ${name}`,
  weekNobody: ({ n }) => `Week ${n}: nobody`,
  nothingYet: "Nothing yet",
  more: ({ n }) => `+${n} more`,

  // History
  removed: "Removed",
  edited: "Edited",
  wonTheWeek: "Won the week",
  replayReveal: "Replay the reveal",
  nothing: "Nothing",
  won: ({ name, me }) => `${name} won`,
  nobodyWon: "Nobody won",
  showWeek: ({ n }) => `Show week ${n}`,
  historyEmpty: "Revealed weeks show up here.",
  firstRevealOn: ({ day }) => `The first reveal is on ${day}.`,

  // Settings
  challenge: "Challenge",
  period: ({ from, to, weeks, weekday, time }) =>
    `${from} to ${to}, ${weeks} ${weeks === 1 ? "week" : "weeks"}. Revealed every ${weekday} at ${time}.`,
  otherChallenges: "Your other challenges",
  show: "Show",
  rules: "The rules",
  language: "Language",
  account: "Account",
  signOut: "Sign out",

  // Before the app
  loading: "Loading…",
  devSignIn: "Local development: sign in as",
  tagline: "A tiny leaderboard for friends who push each other.",
  signIn: "Sign in with Google",
  notMember: ({ email }) => `You're signed in as ${email}, but this account isn't part of a challenge yet.`,
  askOwner: "Ask whoever set up pushboard to add this address.",
  otherAccount: "Use another account",
  setupMissing: "This copy of pushboard isn't set up yet.",
  setupHint: "config.js is missing. The README explains how to create it.",
  wentWrong: "Something went wrong.",
  tryAgain: "Try again",
  popupBlocked: "The sign-in window was blocked. Allow pop-ups for this page and try again.",
  offline: "No connection. Try again when you're online.",
  signInFailed: "Signing in didn't work. Try again.",

  // Saving
  notSavedClosed: ({ n, time }) => `Not saved: week ${n} closed at ${time}. Add it again and it counts for this week.`,
  notSaved: "Not saved. Check your connection and try again.",

  // The entry sheet
  and: "and",
  noteRevealed: ({ n }) => `Week ${n} is revealed. The others will see that you changed this entry.`,
  noteBefore: "Changes before the reveal leave no trace.",
  noteAlone: ({ n, weekday, time }) => `Counts for week ${n}, revealed ${weekday} at ${time}.`,
  noteOthers: ({ names, count, weekday, time }) =>
    `${names} ${count === 1 ? "sees" : "see"} a checkmark now and the ${count === 1 ? "amount" : "numbers"} on ${weekday} at ${time}.`,
  cancel: "Cancel",
  changeEntry: "Change entry",
  newEntry: "New entry",
  amount: "Amount",
  save: "Save",
  addToWeek: ({ n }) => `Add to week ${n}`,
  removeEntry: "Remove entry",
  deleteEntry: "Delete entry",
  confirmRemove: "Tap again to remove. It stays visible as removed.",
  confirmDelete: "Tap again to delete",
  sourceMissing: ({ label }) => `Enter a ${label.toLowerCase()}.`,

  // Amounts as typed
  enterAmount: "Enter an amount.",
  enterNumber: "Enter a number, like 12,50.",
  noThousands: "Leave out the thousands separator, like 1000.",
  wholeNumbers: "Whole numbers only.",
  maxDecimals: ({ n }) => `At most ${n} decimal place${n === 1 ? "" : "s"}.`,
  moreThanZero: "Enter more than 0.",
  maxAmount: ({ amount }) => `At most ${amount} per entry.`,

  // The reveal
  revealOf: ({ n }) => `Reveal of week ${n}`,
  skip: "Skip",
  numbersIn: "The numbers are in.",
  whoTook: ({ n }) => `Who took week ${n}?`,
  revealed: "Revealed",
  thisWeek: "This week",
  togetherThisWeek: "Together this week",
  overall: "Overall",
  chartAdding: ({ n }) => `Running total per person, week ${n} being added`,
  seeBoard: "See the board",
  replay: "Replay",
  tied: "Tied",
  winsWeek: ({ n }) => `Wins week ${n}`,
  nothingLogged: "Nothing logged",
  final: "Final",
  stillCounting: "Still counting",
  summary: ({ n, parts, winner, me }) =>
    `Week ${n}: ${parts}. ${winner ? `${winner} ${me ? "win" : "wins"} the week.` : "Nobody wins the week."}`,
};

const de = {
  week: "Woche",
  board: "Tabelle",
  history: "Verlauf",
  settings: "Einstellungen",
  sections: "Bereiche",
  you: "Du",

  nothingRevealed: "Noch nichts aufgedeckt",
  nothingLoggedYet: "Noch nichts eingetragen",
  soFar: ({ amount }) => `${amount} bisher`,
  leadsBy: ({ name, me, gap }) => (me ? `Du führst mit ${gap}` : `${name} führt mit ${gap}`),
  tiedForLead: "Gleichstand an der Spitze",
  allSquare: "Gleichstand",
  allSquareAt: ({ amount }) => `Gleichstand bei ${amount}`,
  takesLead: ({ name, me }) => (me ? "Du gehst in Führung" : `${name} geht in Führung`),
  newLeader: ({ name, gap }) => `Neu vorne: ${name}, mit ${gap}`,

  weekN: ({ n }) => `Woche ${n}`,
  days: ({ n }) => `${n} ${n === 1 ? "Tag" : "Tage"}`,
  andRest: ({ hms }) => `und ${hms}`,
  countdownIn: ({ starting }) => (starting ? "Start in" : "Auflösung in"),
  countdownAt: ({ starting, tomorrow, time }) => `${starting ? "Start" : "Auflösung"} ${tomorrow ? "morgen" : "heute"} um ${time} Uhr`,
  logged: "Erledigt",
  notYet: "Noch nicht",
  entry: "Eintrag",
  addEntry: "Eintragen",
  yourWeek: "Deine Woche",
  onlyYou: "Bis zur Auflösung siehst nur du das",
  nothingThisWeek: "Nichts diese Woche",
  checkmarkSeen: "Die anderen sehen deinen Haken. Doch anders?",
  undo: "Rückgängig",
  forgot: "Etwas aus der letzten Woche vergessen? Trag es jetzt ein, es zählt für diese Woche.",
  over: "Vorbei",
  overHint: ({ day }) => `Die letzte Woche wurde am ${day} aufgedeckt. Die Tabelle zeigt den Endstand.`,
  finalBoard: "Zum Endstand",
  entriesOpen: ({ day, time }) => `Eintragen geht ab ${day}, ${time} Uhr.`,

  leads: "Vorne",
  together: "Zusammen",
  inWeek: ({ n, best }) => `in Woche ${n}${best ? ", Rekord" : ""}`,
  boardEmpty: "Mit jeder Auflösung füllt sich die Tabelle.",
  firstRevealAt: ({ day, time }) => `Die erste Auflösung ist am ${day} um ${time} Uhr.`,
  total: "Gesamt",
  weeksWon: "Wochensiege",
  weeksWonLower: "Wochensiege",
  sources: "Quellen",
  chartTotal: ({ weeks }) => `Laufende Summe pro Person, Woche 1 bis ${weeks}`,
  chartWon: "Sieger jeder Woche und mit wie viel Vorsprung",
  weekWinner: ({ n, name }) => `Woche ${n}: ${name}`,
  weekNobody: ({ n }) => `Woche ${n}: niemand`,
  nothingYet: "Noch nichts",
  more: ({ n }) => `+${n} weitere`,

  removed: "Entfernt",
  edited: "Geändert",
  wonTheWeek: "Woche gewonnen",
  replayReveal: "Auflösung nochmal ansehen",
  nothing: "Nichts",
  won: ({ name, me }) => (me ? "Du hast gewonnen" : `${name} hat gewonnen`),
  nobodyWon: "Niemand hat gewonnen",
  showWeek: ({ n }) => `Woche ${n} zeigen`,
  historyEmpty: "Aufgedeckte Wochen erscheinen hier.",
  firstRevealOn: ({ day }) => `Die erste Auflösung ist am ${day}.`,

  challenge: "Challenge",
  period: ({ from, to, weeks, weekday, time }) =>
    `${from} bis ${to}, ${weeks} ${weeks === 1 ? "Woche" : "Wochen"}. Aufgelöst wird jeden ${weekday} um ${time} Uhr.`,
  otherChallenges: "Deine anderen Challenges",
  show: "Anzeigen",
  rules: "Die Regeln",
  language: "Sprache",
  account: "Konto",
  signOut: "Abmelden",

  loading: "Lädt…",
  devSignIn: "Lokale Entwicklung: anmelden als",
  tagline: "Eine kleine Rangliste für Freunde, die sich gegenseitig anspornen.",
  signIn: "Mit Google anmelden",
  notMember: ({ email }) => `Du bist als ${email} angemeldet, aber dieses Konto ist noch in keiner Challenge.`,
  askOwner: "Bitte die Person, die pushboard eingerichtet hat, diese Adresse hinzuzufügen.",
  otherAccount: "Anderes Konto verwenden",
  setupMissing: "Diese pushboard-Kopie ist noch nicht eingerichtet.",
  setupHint: "config.js fehlt. Wie man sie anlegt, steht in der README.",
  wentWrong: "Etwas ist schiefgelaufen.",
  tryAgain: "Nochmal versuchen",
  popupBlocked: "Das Anmeldefenster wurde blockiert. Erlaube Pop-ups für diese Seite und versuch es nochmal.",
  offline: "Keine Verbindung. Versuch es nochmal, wenn du online bist.",
  signInFailed: "Die Anmeldung hat nicht geklappt. Versuch es nochmal.",

  notSavedClosed: ({ n, time }) => `Nicht gespeichert: Woche ${n} wurde um ${time} Uhr geschlossen. Trag es nochmal ein, dann zählt es für diese Woche.`,
  notSaved: "Nicht gespeichert. Prüf deine Verbindung und versuch es nochmal.",

  and: "und",
  noteRevealed: ({ n }) => `Woche ${n} ist schon aufgedeckt. Die anderen sehen, dass du diesen Eintrag geändert hast.`,
  noteBefore: "Änderungen vor der Auflösung hinterlassen keine Spur.",
  noteAlone: ({ n, weekday, time }) => `Zählt für Woche ${n}, aufgedeckt wird am ${weekday} um ${time} Uhr.`,
  noteOthers: ({ names, count, weekday, time }) =>
    `${names} ${count === 1 ? "sieht" : "sehen"} jetzt einen Haken und am ${weekday} um ${time} Uhr ${count === 1 ? "den Betrag" : "die Zahlen"}.`,
  cancel: "Abbrechen",
  changeEntry: "Eintrag ändern",
  newEntry: "Neuer Eintrag",
  amount: "Betrag",
  save: "Speichern",
  addToWeek: ({ n }) => `Zu Woche ${n} hinzufügen`,
  removeEntry: "Eintrag entfernen",
  deleteEntry: "Eintrag löschen",
  confirmRemove: "Nochmal tippen zum Entfernen. Er bleibt als entfernt sichtbar.",
  confirmDelete: "Nochmal tippen zum Löschen",
  sourceMissing: ({ label }) => `${label} fehlt.`,

  enterAmount: "Gib einen Betrag ein.",
  enterNumber: "Gib eine Zahl ein, z. B. 12,50.",
  noThousands: "Ohne Tausenderpunkt, z. B. 1000.",
  wholeNumbers: "Nur ganze Zahlen.",
  maxDecimals: ({ n }) => `Höchstens ${n} Nachkommastelle${n === 1 ? "" : "n"}.`,
  moreThanZero: "Gib mehr als 0 ein.",
  maxAmount: ({ amount }) => `Höchstens ${amount} pro Eintrag.`,

  revealOf: ({ n }) => `Auflösung von Woche ${n}`,
  skip: "Überspringen",
  numbersIn: "Die Zahlen sind da.",
  whoTook: ({ n }) => `Wer holt sich Woche ${n}?`,
  revealed: "Aufgedeckt",
  thisWeek: "Diese Woche",
  togetherThisWeek: "Zusammen diese Woche",
  overall: "Gesamt",
  chartAdding: ({ n }) => `Laufende Summe pro Person, Woche ${n} kommt dazu`,
  seeBoard: "Zur Tabelle",
  replay: "Nochmal",
  tied: "Gleichstand",
  winsWeek: () => "Wochensieg",
  nothingLogged: "Nichts eingetragen",
  final: "Fertig",
  stillCounting: "Zählt noch",
  summary: ({ n, parts, winner, me }) =>
    `Woche ${n}: ${parts}. ${winner ? (me ? "Du gewinnst die Woche." : `${winner} gewinnt die Woche.`) : "Niemand gewinnt die Woche."}`,
};

export const STRINGS = { en, de };

// t("leadsBy", { name, me, gap }): the text in the current language.
export function t(key, vars) {
  const value = STRINGS[current][key] ?? en[key];
  if (value === undefined) throw new Error(`No text for "${key}"`);
  return typeof value === "function" ? value(vars ?? {}) : value;
}
