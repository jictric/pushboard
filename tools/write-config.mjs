// ---------------------------------------------------------------------------
// Writes public/config.js from environment variables
//
// Cloudflare Pages runs this as the build command (see README), so the
// Firebase settings live in the Pages project and never in the repo.
//
//   FIREBASE_API_KEY        required
//   FIREBASE_AUTH_DOMAIN    required, like your-project.firebaseapp.com
//   FIREBASE_DATABASE_URL   required, the Realtime Database URL
//   FIREBASE_PROJECT_ID     required
//   FIREBASE_APP_ID         optional
//
//   node tools/write-config.mjs
// ---------------------------------------------------------------------------

import { writeFileSync } from "node:fs";

const FIELDS = [
  ["apiKey", "FIREBASE_API_KEY", true],
  ["authDomain", "FIREBASE_AUTH_DOMAIN", true],
  ["databaseURL", "FIREBASE_DATABASE_URL", true],
  ["projectId", "FIREBASE_PROJECT_ID", true],
  ["appId", "FIREBASE_APP_ID", false],
];

const firebase = {};
const missing = [];
for (const [field, name, required] of FIELDS) {
  const value = process.env[name]?.trim();
  if (value) firebase[field] = value;
  else if (required) missing.push(name);
}

if (missing.length) {
  console.error(`Missing environment variable${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`);
  console.error("Set them in the Cloudflare Pages project, see README.");
  process.exit(1);
}
if (!/^https:\/\/[^/]+/.test(firebase.databaseURL)) {
  console.error("FIREBASE_DATABASE_URL has to start with https://");
  process.exit(1);
}

const source = `// Written by tools/write-config.mjs from environment variables.\nexport default ${JSON.stringify({ firebase }, null, 2)};\n`;
writeFileSync(new URL("../public/config.js", import.meta.url), source);
console.log("Wrote public/config.js");
