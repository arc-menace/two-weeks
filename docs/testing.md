# Testing

- `config/vitest.config.mts` has three projects: `main` (node, `test/main/**` and `test/shared/**`, the pure
  `src/shared` rules), `main-disk` (node, like `main`, for the documents and render suites, see Under load) and `renderer`
  (jsdom, `test/renderer/**`). `npm run test:coverage` writes html to `coverage/` and fails under the floors in
  `coverage.thresholds` (sc-685): global, plus per folder, high for `src/shared`, `src/main` and `src/db`, lower
  for components and pages. CI runs it on pushes to main only, since it takes ~1.8x as long as `npm test`. To
  raise a floor, run it, read the folder's numbers (`--coverage.reporter=json-summary` for per-file totals) and
  set the floor 1-2 points under them, so a parallel branch removing a tested file doesn't fail main.
- `test/main/helpers/` — `db.ts` (`setupTestDb()`: a real migrated temp-file DB per test file, wiped before
  each test, `synchronous = OFF` since fsync per commit was most of the suite's time), `factories.ts` (`make*`, every field defaulted, inserting through drizzle),
  `globalSetup.ts` (per-pid temp dir, safe across worktrees). Electron-dependent files `vi.mock('electron')`.
  `clock.ts`: `clockSetup.ts` gives every main test a fresh clock (`src/db/clock.ts`); `useFakeClock(at)` stamps
  rows at a chosen time instead of faking `Date`, and starts fresh, so it can go back where a running clock wouldn't.
- `test/renderer/extension/` — the browser extension's plain scripts, run from their files with a fake
  `browser` (`harness.ts`); here for jsdom, though they share nothing with the renderer. What a real Chrome and
  Edge do is `npm run extension:check`, run by hand (`extension.md`).
- `test/renderer/helpers/` — `fakeApi()` (a `window.api` of `vi.fn()`s derived from the contract, plus
  `emit()` for events), `build*` in-memory models, `usePiniaPerTest()` (a fresh pinia with the user loaded, as `initStore()` leaves it before any page mounts), `seedApplicationTrackers()` (trackers
  with the searches and companies they join), `home.ts` (`useHomeClock()` and a seeded search, for suites
  that read the shared clock and the stores; it fakes only `Date` and intervals, since `flushPromises` waits
  on a real timer), `popover.ts` (`openPopover()` sends a popover the events of a real open, which jsdom
  lacks, and `openConfirms()` opens every `ConfirmButton` prompt in a wrapper: their content is built on open).
- A store action called from a timer makes its own pinia active again, even an earlier test's: the "Saving…"
  hold (`saveStatus.ts`, 500ms) did, so a later test's `useDeviceSettingsStore()` after an await set the old
  store (sc-711). So a store's timers live in the store and call its functions unwrapped, as `saveStatus.ts`
  now does (sc-728), never a wrapped action or module-level state.
- End-to-end tests (sc-355): `npm run test:e2e` builds the app and drives it with Playwright (`test/e2e/`,
  `config/playwright.config.ts`), outside `npm test`, the smoke subset and verify. They are for core paths through
  the real window, preload, handlers and database; a rule or an edge case belongs in vitest.
  - `scripts/e2e-build.mts` makes the production bundles in `.e2e/`, not Forge's `.vite/`, which a running
    `npm start` uses. After changing only a test, skip the build (~5s):
    `npx playwright test --config config/playwright.config.ts <file>`.
  - It runs unpackaged, since the fuses of a packaged build refuse the debugger Playwright needs. `import.meta.env.DEV`
    is false in it, so the page behaves as packaged (the onboarding redirect); `app.isPackaged` is false in main.
  - Import `test` from `fixtures.ts`. Its `app` (`testApp.ts`) is a running app on its own temporary profile;
    `test.use({ start })` picks `fresh` (default), `blank` or `seeded`. `app.page` is the window,
    `app.relaunch()` proves something was saved, and `site.serve()` stands in for a job board.
    `app.launchHeadless()` starts it as the CLI does, and `app.cli()` runs a `two-weeks` command against it.
    `headless.spec.ts` starts it with the CLI's flag and with beta 7's `--headless`; the second was seen to catch a
    lost `dropChromiumHeadless` on Windows only, and CI runs it on Linux.
  - `launcher.cjs` starts the app with main's `fetch` limited to this machine and DNS lookups failing, and records
    what would open in the browser or another app. A new way for main to reach the network needs a stub there.
    No AI CLI (or Ollama on its default port) is ever found, since it would run signed in as whoever runs the tests, and
    starting any program outside `vendor/` throws and fails the test. File dialogs answer what the test set with `answerSaveDialog` / `answerOpenDialog`.
    With `TWOWEEKS_E2E_PICTURES_AT`, set only for the guide's pictures (build.md, "Pictures in the guide"), it also starts
    the clock at that moment, draws at 2x and leaves company profiles as seeded.
  - A test fails on any `console.error` or uncaught error from launch to exit, in the window or main (the launcher
    writes them to a file, as Playwright isn't connected for all of it), a quit that hangs or a nonzero exit code. One that provokes
    an error names it with `app.allowError()`. A failed test leaves `main.log` and a picture of the window as files in
    `.e2e-results/`, which CI uploads.
  - Find things by role, label or text, as a user would. The kit's checkboxes are hidden inside their label, so
    click the label's text. No retries and no sleeps: wait with `expect(locator)`.
    A closed dialog stays in the page, so a `getByLabel` its fields share finds two; `getByRole` skips hidden ones.
  - Starting data not under test comes from `app.cli()`; what the test is about goes through the window. A preview's page
    is a picture, so read typed text back from a link in it, which the preview lays over the page from the PDF.
  - Never the real clipboard, which the user and the test alongside share: send the paste's input event instead.
  - Windows open off screen and out of the taskbar, so a run doesn't cover what you are doing. To watch one, set
    `TWOWEEKS_E2E_SHOW=1`. The launcher is copied by the build, so a change to it needs `npm run test:e2e`.
  - Two run at once. With five apps open during a mutation run, some windows never loaded and quits crashed, so
    don't trust a failure from a machine under that load.
  - Each test names the IDs it covers (`// covers NAV-1`), and its flow in `manual-testing.md` lists the spec.
- Packaged build (sc-355): `npm run test:packaged`, after `npm run make`, starts the app in `out/` on a throwaway
  profile, finishes onboarding, quits it and fails on any error in `main.log` (`test/packaged/`). It covers what
  only packaging can break (asar, the database's native module, preload, fuses), not yet pandoc, typst or canvas; what the app does is the end-to-end tests' job.
  - It connects over Chromium's own debugging port, which no fuse turns off, and not through `launcher.cjs`, so main's
    own requests aren't blocked. It quits well before the first update check, 30s in.
  - Running it on your own machine leaves the installed app alone: `TWOWEEKS_USER_DATA` gives it its own lock and data,
    and a build outside an installer's folder changes neither PATH nor the browsers' connections.
  - CI's `package` job runs both on Linux, on every PR. The other systems' packages are only made by the release workflow.
- `test/shared/helpers/resumeText.ts` — PDF text items built from rows of cells, for the resume parser and
  checks (sc-368), so those suites need no pandoc, typst or pdf.js. `test/main/render/resumeChecks.test.ts`
  is the one that reads real renders, with pdf.js's legacy build as node needs. To see what a render reads
  back as while tuning the parser or checks, `npm run render:probe -- <file.md> [--look sans]` prints pdf.js's
  lines with fonts, the parse and the checks. It runs `probe.test.ts`, skipped otherwise, since rendering
  needs the test db setup.
- Rules: propose the cases before writing a suite. Organize by rule, not by handler. Arrange data with
  factories, never the handler under test. No network, no real `claude`, `codex`, `agy` or `copilot`, no sleeps: a local `node:http` server
  stands in for websites and for the local model server (`providers/local.test.ts`), `test/main/ai/fakeProvider.ts` for the AI provider in feature tests (the registry test
  fakes every built-in one, since listing them probes each CLI), and
  `test/main/ai/fixtures/fakeClaude.mjs` for the CLI in the Claude, agy and Copilot wrappers' and "Read with AI"'s tests, `fakeCodex.mjs` for `codex app-server` in the Codex wrapper's. Never `skip` to get green.
- Lookup tables (the shortcut actions, the change tables) are tested by the rules every entry must follow, not entry
  by entry (sc-307): Stryker's survivors there were table values, and a rule also catches the next entry added.
  The shortcut defaults are also listed whole, since users see them.
- `test/main/ipc/dialogs.test.ts` mocks the modules a file dialog feeds, so it sits apart from `ipc.test.ts`,
  which runs real handlers. The save flows behind a `PickSavePath` are tested in their modules (sc-443, sc-312).
- The work search report (sc-498) is split by what a case needs: rules in `test/shared`, database reads in
  `test/main/report`, and the save in `test/main/render/workSearchReportSave.test.ts`, since it spawns typst
  (the fake `fakeRender.mjs`, plus two real-typst cases skipped without `vendor/`) and so belongs in `main-disk`.
- `test/main/company/` stubs `fetch` by url (`fakeWeb.ts`) instead of a local server: every profile source
  asks a fixed third-party host, and a key ending in `*` matches by prefix for the long query urls.
- The import's spacing tests (`listingReads.test.ts`) stub `fetch` and fake `setTimeout` and `Date`: gaps timed
  against a real server came in short under load (sc-441), and a fake clock can also play a late timer.
- The watcher's debounce test (sc-477) fires events from a stubbed `fs.watch`, fakes `setTimeout` and awaits
  the watcher's `idle()`: real events can't be timed, and a burst's writes outran the 40ms test debounce on a
  loaded CI runner and were reported twice. `idle()` also replaces sleeps after stubbed events (sc-730). A
  real-watch test that expects nothing reported waits for a marker file's add instead. It relies on a watch
  raising its events in order (true on Windows and Linux), so by then the earlier writes' events have been scanned.
- A listing source's own fields need a test on the source alone: through `readListing`, the page heuristics
  re-find the same words in the markup and hide a misread (sc-97).
- `test/main/listing/fixtures/` and `test/main/company/fixtures/` are real responses cut to what the parsers
  read (prettier skips them).
  When a board changes its markup, record a fresh one rather than editing the old.
- Speed: a file's tests run in series, so the slowest file sets the floor. The render suites are split into
  files over shared harnesses (`test/main/render/*Harness.ts`) for that reason. The watcher tests shorten the
  debounce with `watchDebounceMs`, the name-retry test caps tries with `maxNameTries`, and the render tests shrink the tool timeout and output cap with `timeoutMs`
  and `maxOutputBytes`. The node projects stay on the forks pool, for the reasons under Mutation testing.
- The renderer project runs in `vmForks` (sc-712): forks made a jsdom per file, half the run's tracked time;
  vmForks makes one per worker and still gives each file a fresh context (full suite 71s to 47s). `vmThreads`
  fails `statusDraft`'s TZ cases, as threads share one process's `TZ`; `isolate: false` leaks globals, timers
  and mocks between files. A vm context gets `structuredClone`'s objects from the host realm, so type checks go
  by tag, not `instanceof` (`reconcile.ts`). It costs memory: ~4.5 GB peak against ~2 GB. Stryker sets forks
  at the root (Mutation testing below); a `--mutate src/store/reconcile.ts` run passed under it.
- Under load (sc-449, sc-468): `test/main/documents`, `test/main/render` and the worktree hook's real-git test
  (`worktreeVendorHook.test.ts`) are the `main-disk` project, with 20s test and hook timeouts; the rest keeps 5s, where nothing passed 3.6s with a second full suite running.
  Under that load a git call keeps its 15-60ms of CPU but its wall time goes from 20-200ms to 0.4-2s: it waits on
  the disk (and Defender scanning each new object), so git tests reached 10s and renderDocument's typst runs 6s.
  File times idle / loaded: documentVersions 4s / 18-38s, history 3s / 7-13s, templateChanges 2s / 11-20s,
  renderDocument 22s / 21-23s. A shared starting repo would save one 20-80ms commit per test, so none is shared.
  Leftover work breaks the next test's wipe (`ENOTEMPTY`, `ENOENT lstat 'Master'`): `stopHistory()` resolves once
  running commits finish and `afterEach` awaits it; a test that timed out keeps running, so those errors then are
  its echo. Files no test changes are built once per file (`resumeFolders`' 500-file folders: 6s to 3s).
- Smoke subset: `npm run test:smoke` (`--mode smoke`, list `SMOKE` in the vitest config; `test:watch:smoke`,
  `verify --smoke`) for the dev loop, ~8s against ~47s (13s and 70s before vmForks). The full suite still runs in CI and before a PR. Cutting
  only the slowest files saved little (96s to 77s): per-file transform, import and jsdom setup is most of the
  run, so smoke is a short list. In: all of `test/shared`, db changes/constraints/mappers/transactions, core CRUD
  handlers (search, tracker, listing, cascade, restore, compensation, contacts), the ipc/rpc contract, the
  pure listing and AI parsers, renderer stores, drafts and a few composables. Out: component tests (jsdom
  each), AI flows, rendering/documents (typst, pandoc, watcher), lifecycle/journal/company handlers (9-19s
  each), migrations (verify checks drift), the CLI and the Claude/agy/Copilot wrappers. A new suite joins smoke only
  if it is fast and guards something most changes could break.
- CI (`.github/workflows/ci.yml`) runs `verify --ci`, typecheck, lint, format:check and test on PRs and pushes to main/dev,
  with the end-to-end tests (`e2e`) and the packaged build (`package`) as jobs of their own.
  Only PR runs cancel an older run in progress: on main/dev each push is a separate commit that needs its own result.
  It runs `npm run tools:fetch` before the tests, with `vendor/` cached on `scripts/fetch-tools.ts` (which pins
  the versions and checksums), so the real pandoc and typst suites run there (sc-679). With `CI` set,
  `templatesHarness.ts` throws instead of skipping when the tools are missing, so a broken fetch fails the run.
- `npm run lint` (`scripts/lint.ts`) runs ESLint once per TS program, in parallel: typed lint builds every program
  its files belong to, and one process holding node and web needed 1.5-2 GB of heap, past Node's default on CI
  (sc-544). Apart, each passes with `--max-old-space-size=1536` (node is the larger, over 1 GB), and the run is
  ~20s faster. A file in both programs goes to node, where the project service puts it. The SFCs, type-aware
  since sc-543, run apart from web's .ts files: vue-eslint-parser hands the program each file's `<script>`
  alone, so linting them among .ts files rechecked a changed program each time (4 minutes, 3 GB). typescript-eslint
  reads another SFC through `shims-vue.d.ts`, so a template ref's methods are unresolved: the `no-unsafe-*` rules
  are off for .vue (vue-tsc checks those types), and a type another file imports lives in a .ts next to its
  component (`confirmRequest.ts`), named apart from it since vue-tsc rejects a .ts that differs only in case.
- Pre-commit format hook (sc-196, `.githooks/`, `scripts/format-staged.mjs`): formats the staged blobs, not the
  working tree, so a partial stage commits only its hunks. That file's working copy is left alone, so its unstaged
  diff shows the formatting undone until the next `git add`; `git commit <path>` leaves the same in the real index.
  An unparseable file warns instead of blocking, since agents make WIP commits rather than stash; lint and CI still
  fail it. No husky or lint-staged: one plain node process, ~0.3s. `prepare` sets a relative `core.hooksPath`, so
  each worktree runs its own checkout's hook; it backs off for CI, another hooks path, or real hooks in `.git/hooks`.
- `vendor/` in worktrees (sc-700): gitignored, so a fresh worktree has none. It is copied from the main checkout,
  rather than verify refusing without it, which would report the gap instead of closing it: `.worktreeinclude`
  for worktrees Claude Code makes (whether it runs git hooks there is unverified), a `post-checkout` hook for
  `git worktree add`. Real copies, never links, so removing a worktree can't reach the main checkout's tools;
  failing both, `npm run tools:fetch`. Backstop: the render suites warn once per run when they skip locally.
- `npm run verify` (`scripts/verify.ts`) runs CI's checks plus the repo checks: `drizzle-kit check`, a throwaway
  `db:generate` that fails on a schema edit without a migration or a stale snapshot after a merge, duplicate
  `features.md` IDs and one `sqliteTable` per schema file. CI runs the repo checks as `verify --ci`, so the list
  lives in verify alone (sc-680). Still local-only: node/npm versions (CI's are pinned by `setup-node`; the check
  is for a stale global npm on a dev machine), the pre-commit hook and git status (about the checkout), the
  secrets scan (see below), and site test+build when `site/` or what it bundles from `src/` differs from main
  (`site.yml` runs those), and the built CSS check (`structure.md`, needs Electron's window). `--fast` skips tests, the secrets scan and the built CSS check, `--act` runs ci.yml in Docker, `--remote` reports GitHub runs for HEAD. One Node
  script rather than per-OS shell files. Output is colored only in a terminal, so piped runs need no ANSI
  stripping; `.npmrc` (`loglevel=warn`) drops npm 12's "npm notice run" line before every script.
- Secrets scan: verify runs gitleaks (installed separately, see README) over every commit on every ref plus
  uncommitted and untracked files, ~2s. The whole history rather than the diff from main, since the repo goes
  public before launch and an old commit leaks as much as a new one. Uncommitted files are scanned one by one
  from the root, since `gitleaks dir` takes a single path and a temp copy would put its own path in the
  fingerprints. False positives: a `gitleaks:allow` comment on the line, or a fingerprint in `.gitleaksignore`
  (one so far, the extension's public key). Default rules only; not in CI yet.
- Review rules for diffs are in `CODING_STANDARDS.md` (read by `mattpocock-skills:code-review`); mechanical rules go in verify
  or lint instead.
- `.claude/hooks/inline-script-guard.mjs` (PreToolUse on Bash/PowerShell) blocks `node -e` / `python -c` code
  with a backtick, `${` or many lines, since bash runs backticks in a scripted edit as commands and writes
  broken code. It also blocks heredoc commands over 60 lines, which Git Bash cuts off near 150. Scripts go
  to a file instead.
- Mutation testing: Stryker (`config/stryker.config.mjs`, `npm run test:mutation`), run locally by hand, not
  in CI: a full run takes hours, mostly static mutants. It sets the runner's `pool: 'forks'`: under the
  default threads pool `vi.stubEnv` cannot change `TZ`, and libsql's native addon often segfaults
  (exit 3221225477) when a worker thread that loaded it exits. Forks ran as fast as threads on a sample.
  `import.meta.glob` calls need `// Stryker disable all` around them: Vite requires literal arguments.
  Keep the vitest runner at 10.1.1 or later: earlier versions ignored a test file that failed as a whole
  (import threw, or a `beforeAll` threw), so mutants in import-time and setup code showed as survived (sc-98).
  `optional: false` survivors in `db/relations.ts` only change the inferred types.
  `src/cli/connection.ts`'s app start takes spawn, its files and the clock as `StartDeps`, so its tests drive
  the lock race, retry and start marker with fakes and no app ever starts (sc-539).
  For one area, `npm run test:mutation -- --mutate "src/main/listing/fetcher.ts,..."` takes minutes: the dry run
  still runs every test once for coverage, then each mutant runs only the tests that reach it.
- The guided tour (sc-124): `composables/tour/steps.test.ts` reads `src/**/*.vue` as text and checks each stop's
  `data-tour` anchor (and what a waiting stop asks to be clicked) is in exactly one component and no anchor is left over, so a renamed anchor fails there
  rather than being skipped at runtime. It proves the anchor exists, not that it renders on the stop's page:
  mounting every page for that cost more than it guards. `TourLayer.test.ts` stubs the popover API, which jsdom
  lacks, and drops the `popover` attribute while open, since jsdom won't focus inside one. `demoData.test.ts` runs the
  example search through Home's own week board, upcoming and totals rules on each weekday, since its dates are relative.
- Component tests on a real Monaco model wrap it in `markRaw` (as `openDocuments` does), or the run hangs
  without failing. Stub `matchMedia` before importing such components. A diff editor's diff then computes in
  jsdom (`ProposalDiff.test.ts`).
- `helpers/domSetup.ts` gives every renderer test a `ResizeObserver` that never fires, so a component that watches
  its size mounts without each test knowing; a test that drives resizes stubs its own (`TimelineRail.test.ts`).
