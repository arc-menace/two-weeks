# two weeks — Working Notes

Structure, decisions and known gaps, one file per area. Record why, not what the code already says. A decision goes in only when the choice could reasonably have gone the other way. Describe the code as it is, not how it got there: no "moved", "replaced" or "the ticket said", and a duplication or workaround kept on purpose says what ends it.

- `structure.md` — where things live, the process split
- `testing.md` — test layout, helpers, rules, smoke subset, verify, CI, the pre-commit and post-checkout hooks, mutation testing
- `data.md` — the database and models; `db-model-changes.md` is the checklist for a schema change
- `home.md` — the week board, the goal in the sidebar, what waits on the user
- `applications.md` — the applications list and board, the timeline, calendar export, the work search report, listing and spreadsheet import, data export
- `companies.md` — logos and images, the profile lookup, the company page
- `renderer.md` — tabs, shortcuts, undo, drafts and other mechanisms shared across pages
- `i18n.md` — the message catalog, where text goes, errors across IPC, formatting, the rules for translation
- `ai.md` — providers, the interview, "Read with AI", company research, resume import, the claim check,
  "Tailor with AI"
- `ai-providers.md` — what each AI provider (CLIs, Ollama, API keys, extras) can do, and which to support
- `documents.md` — resumes as files: the folder, history, sharing, application links
- `rendering.md` — pandoc and typst, the render service, the look, the markdown conventions
- `resume-page.md` — the editor UI: navigator, document tabs, Monaco, the preview
- `cli.md` — the `two-weeks` command and headless mode
- `extension.md` — the browser extension (Chrome, Edge, Firefox, and Safari inside the Mac app): trying it, native messaging, how a sent page is read
- `build.md` — the site and how it deploys, icons, dependencies, licensing, updates, releases, the GitHub
  repository's settings (rulesets, environments)
- `telemetry.md` — crash reports and usage events: consent, the scrubber, the vendors and their keys
- `features.md` — every user-facing behavior, the reference for UI tests
- `manual-testing.md` — test flows that walk every feature and component, with manual and automated status per flow

## Known gaps

- The site has no changelog or roadmap page. The changelog will likely return: the last one, built at build
  time from GitHub release bodies with a `#v<version>` anchor each, is in git history under
  `site/.vitepress/theme/changelog/`.
- Chromium's notices (`LICENSES.chromium.html`, ~20 MB) land next to the app in packager output, not inside
  the .app, so the mac zip and dmg may not carry them. Check once installers are built.
- `job-title` in a cover letter's front matter isn't rendered yet; it is there for the letter and the AI tools.
- The release workflow (`build.md`, "Releases") has not yet run end to end: the universal macOS merge, both
  signing paths and whether `osxSign` covers the vendored pandoc and typst are unproven until its first runs.
  So are the signed CLI executable, its x64 macOS half, and a Windows update while a `two-weeks mcp` keeps its exe open.
  macOS installing its own update (`INSTALLS`) is unproven until a signed release updates to the next one.
- A plain click on the title bar drag strip doesn't close open menus (sc-119): Chromium consumes it before the page or any `hookWindowMessage` sees it. Only dragging the window (`will-move`) closes them.
- Page drafts (`ApplicationTrackerDetails`, `CompanyDetailsPage`) and the non-list sections with their own
  `run()` (Documents, Questions, Timeline, `ContactModal`, ...) keep hand-written busy flags instead of `useBusy`;
  move each when it is next touched.
- The page dev tools panel is inert while a modal `<dialog>` is open, so dialogs can't register dev options
  usefully. Fix would be rendering the panel inside the open dialog.
- Open behaviour questions, not bugs:
  - `toSiteUrl('mailto:a@b.com')` becomes `https://mailto:a@b.com/`; the host check is only `includes('.')`.
  - `siteIcon` ignores `<base href>`.
  - SVGs are stored unsanitized, safe only because they render through `<img>` (a test pins that).
  - `parseDateInput('2026-13-40')` rolls over instead of returning null.
