// ---------------------------------------------------------------------------
// Firebase: sign-in, reading and writing
//
// The only file that talks to Firebase. Everything here goes through the
// database rules (database.rules.json): the app cannot read amounts before a
// reveal or write anything but its own entries, whatever this code does.
//
// Times that matter come from the server: the rules compare against the
// server clock, so the app uses the server clock too (serverNow).
// ---------------------------------------------------------------------------

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  connectDatabaseEmulator,
  getDatabase,
  onValue,
  push,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-database.js";

let auth = null;
let db = null;
let offset = 0;

export function connect(config) {
  const app = initializeApp(config.firebase);
  auth = getAuth(app);
  db = getDatabase(app);
  if (config.emulator) {
    // Local development, see tools/dev.mjs.
    const host = location.hostname;
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(db, host, 9000);
  }
  onValue(ref(db, ".info/serverTimeOffset"), (snapshot) => {
    offset = snapshot.val() ?? 0;
  });
}

export function serverNow() {
  return Date.now() + offset;
}

export function onUser(callback) {
  return onAuthStateChanged(auth, callback);
}

export function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  // Otherwise someone signed in with the wrong account can't switch.
  provider.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, provider);
}

// Emulator only: the auth emulator accepts a made-up Google account.
export function signInForDevelopment(email) {
  const token = JSON.stringify({ sub: email, email, email_verified: true });
  return signInWithCredential(auth, GoogleAuthProvider.credential(token));
}

export function signOutUser() {
  return signOut(auth);
}

// The key a membership is stored under: lower case, every "." as ",".
// The rules build the same key from the sign-in token.
export function emailKey(email) {
  return email.toLowerCase().replaceAll(".", ",");
}

// Each watch* calls back with the value whenever it changes and returns a
// function that stops watching. onError gets refused reads.
function watch(path, callback, onError) {
  return onValue(ref(db, path), (snapshot) => callback(snapshot.val()), onError);
}

export function watchMemberships(email, callback, onError) {
  return watch(`memberships/${emailKey(email)}`, callback, onError);
}

export function watchChallenge(cid, callback, onError) {
  return watch(`challenges/${cid}`, callback, onError);
}

export function watchCheckins(cid, callback, onError) {
  return watch(`checkins/${cid}`, callback, onError);
}

// A whole week, all members. Readable from its reveal on.
export function watchWeek(cid, week, callback, onError) {
  return watch(`entries/${cid}/${week}`, callback, onError);
}

// Your own entries of a week, also before the reveal.
export function watchOwnWeek(cid, week, me, callback, onError) {
  return watch(`entries/${cid}/${week}/${me}`, callback, onError);
}

function entryFields({ amount, source }) {
  return source === undefined ? { amount } : { amount, source };
}

// A new entry. The first entry of a week also writes the check-in, in the
// same write: the rules want the check-in before or with the entry.
export async function addEntry({ cid, week, me, amount, source, checkedIn }) {
  const id = push(ref(db, `entries/${cid}/${week}/${me}`)).key;
  const entry = { ...entryFields({ amount, source }), createdAt: serverTimestamp() };
  const write = (withCheckin) =>
    update(ref(db), {
      [`entries/${cid}/${week}/${me}/${id}`]: entry,
      ...(withCheckin && { [`checkins/${cid}/${week}/${me}`]: serverTimestamp() }),
    });
  try {
    await write(!checkedIn);
  } catch (error) {
    // The check-in was there after all, just not loaded yet: a check-in can
    // only be written once, so try again without it.
    if (checkedIn) throw error;
    await write(false);
  }
}

// After a reveal, changes are marked: editedAt, or removedAt instead of
// deleting. Before it, they leave no trace.
export function editEntry({ cid, week, me, id, amount, source, revealed }) {
  const fields = entryFields({ amount, source });
  return update(ref(db, `entries/${cid}/${week}/${me}/${id}`), revealed ? { ...fields, editedAt: serverTimestamp() } : fields);
}

export function deleteEntry({ cid, week, me, id, revealed }) {
  const path = `entries/${cid}/${week}/${me}/${id}`;
  return revealed ? update(ref(db, path), { removedAt: serverTimestamp() }) : remove(ref(db, path));
}

// "Nothing this week": a check-in without an entry, so the others still see
// the checkmark. It can be taken back while the week has no entries.
export function checkIn({ cid, week, me }) {
  return set(ref(db, `checkins/${cid}/${week}/${me}`), serverTimestamp());
}

export function undoCheckIn({ cid, week, me }) {
  return remove(ref(db, `checkins/${cid}/${week}/${me}`));
}
