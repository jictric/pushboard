// ---------------------------------------------------------------------------
// The Firebase project this copy of pushboard talks to
//
// For your own copy: save this file as config.js next to it and fill in the
// values from the Firebase console (Project settings, General, Your apps,
// the web app). config.js is in .gitignore and never goes into the repo.
//
// On Cloudflare Pages, tools/write-config.mjs writes config.js from
// environment variables during the build instead (see README).
// ---------------------------------------------------------------------------

export default {
  firebase: {
    apiKey: "your-api-key",
    authDomain: "your-project.firebaseapp.com",
    databaseURL: "https://your-project-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "your-project",
    appId: "your-app-id",
  },
};
