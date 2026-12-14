# Telemetry

Crash reports and usage events, both opt-in (`deviceSettings.telemetryEnabled`). Code in `src/main/telemetry/`.

## Data flow

- **One choke point.** `telemetry.ts` checks consent and scrubs every payload before an adapter sees it. Renderer
  errors and events come to it over IPC rather than from a renderer SDK, so no second path can skip either step.
- **Consent is checked at send time and nothing queues**, so revoking stops the next send and nothing from before
  an opt-in ever leaves. Every `UpdateDeviceSettings` sets it after its commit, so a failed save changes nothing.
  It's per device, like the AI provider: consent on one laptop says nothing about another, and sync never sends
  the row.
- **IPC failures that aren't `AppError` are reported.** An `AppError` is a refusal the user sees (and its message
  may quote their data); anything else is a bug. No handler throws a non-`AppError` on cancel today; one that
  starts to would fill Sentry with noise.
- **The scrubber removes what it can name**: quoted text, URLs, emails, absolute paths (to the end of the line,
  since folder names hold spaces and can name a company) and uuids. Stack frames keep only app files. An unquoted
  company name in a bug's message would still leave; that's the residual risk.
- **Usage fields are an allowlist** (`events.ts`), so a field added at a call site can't leave unless declared.
  `listing added` sends the link's registrable domain: an employer's own careers site goes as its domain rather
  than `employer-site`, since it names a company but nothing links it to the person. Only `CreateApplication`
  sends it; an import doesn't.
- Per-launch caps keep a loop that throws every frame from flooding the vendor.

## Decisions

- **Fully anonymous, so no deletion requests to support.** No install, device or user id, and nothing persistent
  links two payloads: Sentry's event id is random per report, and Aptabase's required session id is fresh per
  event. Nothing in our hands identifies anyone (GDPR Art. 11). Counts are per event, so a heavy user can skew
  them.
- **Plain HTTP, no vendor SDKs.** `@sentry/electron` brings its own global handlers, breadcrumbs (console lines)
  and release-health sessions; the Aptabase SDK keeps an hour-long session and sends OS version and locale. Each
  is a path around the scrubber.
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

## Bug reports

"Report a bug" in the sidebar (sc-86, `main/bugReport.ts`) is not telemetry: nothing leaves unless the user opens
the issue, copies or saves it, so it needs no consent. It still holds to the same rule.

- **Log lines go through `scrubText`, one line at a time**, the same residual risk as crash reports: an
  unquoted name in a line still leaves. Raw logs would help more, but `console.*` in main can quote listing or
  note text. The scrubber's 300-character cap cuts long lines too.
- **The issue url carries diagnostics only.** Log lines would push it past GitHub's ~8k limit; the zip carries
  them instead, and the user attaches it.
- It files against `REPO_URL`, like the Star link, so it follows the public repo; until that repo exists the
  link 404s.
