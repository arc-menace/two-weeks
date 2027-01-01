# Telemetry

Crash reports and usage events, both on by default and turned off by one switch
(`deviceSettings.telemetryEnabled`). The column defaults to off and onboarding's switch starts on, so nothing
is sent before the user has passed the terms step, where the switch is. Code in `src/main/telemetry/`.

## Data flow

- **One choke point.** `telemetry.ts` checks consent and scrubs every payload before an adapter sees it. Renderer
  errors come to it over IPC rather than from a renderer SDK, so no second path can skip either step. Usage
  events have no renderer path at all (sc-750): each fires in main, nearly all in a handler.
- **Consent is checked at send time and nothing queues**, so revoking stops the next send and nothing from while
  it was off ever leaves. Every `UpdateDeviceSettings` sets it after its commit, so a failed save changes nothing.
  It's per device, like the AI provider: consent on one laptop says nothing about another, and sync never sends
  the row.
- **IPC failures that aren't `AppError` are reported.** An `AppError` is a refusal the user sees (and its message
  may quote their data); anything else is a bug. No handler throws a non-`AppError` on cancel today; one that
  starts to would fill Sentry with noise.
- **The scrubber removes what it can name**: quoted text, URLs, emails, absolute paths (to the end of the line,
  since folder names hold spaces and can name a company) and uuids. Stack frames keep only app files. An unquoted
  company name in a bug's message would still leave; that's the residual risk.
- **Usage fields and their values are an allowlist** (`events.ts`), so a field or value added at a call site
  can't leave unless declared; `track` is typed against it and `scrubProps` drops anything else at runtime.
  `listing added` sends the link's registrable domain: an employer's own careers site goes as its domain rather
  than `employer-site`, since it names a company but nothing links it to the person. Only `CreateApplication`
  sends it; an import doesn't.
- Per-launch caps keep a loop that throws every frame from flooding the vendor.

## Usage events (sc-750)

Which features get used, not a log of every click. The list is `USAGE_EVENTS`; what isn't on it is left out on
purpose: page views, navigation, search terms, each save and autosave, per-message AI events, token counts,
model names, shortcuts, undo, automatic lookups, provider polling, the guided tour, sorts and filters, each
accepted AI edit, and `app launched` (Aptabase already counts daily users, versions and OSes, and
`active-this-month` counts monthly ones).

- **Handlers only, after the commit**, except `cli used` and `active-this-month`, which follow no save. The app
  and the CLI share each hook, and a save that rolls back sends nothing. A feature with no main handler (the
  tour, list sorts, the renderer-driven tailor run) isn't tracked.
- **`active-this-month` goes once a calendar month per install** (`activeMonth.ts`), so its count for a month is
  that month's users. Aptabase can't give that number: its user hash changes daily, and a monthly id of ours
  would link events. The install remembers the last month sent instead. Use is the window getting focus, a
  device setting saved (sharing may have just been turned on) or a CLI or MCP call that worked; an open app
  nobody touches isn't. The month is saved only once Aptabase has answered, so being offline delays the event
  within the month; a month that ends before a send succeeds isn't counted. A quit waits up to 2 seconds for a
  send under way, so a month goes twice only after a crash, a lost answer or a damaged file. Months are UTC,
  like the event's timestamp, or one sent near midnight would count in the wrong month. It counts installs, not
  people: two laptops are two.
- **`active-this-month` skips the per-launch cap**, which an app left open for weeks can reach before a new month.
  One send at a time and 10 minutes between failed ones limit it instead.
- **The month is in `userData/active-month.json`, not the database**, so restoring a backup can't bring back an
  old month and count the install twice. A missing or damaged file sends again.
- **`origin` is set by `track`, not call sites.** The socket server runs each request inside
  `withUsageOrigin` (an `AsyncLocalStorage`), from the request's `client` field: the MCP server marks its
  connection `mcp`, the CLI's is `cli`. Anything outside a request is `app`. CLI and MCP aren't suppressed;
  revisit if volume nears the free plan's 20k a month.
- **`cli used` is per channel group** (`company` from `company:create`), once per group and client a launch.
  The server sees channels, not command words, and a group needs no list kept in step with the CLI's.
- **Kinds are the app's own ids** (`counter`, `followUp`, `jobBoard`), not friendlier names: a mapping table
  would be one more list to keep in step with `STATUS_KINDS`. A step with no kind is `other`.
- **`setting changed` replaces per-setting events**, with `during: onboarding|later` from
  `user.onboardingCompletedAt`, so no caller passes it. Numbers (goal, ghosting days) go as ranges.
- **`onboarding finished` carries the language the app shows**, English when none was picked. Onboarding's
  language list is on its first step, so a pick made before the terms never goes as `setting changed`; one made
  by going Back after them goes as both. Only the app's own locale id goes, never the system's locale.
- **Counts are ranges** (`2-5`), labelled by their low end so `bucket` reads the bounds from the labels.
- **`provider` is on every AI event**, so unused providers show; the privacy page names them.
- **`ai session started` is one event for every AI feature**, so pages don't each add a "started" event.
  Company research skips it (`appInitiated`, one session per company) and has `company research ended`.
- **Usage-only flags come from the renderer where main can't tell cases apart**: a contact made in the add
  flow (`createdContact`), "Tailor with AI"'s resume (`via: 'tailor'`), the Applied step's sent mark, whose
  edits a document's save holds. Each is optional and absent means the plain case, so the CLI is unchanged.
- **Undo and redo replay through the action's own channels**, so stores pass `replay` and the handler skips its event:
  deleting an application or a company, and saving the user (sc-752; no user field undone today is a tracked
  setting, but one could be). The rest need no flag: restores aren't tracked, favorites and step edits aren't undoable, and redoing a
  pay removal attaches nothing. An undo added for a tracked channel passes the flag too.
- **`document edited` goes at quit**, one per document a launch, as `hand`, `ai` or `both`. Sent on the first
  save it could never say `both`, and on a tab's close it would miss tabs open at quit and repeat for one
  reopened. Main holds each document's kinds in memory, by document id, and `will-quit` waits up to 2 seconds
  for the events to leave. Turning sharing off clears them. A crash, a forced quit, a system shutdown that
  doesn't quit the app or being offline at quit loses that launch's: keeping them on disk would be the queue
  the rules above rule out.
- **The editor's buffer says whose edits a save holds** (`editLog.ts`), since main sees only the text. What
  undo took back before the save isn't counted; an edit saved and then undone is. `hand` is typing, pasting and
  the toolbar's formatting. Not counted at all: the details fields, "Fill details from Journal", template
  changes, the Style form (it has `style editor used`), a new resume's AI draft (`ai resume build`), and a
  deleted document saved again under a new name. Nor are edits made outside the editor, by another program, the
  CLI or an agent over MCP, whose author main can't tell; `cli used` shows the last two.
- **The journal's resume import counts as its `ai session started`, not as adds.** Its creates pass
  `imported`, and those handlers send no `journal item added` or `company added`.
- **Every `step added` kind is tracked**, the busiest event, a few per application. Revisit with volume.

## Decisions

- **Fully anonymous, so no deletion requests to support.** No install, device or user id, and nothing persistent
  links two payloads: Sentry's event id is random per report, and Aptabase's required session id is fresh per
  event. Nothing in our hands identifies anyone (GDPR Art. 11). Counts are per event, so a heavy user can skew
  them.
- **Plain HTTP, no vendor SDKs.** `@sentry/electron` brings its own global handlers, breadcrumbs (console lines)
  and release-health sessions; the Aptabase SDK keeps an hour-long session and sends OS version and locale. Each
  is a path around the scrubber.
- **Copy that names what's sent** changes with `USAGE_EVENTS`: `shared.telemetry.description` in
  `src/i18n/en.json` (ONB-2) and `site/privacy.md`.
- **No minidumps.** Native crash dumps hold raw process memory, where listing and note text can sit, and can't be
  scrubbed. A dead process is reported as its kind, reason and exit code only.
- **Swapping a vendor is one adapter file** (`crashAdapter.ts` or `usageAdapter.ts`); the build keys are named
  for the role so they don't change. The copy naming the vendor changes with it: `shared.telemetry.description` in
  `src/i18n/en.json`, `site/privacy.md` and ONB-2 in `features.md`.

## Keys and vendors

- `TWOWEEKS_CRASH_KEY` (a Sentry DSN) and `TWOWEEKS_USAGE_KEY` (an Aptabase app key, `A-EU-...`) are baked in by
  `config/vite.main.config.mts` when set at build time, so a release build must have them. Unset, nothing is
  sent. The release workflow reads them from repository variables of the same names (`gh variable set <NAME>`)
  and fails a tagged build missing either; they are variables because nothing about them is secret. Both are public by design: they only allow sending, so anyone can spam them; the free plans stop at their
  cap rather than bill, and the fix is rotating the key in a release.
- Sentry: org `two-weeks` in the EU (Germany) region, project `two-weeks` (Electron), with "Prevent Storing of IP
  Addresses" on, "Data Scrubber" left on, and the key limited to 200 events an hour. It still stores a country
  and city looked up from the client IP: the setting and `sdk.settings.infer_ip: "never"` in the event (tried,
  Dec 2026) don't stop that.
- Aptabase: the EU region. On ingest it looks up country and region from the IP, then keeps a daily-salted hash
  of IP plus user agent to count daily users; the IP itself isn't stored.
- Both on free plans (Sentry Developer; Aptabase 20k events a month, which pauses at the cap rather than billing).

## Source maps

The packaged app is minified, so Sentry needs each release's source maps to show real names and lines (sc-694).
The release workflow makes them (`TWOWEEKS_SOURCE_MAPS`, read by `config/sourceMaps.mts`), keeps them out of the
asar (`ignore` in `config/forge.config.ts`, checked by a workflow step) and uploads them to Sentry on a tag. Any
other build makes none. Sentry applies them as a crash arrives, so nothing more leaves the user's machine, and
crashes from before an upload stay minified.

- **Matched by release, dist and path, not debug IDs.** Those need code injected into every bundle and a list of
  ids sent with each crash, which Sentry's SDK does and our adapter doesn't.
- **Three values must agree** between `crashAdapter.ts` and the workflow's upload step: the release
  (`two-weeks@<version>`), the dist (`macos`, `windows` or `linux`, since each OS builds its own `main.cjs`) and
  the path, sent as `app:///app.asar/.vite/...` and uploaded as `~/app.asar/.vite/...`.
- **The `app:///` matters**: for a `node` event Sentry takes a path that isn't absolute for one of Node's own modules
  and never looks for its map. Betas up to 8 sent only `app.asar/...`, so no upload can help their crashes.
- **`SENTRY_AUTH_TOKEN` is a secret in the `release` environment**: an organization token from Sentry's Settings,
  Organization Tokens. Those can hold only `org:ci`, which uploads and can't read crashes. Unlike the crash key it
  must stay secret. A tagged build fails without it, and fails if the upload does; "Re-run failed jobs" retries.

## Bug reports

"Report a bug" in the sidebar (sc-86, `main/bugReport.ts`) is not telemetry: nothing leaves unless the user opens
the issue, copies or saves it, so it needs no consent. It still holds to the same rule.

- **Log lines hold no user text to begin with** (`structure.md`, Logs), and still go through `scrubText`, one line
  at a time, as a second net. The scrubber's 300-character cap cuts long lines too.
- **The issue url carries diagnostics only.** Log lines would push it past GitHub's ~8k limit; the zip carries
  them instead, and the user attaches it.
- It files against `REPO_URL`, like the Star link, so it follows the public repo; until that repo exists the
  link 404s.
