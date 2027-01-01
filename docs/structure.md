# Structure

Where things live and why. Only the non-obvious parts; file header comments cover the rest.

- `src/main.ts` — Electron entry: process setup, startup order, app lifecycle. Its helpers are in `src/main/app/`:
  - `paths.ts` — the only place that resolves paths (db, migrations, prompts, images, vendored tools, notices), packaged vs dev.
  - `window.ts` — the window, its theme, the link guard, and `emit()`, the one way main pushes an `IpcEvents` event. It looks the window up per push, since AI turns and imports outlive a closed window.
  - `commandLine.ts` — `two-weeks` on PATH: Settings' channels and the Windows installer's hooks; the rules are in `src/main/commandLine/` (`docs/cli.md`).
  - `browserConnections.ts` — the browser extension's way to the installed app: Settings' channels, the start's refresh and the Windows installer's hooks; the rules are in `src/main/browsers/` (`docs/extension.md`).
  - `safariExtension.ts` — Settings' Safari extension channels and the script the extension runs; the rules are in `src/main/safari/` (`docs/extension.md`).
  - `headless.ts` — the CLI socket, the `--started-by-cli` launch, the idle quit, the exit record.
  - `lifecycle.ts` — the phases booting → running → flushing → quitting, which the window, quit and idle handlers ask instead of keeping their own flags.
    - A window wanted mid-quit doesn't open, since it would close within seconds.
    - Only the quit that leaves running flushes history, so the idle quit flushes after its socket close.
    - Electron doesn't announce a cancelled quit, so keeping unsaved work at the window's prompt is what returns to running.
    - A losing second instance never leaves booting, so it records no exit.
    - A Squirrel hook run (`--squirrel-updated` and the like) doesn't ask for the instance lock (sc-183). Holding it would make the `--squirrel-firstrun` launch quit, and losing it would bring the open window forward. It too never leaves booting.
  - `background.ts` — sweeps, the dev tools check.
  - `devServer.ts` — dev only: the window waits up to 60s for Vite to answer, since a cold dep pre-bundle outlasts a fixed few retries.
  - `restartWatch.ts` — dev only: the title bar's warning icon when the main bundle or a migration changed since start. Forge rebuilds main on save but never restarts it; renderer and preload edits only reload the page, so those never show it. `npm run start:no-hmr` sets `TWOWEEKS_HMR=off`, which turns that reload off too.
  - `autoUpdate.ts` — Squirrel as the updater's install driver and the update channels' one updater; the rules are in `src/main/update/` (`docs/build.md`, Updates).
- Startup, on ready: `createServices(servicePaths(), hooks)` → `seedIfEmpty` → `registerIpc` → window → `SweepImages`.
  - `createServices` (`src/main/services.ts`) is electron-free, so `test/main/services.test.ts` builds the same graph from a temp folder; electron calls and pushes come in as callbacks.
  - It first refuses a database from a newer version (`refuseNewerDatabase`), then opens it only after `applyPendingRestore`, which may replace the file, and migrates through `migrateWithBackup` (`src/main/backup/`, `docs/data.md`, Backups).
  - Other suites still init only the services they use, since many pass test-only options such as a fake render tool or a short watch debounce.
  - A service's state goes in one object that a `create…` function builds and `createServices` installs and returns, not in module `let`s (sc-683): installing replaces all of it, so nothing from the last profile or test carries over piece by piece. History, the document store and backups do this; other modules move when next touched.
  - `seedIfEmpty` runs in dev or with `TWOWEEKS_SEED=on`; `=marketing` seeds the marketing captures. Plain `npm start` is the seeded `profiles/demo/`; `npm start <name>` runs `=off` in `profiles/<name>/`.
- `src/db/`:
  - `index.ts` — connection + migrator.
  - `schema/` — one table per file, re-exported by `schema/index.ts` (the barrel drizzle-kit reads). `relations.ts` is kept separate so drizzle-kit never loads it.
  - `ownership.ts` — the cascade policy as data.
  - `mappers.ts` — row → model, the only place text timestamps become `Date`.
  - `filters.ts` — soft-delete predicates.
  - `seed/` — demo data, written through the handlers: five searches at real companies (`companies.ts`), one file per career under `searches/`, each listing's `track` turned into dated steps by `timeline.ts`.
  - `seed/marketing/` — the set for marketing captures (the site's sample company is from it): invented companies on `.example`, one search, and profiles written straight to the column. Real names read as endorsements, and `.example` can't resolve, so no lookup pulls in a real logo.
- `src/models/` — the plain data shapes crossing IPC, one file per model. No electron/node/drizzle imports.
- `src/shared/` — rules both processes need: `ipcContract.ts`, `applicationStatus.ts` (completion, colors,
  kinds, default options), `applicationStats.ts` (home page numbers), `ghosting.ts`, `journal.ts` (months, tags, metrics),
  `jobListing.ts` (known type values, onsite/contract bounds), `jobSearch.ts`, `imageAsset.ts`, `companyLogo.ts`,
  `companyProfile.ts`, `companyRating.ts`, `companyList.ts` (the companies page's sections, in-play rule and sorts), `commute.ts` (commute totals and map links), `prosCons.ts` (weights, rule conditions and their evaluation),
  `externalLink.ts`, `ai.ts`, `aiTaskSettings.ts` (each AI task's model and thinking settings), `shortcuts.ts` (action registry, binding rules), `skills.ts` (listing skills, matching,
  the journal's merged skill list), `profile.ts` (the user's links, the email check), `sameValue.ts` (the deep equality stores and drafts share), `resumeValidation.ts` (the resume checks and their settings), `openResume/` (OpenResume's resume parser, ported; see its README). Same import rules as `src/models/`.
- `src/shared/ipcContract.ts` — the single IPC source. `IpcContract` maps channel → signature, `apiChannels`
  maps `window.api` method → channel, `IpcEvents`/`eventChannels` are main → renderer pushes. `ipc.ts` and
  `preload.ts` both derive from it, so nothing is registered by hand.
- `src/main/` — all main-process code below `main.ts`. Only `app/` and `ipc/ipc.ts` may import electron; lint
  enforces it.
- `src/main/ipc/ipc.ts` — `registerIpc()`: one `wrap()` per channel, plus the electron calls a channel needs
  (dialogs and their options, `shell`, `webContents`). Steps around those calls belong in the feature module (see
  Process split). `wrap()` checks the arguments against `params.ts` (see cli.md), drops the `IpcMainInvokeEvent`
  (handlers take only their contract args) and forwards only `AppError` messages; anything else becomes
  `"<channel> failed"` with the original as `cause` (which does not cross IPC).
- `src/main/handlers/` — one file per entity, plain async functions named for the channel (`GetCompany`, ...).
  `shared.ts` has `AppError`, `assertLive`, `softDelete`/`deleteOwned` and the text/JSON
  validators; `hydration.ts` has the `with` clauses.
- `src/main/images/` — the image store (logos + contact photos), the site-icon scrape, the sweep, and the
  `two-weeks-asset://` handler. `src/main/navigation.ts` decides what a link click does.
- `src/main/documents/` — resume files on disk: the path guard, what makes a folder a document
  (`documentFolder.ts`), the store (split by seam, see `documents.md`), the watcher, the hidden history (`history.ts`) and template
  sharing (`documentPackages.ts`), and the copies of files attached to applications (`attachments.ts`). Front matter rules are in `shared/documents.ts`.
- `src/main/report/` — the work search report's PDF (sc-498, `applications.md`); its rules are
  `shared/workSearchReport.ts`, its typst source `typst-templates/report/`. Not `reports/`:
  `.gitignore`'s rule for Stryker's output would swallow it.
- `src/main/export/` — Data Export's workbook and csvs (sc-67, `applications.md`).
- `src/main/listing/` — reads a pasted listing url into a `ParsedListing`; `parseListing.ts` is the entry and
  the merge. `src/main/http.ts` has `siteFetch`, the capped body reader both scrapers use, and the site queue.
- `src/main/atomicWrite.ts` — the files main replaces in place (documents, transcripts, caches, stamps, the
  export folder setting, the device id) go through it, so each gets the Windows rename retry in `documents.md`,
  not just saves (sc-713). The headless exit record (`headless.ts`) doesn't: it is written synchronously while
  the app quits, and a torn one only loses the last exit's reason.
- `src/main/import/` — spreadsheet import (sc-68): `table.ts` reads the file and holds it under a token,
  `rows.ts` normalizes one row, `applicationImport.ts` does preview and commit, `listingReads.ts` reads
  the rows' listing urls (sc-165).
- `src/main/company/` — the company profile lookup; `profile.ts` is the entry and runs the sources in order.
  The stored shape, merged facts and prompt card are in `shared/companyProfile.ts`. The site's lookup demo
  bundles the rest, so only `profile.ts`, `request.ts`, `site.ts`, `siteName.ts`, `dns.ts`, `registries.ts`
  and `sourceSwitch.ts` may import node or a package (`build.md`).
- `src/rpc/` — the CLI socket (outside `src/main/`, since the CLI shares it): `server.ts` (main side, electron-free), `protocol.ts` (wire format, shared with
  the client), `paths.ts` (userData, socket, token, last-exit record).
- `src/cli/` — the `two-weeks` command line (`npm run cli -- <command>`, usage in `run.ts`). Node only; reaches
  the app through `connection.ts`, never the database. A dev start logs to `logs/dev-headless.log`.
  `scripts/build-cli.ts` builds the executable the installed app ships (cli.md).
  `TWOWEEKS_USER_DATA` points it at a test server and stops it starting the app. The app honors it too: userData,
  the database and the default resume folder all go inside it, so its instance lock is its own. A dev CLI reaches
  the demo profile only; a named profile needs `TWOWEEKS_USER_DATA` and an app already running there.
- `extension/web/` — the browser extension, plain scripts with no build; it reaches the app through
  `two-weeks native-host` (`src/cli/nativeHost.ts`). `extension/safari/` is the native code
  Safari needs around it, built into the Mac app by `scripts/build-safari-extension.ts` and for a checkout by
  `npm run extension:safari`. See `extension.md`.
- `src/main/ai/` — `prompts/` holds the prompt text, see its README.
  - `provider.ts` — the provider interface; `providers/` the registry and providers.
  - `claudeCli.ts` — the Claude CLI wrapper.
  - `aiTask.ts` — the one way a feature reaches a model: the AI switch, each task's settings and prompt, error wording, quit.
  - `aiConversation.ts` — what the conversations share. `aiTurns.ts` — one-shot jobs.
  - `interview.ts` — the journal interview engine; `interviewKind.ts` what each kind of item brings to it (`jobInterview.ts` for a job, `outsideWorkInterview.ts` for Outside work, `itemInterviews.ts` for education and awards); `interviewUpdate.ts` the working copy and update parser.
  - `prompts.ts` — prompt loading.
  - `interviewBackground.ts` — what the rest of the journal tells the interview.
  - `listingParse.ts` — "Read with AI" on a listing.
  - `companyResearch.ts` — the research queue; `researchJobsFile.ts` its saved list; `companyResearchResult.ts`.
  - `resumeChat.ts` — the AI chat under a document; `resumeChatEdits.ts` its edit parser.
  - `taggedBlocks.ts` — hides a model's tagged blocks from streamed text.
- `src/main/render/` — the bundled pandoc and typst (`tools.ts`: paths, `--version` check), the render
  service and a document's template checks (`documentTemplate.ts`). `scripts/fetch-tools.ts` pins the tools'
  versions and checksums, and those of the Node the shipped CLI runs on.
- `src/store/` — one Pinia store per area:
  - `user`; `deviceSettings` (this machine's: AI, theme, shortcuts, folders, active search); `jobSearches`; `settings` (status options, pros/cons rules).
  - `applications` — trackers, listings, their steps, pros/cons and documents, one map per table in `applicationTables.ts`.
  - `companies`; `journal` (also contacts, which load with it); `tabs`.
  - `research` — mirrors main's research queue; loaded by the views that show it.
  - `documents` — the resume folder's index, templates included. Not loaded at startup, since the folder is on disk and each view reads it on open.
  - `app.ts` — `initStore`/`reloadScopes`, which load all of them at once and assign only when every read succeeds.
  - `undoable.ts` — builds the create/delete undo entries.
  - Stores call each other inside actions, never at module top level, so their circular imports are safe.
  - Data reads and writes go through a store. Components call `window.api` directly only for what no other view shares: window and push-event plumbing, opening or revealing a file in the OS, one-off status reads (version, notices, render tools, the resolved folder), putting `two-weeks` on PATH, connecting browsers, opening Safari's extension settings, streams owned by a composable (interview, listing parse, resume chat), a file main builds and saves through its own dialog (the .ics export, the work search report, the data export, the bug report zip, a backup and its restore), opening the log folder, signature images main saves in a letter's folder and the saved ones, font lists and previews, the bug report's diagnostics, and spellcheck.
- `src/drafts/` — each form's editable shape and its conversions to and from the model (`statusDraft.ts`,
  `journalDraft.ts`, `compensationDraft.ts`, ...). Plain modules, no Vue, since `<script setup>` cannot export a
  type and the rules are tested without mounting the form. `src/composables/` holds the renderer logic that
  is reactive or stateful (`draftEditor.ts`, `undo.ts`, `openDocuments.ts`, ...) or pure helpers a component
  pulled out (`tabLayout.ts`, `markdown.ts`). `composables/tour/steps.ts` is the guided tour's content: edit it to
  change a stop, and mark the element with `data-tour="<target>"` (see `renderer.md`).
- `src/components/` — nothing at the top level. `ui/` holds the reusable pieces with no store access
  (`TextField`, `SelectField`, `ToggleSwitch`, `SearchPicker`, `ConfirmButton`, `TabArea`, ...); `SelectField` is
  a button and its own list in a manual popover, since a native `<select>` opens the OS menu (over the field on
  macOS) and a top-layer list can't be clipped by a card or dialog. `SearchPicker`'s list is a manual popover too. The rest is by area: `application/`
  (cards, details, timeline, pay, pros/cons), `company/` (also contacts), `settings/`, `layout/` (sidebar,
  splash, undo toast), and the per-page `journal/`, `resume/`, `home/`, `onboarding/`, `dev/`. Modals use a
  native `<dialog>` + `showModal()`. `ui/MarkdownView.vue` is the only `v-html`.
- `config/` — forge, vite ×3, vitest, drizzle, the node, web and tooling tsconfigs. Paths resolve from the repo root except
  tsconfig `include`s, which are relative to `config/`. drizzle-kit and vitest find their config via
  `--config` in the npm scripts, so run them through npm.
- `drizzle/`, `prompts/` and `THIRD_PARTY_NOTICES.txt` ship outside the asar via `extraResource`, since all are
  read from disk at runtime. `vendor/<platform>-<arch>/` goes to `resources/vendor/` through forge's
  `packageAfterCopy` hook, so only the target's binaries ship; packaging fails if they were never fetched.

- `site/` — the public site (two-weeks.net), VitePress with its own `package.json`. See `build.md`.

- `assets/app-icon/` (desktop), `assets/squirrel/` (the Windows install splash) and `site/public/`
  (favicon, touch icon, manifest) — generated from `src/assets/logo/`, and the PNGs in `extension/web/icons/` from its `icon.svg`, by `npm run generate-icons` (`scripts/generate-icons.ts`) and committed, as are the link-preview images,
  `share-headline-<language>.png` from `assets/share-image/`. `og.png` is the old one, kept because links shared before may still load it. Don't edit them
  by hand. The exception is `icon.icon`, made in Icon Composer: the script only copies it into the tagged beta and dev ones.
- Logs: `main/logging/logStore.ts` tees main's `console.*` and the window's console messages (`window.ts`) into
  `main.log` (`logs/` in the repo in dev, beside `dev-headless.log`; the profile otherwise) and a buffer the log
  window reads. Not `main/logs/`: `.gitignore`'s `logs` rule would swallow it. The log window loads the same
  renderer with `#logs`, which `renderer.ts` mounts as `LogWindow.vue` instead of App, so it gets preload and
  styles without another Vite entry.
- What a log line may hold is an allowlist (`main/logging/safeLog.ts`, sc-139), not the telemetry scrubber: that
  only removes what a pattern can spot, so an unquoted name would stay. A console call's first argument must start
  with a `[tag]` and hold no user text; put a path, URL, name or CLI output in a later argument, where only a dev
  run's own terminal shows it. Error messages quote data too (Drizzle's the row, V8's a value), and redacting an unknown one
  can't be sure to find a bare name. So only messages of a known form are kept, rebuilt from their fixed wording
  (`KNOWN_MESSAGES`, Node's error table, a query's SQL without its values), and any other is withheld, leaving the
  type, code, frames and causes. To see a new error of the app's own in the log, add its form there.
- Logs without `LOG_HEADER` as their first line came from a version that logged raw text, and are deleted on start.
  No library (`electron-log`): one file, one size check and the allowlist are all it needs.
- `.claude/launch.json` + `dev/harness/` — the renderer alone on Vite (port 5199); `site` and `site-dev` run the site. App.vue needs Electron's
  preload, so check components through `/dev/harness/?fixture=<name>&theme=dark`; a fixture is a file in
  `dev/harness/fixtures/` default-exporting a component. Nothing that calls `window.api` works there.
- The window stays hidden until first paint, and in dev every module the page imports up front is its own
  request, so the eager graph sets how long `npm start` shows a running app with no window. Keep big sets
  (icons, see `applications.md`) in one module, and pages other than the layout and Home lazy in `router.ts`.
- Vite's dev watcher opens one `fs.watch` per folder on Windows and ignores only `.git`/`node_modules` by
  default, so `server.watch.ignored` lists the repo's non-source trees (`.stryker-tmp`, `.claude` worktrees,
  `profiles`, build output). Unlisted, they blocked the dev server ~11s per start. A new generated or
  scratch folder in the repo belongs on that list (`UNWATCHED`, matched below the repo root so an agent worktree
  inside `.claude/` still watches itself).
- Vite's dep pre-bundle dominates a cold dev start: its scan compiles the whole source graph (~14s), then it
  bundles. The renderer config pins `optimizeDeps.entries` (otherwise the scan also crawls every `.html` in the
  repo, `out/` and `reports/` included). The harness and Forge share `node_modules/.vite/deps` but hash their
  configs differently (Forge adds a plugin), so switching between them may still re-bundle once.

- **Template comments are stripped in every build** (`config/vuePluginOptions.mts`). Vue strips them itself only if
  `NODE_ENV` was production when its compiler loaded, and Forge loads it earlier. A kept comment above a
  component's root makes it a fragment, and only the production runtime then drops the class, style and attributes
  its parent sets, so the packaged app broke (the interview's squished chat) while dev and the harness looked right.
- **Packaged CSS is checked against the CSS as written** (`npm run css:check`, part of a full `npm run verify`).
  Only a build runs stylesheets through lightningcss (Tailwind's optimize pass, then Vite's minifier), and it has
  changed what a rule means: an `animation` shorthand with no name came out as `animation: none`, so the card's
  close animation ran in dev and not in the packaged app. The check builds the renderer with and without that
  pass (`config/vite.cssCheck.config.mts`) and compares every rule in a hidden Electron window
  (`scripts/css-check/`), so Chromium decides what is equal: values are compared as computed, and where they
  hold `var()`, as text with a minifier's respellings evened out. A rule pairs only with one of the same selector
  under the same condition, so a new respelling fails the check until `page.mjs` learns it, rather than passing.
  Every run first checks the comparison on known pairs (`selfTest.ts`); add one with each fix to it. It does not
  see the order different rules cascade in; the specificity a selector gains inside a merged `:is()`; a change between
  `inherit`, `initial` or `unset` and the value it gives a bare `<div>`; relative and absolute lengths that come out
  equal there (`2em` as `32px`); or declarations that set a property to its initial value where the source set
  nothing, which is how a shorthand's resets look. Not in CI: Electron needs a display. A missing display on Linux is
  the only thing reported as "not run"; any other failure of Electron, or no answer in two minutes, fails. A finding
  names the built chunk, not the component; search for the selector.
- **An `animation` shorthand needs a name in it.** The build's CSS minifier turns one without into `animation: none`,
  so sharing only the timing between rules works in dev and stops the animation in the packaged app. Use the longhands.
- Dev builds skip the onboarding redirect in `App.vue`, so a fresh db opens straight to the app. Reach onboarding
  from the Dev page (`/dev`). It and its Animation tester ship in packaged builds too, behind the per-machine
  "Developer features" switch (`composables/devFeatures.ts`, a router guard), so a packaged copy can be debugged;
  both load lazily to stay out of the main bundle. The icon gallery stays dev-only: it reads the Vite dev server.

## Process split

- `config/tsconfig.node.json` (no DOM) and `tsconfig.web.json` (no node types); `src/shared` and `src/models`
  are in both. `test/main` and `test/shared` are in node, `test/renderer` in web, so `npm run typecheck`
  covers tests with the same boundary. Use `**` in `include` globs: a single `*` silently drops nested SFCs from type checking.
  `typecheck` passes `--force`: `tsc -b`'s up-to-date check can miss a type change in `node_modules` (seen with
  drizzle), so a stale `.tsbuildinfo` passed a dependency upgrade that broke types (sc-545).
- `config/tsconfig.tooling.json` holds the build/test configs (`config/*.ts`), apart from node: typed lint builds
  every program its files belong to, so a config's heavy imports would otherwise load with every node file (sc-450).
- **Shared, model and renderer code imports no electron, node builtins, `drizzle-orm` or `@libsql`**: `tsconfig.web.json` type-checks them anyway and they break only in the bundle. Enforced by the `NODE_FREE` list in `eslint.config.mjs`.
- **Nothing below `main.ts` imports electron**, except its own wiring in `main/app/` and `main/ipc/ipc.ts`.
  Outside Electron, `import { app } from 'electron'` resolves to a string and fails only at runtime, so this is
  what lets tests drive `src/db`, the handlers, images and AI as plain node. Enforced by the `ELECTRON_FREE` list in `eslint.config.mjs`. A glob that misses is silent:
  check coverage with `npx eslint --print-config <file>`.
- An electron call reaches a feature module as a callback for that one call (`StartPdfDrag`'s `start`,
  `createDocumentStore`'s `trash`, the AI modules' `onEvent`), not as a shared desktop interface (sc-379). Each
  module needs one or two calls, the fake electron in `ipc.test.ts` already tests `ipc.ts`, and an interface would
  be a second copy of Electron's API with only one real implementation. A save dialog reaches a module as a
  `PickSavePath` (`handlers/shared.ts`), so where it starts and what gets written are tested as plain node
  while only the dialog's title and filters stay in `ipc.ts`. Folders from `app.getPath` come through init.
- `WindowChannel` in `channels.ts` is the list of channels the CLI socket doesn't serve, not the list of channels
  that use electron: about half its entries touch no electron (AI sessions, import tokens, PDF bytes). Moving code
  out of `ipc.ts` doesn't shorten it. The other way, `socketHandlers` are the channels only the socket serves
  (cli.md).
- **One per-host queue behind `siteFetch` holds every request main makes to a site** (sc-463): the window, the
  CLI, the import, logos and profile lookups share it, so an agent looping `apps add --url` can't outrun what
  the import already paced (some boards answer 429 after 3-4 quick requests). Requests to one host are spaced
  from each other's sends (not answers: boards limit per window), hosts run in parallel, and a 429 holds its
  host for Retry-After (else 20s, at most 60s) so the requests behind it wait too instead of each hitting the
  limit. The gap is the caller's: 2s for listing pages, 250ms for APIs and logos, since a profile lookup makes
  several calls to one API and wasn't what got limited. Whether a 429 waits is the caller's too: interactive
  reads (the Add modal, `apps add`, profile lookups) fail at once with the wait, since a long silent wait reads
  as a hang; the import waits and retries 3 times; logos wait once, since the window's launch sweep and a
  "Find logo" click share the channel. The hold crosses the CLI socket as its own error kind (`rateLimited`,
  with `host` and `retryAfterMs`, cli.md). SEC keeps its own longer spacing and hour-long pause on top
  (companies.md). State lives in module memory: it dies with the process, which is as long as a hold matters.
- `noUncheckedIndexedAccess` is on for node: every `const [row] = await ...returning()` needs a `!row` guard.
- To check the renderer bundle has no node code, build it (`vite build --config config/vite.renderer.config.mts`)
  and grep for `require(`, `drizzle`, `libsql`, `ipcRenderer`, `__dirname`. `node:` and `electron` have false
  hits in Vue and DOMPurify, so read around them.
