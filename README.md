# pushboard

A tiny, self-hosted leaderboard for friends who push each other.

Everyone logs their progress during the week. The others see a checkmark right away, the amounts
are revealed once a week. See [CONCEPT.md](CONCEPT.md) for the idea and the decisions behind it.

Work in progress: the database rules and the challenge setup exist, the app does not yet.

## Development

Needs Node.js 20 or later and Java 21 or later (for the Firebase emulator).

```sh
npm install
npm test            # week table and database rules
```

- `database.rules.json`: every access check. Tested against the emulator in `test/rules.test.mjs`.
- `tools/new-challenge.mjs`: turns a challenge file into data for the database, see
  `challenges/side-income.example.json` (€, with sources) and `challenges/run-club.example.json`
  (km, one decimal, no source).

## License

MIT
