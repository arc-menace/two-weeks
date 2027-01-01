# <img src="assets/app-icon/icon.png" alt="" width="40" align="absmiddle" /> two weeks

[two-weeks.net](https://two-weeks.net)

A local-first desktop app for running a job search. Track every application and its timeline, keep notes on
companies and contacts, build a journal of your work history, and write resumes and cover letters, with
optional help from an AI tool running on your own machine.

There are no accounts and no server. Everything lives in a SQLite file and a documents folder on your computer.

## What it does

- **Applications**: add a listing by pasting its link, then follow it on a timeline from saved to signed, with
  pay, people, documents, questions, and pros and cons. Import an existing spreadsheet, and export interviews
  to your calendar.
- **Home**: a week board with a weekly goal and what is waiting on you, plus a work search report.
- **Companies**: a page per company with its logo, profile, contacts and your applications there.
- **Journal**: work experience, highlights, education, skills and references, the source material for
  resumes. Fill it in by hand, from an existing resume, or through an AI interview.
- **Resumes and cover letters**: written in Markdown, rendered to PDF with pandoc and typst, with history and
  a link to the application each was sent with.
- **CLI**: a `two-weeks` command for the terminal and for AI agents, which installs with the app. On macOS, turn it on
  in Settings > Command line.
- **Browser extension** (in testing): a toolbar button for Chrome, Edge, Firefox and Safari that saves the job
  listing in the open tab. It isn't in any browser's store yet, so you load it yourself:
  [`docs/extension.md`](docs/extension.md) has the steps.

The user guide is in [`site/guide/`](site/guide/index.md), and [`docs/features.md`](docs/features.md) lists
every behavior.

### AI is optional

AI features are off until you turn them on. The app has no model and no API of its own: it runs a CLI you have
installed and signed in to yourself (Claude Code, Codex, GitHub Copilot or Antigravity) and never touches its
credentials. It can also use a local model, through Ollama or another server on your computer that speaks
OpenAI's API.
See [`docs/ai.md`](docs/ai.md).

### Privacy

The app goes online only for specific features, such as fetching a listing from a link you paste or looking up
a company. Anonymous crash reports and usage events are on by default; you can turn them off during setup or in
Settings. [`site/privacy.md`](site/privacy.md) lists every request the app makes and what it sends.

## Status

Beta. Installers for Windows, macOS and Linux are on the [download page](https://two-weeks.net/download) and
under [Releases](https://github.com/arc-menace/two-weeks/releases). On Windows, and on macOS when the app is in
the Applications folder, it downloads updates itself and installs them when you restart. On Linux it tells you
when a newer version is out and links to it.

Bugs and ideas are welcome as [issues](https://github.com/arc-menace/two-weeks/issues).

Using the CLI or an AI agent with two weeks? Say what you're doing with it in
[Show and tell](https://github.com/arc-menace/two-weeks/discussions/categories/show-and-tell).

When run from source, a database made by one commit may not open in a later one.

## Run from source

Requires **Node 24.15+**.

```bash
npm install
```

```bash
npm run tools:fetch
```

The fetch downloads the pinned pandoc and typst into `vendor/` for resume rendering. The app starts without
them, but Settings shows them as unavailable.

```bash
npm start
```

The app runs migrations on startup and seeds demo data into an empty dev database in `profiles/demo/`
(`TWOWEEKS_SEED=off` to skip, `on` to force).

```bash
npm start work
```

A name runs a dev profile in `profiles/<name>/` (gitignored, made on first use) with its own database,
images and other userData, unseeded and opening on onboarding. Any number of names work; delete the folder
to start one over. `npm run start:no-hmr work` combines it with the no-HMR run.

### Troubleshooting

On older Node the build fails with a misleading `Cannot use 'import.meta' outside a module`. If you see that
with the right Node installed, check the Node npm actually runs, since a `node` in a parent folder's
`node_modules/.bin` can shadow yours:

```bash
npm exec -- node -e "console.log(process.version)"
```

### Where the data lives

- Dev: everything (`two-weeks.db`, images, chats, Chromium state) is in the gitignored `profiles/<name>/`,
  `profiles/demo/` for plain `npm start`. drizzle-kit and `db:seed` default to the demo database. To start a
  profile over, quit the app and delete its folder; deleting only the database, take its `-wal` and `-shm` too,
  since SQLite can replay a WAL left behind into the new database.
- Packaged: everything is in Electron's `userData`. Set `DB_FILE_NAME=file:<path>` to point drizzle-kit at its
  `two-weeks.db` (or at another profile's).

## Development

Electron Forge, Vite, TypeScript, Vue 3, Tailwind with the app's own `ui/` components, Pinia, Drizzle +
libSQL, Vitest.

[`docs/docs.md`](docs/docs.md) is the index to structure and decisions, one file per area.
[`CODING_STANDARDS.md`](CODING_STANDARDS.md) and [`GLOSSARY.md`](GLOSSARY.md) cover conventions and terms, and
[`AGENTS.md`](AGENTS.md) holds the instructions for AI coding agents.

| Command                 | What it does                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| `npm start`             | run the app in dev (`npm start <name>` for a profile)                                             |
| `npm test`              | all tests (`-- --project main` or `renderer`)                                                     |
| `npm run test:smoke`    | the fast core subset, for iterating                                                               |
| `npm run test:e2e`      | builds the app and drives it in its own windows, on throwaway profiles                            |
| `npm run test:packaged` | starts the app `npm run make` packaged and checks it logs no errors                               |
| `npm run test:coverage` | tests with coverage, html in `coverage/`                                                          |
| `npm run typecheck`     | node and web projects                                                                             |
| `npm run lint`          | eslint                                                                                            |
| `npm run format`        | prettier (`format:check` to verify)                                                               |
| `npm run verify`        | everything CI checks, plus migration drift and a secrets scan (`-- --fast` skips tests and scan)  |
| `npm run db:generate`   | generate a migration from schema changes                                                          |
| `npm run db:migrate`    | apply migrations to the dev database by hand                                                      |
| `npm run db:studio`     | open drizzle studio                                                                               |
| `npm run db:seed`       | seed an empty db (`db:seed-force` appends anyway)                                                 |
| `npm run tools:fetch`   | download pandoc, typst and Node into `vendor/` (`-- --platform darwin --arch x64` for another target) |
| `npm run cli`           | the `two-weeks` command in dev (see [`docs/cli.md`](docs/cli.md))                                 |
| `npm run make`          | build installers (type-checks first)                                                              |

Use `npm test`, never bare `npx vitest`, which misses the config in `config/`.

`npm install` turns on a pre-commit hook that formats staged files, and a post-checkout hook that copies
`vendor/` into a new `git worktree` (`core.hooksPath=.githooks`). If `npm run verify` reports them off, run
`npm run prepare`. The secrets scan needs [gitleaks](https://github.com/gitleaks/gitleaks), which is not an npm
package: `winget install Gitleaks.Gitleaks` or `brew install gitleaks`.

CI runs typecheck, lint, format:check and test on every pull request and every push to main and dev. Run
`npm run verify` before opening a pull request.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Contributions need a signed [CLA](CLA.md), and everyone taking part
follows the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately as
[SECURITY.md](SECURITY.md) describes.

## License

AGPL-3.0-or-later. See [LICENSE](LICENSE). Third-party notices are in
[THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).
