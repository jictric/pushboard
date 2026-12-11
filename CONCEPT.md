# pushboard — Concept

A tiny, self-hosted leaderboard for friends who push each other.

## Why

When you work towards something alone, you usually quit after a few weeks because nobody notices.
With a friend tracking the same thing, you keep going. pushboard makes that visible: everyone logs
their progress, once a week the numbers are revealed, and the board shows who is ahead and what you
achieved together.

## First use case

"Side income 2027": two friends compete on who earns more on the side in 2027 (idea from an
Instagram reel). See the example challenge below. The app itself stays generic: the unit can be €,
km, books, reps, …

## Core concepts

### Challenge

- Name and short description
- Unit, e.g. `€` or `km`
- Decimal places of an amount: 0, 1 or 2, e.g. 2 for `€`, 1 for `km`, 0 for books
- Source: on or off. On, with its own label and hint, e.g. "Source" for side income. Off for a
  challenge like running, where entries are just distances
- Period: start and end, date and time
- Timezone, e.g. `Europe/Berlin`
- Weekly reveal time: weekday and time, e.g. Sunday 18:00
- Members, identified by their Google account email
- Rules: a short list of free-text rules shown in the app
- Score = sum of all entries of a member. The highest score leads: pushboard is made for goals
  where more is better (€, km, books). Goals where less is better are not supported.

### Entry

- Belongs to one member, one challenge and one week
- Amount (greater than 0, with as many decimals as the challenge allows) and, if the challenge has
  sources, a source (short text, e.g. "Tutoring", "Gardening")
- Any number of entries per week, so different sources stay separate
- The source field suggests sources the member used before, so the same source is spelled the same
  way and a per-source breakdown works

### Week

- A week ends at the reveal time (Sunday 18:00). Anything entered after that counts for the next
  week.
- Forgotten entries are simply added to the current week. That makes no difference for the total and
  means there is no date picker.
- New entries can only go into the current week.
- A challenge has a start and an end time. Where either falls in the middle of a week, that week is
  shorter, and the last week is revealed when the challenge ends. A part shorter than 24 hours gets
  no reveal of its own and joins the neighbouring week. The limit can be set per challenge.

## Reveal

- Until the reveal, other members only see a checkmark: "has logged this week". Never amounts.
- A "nothing this week" button logs a check-in without an amount, so the checkmark still appears.
- At the reveal time, all amounts of that week become visible to all members.
- Enforced by the database rules, not just hidden in the UI.

## Editing

- Members can edit and delete their own entries at any time.
- Before the reveal this leaves no trace.
- After the reveal, an edited entry shows an "edited" marker and a deleted entry stays visible as
  "removed". No penalty, just transparency between friends.

## Views

- The app opens on the current week: own entries and entry form, checkmarks of the other members,
  countdown to the reveal. Tabs in this order: Week, Board, History. A sideways swipe moves between
  them too, following the finger
- Board: total per member and gap to the leader, the combined total ("together we made …"), and
  behind tabs the cumulative line chart per member, the weeks won and the breakdown per source, per
  member
- Reveal: plays once on each device after every reveal time. The amounts count up side by side, the
  lower ones stop, the highest wins the week. A change of leader happens on screen. It can be
  replayed from the history.
- History of all revealed weeks and entries
- Settings: the challenge, its rules, other challenges, the language (English or German), sign out

## Look

- Dark, with white type. The only colour comes from the members: each has one, and whoever leads
  lights the top of the screen in theirs.
- Each member keeps one colour, the same on everyone's screen, so "the blue line" means the same
  person for all. You are listed first, in your own colour.
- Each view fits one phone screen without scrolling where possible.

## Example: first challenge

- Name: Side income 2027
- Unit: €, 2 decimals
- Source: on, labelled "Source"
- Period: Monday, January 4, 2027, 00:00 to Sunday, December 26, 2027, 18:00 (the last reveal),
  `Europe/Berlin`: 51 weeks
- Reveal: Sunday 18:00
- Members: 2
- Rules:
  1. Money from your regular job doesn't count.
  2. Every euro has to come from something you built or do independently.
  3. Revenue counts. If you put real money into a project (ads, materials, stock), enter only what is
     left after those costs. Small everyday costs like fuel don't count.

## Tech

- Plain HTML, CSS and JavaScript. No framework, no bundler.
- Firebase Realtime Database and Firebase Authentication with Google sign-in, the same approach as
  Kuerbissuppe.
- Live sync: changes by other members appear without reloading.
- Static hosting on Cloudflare Pages.
- Installable as a home-screen web app on iPhone (web app manifest and icons).
- Code, comments and README in English. The interface is English until someone switches it to German
  in the settings (per device). Names, rules and sources of a challenge stay as they were written.

## Security

All access rules live in the Realtime Database security rules, not only in the client:

- Only signed-in members with a verified email can read or write a challenge.
- Members write only their own entries and check-ins.
- Other members' amounts are readable only after that week's reveal time (server time).
  Checkmarks are readable right away.
- Timestamps come from the server.
- Basic validation: amount greater than 0 with a sane upper limit and the challenge's decimals, a
  source exactly when the challenge has sources, source length, no unknown fields.

Lesson from Kuerbissuppe: there, the rules allow everyone to read and the email allowlist only exists
in the client. pushboard must not do that.

## Public repo

- No personal data in the repo: no email addresses, no Firebase project config.
- Members and challenges live in the database. A challenge is set up directly in the database, e.g.
  via JSON import in the Firebase console, possibly generated by a small helper script.
- Firebase config: `config.example.js` is committed. The real `config.js` is gitignored locally and
  generated from environment variables when deploying to Cloudflare Pages.
- The README has a step-by-step setup: create a Firebase project, enable Google sign-in, deploy the
  rules, create a challenge, deploy to Cloudflare Pages, add to the home screen.

## Not in v1

- Expenses or negative entries
- Creating challenges in the UI (the data model supports multiple challenges; new ones are added
  directly in the database)
- Push reminders
- Receipts or photos, comments, stakes or penalties

## Later

- Expenses per source (net = revenue − costs), switchable per challenge
- Creating challenges in the UI
- Sunday reminder via push notification (iOS supports web push for home-screen web apps; needs a
  small scheduled sender)
- Maybe: reveal as soon as all members have logged, instead of waiting for the fixed time
