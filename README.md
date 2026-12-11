# pushboard

A tiny, self-hosted leaderboard for friends who push each other.

Everyone logs their progress during the week. The others see a checkmark right away, the amounts
are revealed once a week, with a short countdown and the numbers counting up side by side. The board
shows who leads, by how much, and what you made together. See [CONCEPT.md](CONCEPT.md) for the idea
and the decisions behind it.

It runs on Firebase (Realtime Database and Google sign-in) and any static host. Each group of
friends sets up their own copy, which takes about half an hour and stays within Firebase's free plan.

## Set up your own copy

You need a Google account, a GitHub account, a Cloudflare account, and Node.js 20 or later on your
computer.

### 1. Firebase project

1. Open the [Firebase console](https://console.firebase.google.com) and choose **Create a project**.
   Any name works. Google Analytics is not needed.
2. **Build > Realtime Database > Create database**. Pick a location near you (Belgium for Europe)
   and start in **locked mode**. The rules from this repo replace the locked rules in step 3.
3. **Build > Authentication > Get started**, then **Sign-in method > Google > Enable**. Choose a
   support email and save.
4. **Project settings** (the gear) **> General > Your apps**, choose the web icon `</>` and register
   an app. Firebase Hosting is not needed. Keep the page with the `firebaseConfig` values open; you
   need `apiKey`, `authDomain`, `databaseURL`, `projectId` and `appId` in step 5.

### 2. The code

Fork or clone this repo, then:

```sh
npm install
```

### 3. Database rules

Every access check lives in [database.rules.json](database.rules.json): who may read what, and that
amounts stay hidden until the reveal. Deploy them:

```sh
npx firebase login
npx firebase deploy --only database --project <project-id>
```

### 4. A challenge

Challenges and their members live in the database, not in the repo.

1. Copy an example: [challenges/side-income.example.json](challenges/side-income.example.json)
   (€, with sources) or [challenges/run-club.example.json](challenges/run-club.example.json)
   (km, one decimal, no source). Save it in `challenges/` under a new name, like
   `challenges/side-income-2027.json`. Everything in `challenges/` except the examples is ignored by
   git, so real email addresses stay on your computer.
2. Fill in the name, the period, the reveal time and the members. Each member signs in with the
   Google account of the email address given here.
3. Turn it into data for the database:

   ```sh
   npm run challenge -- challenges/side-income-2027.json
   ```

   This prints the week table and writes two files to `out/`.
4. For the first challenge, in the Firebase console: **Realtime Database > Data**, the menu `⋮` at
   the root, **Import JSON**, and pick `out/<id>.import.json`. An import replaces everything, so for
   any later challenge use the command the script prints instead.

### 5. Cloudflare Pages

1. In the [Cloudflare dashboard](https://dash.cloudflare.com): **Workers & Pages > Create > Pages >
   Import an existing Git repository**. Make sure it is **Pages**: the same menu also creates
   Workers, which don't work here (see [Troubleshooting](#troubleshooting)).
2. Connect your GitHub account and pick your copy of the repo. Cloudflare connects through the
   GitHub app **Cloudflare Workers and Pages**. If it has access to **Only select repositories**,
   your copy has to be in that list.
3. The project name sets the address, `https://<name>.pages.dev`. If the name is taken, Cloudflare
   adds something to it. Use the address Cloudflare actually shows from here on.
4. Build settings:
   - Production branch: `main`
   - Framework preset: **None**
   - Build command: `node tools/write-config.mjs`
   - Build output directory: `public`
5. Environment variables, from step 1.4:

   | Variable                | Value from `firebaseConfig` |
   | ----------------------- | --------------------------- |
   | `FIREBASE_API_KEY`      | `apiKey`                    |
   | `FIREBASE_AUTH_DOMAIN`  | `authDomain`                |
   | `FIREBASE_DATABASE_URL` | `databaseURL`               |
   | `FIREBASE_PROJECT_ID`   | `projectId`                 |
   | `FIREBASE_APP_ID`       | `appId`                     |

   Plain text variables are enough, they don't need to be secrets: the Firebase web config isn't
   secret, the database rules protect the data. The build writes the values into `public/config.js`,
   so they never end up in the repo. That also means a change only takes effect with the next build:
   after changing a variable, choose **Retry deployment** on the latest deployment.
6. **Save and Deploy**.
7. Check that it worked:
   - The build log ends with `Wrote public/config.js`.
   - `https://<name>.pages.dev/config.js` shows your Firebase values.
   - The start page shows **Sign in with Google**, not "This copy of pushboard isn't set up yet."
8. Back in Firebase: **Authentication > Settings > Authorized domains > Add domain**, and add
   `<name>.pages.dev` as Cloudflare shows it (and your own domain, if you add one later). Without
   it, Google sign-in is refused. Each deployment also has a preview address like
   `<hash>.<name>.pages.dev`. That is a domain of its own, so sign-in only works there if you add it
   too. For everyday use the main address is enough.

From then on every push to `main` deploys by itself, in a fork with your own changes too.

#### Troubleshooting

- **The site shows an old version, or the Pages dashboard says "This project is disconnected from
  your Git account".** Cloudflare has no access to your repo, so pushes don't start a build. On
  GitHub: **Settings > Applications > Installed GitHub Apps > Cloudflare Workers and Pages >
  Configure > Repository access**, and add your copy. Then push a new commit, an empty one if need be
  (`git commit --allow-empty -m "Deploy"`, then `git push`). **Retry deployment** only builds the
  same commit again, and Cloudflare doesn't catch up on pushes made while it had no access.
- **The build fails, and the project has a "Deploy command" (`npx wrangler deploy`) and no
  `*.pages.dev` address.** It was created as a Worker, not as a Pages project. Delete it and create it
  again as in step 1, through **Pages > Import an existing Git repository**.
- **The start page says "This copy of pushboard isn't set up yet."** There is no `config.js`, so the
  build command didn't run. Check that it is `node tools/write-config.mjs` (step 4), then choose
  **Retry deployment** on the latest deployment. If the build then fails and its log names missing
  environment variables, add them as in step 5 and retry.
- **Google sign-in is refused: "Signing in didn't work. Try again.", and the browser console shows
  `auth/unauthorized-domain`.** The address isn't one of Firebase's authorized domains. Add it as in
  step 8, exactly as it appears in the address bar.

### 6. On the iPhone

Open the app in Safari, tap **Share > Add to Home Screen**, then open it from the home screen and
sign in there once. The home-screen app keeps its own sign-in, separate from Safari.

## Development

Needs Node.js 20 or later and Java 21 or later (for the Firebase emulators).

```sh
npm install
npm run dev          # the app at http://localhost:5173, against the emulators
npm run dev:reveal   # the same, and the open week is revealed two minutes after the start
npm test             # app logic, week table and database rules
```

`npm run dev` needs no Firebase project. It starts the emulators with the real rules and fills them
with made-up people and two challenges twelve weeks in. Sign in as one of them on the sign-in
screen, or open `http://localhost:5173/?as=bob@example.com`; two windows show both sides at once.

- `public/`: the app. Plain HTML, CSS and JavaScript modules, no build step.
  - `js/data.js` is the only file that talks to Firebase.
  - `js/model.js` works out the board from the raw data. No DOM, tested in `test/model.test.mjs`.
  - `js/views/` renders the screens, `js/sheet.js` the entry form, `js/reveal.js` the reveal.
  - `js/i18n.js` holds every text of the interface, in English and German.
- `database.rules.json`: every access check. Tested against the emulator in `test/rules.test.mjs`.
- `tools/new-challenge.mjs`: turns a challenge file into data for the database.
- `tools/write-config.mjs`: writes `public/config.js` from environment variables when deploying.
- `tools/dev.mjs`: the local development setup.

Fonts: [Big Shoulders](https://fonts.google.com/specimen/Big+Shoulders) and
[Inter Tight](https://fonts.google.com/specimen/Inter+Tight), served from `public/fonts/` under the
SIL Open Font License.

## License

MIT
