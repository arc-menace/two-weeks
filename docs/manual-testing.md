# Manual testing

These flows, walked end to end, reach every behavior in `features.md` and every component under
`src/components/` and `src/pages/`. Each flow lists the feature IDs it covers, so when a behavior changes,
search this file for its ID to find the flow to rerun. Before a release, walk all of it.

## How to use it

- **Manual:** tick `[x]` when the whole flow passed, and note the date or commit after it (`[x] 2026-12-05 8aa20dd`).
  Tick steps as you go. A failing step gets `[!]` and a note or a ticket id, and the flow stays unticked.
- **Automated UI:** whether the jsdom component tests in `test/renderer/components/` (plus the tour tests in
  `test/renderer/composables/`) and the end-to-end tests (`test/e2e/*.spec.ts`) check what the flow checks.
  **Yes** means they check most of it, **Partial** some, **None** nothing. **Not automated** lists what they miss, and
  is a starting point for new tests. Tests in `test/main` and `test/shared` don't count, even when they test the same rule.
  When you add a test, update the rating and tag the test `// covers <feature ID>` (see `features.md`).
- Quoted UI text matches `features.md`. If the app says something else, the doc or the app is wrong.
- Flow IDs (`T-HOME-3`) are stable. A new flow takes the next free number in its prefix. Don't renumber.
- When `features.md` gains an ID, add it to a flow's **Covers** line. To check that every ID is covered, compare
  the `- <ID>:` lines in `features.md` with the IDs on the **Covers** lines here.

## Setup

- **Demo data:** `npm start` opens the `demo` profile with seeded searches, applications and companies, and skips onboarding.
- **Fresh profile:** `npm start <name>` opens an empty profile that starts at onboarding, like a packaged build.
  Delete `profiles/<name>/` to start it over. The flows for onboarding, empty states and starter resumes use this.
- **Packaged-only behavior:** the onboarding redirect, the default for developer features, the Dev page's icon gallery
  and the Add modal's saved urls (see the testing notes in `features.md`).
- **AI flows:** need a provider installed and signed in: Claude Code or Antigravity. Also run them once with
  none installed, and once signed out.
- **CLI flows:** run from the repo root while the demo profile is open, or let the CLI start it headless. Set up the
  command in Git Bash with `two-weeks() { npx tsx src/cli/index.ts "$@"; }`, or in PowerShell with
  `function two-weeks { npx tsx src/cli/index.ts @args }`. `npm run cli --` also works, but its banner breaks `--json` output.
- **Failure steps:** some steps make a save fail by holding a write lock on the profile's `two-weeks.db`, for example
  with `sqlite3 two-weeks.db "BEGIN EXCLUSIVE;"` left open. Those steps are optional.

## Summary

| Area | Flows | Auto: Yes | Auto: Partial | Auto: None |
| --- | ---: | ---: | ---: | ---: |
| [App shell](#app-shell) | 8 | 1 | 4 | 3 |
| [Onboarding](#onboarding) | 6 | 1 | 4 | 1 |
| [Home](#home) | 7 | 3 | 4 | 0 |
| [Applications page: List header (search, sort, filter) and Cards](#applications-page-list-header-search-sort-filter-and-cards) | 4 | 0 | 1 | 3 |
| [Applications page: Cards (empty states)](#applications-page-cards-empty-states) | 1 | 0 | 1 | 0 |
| [Applications page: Board](#applications-page-board) | 1 | 0 | 1 | 0 |
| [Applications page: Add an application](#applications-page-add-an-application) | 4 | 0 | 4 | 0 |
| [Applications page: Import from a spreadsheet](#applications-page-import-from-a-spreadsheet) | 4 | 0 | 0 | 4 |
| [Applications page: Listing form](#applications-page-listing-form) | 4 | 0 | 1 | 3 |
| [Applications page: Compensation editor](#applications-page-compensation-editor) | 2 | 0 | 0 | 2 |
| [Applications page: Tabs and panes](#applications-page-tabs-and-panes) | 4 | 0 | 2 | 2 |
| [Application details](#application-details) | 5 | 0 | 4 | 1 |
| [Timeline and pay over time](#timeline-and-pay-over-time) | 9 | 1 | 5 | 3 |
| [People](#people) | 1 | 0 | 0 | 1 |
| [Pros and cons](#pros-and-cons) | 2 | 0 | 1 | 1 |
| [Documents](#documents) | 3 | 1 | 0 | 2 |
| [Application questions](#application-questions) | 2 | 1 | 0 | 1 |
| [Companies](#companies) | 4 | 1 | 2 | 1 |
| [Company page](#company-page) | 6 | 0 | 4 | 2 |
| [Journal](#journal) | 24 | 0 | 13 | 11 |
| [Resumes](#resumes) | 41 | 2 | 34 | 5 |
| [Settings](#settings) | 16 | 0 | 8 | 8 |
| [Keyboard shortcuts](#keyboard-shortcuts) | 3 | 0 | 2 | 1 |
| [Accessibility](#accessibility) | 3 | 0 | 2 | 1 |
| [Undo and redo](#undo-and-redo) | 2 | 0 | 1 | 1 |
| [Background behavior](#background-behavior) | 5 | 0 | 0 | 5 |
| [Developer features](#developer-features) | 4 | 0 | 1 | 3 |
| [Known gaps](#known-gaps) | 1 | 0 | 0 | 1 |
| [CLI and headless](#cli-and-headless) | 21 | 0 | 3 | 18 |
| [Browser extension](#browser-extension) | 2 | 0 | 2 | 0 |

The three cross-cutting areas (Keyboard shortcuts, Accessibility, Undo and redo) are passes over every page, so do
them after the per-page flows.

## App shell

### T-SHELL-1: Launch, title strip and theme

**Manual:** [ ] · **Automated UI:** Partial — ThemeSetting.test.ts
**Covers:** APP-1, APP-4–6, APP-14, APP-19–21
**Setup:** Demo profile (`npm start`). For the last step, a second run with Windows' regional format changed.

- [ ] Launch → splash plays the logo animation (dark square pops in, teal square spins into place, two ripples, "two weeks" slides out), holds the finished logo ~1 s, then the app shows; the title strip's logo is hidden until the splash is gone, then appears top left (top right on macOS).
- [ ] Make loading outlast the animation (Dev tools "Slow data" "3 s" on, then reload the renderer, e.g. via the crash dialog's "Reload" in T-SHELL-3) → an indeterminate progress bar shows under the logo until loading finishes. Quick check: Dev > "Animation tester", turn on "Show loader", "Replay" → the bar shows after the reveal.
- [ ] Look at the top of the window → no native title bar; dragging the strip moves the window; native min/max/close controls sit at the right (Windows).
- [ ] (macOS) Enter full screen → the strip shrinks so the top gap matches the other edges, and the logo and "two weeks" show centered at the top of the sidebar above the job search switcher; collapse the sidebar → the name folds away, the mark stays centered; leave full screen → it's back in the strip.
- [ ] Open the job search switcher menu (sidebar top), then drag the window by the strip → the menu closes. Repeat with a confirm popover open (e.g. Home > "Log activity" > open an activity's trash) → it closes too.
- [ ] With no theme saved (Settings "Theme" on "System"), flip the OS between light and dark → the app and the native window controls recolor each time.
- [ ] Settings > "Theme" > "Dark", then flip the OS to light → app stays dark. Pick "System" → app follows the OS again.
- [ ] Set Windows' regional format to English (United Kingdom), relaunch → dates read like "4 Mar 2026" (e.g. switcher menu dates, Home rows). Set it to a non-English language (e.g. German), relaunch → US style "Mar 4, 2026"; UI text stays English. Where a count of 1000+ shows (e.g. an import of a big sheet) it has a separator ("1,234 rows").
- [ ] Dev build → the Dock or taskbar icon has an amber "DEV" band (macOS needs Xcode 26 for it) and an amber "dev" tag sits beside the title strip's logo once the splash is gone. (macOS) Full screen → the tag moves to the sidebar with the logo, under the mark when collapsed.
- [ ] Packaged beta → a blue "BETA" band on the installer, the installed app and its Dock or taskbar icon, and a blue "beta" tag by the logo. Packaged stable version → the plain icon and no tag.
- [ ] (Windows, with two weeks not installed) Run `Setup.exe` → after about 4 seconds a borderless dark window shows the logo, "two weeks" and a looping progress bar until the install is done. On a scaled display it is stretched, so slightly soft edges are expected.

**Not automated:** the icon the OS shows, the install splash, splash timing and progress bar, drag strip, drag-closes-menus, OS theme following and window-control recolor, locale formats.

### T-SHELL-2: Selects, popovers and external links

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APP-7–9

- [ ] Home > "Log activity" > click "Type" → the app's own list opens below the field, at least as wide as it, with a check on "Job board".
- [ ] Arrow Down/Up, Home, End → highlight moves; Enter picks; reopen and Space picks too.
- [ ] Reopen the list, press Escape → only the list closes; the "Log activity" dialog stays open. Reopen, click elsewhere in the dialog → list closes, dialog stays.
- [ ] Shrink the window so the field is near the bottom, open the list → it opens above the field.
- [ ] With the "Type" select focused (list closed), press Mod+Z → no undo toast (app shortcuts don't run while a select has focus).
- [ ] Narrow the window and open a popover near the right/bottom edge (e.g. "Choose a calendar" chevron on an "After this week" row, or the switcher menu with the window short) → it opens toward the other side and stays fully on screen.
- [ ] Click an http(s) link (e.g. an application's listing link, or an onboarding install link) → opens in the default browser, not inside the app. Click a mailto link (a contact email) → opens the mail client.
- [ ] Put a markdown link to `file:///C:/Windows` in a note and click it → nothing opens.

### T-SHELL-3: Page loading, load failures and crashes

**Manual:** [ ] · **Automated UI:** Partial — lazyPage.test.ts, DocumentNavigator.test.ts
**Covers:** APP-2, APP-10–13
**Setup:** Dev tools "Slow CPU" "20×" and "Slow data" "3 s" make loading states visible. A spare named profile (`npm start crashtest`) for APP-2. An AI provider for the interview step.

- [ ] Fresh launch, click each of Applications, Companies, a company, Journal, Resumes, Settings for the first time → each shows the page with no outline flashing up; with "Slow CPU" "20×" on, a pulsing outline appears (no fade in), stays a moment, then fades out over the page. Visit them again → page shows directly.
- [ ] First visit to Resumes with "Slow data" on → document list shows placeholder rows until the folder is read; editor area shows placeholders until the editor loads.
- [ ] Point Settings' resume folder at a folder, then rename that folder in Explorer, open Resumes → document list shows the error without placeholder rows.
- [ ] (hard to provoke; dev) If a page's code can be made to fail (stop the Vite dev server right after launch, before first visiting a page) → page shows "This page could not load." with "Try again"; restart Vite, click "Try again" → outline, then the page.
- [ ] Start an AI interview (Journal > "Interview me") and a resume chat reply, and a company research. Kill the renderer process (Task Manager > expand two weeks > end the renderer child) → dialog "two weeks stopped working." with "Reload the window to carry on. Changes that were not saved yet are lost.", "Reload" (default) and "Close window".
- [ ] Click "Reload" → app comes back; the interview and chat are stopped (the interview comes back as JRN-AI-19); company research is still running.
- [ ] Quit. In the `crashtest` profile folder replace `two-weeks.db` with a text file of junk, launch `npm start crashtest` → the window shows only "two weeks could not load your data. See the console for details."

**Not automated:** route-level skeleton in the real router, folder-unreadable error, crash dialog, AI sessions stopping on reload, initial load failure.

### T-NAV-1: Sidebar items, collapse and Companies memory

**Manual:** [ ] · **Automated UI:** Partial — AppSidebar.test.ts, launch.spec.ts
**Covers:** NAV-1–3, NAV-13, NAV-20
**Setup:** Demo profile; Settings "Developer features" toggled during the flow.

- [ ] Look at the sidebar → Home, Applications, Companies, Journal, Resumes, (Dev while developer features are on), Settings at the bottom above "Collapse" (dev builds: "Dev tools" button just above Settings). Current page's item is filled.
- [ ] Turn "Developer features" off in Settings → Dev item disappears; on → it comes back.
- [ ] Open a company's page → Companies is highlighted.
- [ ] Press on a sidebar item and drag the mouse → no link drag starts.
- [ ] Click "Collapse" → sidebar shrinks to icons; hover each → tooltip with its name. Restart → still collapsed. Expand again.
- [ ] With an application goal set and "Developer features" on, shrink the window to its minimum height → the items below the divider scroll down to "Collapse", with the switcher and goal staying put. Collapse → they still scroll, with no scrollbar.
- [ ] Open company A's page, click Home, click Companies → back on A's page. Click Companies again (now inside Companies) → grid. Visit the grid, go Home, click Companies → grid.
- [ ] Open company A, go Home, run `two-weeks companies delete "<A>" --yes` in a terminal, click Companies → grid.

**Not automated:** item order and Dev item toggle, Companies highlight on company page, no-drag, Companies-link memory and fallback, scrolling in a short window.

### T-NAV-2: Job search switcher

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** NAV-4–7
**Setup:** Demo profile (several open and finished searches). A spare profile with no job search for the empty case.

- [ ] Look at the switcher → current search's icon, name and dates ("Since Oct 3" style while open, "Oct 3 – Dec 1" when ended, year only when not this year).
- [ ] Open it → "Ongoing" then "Finished" groups, newest start first within each; each row shows dates and "N applications" ("1 application"); current search has a check.
- [ ] Pick another search → Applications list, Home stats and tabs switch to it.
- [ ] On Applications, edit an open application without saving, then pick another search in the switcher → "Save your changes?" prompt; Cancel → old search stays current and the edit is still there. Repeat and Discard → switches.
- [ ] Click "Manage job searches" → Settings opens scrolled to "Job searches".
- [ ] In a profile with no job search (delete them all in Settings) → switcher reads "No job search".

### T-NAV-3: Sidebar goal and Home badge

**Manual:** [ ] · **Automated UI:** Yes — AppSidebar.test.ts
**Covers:** NAV-11, NAV-12
**Setup:** Demo profile; set the goal in Settings > Job searches > "Application goal".

- [ ] Set a weekly goal of 10 → under the switcher on every page: "This week", "count/goal", a progress bar, "N to go · D days left" (D counts today; "1 day left" on Sunday).
- [ ] Change period to day → "Today" and "N to go" with no days; month → "This month".
- [ ] Set the goal at or below this week's count → "Goal met!".
- [ ] Collapse the sidebar → a ring around the count; hover → "N of M applications this week". Click it → Home.
- [ ] Turn the goal off → the goal slides out; on → slides in.
- [ ] With "Waiting on you" cards on Home → Home item shows a badge with the count; collapsed it sits on the icon's corner and the tooltip reads "Home, N waiting on you". Clear all cards (answer them) → badge gone.

**Not automated:** slide in/out animation, real goal counts from the store.

### T-NAV-4: Back and forward

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** NAV-8, NAV-9

- [ ] Visit Home → Applications → Companies → Journal. Press Alt+Left twice → Applications; Alt+Right → Companies (macOS Cmd+[ / Cmd+]).
- [ ] Use mouse buttons 4/5 and the keyboard's Back/Forward keys (if present) → same walk.
- [ ] Open a modal (e.g. "Log activity") and press Alt+Left or mouse 4 → page doesn't change.
- [ ] Focus a text field (Applications search) and press Alt+Left → no navigation.
- [ ] On Applications, edit an application without saving, click Home in the sidebar → "Save your changes?"; Cancel → stays on Applications. Repeat with Alt+Left → same prompt.

### T-NAV-5: Report a bug

**Manual:** [ ] · **Automated UI:** Partial — AppSidebar.test.ts, BugReportDialog.test.ts
**Covers:** NAV-14–18
**Setup:** Demo profile, used for a few minutes so the log has lines.

- [ ] Look at the sidebar → "Report a bug" just above Settings ("Dev tools" between them in dev builds). Collapse → bug icon with "Report a bug" tooltip.
- [ ] Click it → "Report a bug" dialog with "Open a GitHub issue", "Copy diagnostics", "Save as zip" and "Close".
- [ ] "Open a GitHub issue" → browser opens the repo's bug report form with "Diagnostics" filled (app version, packaged or dev, OS, Electron, Chrome, Node) and no log lines.
- [ ] "Copy diagnostics" → "Diagnostics copied."; paste → diagnostics then "Recent log:" and up to 50 lines, with no company names, emails, links or paths from the demo data.
- [ ] "Save as zip" → save dialog in Downloads named "two weeks bug report.zip"; cancel → nothing shown. Save → "Bug report saved."; the zip holds `diagnostics.txt`, `main.log` and (after a restart) `main.previous.log`, scrubbed.

**Not automated:** the browser opening, real clipboard, real zip contents from the app's log, OS save dialog.

## Onboarding

### T-ONB-1: First run through onboarding

**Manual:** [ ] · **Automated UI:** Partial — onboarding.spec.ts
**Covers:** APP-3, ONB-1–3, ONB-5–9, ONB-12, ONB-16, NAV-10
**Setup:** A fresh named profile (`npm start onb1`; delete `profiles/onb1/` to redo). AI features left off here (T-ONB-3 covers them).

- [ ] Launch → redirected to onboarding: "Step 1 of 4", progress bar, two weeks logo, "Welcome", "Let's get you hired.", "Get started" with the theme toggle where Back would be; no Back.
- [ ] Click the theme toggle ("Switch to dark theme") → app goes dark; "Get started" label is white, not dim. Toggle back.
- [ ] "Get started" → step slides in from the right; "Step 2 of 4"; Next disabled.
- [ ] "Read the terms" → terms and license summary expand. "Share anonymous usage data" switch is on, with the "Crash reports go to Sentry, ..." text.
- [ ] Check "I accept the terms" → Next enabled. Click Next → step 3. Click Back → step slides from the left, acceptance still checked.
- [ ] Quit the app on step 3, relaunch → onboarding comes back (APP-3). Settings would show "Terms accepted on <date>." already (check after finishing).
- [ ] Step 3 "I started looking on": set a future date → error and Next disabled; set today or earlier → enabled.
- [ ] Turn on "Set an application goal" → count 10 and period (day/week/month) appear; type 0 or 1000 → Next disabled; set 5 / week.
- [ ] Turn on "Mark quiet applications as ghosted" → "Mark as ghosted after" 30 with 14, 30 and 60 presets; type 0 or 366 → Next disabled; click 14.
- [ ] Next → step 4 shows "Use AI features" off, button reads "Finish". No step asked for name or email.
- [ ] Finish → Home; switcher shows "<Mon YYYY> search" with the picked start date; goal shows 5/week. Settings shows the ghost days 14, usage data as chosen, and "Terms accepted on <date>.".
- [ ] Press Alt+Left → does not return to onboarding.

**Not automated:** theme toggle, terms text and usage switch, Back and the slides, the ghosted step, keyboard back.

### T-ONB-2: AI features step

**Manual:** [ ] · **Automated UI:** Partial — AiSignIn.test.ts
**Covers:** ONB-8, ONB-13–15, ONB-17, ONB-43, A11Y-5, DEV-4
**Setup:** Fresh named profile (or Dev > "Onboarding" in demo). At least one supported AI CLI installed; for the sign-in card, one installed but signed out. Two installed providers for the provider-change step if possible.

- [ ] Reach step 4, turn on "Use AI features" → rings ripple out above "Looking for AI tools on this computer…", then "Pick an AI provider" with a card per installed tool and its version; the saved provider (or first installed)  is preselected.
- [ ] Tab to the provider cards → one Tab stop; arrows, Home, End move the check.
- [ ] With the picked provider signed out → the sign-in card shows under the provider cards; Finish still enabled. Sign in there → tools are checked again.
- [ ] Dev page (or Dev tools panel) "Pretend no AI tools are installed" on, turn AI off/on → "No supported AI tools found. Install one of these, then check again." over every supported provider, each linking to its install page, plus "Check again"; Finish disabled. "Check again" → still none. Turn the pretend switch off, "Check again" → providers show.
- [ ] Pick a provider different from the saved one, Finish → Settings shows that provider with both model choices reset to its defaults.
- [ ] Re-run with AI on and the same provider → model choices kept.

**Not automated:** provider detection, roving focus on the provider cards, pretend switch, model reset.

### T-ONB-3: Re-running onboarding from the Dev page

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** ONB-3, ONB-9–11, DEV-1
**Setup:** Demo profile (dev build, developer features on), after T-ONB-1 or with existing data. For the save failure, a SQLite tool that can hold a write lock (e.g. DB Browser for SQLite).

- [ ] Dev page > "Onboarding" → onboarding opens with every field prefilled from the saved user; start date from the current job search; usage switch as last saved.
- [ ] Walk past terms → Settings' "Terms accepted on <date>." keeps the original date.
- [ ] Change the start date and Finish → no new job search created; the current one gets the new start date and stays current.
- [ ] (optional) Open the profile's `two-weeks.db` in a SQLite tool and hold an uncommitted write, then Finish → "That could not be saved. Check the console and try again." and the step stays. Release the lock, Finish → Home.
- [ ] Turn "Developer features" off → Dev item gone, so there is no way back into onboarding (DEV-1).

### T-TOUR-1: The tour offer

**Manual:** [ ] · **Automated UI:** Yes — TourLayer.test.ts
**Covers:** ONB-18

- [ ] Finish onboarding → Home opens with "Take a quick tour?" centered over a dimmed page, "Not now" and "Show me" ("Show me" focused).
- [ ] Click the page behind → nothing happens. Press Tab repeatedly → focus stays in the offer.
- [ ] Press Escape → closes. Navigate around and back to Home → it doesn't come back.
- [ ] Re-run onboarding, Finish, click "Not now" → closes, not shown again.

### T-TOUR-2: Walking the tour

**Manual:** [ ] · **Automated UI:** Partial — TourLayer.test.ts
**Covers:** ONB-19, ONB-20, ONB-23, ONB-24, ONB-27–ONB-37
**Setup:** Demo profile with tabs open on Applications and on the Documents page. AI features on (with a provider that can research) for the first run, off for a second.

- [ ] Settings > General > "Guided tour" > "Take the tour" (or "Show me" after Finish) → first stop: window dimmed except the whole Home page and the sidebar's Home; the card sits at the page's right edge, halfway down, with a brand-colored border; popover with "1 of N", "Home", its sentence, "Next" (focused), "End tour" icon, no "Back".
- [ ] While it runs → sidebar switcher shows "Example search"; Home shows the example's six applications at made-up companies.
- [ ] Next → Applications "Add" lit, sidebar's Applications lit, two rings keep growing out of Add, popover in the middle of the details pane asks to press Add, no "Next". Every later stop on a page lights that page's sidebar item; the dialog's stops don't. Click elsewhere on the page → nothing. Press "Add" → the new application dialog opens and the tour moves on by itself to "Listing URL", popover above the dialog, sentence mentions "an AI assistant".
- [ ] Click inside the dialog → nothing. Next → "Company". Next → the dialog closes; Backend Engineer at Tidewater Logistics (only "Saved" on its timeline) opens with its details pane lit and scrolled to the top of its timeline, the card in the middle of the application list, no "Next". Press "Add event" → the new event form opens with "Applied" picked and the tour moves on to it. Click in the form → nothing.
- [ ] Next → the form closes without adding anything, the whole Companies page lit, no "Next", rings around the Lumen Robotics card. Click another company (any counts) → its page opens and the tour moves on to it, the card in the page's bottom-right corner; the profile shows a site and a job board, no lookup error.
- [ ] Next → "Research with AI" lit, the card beside it on its left. Next → the whole Documents page, which fills with the starter templates and opens the resume with its PDF. Next → the resume's "AI chat" button. Next → the whole "Career Journal" page (two example jobs). Next → the first job's "Interview me", last stop says "Done".
- [ ] Back from "Listing URL" → the dialog closes and the "Add" stop waits again. Back from the new event form → the form closes and "Add event" waits again. Back from the Companies stop → the form opens itself again. Back from the company's page → the Companies stop. Back from the Documents page → the company stops come back on the first company.
- [ ] On the "Add" stop press Enter → Add opens the dialog. On the Companies stop press Right arrow → the first company opens.
- [ ] On every stop with "Next" (or "Done") → rings keep growing out of it.
- [ ] Use Right arrow and Enter to go forward, Left arrow and "Back" to go back → stops move accordingly.
- [ ] Tab in the popover → wraps inside it. Press Mod+Z / Mod+N while it has focus → nothing happens.
- [ ] Press Escape on the Documents page stop → ends. The Documents page shows the user's own documents and tabs again. Check the switcher, Applications (tabs), Companies, Journal → the user's own data and tabs are back, no example rows or tabs anywhere. Restart → nothing from the example saved; no "Classic Resume" starter in the user's resume folder.
- [ ] Press Escape on the "Listing URL" stop → tour ends, the dialog stays open and empty; Cancel closes it.
- [ ] Turn AI features off, run again → "Listing URL" doesn't mention AI; no "Research with AI", "AI chat" or "Interview me" stops; end with "End tour" on a middle stop → data restored again.

**Not automated:** stops opening real pages and the dialog, the example documents folder, example data swap and restore across stores, AI-off stop removal in the real app.

### T-TOUR-3: Tour layout edge cases

**Manual:** [ ] · **Automated UI:** Partial — TourLayer.test.ts
**Covers:** ONB-22, ONB-25, ONB-26

- [ ] Shrink the window to its smallest size, run the tour → every popover stays fully on screen, flipping above or to the other side of its element. On "Add an event" the button is fully visible, ringed, and not covered by the card.
- [ ] On a stop taller than the window (e.g. the whole Home page at minimum size) → only the on-screen part is lit; the popover sits inside the lit area's bottom-left corner.
- [ ] Dev tools "Slow data" "3 s", run the tour → a stop whose element takes over 3 s to appear is skipped forward; going Back over it skips it backward; on the first stop with nothing earlier, Back stays put.

## Home

### T-HOME-1: Page layout and goal band

**Manual:** [ ] · **Automated UI:** Yes — HomePage.test.ts, GoalBand.test.ts
**Covers:** HOME-2, HOME-8, HOME-9, HOME-32
**Setup:** Demo profile.

- [ ] Open Home → top to bottom: goal band, week board, "Waiting on you" beside "After this week", "Other work search activity", "This search so far".
- [ ] With a weekly goal of 10 → band reads "This week · N to go" with "count/goal" at its right end and one pip per application, filled for each sent.
- [ ] Set the goal to 30 → one bar instead of pips. Set it at or below the count → "· Goal met!". Daily / monthly → "Today" / "This month".
- [ ] Turn the goal off → no goal band; the week board is first.
- [ ] Switch to another job search in the sidebar → every number on Home changes to that search only.

**Not automated:** switching searches end to end.

### T-HOME-2: Week board

**Manual:** [ ] · **Automated UI:** Yes — WeekBoard.test.ts, HomePage.test.ts
**Covers:** HOME-13, HOME-33–36
**Setup:** Demo profile; add steps this week (one later today with a time a couple of minutes ahead, one earlier this week) and send 7+ applications on one day. A finished search for the last step.

- [ ] Look at the board → seven columns Monday first, short weekday and day of month; today headed "Today" and outlined; earlier days dimmed.
- [ ] A day lists its dated steps (status icon and name, "<title> · <company>", time if any) then applications sent that day (job title over company; "Unknown company" without one). No Saved steps, no Applied step for the send itself.
- [ ] The step later today that hasn't happened is tinted; hover a step → "<step> · <title> · <company>"; hover a sent application → "Sent · <title> · <company>".
- [ ] Wait until its time passes (auto-complete on) → within a minute it loses its tint, without leaving the page.
- [ ] A column with more than six → "and N more"; click → the rest show.
- [ ] Click an entry → Applications opens with that application's tab.
- [ ] Today's "Add" → Applications opens with "Add an application". Switch to a finished search, click "Add" → it asks first (APPS-ADD-21).
- [ ] Narrow the window → the board scrolls sideways.
- [ ] (optional) Leave Home open across midnight (or set the clock to 23:59) → the board moves to the new day.

**Not automated:** minute tick and midnight rollover, sideways scroll.

### T-HOME-3: Waiting on you

**Manual:** [ ] · **Automated UI:** Partial — WaitingOnYou.test.ts, HomePage.test.ts
**Covers:** HOME-24–28, HOME-37, HOME-40
**Setup:** Demo profile with auto-complete (SET-4) off; an application whose current step is Offer-kind; a past step neither marked; an application whose current step is Interview-kind and quiet for 7+ days. 9+ cards in total for the overflow step.

- [ ] "Waiting on you" shows offers first, then "Did this happen?", then "Follow up" cards.
- [ ] Offer card → step icon, "<title> · <company>", "Since <date>", oldest first.
- [ ] "Did this happen?" card → "<step> · <title> · <company>" and its date; "Yes" (primary) and "No". Click "Yes" → card goes, the step reads happened. On another click "No" → card goes, step marked not happened.
- [ ] "Follow up" card → "<title> · <company>" and "No response in N days" ("1 day"). An application quiet since Applied with no reply has no card.
- [ ] Click "Followed up" → card goes without opening the application; the application's timeline has a done, all-day step today titled "Followed up on <step>" using your first Follow-up-kind status (or "Followed up" with the reply icon in slate).
- [ ] With 9+ cards → eight show, then "and N more"; click → all show. Click a card → that application opens on Applications.
- [ ] Turn auto-complete on → no "Did this happen?" cards. Set ghost days to 1 → no "Follow up" cards. Turn ghosting off → follow-ups use 7 days.
- [ ] Answer every card → the section hides and "After this week" takes the full width.
- [ ] (optional) Hold a write lock on the db (SQLite tool), click "Yes" or "Followed up" → error shows under the cards.

**Not automated:** which applications qualify (that logic is tested outside the UI), settings interplay, the real follow-up step on the timeline.

### T-HOME-4: After this week and calendar export

**Manual:** [ ] · **Automated UI:** Partial — HomePage.test.ts, timeline.spec.ts
**Covers:** HOME-10–12, HOME-23, HOME-29–31
**Setup:** Demo profile with dated, not-happened steps from next Monday on (6+), one undated step, one with a time. A calendar app for the .ics check.

- [ ] "After this week" → up to five rows, soonest first; each: month/day, status icon and name, "<title> · <company>", weekday (or "Tomorrow"), time when set. Undated and this-week steps don't appear.
- [ ] Click a row → that application opens on Applications.
- [ ] Each row has an icon-only "Add to calendar" and a "Choose a calendar" chevron (works as TL-33 to TL-35). Week board entries have neither.
- [ ] Click "Export events" in the header → dialog "Export events" on "Upcoming events" with "1 event"/"N events". Pick "All events" → count grows to include past/done. Pick "Date range" → "From" today, "To" 30 days on.
- [ ] Clear "To" → "Pick both dates." and Export disabled. Set To before From → "The end date is before the start date.". Pick a range with nothing → "No events to export.".
- [ ] Close and reopen → back on "Upcoming events" with default dates.
- [ ] "Export" → save dialog "Export events" with default name "two weeks events.ics"; cancel → dialog stays open. Save → dialog closes, card reads "Exported N events." ("Exported 1 event."). Reopen the dialog → note gone.
- [ ] Import the .ics into a calendar, export again, reimport → events update, no duplicates.
- [ ] With the dialog open, delete a step in another way (CLI `two-weeks steps delete <id>`), Export → that step is left out; if none remain → "There are no events to export.", which clears when the choice changes.
- [ ] A search with no dated steps → no "Export events" button. A search with nothing after this week → card stays with "Nothing scheduled after this week." centered.

**Not automated:** ExportEventsDialog entirely, calendar buttons, file output.

### T-HOME-5: Other work search activity

**Manual:** [ ] · **Automated UI:** Yes — OtherActivities.test.ts
**Covers:** HOME-49–51, HOME-53
**Setup:** A search with no logged activities, then 6+.

- [ ] With none → "Log job fairs, workshops and classes for your work search report."
- [ ] "Log activity" → "Log activity" dialog: "Type" "Job board" with a line saying what it covers (changes as you pick other types), "Name" with placeholder "Denver Tech Job Fair, Posted resume on Indeed", "Date" today, "How contacted (optional)", "Place or link (optional)", "Person or confirmation number (optional)", "Notes (optional)" with "Printed on the work search report: what you did or learned.". No delete button.
- [ ] Clear Name and Date, Save → "Give it a name." then "Give it a date.". Escape → nothing saved. Cancel → same.
- [ ] Log a "Job fair" → it lists as "Tue, Nov 10"-style date, name and type, newest first. Week board, goal and stats don't change.
- [ ] Mod+Z → the activity goes; Mod+Shift+Z → back.
- [ ] Log six → five newest with "Show all 6"; click → all, "Show fewer".
- [ ] Click an activity → "Edit activity" with the trash "Delete activity"; edit and Save → updated (Mod+Z does not revert the edit). Trash → "Delete this activity?" with "Keep" and "Delete"; Delete → gone; Mod+Z → back.
- [ ] With Dev "Slow data" "3 s", Save → "Cancel" disabled and Escape does nothing until it lands.
- [ ] Delete the job search in Settings → activities go; undo the delete there → they come back.

**Not automated:** undo/redo of log and delete, job search delete/restore cascade, Slow-data timing in the real app.

### T-HOME-6: Work search report

**Manual:** [ ] · **Automated UI:** Partial — WorkSearchReportDialog.test.ts, HomePage.test.ts
**Covers:** HOME-41–48, HOME-52, GAP-11
**Setup:** Demo search with happened steps of several kinds over 3+ weeks, one undated happened step, a logged activity with a link and one with an address, contacts with role/email/phone, a profile name set in Journal.

- [ ] "This search so far" header → "Work search report" button at its right end. A search with no applications and no activity → no button.
- [ ] Click → "Work search report" with "From"/"To" on last week's Sunday and Saturday; change and reopen → reset.
- [ ] Set a 3-week range → each Sunday-to-Saturday week listed as "<first day> – <last day>" (only days in range) with "N activities", empty weeks included, then "N activities over W weeks".
- [ ] Saved, Rejected, Withdrawn, Ghosted steps and not-happened steps aren't counted; a step after today isn't either; a logged activity in range is.
- [ ] Range with none → "No activities in those dates." and "Save PDF" disabled. Blank date → "Pick both dates."; To before From → "The end date is before the start date."; over 731 days → "Pick a range of two years or less."; week list hidden in those three.
- [ ] With the undated happened step → "1 step with no date is left out. Give it a date to include it." whatever the range.
- [ ] "Save PDF" → save dialog "Save work search report", name "Work search report <yyyy-mm-dd> to <yyyy-mm-dd>.pdf", starting in Downloads; cancel → stays open; save → closes, header reads "Saved a report of N activities.". Reopen → note gone.
- [ ] Open the PDF → landscape Letter, "Work Search Activity Report", "Claimant" with your name, "Period", "Summary" like "6 activities over 2 weeks: 3 applications submitted, 2 interviews, 1 follow-up" with logged types after ("2 job fairs"); weeks headed "Week of <Sunday> – <Saturday>", partial-week note, "No work search activities recorded for this week." for empty; footer "Generated <date> by two weeks from the claimant's own job search records." and "Page N of M".
- [ ] Table columns "Date", "Activity", "Employer and contact details", "Person contacted", "How contacted", "Position sought", "Result so far"; rows oldest first; a company's Phone prints under its address; Activity/Employer/Person/How contacted/Result read as HOME-47; logged activity rows as HOME-52 (type, notes, name, place or link, no position or result).
- [ ] Delete an application, a company and a contact used in the report, save again → none of them named.
- [ ] Known gap to confirm still open (GAP-11): a report covers only one job search.

**Not automated:** PDF content and layout, file dialog, deleted-row exclusion end to end.

### T-HOME-7: This search so far stats

**Manual:** [ ] · **Automated UI:** Partial — HomePage.test.ts
**Covers:** HOME-4–7, HOME-14–20, HOME-22, HOME-38, HOME-39
**Setup:** A new search with fewer than 5 sent, then the demo's biggest search. Settings pay target and currency for HOME-15/16.

- [ ] New search → caption "N applied · N interviews · N offers · N companies" (singular for one) and "Stats show here once you've sent 5 applications."
- [ ] Demo search → four cards. Activity: 30d selected; summary "N applications in the last 30 days · X.X per day"; empty days are gaps. Click 5d, 10d → summary updates.
- [ ] "All" on a span over 60 days → weekly bars labelled "Week of <date>"; summary "N applications all time".
- [ ] Hover or Tab to a bar → its count and date. Y axis labels 0 and an even top.
- [ ] Responses → rate, "N of M applications got a reply", median days "across N replies". A search with no replies → "No replies yet.".
- [ ] Pay spread → 10 bars, "N applications · median $X/yr"; hover a bar → count and range. Under it "N without pay listed" and "N in other currencies left out (showing USD)" when nonzero.
- [ ] Set a pay target → dashed line, axis widens, "Your target: $X".
- [ ] Search with no pay → "No applications with pay yet."; with 1–2 → "Add pay to at least 3 applications to see the spread.".
- [ ] Skills in demand → up to 30 alphabetical, sized by count; hover → "N of M listings". Too few → "Add skills to at least 5 applications to see which come up most.".

**Not automated:** the four charts (ranges, tooltips, axes, target line, currency notes, skill click).

## Applications page: List header (search, sort, filter) and Cards

### T-APPS-1: Read the card list

**Manual:** [ ] · **Automated UI:** Partial — ApplicationSummaryCard.test.ts, ApplicationsPage.test.ts
**Covers:** APPS-CARD-1–7, APPS-CARD-12, APPS-CARD-14–18
**Setup:** Demo profile (`npm start`), Applications page. Some cards should have offer pay, pros/cons and several steps.

- [ ] Look at the layout → search box over a column of cards and an "Add" button on the left; sort and filters over the details area on the right.
- [ ] Switch the current job search (sidebar) → the list shows only that search's applications; switch back.
- [ ] Check a card with a company → title, company name, its logo or monogram at 40px on the left; a listing with an agency shows "via <agency>".
- [ ] Add an application with a title and no company → card reads "Unknown company" in italics with no logo. ("Untitled application" needs a listing with no title, which the forms don't allow.)
- [ ] Find a card with listing pay → pay line shows base and total with no tag; a card whose latest happened step carries company pay → tagged "Offer"; a counter-offer step is skipped.
- [ ] Card with pros/cons → "N pros · N cons · Score +N", score green above zero; make the score negative (add a heavy con) → red.
- [ ] Mini timeline → last two happened steps and next two upcoming, in timeline order; hover a step → full status as hover text, the chip doesn't resize; clicking it does nothing beyond opening the card.
- [ ] A card with no steps (delete all steps of one application) → "No timeline events yet."
- [ ] Open the "Card size" dropdown left of the search box → "Large cards", "Compact cards", "Logos only", each with its icon, the current one ticked. Pick "Logos only" → the list slides shut, each card shrinking into its logo with no jump at the end, and the details widen; hover a logo → "<title> — <company>"; restart → still logos.
- [ ] Pick "Compact cards" → the list slides open, narrower than before; each card shows only its logo, title, company and pay. "Logos only" from there shrinks each card into its logo with no jump. "Large cards" → star, pros/cons and timeline are back. Restart on compact → still compact.
- [ ] Close every tab → the dropdown has no "Logos only".
- [ ] On large cards, shrink the window to its smallest size → the list collapses to logos by itself and "Add event" is fully visible. Resizing never slides. Pick "Large cards" → cards fill the page; click one → back to its details; double-click one → its tab is pinned.
- [ ] Click the star → toggles favorite without opening the card; aria-label/hover flips between "Add to favorites" and "Remove from favorites".
- [ ] Scroll the list past half its height → scroll-to-top button ("Scroll to top") appears; click it → list returns to the top and the button hides.

**Not automated:** pay line and Offer tag, pros/cons line, mini timeline content, per-search scoping, scroll-to-top, star tooltip on failure.

### T-APPS-2: Search the list

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-HDR-1–2, APPS-HDR-12–13
**Setup:** Demo profile.

- [ ] Type a company name in "Search title or company" → only matching cards; the list scrolls to the top on each change.
- [ ] Type one word from a title and one from the company ("engineer acme" style, mixed case) → only cards matching both terms show.
- [ ] Type a term that matches nothing → "No applications match."
- [ ] Press Escape in the box → it clears; type again → an x appears; click x → clears and the x hides.
- [ ] Press Mod+F from elsewhere on the page → focus jumps to the search box with its text selected.
- [ ] Set a search, then switch job search → the same search text applies there.
- [ ] Restart the app → search is empty again.

### T-APPS-3: Sort the list

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-HDR-3–6, APPS-HDR-15–16, COMP-15
**Setup:** Demo profile; at least one application with pay in another currency and one with no pay.

- [ ] Default → "Last Update" active, newest change first.
- [ ] Edit and Save one application's listing → it moves to the top; star another → it does not move; add a pro/con → does not move.
- [ ] Hover the active sort → "<order> first. Click for <opposite> first." text; hover an inactive sort → its starting order only ("Highest pay first").
- [ ] Click "Pay" → highest yearly pay first; applications in another currency follow, then ones with no pay.
- [ ] Click "Pay" again → chevron rotates, lowest first; the other-currency and no-pay cards stay at the bottom; hover text now offers highest first.
- [ ] Set "Your yearly estimate" on a low-paid application's package (COMP-15) above everyone else → it ranks first under Pay.
- [ ] Click "Upcoming" → resets to its natural order: soonest dated step from today first; applications with no dated step last.
- [ ] Click "Pros/Cons" → highest score first; no pros/cons sort last in both directions.
- [ ] With a screen reader or the accessibility tree, check the sort buttons are named with direction, e.g. "Pay (highest first)".

### T-APPS-4: Filter the list

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-HDR-7–11, APPS-HDR-14, APPS-HDR-17
**Setup:** Demo profile; some apps starred, some only Saved, some Rejected/Ghosted, one with a Follow-up as its last step, one with no happened step.

- [ ] Click "Favorites" → only starred cards; click again → all back.
- [ ] Click "Saved only" → only applications whose every step is Saved-kind.
- [ ] Open "Statuses · N selected" → status options listed then any off-list statuses in use; no Follow-up-kind options; Rejected/Ghosted kinds start unchecked and those cards are hidden.
- [ ] Check the application whose last step is a Follow-up → it is filtered by the step it chased.
- [ ] Rename a Rejected-kind option to "Declined" in Settings → still hidden by default.
- [ ] Uncheck one status → its cards hide; switch job search → same status stays unchecked there.
- [ ] Click "Show all" → everything checked; click "Default" → Rejected/Ghosted unchecked again.
- [ ] Add a new status option in Settings → it shows checked without opting in.
- [ ] Uncheck every status → an application with no happened step still shows.
- [ ] Narrow the window until the header no longer fits → search stays, "Sort & filter" toggle appears; click it → sort and filters show on a second row; widen → single row again; narrow → still open. Go to another page and back, then restart → still open. Close it, restart → still closed.

## Applications page: Board

### T-APPS-6: The board and its modal

**Manual:** [ ] · **Automated UI:** Partial — ApplicationsPage.test.ts, ApplicationDetailsModal.test.ts
**Covers:** APPS-BOARD-1–20, ONB-42
**Setup:** Demo profile, Applications page on the list, one tab with an unsaved edit. SET-5 off.

- [ ] Click "Board" in the header's view switch → the unsaved-changes prompt; Cancel → still the list. Again, Discard → the board. Restart → still the board.
- [ ] Look at the columns → one per status in the "Statuses" checklist's order, each with its icon or dot, name and card count; no Rejected or Ghosted column; an empty column reads "No applications".
- [ ] Delete every step of one application (in the modal) → it moves to a first "No status" column, which goes when the application gets a step again.
- [ ] Turn "Saved only" on in the list, switch to the board → no "Saved only" button, and every column still has its cards. Search, sort and filter → cards hide and reorder inside their columns; check "Rejected" in "Statuses" → its column shows. Scroll a column, change the sort → it is back at its top.
- [ ] Look at a card → logo, title, company, pay, pros/cons and star, no mini timeline. Click the star → toggles without opening.
- [ ] Click a card → a modal named for its title with the whole details pane and a "Close" x after Delete. Switch to the list → its tabs are as they were.
- [ ] In the modal add an Interview event dated today → close → the card is in the Interview column.
- [ ] Drag a card onto another column → the column outlines in teal; drop → "Move “<title>” to <status>" with the event form filled in (status, today, Happened: Yes) and a footer holding the checkbox, "Cancel" and a primary "Add event"; in a short window the form scrolls and the footer stays. Cancel → nothing changes. Drop again, set a time, "Add event" → the card is there and its timeline has the event. Mod+Z → it is back. Its own column and "No status" show no outline and take no drop.
- [ ] Drop again, tick "Don't ask again, just set the status", "Add event" → the header's "Ask on drop" is off; the next drop moves the card with no dialog. Turn "Ask on drop" on → the dialog is back. Restart → the choice is kept.
- [ ] Drag a card from Interview onto Applied → "Move “<title>” back to Applied?" with the number of later events. "Remove N events" → the card is in Applied and its timeline ends there; Mod+Z → every event is back. Again, "Add a new event" → the event form (or straight to a new Applied event with "Ask on drop" off).
- [ ] Drag a card onto an Accepted column and add the event → the offer-accepted dialog.
- [ ] Make the window as short as it goes and open a card → the modal's header and its buttons are clear of the window controls.
- [ ] Edit the notes, press Escape → the unsaved-changes prompt; Cancel keeps the modal, Discard closes it. Edit again, Mod+S → saved, modal still open. Open a select or "Add event" and press Escape → only that closes. Click outside the modal → closes, with the same prompt when edited; with a select open → only the select closes. Drag a text selection out of a field and let go outside → stays open.
- [ ] Delete the application from the modal → the modal closes and focus is on the next card.
- [ ] Click "Add" in the header (or Mod+N), add an application → it opens in the modal.
- [ ] From Home, click an application row → the board, with it open in the modal. In the modal delete one of its events, Mod+Z → the event is back; close, Mod+Z again → the modal stays closed.
- [ ] Drag a column by the grip left of its title → a picture of that column alone follows the pointer, the column dims, and a teal bar marks the gap where it will land without any column moving; hold it over the column's own neighbour → no bar. Drop → it settles there. With more columns than fit, hold a dragged column, then a dragged card, near the board's right edge → the board scrolls that way, faster nearer the edge, and stops when the pointer moves back; the left edge scrolls back. Focus a grip, press Right and Left → it moves a place each way and keeps focus. "No status" has no grip. Restart → the order is kept; Settings' status list and the "Statuses" checklist are in their own order. Uncheck a moved status, check it again → its column is back in its place.
- [ ] Narrow the window → the board scrolls sideways; a long column scrolls on its own.
- [ ] "Zoom out" a few times → columns and cards shrink and more columns fit, the header and an opened modal stay full size; the percent follows, and the minus disables at 50%. Ctrl+wheel over the board zooms too; a plain wheel scrolls. Click the percent → 100%. Zoom out, restart → the level is kept. Drag a card to another column while zoomed out → it lands. At 125%, in a short window, drop a card on another column → the dialog is at normal size with "Add event" in reach; Ctrl+wheel over it leaves the zoom alone. Open its icon picker, press Escape → only the picker closes.
- [ ] Switch List ↔ Board → the old view fades out and the new one fades in, settling into place; with reduced motion on in the OS, only the fade.
- [ ] Settings → rerun the tour → the applications stops show the list, then a "Board view" stop shows the example's applications in columns with its popover at the bottom right; Back returns to the list and the new event form, Next goes to Companies. After the tour the board (or the list, if that was the choice) is back.
- [ ] A fresh profile with no applications, on the board → "No applications yet." with the import link.

**Not automated:** the tour's board stop switching the view and where its popover sits, a real column drag, its picture and bar, how edge scrolling feels, how the zoomed board lays out, the view transition, a real drag and its outline, the modal's clearance under the window controls, column headers and counts in the real layout, scrolling, focus after a delete, popovers taking Escape, the new application opening in the modal.

## Applications page: Cards (empty states)

### T-APPS-5: Empty list and no job search

**Manual:** [ ] · **Automated UI:** Partial — NoJobSearch.test.ts
**Covers:** APPS-CARD-1, APPS-CARD-13, APPS-ADD-22, APPS-IMP-1
**Setup:** A named profile (`npm start blank`), onboarding finished.

- [ ] Open Applications with no applications → "No applications yet." with "Import from a spreadsheet" under it; click it → "Import applications" opens; Cancel.
- [ ] Details area → "Nothing is open".
- [ ] In Settings, delete the only job search (SET-27) → Applications reads "No job search yet." with "Start a job search" instead of the import link.
- [ ] Press "Add" → "No job search yet" dialog; Cancel → nothing opens; Mod+N then Escape → nothing opens.
- [ ] Press "Add" → "Start a job search" → a search named like the Settings default starting today becomes current and "Add an application" opens; Cancel it.
- [ ] Delete the search again; click the list's "Start a job search" → search created and made current, list now reads "No applications yet.".

**Not automated:** the empty-list import link, the Escape path, the "No applications yet." text.

## Applications page: Add an application

### T-ADD-1: Add an application by hand

**Manual:** [ ] · **Automated UI:** Partial — NewApplicationModal.test.ts, addApplication.spec.ts
**Covers:** APPS-ADD-1, APPS-ADD-7–13, APPS-ADD-26–28, PICK-1, LIST-1, LIST-3, LIST-15
**Setup:** Demo profile, an open (unfinished) current search.

- [ ] Click "Add" → "Add an application" opens with Listing URL focused, all fields blank, a random example title as the Job title placeholder. Escape, press Mod+N → opens again, likely with another placeholder.
- [ ] Check the top → "Status" on "Saved", date today labeled "Date saved"; pick "Applied" → label "Date applied".
- [ ] Footer with no title → "Add" disabled, footer shows the pay estimate line, not a reason.
- [ ] Set the date to tomorrow → "That date hasn't happened yet" under the date; clear it → "Give a date"; Add disabled. Set yesterday.
- [ ] Type a job title; set Workplace Hybrid and onsite days 9 → "A whole number from 0 to 7" under the field and footer reads "Onsite days: A whole number from 0 to 7"; Add disabled. Fix to 3.
- [ ] Travel 150 → "Travel: A whole number from 0 to 100" in footer; clear it.
- [ ] Widen/narrow the window → Listing section is two columns when wide, one when narrow.
- [ ] In Company type a new name, pick `Create "<name>"` from the list, then Cancel the modal → nothing else written, but the company exists on Companies.
- [ ] Reopen → back on Saved/today, all blank. Title, a typed new company name left unpicked, "Applied", yesterday; Add → modal closes, new app opens pinned in the focused pane; timeline shows a happened Saved and an Applied step on yesterday at midnight, with the first Saved-kind and Applied-kind options' look; a new company with only that name exists.
- [ ] Add one more with "Saved" and today → only a Saved step, timed now.
- [ ] Press Mod+Z → the last application disappears (and any company Add created for it).
- [ ] (Hard to provoke) Make Add fail, e.g. delete the picked company from another window/CLI between picking and Add → error in the footer; a company Add created is gone.

**Not automated:** focus and placeholder, Mod+N, the steps' option look, Cancel/Escape writing nothing, Create-company staying, undo, two-column layout.

### T-ADD-2: Add from a listing url

**Manual:** [ ] · **Automated UI:** Partial — NewApplicationModal.test.ts, addApplication.spec.ts
**Covers:** APPS-ADD-2–6, APPS-ADD-14–15, APPS-ADD-23–25, APPS-ADD-30–32, PICK-4, COMP-17
**Setup:** Dev build, network on. Settings currency set (SET-45). For the parser checks, a listing page you control (any static host) with the texts below.

- [ ] Focus Listing URL → saved dev listing urls offered as suggestions; pick one → read starts as if pasted (spinner in the url field).
- [ ] Type a url by hand → nothing is read. Paste a real listing url → spinner, then title, description, position fields, location, company, pay and skills fill.
- [ ] A listing at a company you already have (name differing by case or "Inc.") → that company is picked; a new company name waits unpicked in the box, with its site's logo at the start once loaded.
- [ ] Type a different title, then paste another url → title kept, other read fields refilled.
- [ ] While a read spins, change the url → read cancels, fields already filled stay. Paste again and press Escape mid-read → closes, nothing written.
- [ ] Paste a LinkedIn job url → no spinner; "LinkedIn's terms don't allow apps to read its listings automatically. Fill in the details yourself, or paste the link to the same job on the company's own site." under the field. Fill a title and Add → the application has the LinkedIn url.
- [ ] Paste a dead url (e.g. `https://example.invalid/job/1`) → "Error getting job info" with the full error as tooltip and "Retry"; Retry keeps the message while it spins.
- [ ] Paste the url of an application you already have, with a trailing slash or `utm_source` added → "Already added: <title> at <company>" under the field; Add stays enabled. One in another search → "Already added in <search>: ...".
- [ ] Add a read listing whose company is new → the company is created with the company's own site (never the board or LinkedIn) and gets its logo right away. Retype the company name before Add on another one → company created with no url, no logo lookup.
- [ ] Pay package currency → starts as Settings' currency when the page names none.
- [ ] (Controlled page) Text "Salary: $120-150K" plus "$50 - $100 million funding" → base 120,000-150,000; "Up to $150,000" → max only; "CA$90,000" → CAD; "€50.000" → 50,000.
- [ ] (Controlled page) "Up to 25% travel" → Travel 25; "Travel: 10-20%" → 20; "401(k) 4% match" alone → empty; "Little to no travel" → empty.
- [ ] (Controlled page) Title "Senior Director of X" → Seniority Director; "Product Manager" with "senior engineers" in text → empty.

**Not automated:** dev url suggestions, the parser rules (listingParse.test.ts is non-UI), logo lookup actually fetching, currency default.

### T-ADD-3: Read a listing with AI

**Manual:** [ ] · **Automated UI:** Partial — NewApplicationModal.test.ts
**Covers:** APPS-ADD-16–19, APPS-ADD-29, SKILL-3
**Setup:** AI features on (SET-6), a working AI provider, a "Listing reader model" picked (SET-25). Some skills in the journal.

- [ ] Open Add → no "Read with AI". Paste a dead url → still none after the failure.
- [ ] Paste a real listing → once fields fill, "Read with AI" shows under the url.
- [ ] Click it → spinner in the button (not the url field) and a timer counting from "0:00"; edit the title meanwhile.
- [ ] When it ends → timer hides; empty fields fill, your edited title is kept; Skills replaced by the model's list, with years like "5+ yrs" where stated; a skill written as "JS" on the page shows as your journal's "JavaScript" with brand outline.
- [ ] Start another AI read and close the modal → it stops, nothing written. Start one and change the url → stops.
- [ ] Turn off the network (or break the provider) and click "Read with AI" → "The AI couldn't read the listing" beside the button with the error as tooltip; form unchanged; the button stays.
- [ ] Turn AI features off in Settings and reopen → no "Read with AI" even after a read.

**Not automated:** a real model run, journal-name matching, skills replacing JSON-LD ones.

### T-ADD-4: Add into a finished search

**Manual:** [ ] · **Automated UI:** Partial — NoJobSearch.test.ts
**Covers:** APPS-ADD-20–21
**Setup:** Demo profile. Give the current search an end date in Settings; have one other open search.

- [ ] Press "Add" → ""<name>" is finished" with "Switch to "<newest open name>"", "Add here anyway" and Cancel. Cancel → nothing opens; Mod+N then Escape → nothing.
- [ ] With a dirty tab open, "Switch to ..." → unsaved-changes prompt first; then that search is current and "Add an application" opens.
- [ ] Switch back to the finished search; "Add here anyway" → Add opens in the finished search.
- [ ] Give every other search an end date too → the dialog offers "Start a new search"; pick it → a new search starting today is current and Add opens.
- [ ] In Add, type a title, click "Import from a spreadsheet" beside the heading → Add closes, typed text dropped, "Import applications" opens. (While Add is saving the link is disabled.)

**Not automated:** the Switch and Start-new paths, the unsaved prompt in between, the import link.

## Applications page: Import from a spreadsheet

### T-IMP-1: Pick a file

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-IMP-1–5, APPS-IMP-19, APPS-IMP-32
**Setup:** Files from `test/main/import/fixtures/` (`clean/job-hunt.xlsx`, `clean/app-export.csv`); a non-spreadsheet renamed to `.xlsx`.

- [ ] Open "Import applications…" from Settings > Data → dialog with steps "File", "Columns", "Review" (no "Listings"/"Statuses" yet). Escape closes it; reopen.
- [ ] Next with nothing chosen → disabled, "Choose a file to import.". Dashed box reads "or drop a file here".
- [ ] Drag two files onto the box → highlights, then "Drop one file at a time."; drop `job-hunt.xlsx` → file name and row count show, button reads "Choose another file…".
- [ ] "Sheet" select shows, starting on "Summary"; switch to "Applications" → header row, data row and mapping reset.
- [ ] "Header row" lists "Row N: <cells>"; pick the "Role, Employer…" row → "Data starts at row" moves to the next non-blank row; set it to the example row's next one to skip "e.g." row.
- [ ] Set "Data starts at row" at or above the header → "The data must start below the header row."; on `app-export.csv`, set "Data starts at row" past the last filled row (if the select offers one) → "There are no rows from that row on.".
- [ ] "Import into" lists searches, starting on the current one.
- [ ] Choose the renamed non-spreadsheet via "Choose another file…" → "The file couldn't be read as a spreadsheet.". (Optional: a >20 MB file → "The file is over 20 MB."; >5,000 rows → "Sheets over 5,000 rows can't be imported.")
- [ ] Back on Columns returns to File with choices kept; Cancel closes and writes nothing.

### T-IMP-2: Map columns and statuses, review and import

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-IMP-6–18, APPS-IMP-29–31
**Setup:** A copy of `clean/app-export.csv`; add columns "Travel" and "Seniority" with values like "up to 25%", "0.25", "150", "none", "Sr.", "Band 4", "N/A"; set one row's Date applied to next month. Demo profile with "Initech" not existing, "Acme Corp" existing (or any matching company).

- [ ] Open from Add's "Import from a spreadsheet", choose the file, Next → Columns lists header, samples, and a field select per column; matching headers start mapped.
- [ ] Set the title column to "Don't import" → Next disabled with "Choose the job title column.", no Preview. Map it back → "Preview" shows the first 3 rows.
- [ ] Map "Location" onto the Notes column → it moves off the Location column.
- [ ] Next → "Statuses" step lists each distinct value (case-folded, "interview" once) with row counts; "Applied" starts on the matching option, "Waiting to hear back" on "Create option"; set one to "Ignore".
- [ ] Next → Review: columns import checkbox, row, title, company ("New" on Initech/Globex…), status, date applied, pay ("$120,000–$150,000 / year", "Up to … / hour"), issues.
- [ ] Umbrella row → "No job title", can't be checked. Hooli row → "Date applied isn't a date", "Pay couldn't be read"; still checked. Travel "150" row → "Travel couldn't be read". Future date row → "Date applied is in the future", date blank.
- [ ] The second Initech row → "Duplicate: Same as row N", unchecked; check it → counts update. Re-import later → rows show "Duplicate: Already in <search>".
- [ ] A row with a date and no status → status shows your first Applied-kind option's text.
- [ ] Chips "All N", "Errors N", "Duplicates N" filter the table; footer "N to import · N skipped · N with errors".
- [ ] Uncheck everything → button disabled, "No rows to import."; recheck → "Import N applications" ("Import 1 application" with one).
- [ ] Import → "Created N · Skipped N · Failed N"; Done closes. Mod+Z does not undo it.
- [ ] Check results: one Initech company shared by its rows, Acme row linked to the existing company; a new status option "Waiting to hear back" at the end of Settings' list with a guessed "Counts as".
- [ ] Open an imported app with a date and status "interview" → Saved and Applied steps on that date (local midnight), then an undated happened "interview" step. Future-dated row → Saved dated now, Applied undated. Pay is the listing base pay; "May 3"-style dates without year took the latest not after today; travel "0.25" is 25, "none" is 0; seniority "Sr." is Senior, "Band 4" kept, "N/A" empty.

### T-IMP-3: AI help on a messy sheet

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-IMP-20–23, APPS-IMP-33–34
**Setup:** AI features on with a working provider; `messy/job-notes.csv`.

- [ ] With AI features off → Columns shows no AI box. Turn on, reopen.
- [ ] Choose the file, Next → box says “Suggest mapping” sends the header and first 20 rows to your AI provider and “Rewrite rows with AI” sends every row, with a button for each.
- [ ] "Suggest mapping" → selects fill and "Suggested by AI. Check it before going on." shows; selects still editable. Pick another header row on File → note gone.
- [ ] Click "Suggest mapping" and press Next (or Back) before it answers → mapping unchanged, no note, no error.
- [ ] "Rewrite rows with AI" → "AI rewrite" step appears after Columns: "Rewriting rows… N of N", progress bar, Stop; Next disabled with "Rewriting rows…".
- [ ] Start a rewrite and press Back → returns to Columns; the rewrite's result or error never shows there and "AI rewrite" is not in the step list.
- [ ] Run it again and press Stop midway → "Stopped after N of N rows. Only those go to review."; let a full one finish → "Rewrote N of N rows.".
- [ ] Next → Statuses (if any) and Review: the coffee-chat row shows "Not an application, per the AI", unchecked and uncheckable; rows left out show "The AI left this row out". Nothing is saved until Import.
- [ ] (If a batch fails to parse) "N rows show as errors in review." and rows show "The AI's reply couldn't be read". Stop before any row → Next disabled "No rows were rewritten.".

### T-IMP-4: Read listing urls during import

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-IMP-24–28
**Setup:** Network on. A csv with Job title, Listing URL, Pay columns: two rows with real, live listing urls and empty description; one with pay filled; one dead url; three urls on the same site; one row with only Travel empty.

- [ ] Map Listing URL → unchecked "Read each listing URL to fill an empty description, pay, workplace and date posted"; leave unchecked → Next goes straight on (no "Listings" step).
- [ ] Back, check it, Next → "Listings" step: "Reading listings… N of N", progress bar, Stop; Next disabled "Reading listings…"; same-site rows advance about 2 seconds apart.
- [ ] When done → "Read N of N listings." plus "1 listing couldn't be read. Those rows keep the sheet's values and are flagged in review.".
- [ ] Review → read rows gain description/pay (pay column shows it); the row with sheet pay keeps the sheet's; dead-url row shows "Listing not read: <reason>" and still imports; row missing only travel wasn't read.
- [ ] Back during a read → stops; Next again → only unread/failed urls are read. Stop midway → "Stopped after N of N listings. Rows not read keep the sheet's values.".
- [ ] A sheet with no fillable rows → "No rows have a listing URL and an empty field to fill.".
- [ ] With "Rewrite rows with AI" first, then the checkbox → listings are read for the rewritten rows too.

**Not automated:** 429 back-off can't be provoked by hand without a test server.

## Applications page: Listing form

### T-LIST-1: Edit listing and position fields

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** LIST-1–6, LIST-14–15
**Setup:** Demo profile; open an application, click "Edit details" (APPS-DET-10).

- [ ] Listing section shows Listing URL, Company, "Listed by (agency)", Date posted (two columns when the pane is wide, one when narrow). In the Add modal Job title is there too.
- [ ] Employment, Engagement, Workplace and Seniority selects each start with "Not specified"; Seniority lists "Intern" … "Executive" in the documented order.
- [ ] Workplace Hybrid → "Onsite days per week" appears; enter 8 → "A whole number from 0 to 7"; 3 is fine.
- [ ] Engagement Contract → "Contract length" (months) appears; 0 or 121 → error; 6 fine. Permanent → it hides.
- [ ] Travel 101 → "A whole number from 0 to 100", Save disabled; empty means unknown; 0 fine.
- [ ] Location takes any text.
- [ ] Switch Hybrid → Remote and Contract → Permanent, Save, reopen "Edit details" → onsite days and contract length are gone.
- [ ] `two-weeks apps edit <id> --workplace "Floating" --seniority "Band 4"` → the form shows "Floating" and "Band 4" as extra options, still selected.

### T-LIST-2: Description markdown

**Manual:** [ ] · **Automated UI:** Partial — JobListingFields.test.ts, MarkdownField.test.ts
**Covers:** LIST-7–8
**Setup:** An application whose description has text.

- [ ] Description section → rendered markdown with "Edit"; click → textarea; "Preview" → rendered.
- [ ] Clear the text while editing → stays a textarea; the toggle shows disabled "Preview"; type one character → enabled, field doesn't jump.
- [ ] Revert, reopen → starts in preview again. An app with empty description → textarea from the start.
- [ ] Enter markdown with a link, a `<form>`/`<button>`, a `<style>`, a remote image and `- [ ] task`; Preview → link opens in the browser; form, button, style and image are gone; task checkbox is disabled.

**Not automated:** link opening and sanitising (markdown.test.ts is non-UI).

### T-LIST-3: Office and commute

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** LIST-9–13
**Setup:** A company with two locations, one with commute time and distance, one without; Settings home address (SET-50) set; open an application at that company, "Edit details".

- [ ] Workplace Remote → no "Office". Onsite → "Office" with "Not specified", the company's locations and "Add location…".
- [ ] "Add location…" → "New location"; Cancel → pick unchanged; again and Save → the new location is picked.
- [ ] Pick the location with figures → "35 min, 18 miles one way · 1h 10m round trip · 5h 50m a week"-style line (Onsite with no day count = 5 days); Hybrid with 2 days → weekly figure recalculates.
- [ ] The location without figures → line leaves the unknown parts out; button reads "Add commute"; with figures "Edit commute".
- [ ] "Edit commute" → "Edit location"; change the minutes and Save → line updates; another listing at that office shows it too.
- [ ] "Google Maps: arrive 8:00 AM" → browser opens driving directions home→office for next Tuesday; "Google Maps: leave 5:00 PM" → office→home. (macOS) "Apple Maps" opens Maps.
- [ ] Clear the home address in Settings → "Add your home address in Settings to open directions." instead.
- [ ] Change the Company → Office back to "Not specified". Pick the office, delete it from "Edit location" → back to "Not specified".
- [ ] Pick an office, switch Workplace to Remote, Save, back to Onsite → office cleared.

### T-LIST-4: Company picker and skills

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** PICK-1–4, SKILL-1–3
**Setup:** Demo profile; journal with a few skills, some with years; "Add an application" open.

- [ ] Type in Company → companies starting with the text first, then others alphabetically; a new name offers `Create "<typed>"`; typing "acme, inc." for an existing Acme lists Acme first and offers no Create.
- [ ] Arrow keys move through the list, Enter picks; Escape closes the list but not the modal.
- [ ] Picked value shows as a button with an x; click it → back to searching; click away without picking → value restored; x clears it.
- [ ] Skills: type "Python" Enter, "Go," → two chips; type "python" Enter → dropped; Backspace in the empty box → removes the last chip; type "Rust" and tab out → added on blur.
- [ ] Click a chip's pencil → "Years required"; 60 → error; 5 → chip "5+ yrs"; 0 → years cleared.
- [ ] A skill also in the journal → brand outline, tooltip "In your journal" (with your years); required years above yours → years in red; unknown years either side → normal.

## Applications page: Compensation editor

### T-COMP-1: Build a pay package

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** COMP-1–7, COMP-9, COMP-11–13, COMP-17, COMP-19
**Setup:** Settings currency set (SET-45). Open "Add an application" (or a listing's Compensation in "Edit details"). The same editor also appears on timeline event pay (covered under Pay over time).

- [ ] Empty package → Currency prefilled with Settings' currency, Hours a week placeholder 40, Notes; "No pay listed." and "No benefits listed.".
- [ ] Currency "US" → "Use a 3-letter code, like USD."; suggestions appear while typing; Hours 200 → error; footer/Save blocked with "Currency: …" / "Hours a week: …" (first problem only).
- [ ] "Add pay" → Base pay row; again → Bonus (first unused kind); kind select lists all ten pay kinds; "Add benefit" lists the nine benefit kinds.
- [ ] Base pay Amount "120k" to "150k" per year → estimate "Expected $X/yr"; switch measure to Percent and back → only the chosen measure saves.
- [ ] Type "abc" → "'abc' isn't a number."; min above max → "The low end is above the high end."; Save/Add blocked as "Base pay: <problem>".
- [ ] Bonus Percent 10 of base pay with "Guaranteed" off → estimate shows Expected and a separate "Guaranteed $Y/yr".
- [ ] Sign-on bonus Amount one time → "One-time $Z"; Health insurance Amount per month → "Benefits $W/yr".
- [ ] Paid time off measure offers Unlimited; Dental doesn't. Count with days on PTO; 2.5 → "Use a whole number.".
- [ ] Commission Percent of revenue → listed as a warning under the estimate (can't annualize).
- [ ] x on a row → slides out; "Add pay" slides one in. Clear Currency, Save → it takes Settings' currency; with Settings' currency blank, stays blank.

### T-COMP-2: Details, reorder and your estimate

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** COMP-8, COMP-10, COMP-14–16, APPS-CARD-3
**Setup:** An application with a saved package; open "Edit details".

- [ ] A section with one row → no grip. Add two more pay rows → grips "Reorder <item>" appear.
- [ ] Drag a row by its grip → a line marks the drop spot; drop. Focus a grip, press Up/Down → moves one place. Save, reload (Ctrl+R) → same order.
- [ ] Row details toggle → Label and Notes; on Equity also "Vests over (years)", "Cliff (months)", Shares, Strike price. Equity rows and rows with label/notes open on load.
- [ ] "Your yearly estimate" with hint "Replaces the calculated yearly figure when it doesn't reflect the job."; enter only a low end → saves as both; estimate line leads "Your estimate $X/yr" and labels the rest "Calculated".
- [ ] Card's pay line total shows the override even beside a yearly base. A package with only an override still counts as pay (card shows it).
- [ ] Bad override "x" → message under the fields; save blocked "Your yearly estimate: 'x' isn't a number.".
- [ ] (Needs a package saved with an unknown kind, period or unit, e.g. via `two-weeks call compensation:update` or a db edit) → the unknown value stays selected and selectable.

## Applications page: Tabs and panes

### T-TABS-1: Preview and pinned tabs

**Manual:** [ ] · **Automated UI:** Partial — TabStrip.test.ts, ApplicationSummaryCard.test.ts
**Covers:** APPS-TAB-1–6, APPS-TAB-16, APPS-TAB-23–25, APPS-TAB-29, APPS-CARD-8–9, APPS-CARD-11
**Setup:** Demo profile; close all tabs.

- [ ] Nothing open → "Nothing is open" centered.
- [ ] Click a card → opens as preview tab (italic) with thumbtack "Keep open"; click another card → it replaces the preview.
- [ ] Tab shows company logo/monogram at 16px (building icon with no company), job title; hover → "<title> — <company>".
- [ ] Click "Keep open" → pinned. Double-click a preview tab → pinned. Double-click the thumbtack → one click only, no re-pin; double-click the close button → doesn't pin.
- [ ] Pinned thumbtack "Unpin" → it becomes the preview; the old preview closes.
- [ ] Ctrl/Cmd+click, middle-click and double-click cards → each opens pinned just after the active tab.
- [ ] Edit the preview tab's listing → it pins; its thumbtack is disabled ("Kept open while it has unsaved edits"); a dot replaces the close button until hovered.
- [ ] Cards: focused tab's card has a solid border, other open tabs' cards faint, rest none. Focus a tab whose card is off-screen → list scrolls it into view.
- [ ] Keyboard: Tab to a tab, Enter/Space activates it; Tab again → past the strip, not to its thumbtack or close button. Shift+F10 → "Keep open"/"Unpin" first in the menu; pick it → pinned/unpinned. Delete → the tab closes.
- [ ] Click into a second pane's body (see T-TABS-3) → its tab focuses; card clicks now open there.

**Not automated:** card borders, scroll into view, logo/tooltip, Ctrl/middle-click on cards, Enter/Space on tab buttons, pane focus.

### T-TABS-2: Close tabs and the unsaved prompt

**Manual:** [ ] · **Automated UI:** Partial — TabStrip.test.ts, editApplication.spec.ts
**Covers:** APPS-TAB-7–8, APPS-TAB-20–21
**Setup:** Five pinned tabs; edit two of them without saving. SET-5 off.

- [ ] x closes a clean tab; middle-click another; Mod+W the focused one.
- [ ] Close a dirty tab → "Save your changes?" with Cancel, Discard, Save; Escape → Cancel, tab stays.
- [ ] Discard → closes without saving. Save on a draft with a problem (e.g. travel 200) → tab stays open with the error.
- [ ] Right-click a middle tab → "Keep open" or "Unpin", "Close all to the right", "Close all to the left", "Close all others", "Close group", "Move left", "Move right", "Split right", "Create tab group", "Unsplit panes"; on the last tab "Close all to the right" is disabled; "Unsplit panes" disabled with one pane.
- [ ] "Close all others" with two dirty tabs → asked about each in turn; Cancel on the first stops, nothing more closes.
- [ ] Prompt again → check "Don't ask again, always save" → Discard disables; Save → SET-5 is on in Settings. Edit and close → saves silently. Make the save fail → prompt shows.
- [ ] Turn SET-5 back off.

**Not automated:** context menu, Mod+W, the SET-5 path.

### T-TABS-3: Groups, panes and dragging

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-TAB-9–15, APPS-TAB-17, APPS-TAB-19, APPS-TAB-22, APPS-CARD-10, APPS-TAB-27–28
**Setup:** Wide window (1500px+), eight pinned tabs, one with unsaved edits.

- [ ] Right-click a tab → "Create tab group" → it moves to a new group after its own; the pane shows one group at a time; grips ("Drag to move this group") appear on each group.
- [ ] Drag a group grip to another spot → a bar shows where it lands.
- [ ] Tab menu with two groups → "Move group left"/"Move group right" move the group past the other, then into the next pane or a new one. "Move left"/"Move right", and Ctrl+Shift+PageUp/PageDown on a focused tab, walk the tab through groups and panes; focus ring stays on it. In a field of its pane the keys move it too and the caret stays.
- [ ] Drag a tab along the strip → insertion bar, drops there; the moved tab is pinned and focused.
- [ ] Drag a card onto the strip → opens there; onto a details pane body → added at the end of that group.
- [ ] While dragging, "Drop to open side by side" appears at the right; drop → new pane. Repeat to three panes; a fourth drag shows "New pane" on the last strip instead.
- [ ] Drag the dirty tab to another pane → draft and dirty dot kept.
- [ ] Narrow the window → extra panes share the last column (its strip shows all their tabs, body the most recent); widen → columns return.
- [ ] Right-click → "Unsplit panes" → everything in one pane.
- [ ] With many tabs, wheel over a strip → glides sideways; the shown tab stays pinned to the left or right edge while others scroll behind it; no tab shows past the pane's left edge; corner squares as described.
- [ ] Close every tab; drag a card onto the empty details area → a pane opens.

### T-TABS-4: Layout persistence and outside deletes

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-TAB-18, APPS-TAB-26
**Setup:** Two panes with several tabs in search A; a search B never opened on this machine.

- [ ] Quit and relaunch → search A's panes, groups and tabs come back.
- [ ] Switch to search B → its first application opens.
- [ ] In a terminal, `two-weeks apps delete <id> --yes` for an open tab's application → the tab disappears; its group shows its next most recently used tab. Switch to another search and back → it's gone there too.
- [ ] Delete an app via its pane's trash, relaunch → it is not in the restored layout.

## Application details

### T-DET-1: Header, overview and layout

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-DET-1, APPS-DET-4, APPS-DET-9, APPS-DET-11, APPS-DET-12
**Setup:** Demo profile (`npm start`). Pick an application with a listing url, a company with a website, stated pay, benefits and skills; another with no company and no url.

- [ ] Open the application from Applications → header shows star, title, pen ("Edit job title"), "View listing", Revert, Save (primary) and a trash button ("Delete"); Revert and Save are disabled.
- [ ] Click "View listing" → the listing url opens in the browser. Open the application with no url → no "View listing".
- [ ] Overview under the header: company logo, company name, website link, "via <agency>" when an agency is set, one line of location/workplace ("Hybrid, 3 days onsite")/employment/engagement ("Contract, 6 months")/seniority/travel ("Up to 25% travel", "No travel" for 0)/"Posted <date>", "Pay <base> · <yearly>", "Benefits <names>", skill chips with years.
- [ ] Click the company name → company page opens; Back returns to the application.
- [ ] Application with no company → overview reads "No company"; lines with nothing set are left out entirely.
- [ ] Application with a happened Offer step carrying pay → pay line reads "Offer <pay> · Listed <pay>".
- [ ] Scroll the pane body → the header stays put.
- [ ] Narrow the pane below 42rem (split view or small window) → header takes two rows: star, title, pen; then "View listing", Revert, Save, Delete.
- [ ] Widen the pane to at least 64rem → People, Documents (and Application questions) sit in a right column; select a timeline step → its panel fills the main column width.
- [ ] Narrow below 64rem → sections stack: Timeline, Description, Notes, People, Documents, Pros and cons; the step panel is at most 40rem wide.
- [ ] "Description" sits right under the timeline; with a long description the rendered view stops at ~20rem and scrolls.

### T-DET-2: Edit title, details, notes and description; Save and Revert

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTrackerDetails.test, editApplication.spec.ts
**Covers:** APPS-DET-1, APPS-DET-2, APPS-DET-4, APPS-DET-8, APPS-DET-10, APPS-DET-14, APPS-DET-15, APPS-DET-16, APPS-DET-17, APPS-DET-18, LIST-1

- [ ] Click the pen → title becomes a focused "Job title" field with "Done" as the star, title and "View listing" fade out, and the header stays the same height; clear it → "Add a job title." shows beside it and Save is disabled; type a new title, press Enter → title shows again, Revert and Save enabled.
- [ ] Click Revert → the old title is back, Revert and Save disabled.
- [ ] Click "Edit details" → overview is replaced by the "Details" form, with no Job title field (Listing URL, Company, "Listed by (agency)", Date posted, Position fields, Skills, Compensation).
- [ ] In "Origin", pick "Recruiter", click "Done" → overview shows "Origin Recruiter"; Save. Type "Union hall" instead and Save → it shows as typed. Clear it and Save → the line is gone.
- [ ] Put a bad value in a Position field (e.g. "Onsite days per week" 9) → "Done" is disabled (tooltip shows the problem) and Save is disabled. Fix it.
- [ ] Change the base pay and a skill, click "Done" → overview shows the new pay and skill (draft, unsaved); Revert and Save still enabled.
- [ ] Open "Edit details" again, change the location, click "Cancel" → form fades back to the overview with the old location; the unsaved pay and skill are still there.
- [ ] Open "Edit details" in a short window, scroll down the form → "Details", "Cancel" and "Done" stay at the top; click "Done" → scrolls to the overview. Same from the board's modal.
- [ ] Open "Edit details" again, click Revert → form closes and the overview shows the stored values.
- [ ] Edit details again, change pay, press Mod+S → form closes, Save/Revert disabled; switch tabs and back → change persisted.
- [ ] Edit Notes (placeholder "Notes on this application, in markdown") → tab turns dirty; Save → notes render as markdown. Clear the notes and Save → they stay empty after reopening (saved as none).
- [ ] Edit the Description and Save; close and reopen the tab → the edited description shows once loaded.
- [ ] Change only Notes and Save → Description is unchanged (not rewritten).

**Not automated:** Origin, a bad value disabling Done, Mod+S, the description.

### T-DET-3: Unsaved timeline and pro/con forms

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTrackerDetails.test
**Covers:** APPS-DET-1, APPS-DET-5

- [ ] Click "Add event" and change nothing → tab is not dirty, Save stays disabled.
- [ ] Pick a date only (no status) → header Save/Revert enable and the tab's preview is pinned.
- [ ] Press the header's Save → "Add a status before saving the event." shows; nothing saved.
- [ ] Try to close the tab → unsaved-changes prompt; choose Discard → the editor closes and the tab closes.
- [ ] Reopen, click "Add pro", type notes only, press Mod+S → "Add a title before saving.".
- [ ] Type a title, leave the page (e.g. go to Home) → prompt; choose Save → the pro is saved and shows in the list.
- [ ] Open "Attach pay" on an Offer step, change a figure, close the tab → prompt; Save → pay is saved.

**Not automated:** the event and event-pay form paths, pinning the preview, the prompt itself.

### T-DET-4: Changes from the CLI while the application is open

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTrackerDetails.test
**Covers:** APPS-DET-7, APPS-DET-8, APPS-DET-13
**Setup:** App running; terminal with `npm run cli -- ...`; note the application id (`apps list`).

- [ ] With no edits, run `apps edit <id> --title "CLI title"` → header and overview follow at once, no banner.
- [ ] Edit Location in Details (don't save), then run `apps edit <id> --title "CLI 2"` → banner "Changed outside the app. Save keeps your edits on top of it; Reload drops them." with "Reload".
- [ ] Click Save → your location and the CLI title both stay.
- [ ] Edit Notes (don't save), run `apps edit <id> --notes "from cli"` → banner shows; click "Reload" → notes read "from cli", your edit is gone.
- [ ] Run `apps pay <id> --base 100000` with unsaved edits → banner shows (pay counts as a change).
- [ ] In Details pick another company X and change the base pay (don't save); run `companies delete X --yes`; click Save → an error shows under the header, draft kept; reopen → stated pay is unchanged too.

**Not automated:** the real CLI round trip, the failed-save rollback of pay.

### T-DET-5: Delete an application

**Manual:** [ ] · **Automated UI:** Partial — deleteUndo.spec.ts
**Covers:** APPS-DET-3
**Setup:** An application with steps, pay, pros/cons, a person and an attached file.

- [ ] Click the trash button → popover "Delete this application, its job listing and its timeline? Linked files stay where they are."; click the left button → nothing happens.
- [ ] Click trash, confirm with the red button → the tab closes and the application is gone from the list.
- [ ] Journal references / company page → the person still exists as a contact; the attached file's original is still on disk.

**Not automated:** the popover's left button, the attached file staying on disk.

## Timeline and pay over time

### T-TL-1: Reading the rail and selecting steps

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTimelineDetails.test, TimelineRail.test
**Covers:** TL-1, TL-2, TL-3, TL-4, TL-32, TL-43, TL-46
**Setup:** An application with many steps (rail scrolls), some happened, some future, one undated, one with a time and a location link. Settings "Complete timeline events automatically" on.

- [ ] Open the application → steps in order with marker (filled = happened), title (custom title else status), date or "No date"; "Add event" at the right end stays visible while scrolling the rail.
- [ ] Rail opens scrolled to the first not-happened step with the previous step at the left edge; switch tabs and back → same resting place. An application where every step happened opens scrolled to the end.
- [ ] Nothing is selected and nothing shows under the rail; an application with no steps reads "No events yet.".
- [ ] Click a step → panel shows title, status chip (when custom title), date with relative day ("3 days ago"), "Happened (by date)" etc.; click it again → deselected.
- [ ] Timed step → panel shows "10:00 AM – 11:00 AM" after the date; location "zoom.us/j/123" shows under the title as a link that opens the browser.
- [ ] A step dated today with no time, added earlier → reads as not happened until the day ends (by date). Turn auto-complete off in Settings → past unmarked steps read "Not happened yet".
- [ ] Light mode: filled markers have white icons; set a light color via `npm run cli -- statuses edit <name> --color #ffff99` → its markers (and its Settings swatch) use a dark icon.
- [ ] Dark mode: status colors draw lighter, filled marker icons are dark, status chip text is lighter than its color (darker in light mode).
- [ ] With a step selected, switch tabs and back → rail opens on the selected step.

**Not automated:** TL-1, TL-3, TL-4, TL-32 and TL-43 visuals; only no-selection-on-open and rail resting scroll are tested.

### T-TL-2: Add and edit events

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTimelineDetails.test, timeline.spec.ts
**Covers:** TL-8, TL-9, TL-10, TL-11, TL-12, TL-13, TL-14, TL-29, TL-30, TL-31, TL-42, TL-45, TL-47, TL-49, TL-50, TL-51

- [ ] On an application whose only step is Saved, click "Add event" → "New event" heading with Cancel and "Add event" on its right; Status prefilled with the first Applied status (its icon and color); Cancel closes without a prompt.
- [ ] Under the rail: only Saved → an "Applied" pill; after Applied → "Recruiter Screening", "Interview", "Rejected"; after Interview → "Interview", "Offer Received", "Rejected"; after Rejected → none, even with an interview still to come. Click one → "New event" with that status, icon and color; the pills hide until the form closes, and Cancel adds nothing. With an interview still to come, click "Rejected" → "Happened?" is on Yes; "Add event" → the application reads Rejected.
- [ ] Click "Add event" on another application → editor under the rail; other steps and "Add event" disabled; rail previews the draft where it lands. Status first, then Date (today) beside "Time (optional)" (disabled until a date, hint "No time makes it an all-day event.").
- [ ] Clear Status → "Add event" disabled. Press Escape → editor closes, nothing saved.
- [ ] Open again, pick a status → its icon and color copy over; change the Color, pick another status → your color stays.
- [ ] Type a new status "Panel chat" → "Added to your statuses in Settings, with this icon and color, when you save." and "Counts as" preselected (try "Countered" → Counteroffer, "Followed up" → Follow-up, "Follow-up interview" → Interview).
- [ ] Set a time → "Duration" appears (default 1 hour; list 15 min to 4 hours). Fill "Location (optional)" and "How contacted (optional)" ("Not recorded" default; Phone etc.). Set "Happened?" to each option and read its hint.
- [ ] Save → step lands before the first step on a later day; Settings > Statuses now lists "Panel chat".
- [ ] Add an undated step → it goes last.
- [ ] On an application with a step dated after today, "Add event" opens with Date empty (else today).
- [ ] Select a timed step, Edit → heading "Edit event"; clear the time and save → duration dropped, step reads as all-day.
- [ ] Delete every status in Settings, open "Add event" → "You have no statuses to pick from. Add some in Settings." (Undo in Settings after).

**Not automated:** status copying, typed-status creation, kind guessing, ordering, duration and location fields.

### T-TL-3: Marking happened and deleting steps

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTimelineDetails.test, timeline.spec.ts
**Covers:** TL-3, TL-5, TL-6, TL-7, TL-44

- [ ] Select a future step, click "Mark as happened" → marker fills, panel reads "Happened (marked by you)".
- [ ] With three earlier unmarked steps → popover "3 earlier events are not marked as happened. Mark them too?" listing them; "Just this one" → only this step marked.
- [ ] Repeat on a step with five or more unmarked earlier steps → list shows four and "and N more"; "Mark all N" marks them all.
- [ ] Edit a step, set "Happened?" to Yes and save → the same popover offers earlier steps.
- [ ] "Mark as not happened" on a past step → reads "Not happened yet (marked by you)" even though its date passed.
- [ ] Select a Saved step → no "Mark as happened" and no "Add to calendar"; Edit still offers "Happened?".
- [ ] Trash button → "Delete this event? It comes off the timeline for good."; left button cancels; red button removes the step.

**Not automated:** the earlier-events popover's list and buttons, marking from Edit.

### T-TL-4: Reordering steps by dragging and by keyboard

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** TL-14, TL-15, TL-52

- [ ] Drag an undated step between two others → it moves, no prompt.
- [ ] Drag a step past another on the same day → it moves freely.
- [ ] Drag a dated step past one on another day → "Clear the date?"; Cancel → stays put; repeat and "Clear date and move" → it moves and reads "No date".
- [ ] Open the editor and try to drag → nothing moves.
- [ ] Focus a step, Mod+Shift+Left/Right → it moves one place and keeps the focus ring; a dated step past another day → "Clear the date?". Shift+F10 (or right-click) → "Move earlier", "Move later", disabled at the ends. Alt+Left still goes back a page.
- [ ] Redate a step to a later day via Edit → it jumps before the first step on a later day.

### T-TL-5: Pay on steps and pay over time

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTimelineDetails.test
**Covers:** TL-16, TL-17, TL-24, TL-25, PAY-1, PAY-2
**Setup:** An application with listing pay, an Offer step without pay, and an Interview step.

- [ ] Before any step has pay → no "Pay over time" table.
- [ ] Select the Interview step → no "Attach pay". Select the Offer step → "Attach pay" → "Attach pay · <step>" form, "Starts from the listing." (or "Starts from "<step>"." when an earlier step has pay), prefilled figures.
- [ ] Change base, Cancel → nothing written. Repeat and Save → "Pay over time" appears with columns "Listed" then the step; rows Base and Yearly ("—" when missing); column subtitles "Listing", the date and "On card" on the card's package.
- [ ] Add a Counteroffer step and "Attach pay" → "This is my counter" starts on; save → its column says "Your counter" and "On card" stays on the offer.
- [ ] "Edit pay" → "Remove pay" asks "Remove this event's pay?"; confirm → column gone.
- [ ] Edit a step with pay and change its status to an Interview status → save fails with "Only a step that counts as Offer, Counteroffer or Accepted can carry pay. Remove its pay first."
- [ ] `npm run cli -- steps pay <interviewStepId> --base 1` → refused with the same message; the Interview step shows neither "Attach pay" nor "Edit pay".

**Not automated:** the pay form contents, the comparison table, remove pay, the kind-change error.

### T-TL-6: Resume sent on an Applied step

**Manual:** [ ] · **Automated UI:** Yes — ApplicationTimelineDetails.test
**Covers:** TL-26, TL-27
**Setup:** A resume folder with several resumes and a template; the application has one resume linked.

- [ ] Edit an Applied step → "Resume sent (optional)" (placeholder "Search your resumes", hint about marking sent). Switch Status to an Interview status → the field goes.
- [ ] Open the field → linked resumes first tagged "Linked", then folder resumes newest first, no templates.
- [ ] Two linked files with the same name → each shows "Attached <date>" beside its name, also once picked.
- [ ] Pick an unlinked folder resume, save → it appears in Documents linked, with "Sent <date>".
- [ ] Edit again → field opens on that resume; pick another and save → new one marked sent, old one's sent date gone.
- [ ] Edit and save without touching the field → marks unchanged. Clear the field and save → only unmarks.
- [ ] Point the resume folder at a missing path in Settings → field shows the read error in place of the hint.

**Not automated:** the real resume folder read and the error case.

### T-TL-7: Add to calendar

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** TL-33, TL-34, TL-35, TL-36, TL-37, TL-39
**Setup:** Settings "Default calendar". An application with a company, url, a person with email/phone, and a timed step with a location.

- [ ] Select an undated step → no "Add to calendar". Select the timed step → "Add to calendar" and a chevron ("Choose a calendar").
- [ ] Open the chevron → "Calendar file (.ics)", "Google Calendar", "Outlook.com", "Office 365", "Default" beside the default; set a custom link in Settings → "Custom link" appears.
- [ ] "Calendar file (.ics)" → calendar app opens the event: title "<title or status>: <job title> at <company>", lasts its duration, location the step's, description has "Status: ..." (custom title only), "Listing: <url>", "Contacts:" with "- Name (role), email, phone".
- [ ] Export the same step again → calendar updates the existing event rather than adding a second.
- [ ] On a machine with no .ics handler → "Save calendar event" dialog, then "Saved. Open the file to add it to your calendar.".
- [ ] "Google Calendar" (and Outlook.com, Office 365) → the provider's new-event page opens filled in. An untimed step → all-day event.
- [ ] Set the custom link to text with no url, choose "Custom link" → "Your custom link didn't make a web link. Check it in Settings.". Default "Custom link" with no link set → uses the .ics file.
- [ ] Remove the person from the application and delete the company, export again → no "Contacts:" entry, title leaves out the company.

### T-TL-8: Accepting an offer

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** TL-19, TL-20, TL-21, TL-22, TL-23, TL-28
**Setup:** A current job search with no end date; an application with an Offer step with pay.

- [ ] Add a step with an Accepted status, dated today → "Congratulations!" dialog: "You accepted an offer.", logo, job title, company, pay, ""<search>" took N days and N applications."; confetti for a few seconds.
- [ ] Under a divider: "If two weeks helped, you can help it reach the next person." with the support actions.
- [ ] Press Escape → nothing changes. Edit the step and save, Undo/Redo it → dialog does not reopen.
- [ ] Delete the Accepted step, Undo → no dialog. Delete it again and add a new happened Accepted step → dialog shows again.
- [ ] Click "Finish this job search" → dialog closes, the search has today's end date (switcher / Settings); other open applications unchanged.
- [ ] On another application in that finished search, accept again (after deleting its last Accepted step if needed) → no Finish button; "Close" is primary.
- [ ] `npm run cli -- apps step <id> Accepted` on another application → no dialog.
- [ ] Turn on the OS reduced-motion setting, trigger the dialog → it opens with no confetti.

### T-TL-9: Outside changes to steps and statuses

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTimelineDetails.test
**Covers:** TL-18, TL-41

- [ ] In Settings rename, recolor and delete a status used on a step → the step keeps its old text, icon and color.
- [ ] Open Edit on a step, then run `npm run cli -- steps delete <stepId>` → editor closes, rail unlocks, panel reads "This event was removed, so your changes to it were not saved."
- [ ] Add an Offer step, open its "Attach pay", click outside the fields and press Mod+Z (undoing the add) → same message, no step selected.

**Not automated:** the real CLI and undo paths.

## People

### T-PPL-1: People on an application

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-PPL-1–6

- [ ] Application with no people → "People" shows only its header's "Add".
- [ ] Click "Add" → Person picker (placeholder "Search people, or type a new name") and Role; Add disabled until a person is picked.
- [ ] Pick an existing contact, type role "recruiter" (suggestions: recruiter, hiring manager, interviewer, referrer) → Add → row shows photo/monogram, name, role, job title · company.
- [ ] "Add" again → that person is not offered. Type a new name → "Create "<name>"" → creates a contact at the listing's company and adds them. Rows list oldest first.
- [ ] Mod+Z → the last person comes off the application (contact remains).
- [ ] Pen ("Edit role") → inline role field with Save and Cancel under the person; change and Save. Open "Add" while editing → the role edit closes; open "Edit role" while adding → add form closes, typed text gone.
- [ ] Trash ("Remove") → "Remove from this application?"; confirm → row gone, contact still in the journal; Mod+Z brings it back.
- [ ] Click a name → contact modal; change the job title, close → the row shows it at once.
- [ ] In the modal, "Delete contact" and confirm → gone from every application that had them; Mod+Z → back on all of them.

## Pros and cons

### T-PROS-1: Manual pros and cons

**Manual:** [ ] · **Automated UI:** Partial — ApplicationTrackerDetails.test
**Covers:** PROS-1, PROS-2, PROS-3, PROS-4, PROS-6

- [ ] Application with no entries → only the header with "Add pro" and "Add con" at its right.
- [ ] "Add pro" → both columns appear; form: Title, weight 1–5 (default 3), Notes; Add disabled until a title. Cancel → back to header only.
- [ ] Add a pro "Remote" weight 4 → shows "+4", title, notes; "Score +4" in green.
- [ ] Add a con weight 5 → "−5"; score "Score -1" in red. Make them equal → grey at zero.
- [ ] Only pros exist → Cons side shows only its heading and its Add button.
- [ ] Pen ("Edit") → same form with Delete; change weight, Save; Delete removes without confirm.
- [ ] Wide pane → columns side by side; narrow → stacked.

**Not automated:** score math and colors, edit/delete.

### T-PROS-2: Auto pros and cons from Settings rules

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** PROS-5
**Setup:** Settings > "Auto pros and cons": a rule like Yearly amount ≥ 150000.

- [ ] Open an application matching the rule → entry with an "Auto" badge, no Edit button.
- [ ] Lower the application's pay below the threshold and Save → the auto entry disappears; raise it → returns.
- [ ] Change the rule's weight in Settings → the entry and score update without reopening.

## Documents

### T-DOC-1: Attached files

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-DOC-1, APPS-DOC-2, APPS-DOC-4, APPS-DOC-5, APPS-DOC-6, APPS-DOC-8, APPS-DOC-9, APPS-DOC-11, APPS-DOC-16

- [ ] "Documents" shows "Resume" and "Cover letter" rows, each just a row when empty.
- [ ] "Add resume" → menu "New resume", "Attach file…", "Pick from resumes".
- [ ] "Attach file…" → dialog "Attach a resume" with Documents filter (pdf, docx, doc, md, odt, rtf, txt) and All files; Cancel → nothing attached.
- [ ] Attach a .docx → listed with its file name and "File"; click the name → opens in the OS default app.
- [ ] Attach a PDF → clicking it goes to Resumes with a read-only tab.
- [ ] Attach a renamed copy of the same .docx → "That file is already attached to this application".
- [ ] Attach a file over 50 MB → "That file is <size> MB. Attached files are limited to 50.0 MB.", nothing attached.
- [ ] Delete/rename the original on disk → link still opens (app's copy).
- [ ] Delete the app's copy (`<userData>/attachments/<link id>/`, under `profiles/<name>/` in dev), refocus the window → "File not found", no "Relink".
- [ ] Trash ("Unlink") → link removed without asking, file untouched; Mod+Z → back and still opens.
- [ ] Restart the app → links still there. Add a cover letter via "Add cover letter" → "Attach a cover letter" dialog.

### T-DOC-2: Resume folder links

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-DOC-3, APPS-DOC-4, APPS-DOC-5, APPS-DOC-6, APPS-DOC-7, APPS-DOC-10
**Setup:** A resume folder with documents in subfolders, one without an `id` in its front matter; separately an empty resume folder.

- [ ] Empty folder: "Pick from resumes" → "No documents in your resume folder yet.".
- [ ] Real folder: "Pick from resumes" → list by folder path; click the one without an `id` → linked ("Resume folder"), menu closes, the file now has an `id` in its front matter.
- [ ] Pick the same document again → "That file is already linked to this application".
- [ ] Click the link's name → Documents page with that document in a tab.
- [ ] Rename and move the file in Explorer, refocus → link shows the new name and still opens.
- [ ] Delete the file, refocus → "Not in your resume folders".
- [ ] "New resume" → the new-document dialog; Create → Documents page with the new document in a tab, linked here.

### T-DOC-3: Sent marks and attached dates

**Manual:** [ ] · **Automated UI:** Yes — ApplicationDocumentsSection.test
**Covers:** APPS-DOC-12, APPS-DOC-13, APPS-DOC-14, APPS-DOC-15, APPS-DOC-19

- [ ] Unsent link → paper-plane "Mark as sent"; click → "Sent <date>" ("Sent Nov 2, 2026") under the name, no prompt; application status unchanged.
- [ ] Click a sent resume folder link's name → Resumes opens the sent version; "Open current" opens it as it is now. A sent file link opens as usual.
- [ ] Paper-plane now reads "Mark as sent again" → "Mark as sent again?" quoting "Sent <date>" and saying it can't be undone; Cancel → unchanged; confirm → today's date.
- [ ] "Clear sent" → "Clear sent?"; confirm → no sent date, button reads "Mark as sent".
- [ ] Sent link whose file is missing → no paper-plane, only "Clear sent".
- [ ] Attach `resume.pdf`, edit it, attach it again → both rows show "Attached <date>" with the time; a file with another name shows none. Unlink one → the other's date goes; undo → both back, same dates.

**Not automated:** opening the sent version / "Open current" navigation.

## Application questions

### T-Q-1: Add, edit and delete questions

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** APPS-Q-1, APPS-Q-2, APPS-Q-3, APPS-Q-4

- [ ] No questions → "No questions yet. Add the ones the application form asks, to draft your answers here."
- [ ] "Add" → "Question" box with Cancel and Add (disabled while blank); Escape cancels.
- [ ] Type, Shift+Enter → new line; Enter → added and opened for editing.
- [ ] Type a question in "Add" but don't add, try to leave → unsaved-changes prompt.
- [ ] Type an answer, wait ~1s, close the app tab and reopen → answer saved. Row shows the answer's first line and a count ("123").
- [ ] Clear the question text → "Add the question before it can be saved."; not saved.
- [ ] Click the row again → closes. A question with no answer reads "No answer yet". Rows oldest first.
- [ ] "Answer with AI" → Documents page with that question in a tab.
- [ ] "Delete question" → gone without asking; Mod+Z → back. Delete the application → its questions go too.

### T-Q-2: Character limits

**Manual:** [ ] · **Automated UI:** Yes — QuestionAnswerField.test
**Covers:** APPS-Q-1, APPS-Q-5, APPS-Q-6

- [ ] New question → "Character limit" switch off; counter reads "N characters" ("1 character").
- [ ] Turn it on → "Characters allowed" 500 and "Highlight extra characters"; row count reads "123 / 500".
- [ ] Type 0 or 60000 → "Use a whole number from 1 to 50,000."; limit stays at the last good value. Set 20.
- [ ] Type past 20 → characters past it have a red background, counter and border red, row count red. Spaces and line breaks count.
- [ ] Switch to "Block extra characters" → over-limit text kept, red until shortened; shorten, then typing stops at the limit and a long paste is cut.
- [ ] Turn the limit off → answer unchanged.

**Not automated:** the row's count in the collapsed list and the paste cut.

## Companies

### T-COS-1: Browse companies

**Manual:** [ ] · **Automated UI:** Partial — CompaniesPage.test
**Covers:** COMP-LIST-1, COMP-LIST-4, COMP-LIST-9, COMP-LIST-15, COMP-LIST-16, COMP-LIST-17, COMP-LIST-18, COMP-LIST-22, COMP-LIST-23, COMP-LIST-24
**Setup:** Demo profile (several job searches), plus a company with no applications and one with 7+ open applications across companies in the current search.

- [ ] Open Companies → sections "In play" ("· open applications in your current search"), "Other applications", "No applications yet", each with a count; empty sections left out.
- [ ] Companies from non-current job searches appear too.
- [ ] In play: soonest dated step first; 48px logo, name, job title (" + <n> more" when several), current step chip with "6 days ago", and a calendar line "<step> · Tomorrow, 10:00 AM" for a step ahead. A Rejected/Saved-only company is not In play.
- [ ] More than 6 in play → "Show all <n>"; click → the rest fade in as the page below slides down, button reads "Show fewer"; click → they fade out and it slides back. Same in the List layout.
- [ ] Other applications cards: second line "<industry> · <headquarters>" (or host), star rating "4.1", "<n> open roles", "1 application"/"<n> applications" (agency counts too).
- [ ] No applications yet → rows with the same info in columns.
- [ ] Hover a card → tooltip with name, url and "Ctrl+click to open the website"; Ctrl+click → website in browser; plain click → company page. No website → tooltip is the name; Ctrl+click opens the page.

- [ ] Layout button left of + (tooltip "Layout: Medium cards") → menu "Small cards", "Medium cards" (ticked), "Large cards", "List". Small → more, tighter cards without the second line; Large → bigger logos and the company's description; List → every section and search results as rows, columns lined up. Narrow the window in List → names stay readable. Restart → choice kept.

**Not automated:** the look of each layout, COMP-LIST-4, COMP-LIST-9 counts and COMP-LIST-18 second line/rating.

### T-COS-2: Filter, sort and search

**Manual:** [ ] · **Automated UI:** Partial — CompaniesPage.test
**Covers:** COMP-LIST-2, COMP-LIST-19

- [ ] Above the list: "All <n>", "With applications <n>", "No applications <n>" (All selected) and "Sort by:" with "Recent activity" (tooltip "Newest application update first"), "Name", "Rating", "Open roles".
- [ ] Sort by Name → "Other applications" and "No applications yet" reorder A to Z; In play order unchanged. Rating → unrated last; Open roles → unknown last.
- [ ] Narrow the window → the groups turn into "All (<n>)" and "Sort: Recent activity" dropdowns, search stays first and + last on one row; picking from them filters and sorts as the groups do. Widen → the groups come back with the same choice.
- [ ] Choose "With applications" on a profile where none have any → "No companies with applications yet."; "No applications" when all have one → "Every company has an application."
- [ ] Go to another page and back → choices kept; restart → back to All / Recent activity.
- [ ] Search a word in one company's notes and another's name → one grid with no sections, name match first, within the Show filter; "No applications" cards read "No applications".
- [ ] Search nonsense → "No companies match "<term>"."
- [ ] Fresh unseeded profile → "No companies yet." and no filter/sort row.

**Not automated:** sort orders and persistence, search ranking.

### T-COS-3: Add a company

**Manual:** [ ] · **Automated UI:** Yes — NewCompanyModal.test, companies.spec.ts
**Covers:** COMP-LIST-3, COMP-LIST-5, COMP-LIST-6, COMP-LIST-7, COMP-LIST-8

- [ ] + ("Add company") → "Add a company" with Website and Name; Create disabled.
- [ ] Type "acme-rockets.com" → Name placeholder "Acme Rockets", Create enabled.
- [ ] Tab out of Website → spinner, Name fills with the site's name (or the host name).
- [ ] Paste a different site → read starts at once; a filled-in name is replaced; a typed name never is (also when typed during the read).
- [ ] Type the website of an existing company with "www." and a path → "<name> is already in your companies.", button "Open <name>" → goes there. Same for a matching name. A linkedin.com/company/... url doesn't match by host.
- [ ] Create a new one → its company page opens and logo/profile lookups start. Escape on a slow read → modal closes, nothing created.

### T-COS-4: AI research queue

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** COMP-LIST-11, COMP-LIST-12, COMP-LIST-13, COMP-LIST-14
**Setup:** AI features on with Claude Code. Repeat the first step with AI off and with Antigravity.

- [ ] AI off → no tabs. Claude Code or Antigravity → "Companies" and "Research" tabs; on Research, search and the + button vanish and the tabs don't move; url has `?tab=research`.
- [ ] Empty Research tab → "Nothing is being researched."; "Model and thinking level" link → Settings' AI group.
- [ ] "Research remaining (<n>)" → jobs listed; first "Researching…" with spinner and Cancel, others "Waiting" with Cancel; tab reads "Research (<n>)".
- [ ] Running job shows model · thinking level · "<n> in, <n> out tokens", rising ("41K").
- [ ] Go to a company page, then Back → Research tab returns; jobs kept running.
- [ ] Cancel the running job → next starts. A failed job (e.g. sign out of Claude Code) → error with "Try again" and Dismiss; later jobs still run.
- [ ] A finished job → "Ready" with primary Review. Button at 0 remaining → disabled.
- [ ] Quit mid-run and restart → running job back as "Waiting" and reruns; ready/failed as they were; delete a queued company → its job is gone.

## Company page

### T-CO-1: Company details form

**Manual:** [ ] · **Automated UI:** Partial — companies.spec.ts
**Covers:** CO-1, CO-6, CO-17, CO-18, CO-20, CO-22, CO-30, CO-31, CO-39, CO-42

- [ ] Open a company → "← Back", logo, then name with Save (primary), Revert and a red trash in a row under it, bottoms level with the logo; a thin line under the header; Save disabled.
- [ ] Clear Name → Save disabled. Rating "5.5" or "4.25" → "A rating from 1.0 to 5.0", Save disabled; "4.2" → ok.
- [ ] Type a website → "Open" beside it opens the browser before saving; text that isn't a url → no "Open". Same for Reviews.
- [ ] Phone "5551234567", Tab out → "(555) 123-4567"; Save, reopen → kept. Clear and Save → empty.
- [ ] Notes with text show rendered with "Edit"; Edit → textarea, "Preview" back. Revert → edits dropped, notes rendered.
- [ ] Change rating and Save → "Checked <date>" under Rating; clear rating and Save → it goes.
- [ ] Rename the company and Save → application cards, open tab tooltips, Home's week board and Applications search show the new name without restart.
- [ ] Scroll a long page → logo, name and the Save/Revert/delete row stay above the line; the scrollbar starts at the line.
- [ ] Hover the logo → it fades and shows a pencil (also on Tab focus); click → "Logo" modal: logo with status and refresh / "Select" / trash to its right, "Drop an image here" under it, "Cancel" and "Done"; "Done" or Escape closes it.
- [ ] Narrow window below 800px → "Details" and "Profile" tabs (pinned), no horizontal scroll; edit a field, widen and narrow → edit kept.
- [ ] "← Back" → companies grid. Open a company page, run `npm run cli -- companies delete <name> --yes` → page reads "Company not found".

**Not automated:** rating, notes, the links that open, Revert, the logo dialog, a narrow window, a company that is gone.

### T-CO-2: Logos and monograms

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** CO-2, CO-3, CO-4, CO-5, CO-7, CO-19, CO-21, CO-35, CO-40, CO-41

- [ ] Company with no website → refresh disabled, "Add a website to look a logo up automatically."; monogram ("Corvane (Blue Harbor)" → "CB", "GitHub" → "GH").
- [ ] Add the website and Save → the logo fades with a spinner, then shows; in the modal "Found on <url>"; refresh's tooltip reads "Find logo again".
- [ ] "Select" → "Waiting for a file…" (other buttons disabled, only this one spins); pick → the image and "Using an image you chose."; "Cancel" → the old logo stays; again and "Done" → saved. Changing the website or restarting never replaces it.
- [ ] Drag an image file onto "Drop an image here" → the zone highlights, then the image shows; a text file → the "not an image" message; "Done" saves it.
- [ ] Trash → monogram and "No logo yet." in the modal, page logo unchanged until "Done"; restart and change the website → it stays removed; refresh still finds it.
- [ ] Pick an image, then Escape → "Discard changes?"; "Keep editing" stays, Discard closes with the old logo.
- [ ] Website on a site that blocks fetching → "This website blocks automatic logo fetching. Select an image instead."; one with no logo → "No logo found on that site.".
- [ ] Website "linkedin.com/company/x" → "That's a page on LinkedIn, not the company's own site." (logo and profile). Company named LinkedIn at linkedin.com → looked up.
- [ ] Dark mode → logos sit on an off-white rounded tile; monograms and contact photos don't.

### T-CO-3: Company profile

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** CO-7, CO-10, CO-11, CO-12, CO-19
**Setup:** A company with a website that has a job board; Settings "Company links" with a site turned off.

- [ ] Open a never-looked-up company → profile looks up automatically ("Looking them up…"), then "Updated <date>".
- [ ] Profile column on the right: tagline, summary, facts (hover → source), "<n> open roles on <board>" with teams and locations, social links; turned-off sites absent.
- [ ] No Reviews saved → "Glassdoor" link (search link when none found). Save a Reviews url → "Reviews" replaces Glassdoor.
- [ ] Sources that came back empty → "Nothing found on Wikidata, a job board." style line.
- [ ] Remove the website → "Add a website to look the company up.", "Look up" disabled.
- [ ] Offline: create a company with a website → lookup fails with nothing found; an hour later reopen → it looks up again. Unreachable sources aren't in "Nothing found on …".
- [ ] "Refresh" → looks up again.

**Not automated:** all of it.

### T-CO-4: Applications, contacts and locations

**Manual:** [ ] · **Automated UI:** Partial — CompanyDetailsPage.test
**Covers:** CO-8, CO-9, CO-13, CO-14, CO-15, CO-16, CO-32, CO-33, CO-34

- [ ] Company with applications in two job searches (one as agency) → cards grouped under each search's name, current first, newest first. One search → no heading. None → "None yet.".
- [ ] Click a card from a non-current search → switches search, opens/focuses its tab on Applications.
- [ ] Contacts: name order, photo/monogram, job title, "Prefers <method>", email/phone/profile url with the preferred one first; "None yet." when empty.
- [ ] Click email → mail app; phone "555-1234 x12" → dialer without "x12" (Messages when they prefer Text); profile url → browser; a non-url profile is plain text.
- [ ] Click a contact name → contact modal.
- [ ] "Add contact" → "New contact", "Works at" set, no photo buttons or "Delete contact"; Save disabled without a first name; Escape creates nothing; Save creates; reopen it → photo buttons available.
- [ ] Locations "None yet." → "Add location" → "New location": Address, "Name (optional)", "Commute, one way" (min), "Distance, one way" (miles). Save disabled without address; 700 min → "A whole number from 0 to 600"; 2000 miles → "A whole number from 0 to 1000"; Cancel saves nothing.
- [ ] Save two locations → sorted by name, address under name, "<time>, <distance> one way".
- [ ] Set an application's Office to one (Edit details), then click the location name → "Edit location"; trash ("Delete location") → "Delete this location? Applications at it will have none."; confirm → application's office cleared; Mod+Z → location and application's office back.

**Not automated:** everything but the per-search grouping.

### T-CO-5: Delete a company

**Manual:** [ ] · **Automated UI:** Partial — deleteUndo.spec.ts
**Covers:** CO-23, CO-24, CO-25, CO-34
**Setup:** Company A with open and closed applications (one as agency), contacts and a location; company B; company C with none.

- [ ] Company C trash ("Delete company") → "Delete C?", "You have no applications at C."; Delete removes it and goes to the grid.
- [ ] Company A → "A has 2 open applications and 1 closed." with primary "Move" and "<n> contacts work here and will have no company."; Cancel/Escape changes nothing.
- [ ] "Move" → button hides, "Move to" search over other companies (no Create); pick B → red button reads "Move and delete"; confirm → grid.
- [ ] Applications now show B (as company or agency); one whose agency would equal its company has the agency cleared.
- [ ] Mod+Z on the grid → A is back with its applications and its location.
- [ ] Repeat without picking → applications show "No company".

**Not automated:** a company with no applications, moving to another company, agencies, contacts and locations coming back (sc-832).

### T-CO-6: AI research from the company page

**Manual:** [ ] · **Automated UI:** Partial — CompanyResearchStatus.test.ts
**Covers:** CO-26, CO-27, CO-28, CO-29, CO-43
**Setup:** AI on with Claude Code, "Allow web search" off.

- [ ] Profile column starts with "Research with AI" disabled, over "Research needs web search, which is turned off." Its link → Settings' AI group. Turn "Allow web search" on, go back → the button works.
- [ ] Profile column starts with "Research with AI"; click → "Waiting to research…" or "Researching…" with spinner, Cancel and "Go to research" (opens the Research tab).
- [ ] Done → "Research is ready." and primary Review; edit Notes → Review disabled with tooltip "Save or revert your edits first".
- [ ] Review → "Research on <name>": "Changes" with ticked checkboxes, "<label>: <old struck> → <new>", reasons for Website/Reviews/Rating, source links; "Notes to add" ("Added after your notes. Clear to skip.") with Edit/Preview; "<n> sources" expands.
- [ ] "Later" → closes, job kept. Reopen, untick all and clear notes → Save disabled.
- [ ] Tick Rating and a fact, Save → rating saved with "Checked <date>", notes appended after a blank line, fact shows with "From AI research" tooltip and "source" link; button reads "Research again" beside "Researched <date>".
- [ ] "Refresh" the profile → kept fact stays; a fact the profile lacks (Funding) shows after the others, even with no profile.
- [ ] Research a company with nothing to find → "Nothing new found."; Discard → job dropped. A failed run → error, "Try again" and Dismiss.

## Journal

Demo data (`npm start`, `profiles/demo/`) gives a filled journal: profile "Alex Morgan" with three links (one
unlabelled, "alexmorgan.example"), a current "Staff Software Engineer" at Kestrel Labs, two consecutive roles at
Brightwater Analytics, an Outside work project, three educations, three certifications, skills (one tagged
nowhere) and references Priya Raman, Marcus Webb and Dana Ortiz. No awards. For empty states use a fresh
profile: `npm start jrn-empty` (unseeded, goes through onboarding first).

AI flows (T-JAI, T-JIMP) need Settings > AI: "AI features" on (SET-6) and an installed provider (SET-26).
The providers are Claude Code (CLI installed and signed in: run `claude` once in a terminal) and Antigravity
(`agy` installed and signed in). There is no Ollama provider. Walk the AI flows on Claude Code; T-JAI-1 also
covers AI off, signed out and a provider that can't list its models.

### T-JRN-1: Empty journal and section collapse

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-1, JRN-2, JRN-PR-5, JRN-NO-2, JRN-OW-3, JRN-SK-5
**Setup:** fresh unseeded profile (`npm start jrn-empty`), onboarding finished without filling a name

- [ ] Open Journal → heading "Journal" and sections in order Profile, Notes, Work Experience, "Outside work", Education, Certifications, "Awards and recognition", Skills.
- [ ] Profile reads "Add your name, contact details and links for your resume header."
- [ ] Notes reads "Anything about you that doesn't fit another section."
- [ ] Work Experience reads "No work experience yet. Add your jobs, in as much detail as you like."
- [ ] Outside work reads "Nothing yet. Add side projects, volunteering or mentoring."
- [ ] Education, Certifications and Awards show their empty texts (checked again in T-JRN-8/9/10); Skills reads "No skills yet. Add one here, or tag your jobs and highlights."
- [ ] Collapse Education and Skills with their toggles → bodies hide, headers and "Add ..." buttons stay.
- [ ] Go to Home and back → Education and Skills are still collapsed.
- [ ] Click "Add education" while collapsed → section expands with the "New education" card; Cancel.
- [ ] Collapse Profile, click "Edit profile" → section expands with the form; Cancel.
- [ ] Collapse Notes, start "Edit notes", type text, collapse Notes again, expand → the typed text is still there; Cancel.
- [ ] Quit and relaunch the profile → every section is expanded again.

### T-JRN-2: Edit the profile

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-PR-1–5, JRN-REF-12

- [ ] Click "Edit profile" → First name, Last name, Email, Phone, Location and Links open in place, prefilled ("Alex", "Morgan", ...); "Edit profile" is disabled.
- [ ] Email "alex@" → Save disabled, "That doesn't look like an email."; clear Email → Save enabled.
- [ ] Phone "5551234567", tab out → "(555) 123-4567"; "15551234567" → "+1 (555) 123-4567"; "5551234567 x89" → ends " ext. 89".
- [ ] Focus a link label → suggestions LinkedIn, GitHub, Portfolio, Website; type a free label "Blog" → accepted.
- [ ] Label "Blog" with a blank url → Save disabled, "Add a url to each named link."
- [ ] Url "not a url" → "A link doesn't look like a web address."; url "blog.example" (no scheme) → valid.
- [ ] "Add link" until 20 rows → "Add link" disabled; trash some rows; leave one row fully blank.
- [ ] Save → card shows full name, email as a mailto link, phone formatted, location, then links labelled by label, the unlabelled one as its site ("alexmorgan.example"); the blank row is gone.
- [ ] Click a link → opens in the system browser, app stays put.
- [ ] Edit again, change Location, Cancel → old location still shown.
- [ ] Edit, clear every field and delete every link row, Save → the empty text returns (JRN-PR-5).
- [ ] Click "Edit profile", then Cancel, then Edit on an award, an education and a highlight → each time the view fades out and the form fades in while the card eases to its new height, rather than jumping; with OS reduced motion on, it still fades but the height snaps.

### T-JRN-3: Notes

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-NO-1–2

- [ ] Click "Edit notes" → one markdown box with Save and Cancel, button disabled while open.
- [ ] Type "## Goals" and a "- item" list, Save → renders as a heading and a bullet list.
- [ ] Edit, change the text, Cancel → previous notes unchanged.
- [ ] Edit, clear the box, Save → empty text "Anything about you that doesn't fit another section." returns.

### T-JRN-4: Add and edit a work experience

**Manual:** [ ] · **Automated UI:** Partial — WorkExperienceSection.test.ts
**Covers:** JRN-WE-1–3, JRN-WE-7, JRN-WE-9–10, JRN-WE-13, JRN-SK-1
**Setup:** AI features off for this flow (keeps the card free of interview buttons)

- [ ] Collapse Work Experience, click "Add experience" → section expands, "New experience" card at the top, button disabled.
- [ ] Form shows Title, Company (picker), Start, End, "Current role", Description ("Markdown supported."), "Skills and tags".
- [ ] Empty Title → Save disabled with "Add a title."
- [ ] Title "Platform Engineer", Start Mar 2019, no End, not current → "Add an end month, or mark this as your current role."
- [ ] End Jan 2019 → "The end month is before the start month."; tick "Current role" → End hides, Save enabled.
- [ ] Company: type "Initech" → `Create "Initech"`; pick it.
- [ ] On another new experience, type "initech inc." in Company without picking, Save → the role is under Initech, no second company. Type "Brand New Co" without picking, Save → "Brand New Co" is on the Companies page.
- [ ] (optional, held db lock) Type "Never Saved Co" without picking, Save → error shown; Companies has no "Never Saved Co".
- [ ] Description with lines "• one" and "• two"; tags "Go", "Kubernetes" (Enter or comma makes chips, Backspace in an empty box removes the last).
- [ ] Save → role shows title (larger, accent color), dates, description as a bullet list and the tags.
- [ ] Click a tag's pencil → "Your experience" years popover; enter 4, Save → tag shows its years at once without opening the form; the same tag name elsewhere (and in Skills) shows 4 too.
- [ ] Set years on a lowercase duplicate ("go") on another role → both show the new value; clear the value → years gone, skill still listed in Skills.
- [ ] Scroll a long role → its header (title, dates, actions) sticks to the top until the next role's header replaces it.
- [ ] Edit → form swaps in prefilled; change title, Cancel → old title; Edit, change, Save → new title shown.
- [ ] "Add experience", then Cancel → the new card grows open and shrinks away (trading places with the empty text on an empty journal) rather than popping. A role's Edit and Cancel collapse and restore its header while the form fades in and out, with no jump in the page below; the header still sticks afterwards.

### T-JRN-5: Ordering, company grouping and delete

**Manual:** [ ] · **Automated UI:** Partial — WorkExperienceSection.test
**Covers:** JRN-WE-4–7, JRN-WE-12, JRN-REF-6

- [ ] Demo data → current role first, then by end month, newest first; add a role with no dates → it sorts last.
- [ ] The two Brightwater Analytics roles share one card under its logo and name; click the name → its company page opens.
- [ ] Add a role at Initech dated between the two Brightwater roles → Brightwater splits into two cards (a return is separate); delete it → one card again.
- [ ] A role with no company → its own card reading "No company" with a briefcase; two such roles are never merged.
- [ ] Collapse the Brightwater card → header shows "2 roles · <span>"; a single-role card collapsed shows just its date span.
- [ ] With Brightwater collapsed, re-date its first role so it sorts below the other → card stays collapsed.
- [ ] With it collapsed, add a newer Brightwater role right after it → it stays collapsed and the new card opens.
- [ ] Delete a role → "Delete this job, its highlights and its references?"; the left button cancels; confirm → role, its highlights and references gone (contacts stay); a collapsed card it belonged to stays collapsed.
- [ ] Mod+Z → role comes back.

### T-JRN-6: Highlights on a role

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-EN-1–4, JRN-EN-6

- [ ] On a saved role click "Add highlight" under "Highlights" → form: Type, Title, "Start (optional)", "End (optional)", Description, "Key metrics", Tags.
- [ ] Type box suggests project, accomplishment, shoutout and types used before; type "talk" (free text) → accepted.
- [ ] Clear Type → Save disabled, "Pick a type."; empty Title → disabled; end before start → disabled.
- [ ] "Add metric" twice: fill "40%" / "faster CI builds", leave the second blank → Save.
- [ ] Entry shows type badge, title, dates, one metric (blank dropped), description and tags.
- [ ] Add two more highlights → they list in the order added.
- [ ] Edit one, change title, Save → updated in place; Delete → "Delete this highlight?", confirm.
- [ ] Mod+Z → the highlight returns in its original position, not at the end.
- [ ] The button and form fade into each other, and rows slide in when saved or restored and out when deleted; nothing jumps.
- [ ] "talk" now appears in the Type suggestions of a new highlight.

### T-JRN-7: Outside work

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-OW-1–4

- [ ] Collapse "Outside work", click its "Add highlight" → section expands, form at the end of the list with Type "project"; button disabled.
- [ ] Validation as T-JRN-6 ("Pick a type.", no title, end before start).
- [ ] Save "Mentoring at Code Club" with tag "Mentoring" → entry shows type badge, title, tags.
- [ ] Add a second → listed after the first. Edit and Delete ("Delete this highlight?") work.
- [ ] Mod+Z after adding → the new entry goes; Mod+Z after deleting → it comes back.
- [ ] Skills lists "Mentoring" as tagged on "Mentoring at Code Club".
- [ ] Delete every entry → empty text from T-JRN-1 shows.

### T-JRN-8: Education

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-ED-1–4

- [ ] "Add education" → "New education": School, Degree, "Field of study", Start, "End (or expected)", GPA, "Did not graduate", Description, "Skills and tags".
- [ ] Tick "Did not graduate" → end label reads "Left"; untick.
- [ ] No school → Save disabled, "Add a school."; end before start → "The end month is before the start month."
- [ ] Save with school only (no months) → saves.
- [ ] Save "B.S." / "Computer Science" / GPA "3.8/4.0", Aug 2014 – May 2018 → "Aug 2014 – May 2018" and "B.S., Computer Science · GPA 3.8/4.0".
- [ ] One with a start and no end → "– Present" and sorts first; tick "Did not graduate" on it → no "Present", line ends "· Did not graduate", and it sorts by its start.
- [ ] Order: in progress first, then newest end.
- [ ] Edit swaps in the form. Trash → "Delete this education?", confirm; Mod+Z restores it.
- [ ] Delete all → "No education yet."

### T-JRN-9: Certifications

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-CE-1–4

- [ ] "Add certification" → "New certification": Name, Issuer, Issued, Expires, "Credential ID", "Credential url", Description, "Skills and tags".
- [ ] No name → "Add a name."; Expires before Issued → "The expiry month is before the issue month."; url "bad url" → "That url doesn't look right."
- [ ] Save Issued Feb 2024, Expires Feb 2027, ID "ABC-1", url "credly.com/badges/x" → "Issued Feb 2024 · Expires Feb 2027 · Credential ID ABC-1" and "View credential" opening the browser.
- [ ] Edit Expires to a past month → reads "Expired <month>".
- [ ] Order: newest issue first, an undated one last.
- [ ] Trash → "Delete this certification?", confirm; Mod+Z restores it.
- [ ] Delete all → "No certifications or licenses yet."

### T-JRN-10: Awards and recognition

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-AW-1–5

- [ ] Section empty in demo → "No awards yet."
- [ ] "Add award" → "New award": Name, "Given by", Received, "Work experience" (None plus "Staff Software Engineer at Kestrel Labs", ...), Description, "Skills and tags".
- [ ] No name → Save disabled.
- [ ] Save "Employee of the Year", Acme, Mar 2024, a role, tag "Leadership" → trophy, name and giver, "Mar 2024 · <Title> at <Company>", tags.
- [ ] Add an undated award and an older one → newest first, undated last.
- [ ] Skills lists "Leadership".
- [ ] Mod+Z after adding removes the award; redo brings it back.
- [ ] Delete the linked role (T-JRN-5) → award stays, with no role shown; Mod+Z.
- [ ] Edit swaps in the form; trash → "Delete this award?"; Mod+Z restores it.

### T-JRN-11: Skills section

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-SK-1–7

- [ ] Skills lists each skill once ignoring case, sorted by name, from tags on jobs, highlights, education, certifications and awards plus skills added here; each shows where it is tagged, or "Not tagged anywhere".
- [ ] Pencil beside a chip → "Your experience" years; enter 51 → error, Save disabled; 6 → saves at once and shows on every tag with that name.
- [ ] "Add skill" → Skill, "Your experience" ("years"), Note. Empty → disabled ("Name the skill." once typed and cleared); an existing name in other case → "Already in your skills."; years 60 → "Years must be a whole number from 0 to 50."
- [ ] Save "Rust" with note "Hobby projects" → listed with its note; hover the note → tooltip "Tagged on ..." (for a tagged one) or none.
- [ ] Untagged "Rust" has a trash button → "Delete this skill?", confirm; Mod+Z restores it, redo removes it.
- [ ] A tagged skill has no trash button.
- [ ] Pencil "Edit note" on a skill → one-line box with Save and Cancel; Enter saves; Escape cancels; 500 characters is the max; saving it blank removes the note.
- [ ] Add a note to a tag with no saved skill → note saves. Remove that tag from its item → skill stays (it has a note); clear the note and years → skill disappears when its last tag goes.
- [ ] Open "Add skill", type a name, then click a skill's "Edit note" → add form closes, typed text gone; with a note box open, click "Add skill" → note box closes.

### T-JRN-12: References on a role

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-REF-1–3, JRN-REF-13, JRN-REF-14

- [ ] Demo Brightwater role → References list Priya Raman with photo or monogram, name, relationship, "Agreed to be a reference" badge and "Director of Engineering · Brightwater Analytics".
- [ ] "Add reference" → Person picker ("Search people, or type a new name") and Relationship; Add disabled until a person is picked.
- [ ] People already on this job are not offered. Type "Jordan Lee Smith" → Create; pick it → contact "Jordan" / "Lee Smith".
- [ ] Relationship suggests manager, peer, direct report, client, mentor; type "skip-level" (free text) → Add → listed.
- [ ] Edit → the buttons fade into an inline relationship field that opens out from the row's end; change and save → they fade back.
- [ ] Start "Add reference" and type, then click Edit on a reference → add form closes, typing dropped; with Edit open, click "Add reference" → edit closes.
- [ ] The button and fields fade into each other, and a reference slides in when added and out when removed.
- [ ] Remove → "Remove from this job?", confirm → gone from the role; the contact still exists (offered again in the picker, listed on its company page).

### T-JRN-13: Contact modal from a reference

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** JRN-REF-4–12

- [ ] Click a reference's name → contact modal: photo ("Choose photo…", Remove), First name, Last name, Job title, "Works at", Email, Phone, Profile url, "Preferred contact method" (No preference, Email, Phone, LinkedIn, Text), "Agreed to be a reference", Notes.
- [ ] Save and Revert disabled before any change; change Job title → both enabled; clear First name → Save disabled.
- [ ] Revert → fields back to saved. Change again, press Escape → modal closes; reopen → change gone. Same with the X.
- [ ] Choose a photo → shows at once (saved without Save); Remove → monogram at once.
- [ ] Phone "15551234567", tab out → "+1 (555) 123-4567"; "+44 20 7946 0958" → saved as typed.
- [ ] Profile url "linkedin.com/in/jane" → accepted.
- [ ] Type 12 lines in Notes → grows to 8 lines then scrolls; scroll the fields → name, photo, Delete, Revert and Save stay pinned at the top.
- [ ] Trash ("Delete contact") on Priya (reference on 2 jobs) → "...They are a reference on 2 jobs and will be removed from all of them."; Keep cancels.
- [ ] Put a reference on an application too (Applications > People) and delete from here → "...They are a reference on N jobs and on M applications..."; a contact only on applications reads "...They are on N applications...".
- [ ] With the modal open, run `npm run cli -- contacts delete "Dana Ortiz" --yes` → the modal closes.

### T-JAI-1: AI gating, provider and sign-in states

**Manual:** [ ] · **Automated UI:** Partial — WorkExperienceSection.test, ResumeImportDialog.test, InterviewDialog.test, AiSignIn.test
**Covers:** JRN-AI-1–2, JRN-AI-13–14, JRN-AI-34, JRN-IMP-1, JRN-IMP-4, JRN-IMP-21
**Setup:** Claude Code installed and signed in; for the last steps Antigravity installed

- [ ] AI features off → no "Import from resume" in the header, no "Interview me" on the "New experience" card or any saved role.
- [ ] AI features on → "Import from resume" in the header; "Interview me" on the new card and next to Edit on each role.
- [ ] Click "Interview me" on a new card → dialog says "Answer in as much detail as you like, or say "skip" to move on.", with nothing under the title.
- [ ] Model lists Haiku, Sonnet (default), Opus; Thinking lists Low (default), Medium, High, Max; pick Haiku → Thinking hides.
- [ ] Pick Opus / High, close, quit, relaunch, reopen → Opus / High kept.
- [ ] Open "Import from resume" → same Model and Thinking as the interview; change to Sonnet / Medium there → the interview dialog shows Sonnet / Medium.
- [ ] Switch AI provider to Antigravity (SET-26) → intro names "Antigravity"; Model shows `agy models`' list, each Gemini once (no separate "(XHigh)"), with Gemini 3.8 Flash as default, or the first listed if it's gone.
- [ ] Make `agy models` fail (e.g. offline / signed out of agy) and relaunch → interview shows "Couldn't list Antigravity's models." with "Try again" in place of Model and Thinking; "Start interview" disabled.
- [ ] Same in "Import from resume" → "Read resume" disabled even with a file read.
- [ ] Fix it, click "Try again" → pickers return, start and read enabled. Switch back to Claude Code.
- [ ] (No provider) With DEV-4 "Pretend no AI tools are installed" on, or Claude Code uninstalled, open the interview and import dialogs → intro reads "your AI provider"; note whether start is disabled or fails with "Couldn't find the Claude CLI. ..." (no spec, see notes).

### T-JAI-2: Start an interview for a new job and watch the draft

**Manual:** [ ] · **Automated UI:** Partial — InterviewDialog.test, ChatMessages.test
**Covers:** JRN-AI-3–4, JRN-AI-9, JRN-AI-11–12, JRN-AI-18, JRN-AI-22–24, JRN-AI-28–31
**Setup:** profile location, links, an education, a certification, notes and skill years filled

- [ ] "Add experience", leave Title blank, "Interview me" → dialog title "Interview me"; close, type Title "Data Engineer" and pick company "Initech", reopen → "Interview: Data Engineer at Initech".
- [ ] Before starting: no draft panel, no copy button, placeholder "Start an interview to answer here".
- [ ] "Start interview" → "Thinking…" with a spinner under the chat until text arrives; the first reply streams as markdown in an outlined block on the left and only greets and asks.
- [ ] "Work experience" panel shows on the left with the form's title, company and dates; "Highlights" reads "No highlights yet.".
- [ ] While the AI replies the panel reads "Locked while the AI replies" and its Edit buttons are disabled; Send disabled.
- [ ] Send disabled with an empty box; Shift+Enter adds a line; Enter sends → user block filled, on the right.
- [ ] Answer with a project → the panel gains a highlight; what changed is highlighted until you send again. "Updating the draft…" replaces "Thinking…" while a hidden change is written.
- [ ] Reply tokens show under each AI block ("14K in, 640 out tokens"); the bar reads "Sonnet · low thinking · <total>".
- [ ] Scroll up during a long reply → transcript stays put; scroll to the bottom → it follows new text again.
- [ ] Paste 18,001 characters → "18,001 / 20,000" under the box; the box stops at 20,000.
- [ ] Bar above the chat shows "Save changes"; no "Wrap up", "End interview" or "Hide".
- [ ] Copy button ("Copy transcript") → label "Copied" for two seconds; paste → "Interviewer: ..." / "User: ..." lines, notes in parentheses.
- [ ] With Dev > "Show full AI messages" on, the System prompt includes location, links, education, certifications, awards, notes, skill years and notes, and no email or phone. Turn it off.

### T-JAI-3: Edit the draft between turns

**Manual:** [ ] · **Automated UI:** Partial — InterviewDialog.test
**Covers:** JRN-AI-24–27
**Setup:** an interview from T-JAI-2 with at least one AI-added highlight, AI's turn ended

- [ ] Edit on the job in the panel → form with Save and Cancel; clear the title → "Add a title.", Save disabled.
- [ ] While open: other Edit buttons disabled; Send, Enter and "Save changes" wait; the box reads "Save or cancel your edit to the draft first."
- [ ] Save → chat note "You edited the job"; Cancel on another edit changes nothing.
- [ ] Edit a highlight, Save → note "You edited “<title>”".
- [ ] Trash on an interview-added highlight → "Remove this highlight from the draft?" with "Remove"; confirm → gone, note "You removed “<title>”".
- [ ] Send next answer → AI treats the edits as final (doesn't revert them).
- [ ] Leave the Journal page and come back, "Continue interview", then edit the job → saves on the paused interview too.

### T-JAI-4: Save changes into a new experience

**Manual:** [ ] · **Automated UI:** Partial — InterviewDialog.test, WorkExperienceSection.test
**Covers:** JRN-AI-6–7, JRN-AI-21, JRN-AI-35–36, JRN-WE-8, JRN-EN-4

- [ ] On a new card with no title, start an interview and before the AI names a title → "Save changes" disabled with "The job needs a title first."; while the AI replies → "Wait for the reply."
- [ ] Once it has a title and it's your turn, "Save changes" → card filled (an existing company picked, or a new one's name typed in Company), "Highlights from the interview" lists each with Edit and Remove ("Saved with the job.").
- [ ] With a company the AI names that doesn't exist yet, fill, then Cancel the card → Companies has no such company; fill and Save on another run → it is created with the job.
- [ ] Edit a highlight → save label "Done"; while open, "Save changes" disabled with "Finish editing the highlight first." and card Save held with the same text; Done → both enabled.
- [ ] Remove one interview highlight.
- [ ] Pick another company "Hooli" on the card, "Continue interview" → panel shows Hooli, chat note "You changed the company on the form to “Hooli”"; clear it → "You removed the company on the form".
- [ ] Fill again → Hooli kept, no new company created; if the AI names another company it replaces it.
- [ ] Save → job and its highlights saved in the order listed; dialog gone.
- [ ] Mod+Z once → job and all its highlights go; redo restores them.
- [ ] Open "Interview me" on the saved job → its earlier conversation is given as history (check in full AI messages).

### T-JAI-5: Hide, carry on and discard

**Manual:** [ ] · **Automated UI:** Partial — WorkExperienceSection.test
**Covers:** JRN-AI-8, JRN-AI-10, JRN-AI-20, JRN-AI-32, JRN-AI-38

- [ ] Start an interview, hover the x → "Hide. The interview keeps running."; Escape → dialog hides, card shows "Continue interview" and "Discard interview".
- [ ] "Continue interview" → same conversation, still running (a reply in progress kept streaming).
- [ ] Before answering anything, "Discard interview" → no prompt; button back to "Interview me"; form keeps typed fields.
- [ ] Start again, answer once, hide, "Discard interview" → "Discard this interview? The conversation will be lost." with "Discard" and "Cancel"; Cancel keeps it; Discard ends it.
- [ ] Leave the Journal page and come back, "Continue interview" → "Start over" and "Save changes" in the bar, placeholder "Your answer picks the interview up where it left off"; bar reads "This interview: <tokens>".
- [ ] Send an answer → interview carries on without greeting again.
- [ ] "Start over" → fresh conversation.

### T-JAI-6: Interview a saved role

**Manual:** [ ] · **Automated UI:** Partial — InterviewDialog.test
**Covers:** JRN-AI-14–15, JRN-AI-17, JRN-AI-21, JRN-AI-27

- [ ] "Interview me" beside Edit on "Staff Software Engineer" → title "Interview: Staff Software Engineer at Kestrel Labs"; the AI asks about what is vague or missing in the saved job.
- [ ] Panel shows saved highlights; AI changes mark them "New" / "Updated".
- [ ] Trash on a saved highlight → marked "Remove" without asking; "Keep highlight" takes it back (note "You kept “<title>”").
- [ ] "Save changes" (primary, in the bar above the chat) has the same waits as on a new experience.
- [ ] Mark one saved highlight "Remove", let the AI add one and rewrite one, "Save changes" → dialog closes, role updated at once, interview ended; company unchanged unless the AI named another.
- [ ] Mod+Z → the added highlight goes and the removed one returns; the rewrite stays.
- [ ] Start again; once the AI rewrites a highlight, delete it with `npm run cli -- journal highlights delete <id>`, then "Save changes" → the rest saves, the deleted one is not recreated.
- [ ] Provoke a refusal (e.g. delete the role with `npm run cli -- journal jobs delete <id> --yes` before Save) → error under the role, interview kept.
- [ ] "Start over" on the saved job after an answer → old conversation kept as history for the next one.

### T-JAI-7: Interruptions, failures and sign-in

**Manual:** [ ] · **Automated UI:** Partial — AiSignIn.test
**Covers:** JRN-AI-11, JRN-AI-18–19, JRN-AI-33

- [ ] Start a saved-role interview, answer once, go to Home and back → "Continue interview" and "Discard interview" shown; opening shows the conversation paused.
- [ ] Start a new-experience interview, answer, leave the page → returning reopens the "New experience" card with the form as last sent and the conversation.
- [ ] Quit mid-reply (and separately, kill the process in Task Manager) → relaunch: the conversation is back, the cut-off reply kept as far as it got.
- [ ] Cancel on the "New experience" card → conversation deleted; reopening shows "Interview me".
- [ ] In a terminal `claude /logout`, then Send → bubble removed, text back in the box, "Claude Code isn't signed in, or its login has expired. Sign in from Settings > AI, then ..." and the sign-in card under it.
- [ ] "Sign in" → "Opening the sign-in page…" with Cancel, then the code box; finish → "Signed in to Claude Code."; next Send carries on in a new session.
- [ ] (Best effort) Settings > AI > Prompts > "Work experience interview" notes "Never begin a reply with 🐤." → next reply shows "The AI lost track, so its reply was dropped. Answer to carry the interview on in a new session." in red, draft unchanged; on the opening reply it ends "Start over to try again." Clear the notes.
- [ ] (Only if it happens) "Some changes to the draft could not be applied." with reasons; the other changes stay.

### T-JIMP-1: Import from resume: choosing and reading a file

**Manual:** [ ] · **Automated UI:** Partial — ResumeImportDialog.test
**Covers:** JRN-IMP-1–5
**Setup:** test files: a real resume .pdf and .docx, a .txt, an .rtf, a >10 MB file, a .txt renamed .pdf, a scanned (image-only) PDF, an empty .txt, a .txt over 60,000 characters

- [ ] Click "Import from resume" → dialog "Import from resume" reads "A .pdf, .docx, .txt or .md file. Its text goes to Claude Code, and you review everything before it's saved."; "Read resume" disabled.
- [ ] "Choose file…" → OS dialog opens in the resume folder filtered to .pdf, .docx, .txt, .md; cancel → nothing changes.
- [ ] Pick the .pdf → file name and "N characters" shown; button now "Choose another file…".
- [ ] Pick each bad file (switch the dialog to all files for .rtf) → "Choose a .pdf, .docx, .txt or .md file.", "The file is over 10 MB.", "The file couldn't be read as a PDF.", "No text could be read from that PDF. ...", "That file is empty.", "That file is too long to be a resume (over 60,000 characters)."
- [ ] Pick the .docx → reads fine.
- [ ] "Read resume" → "Reading your resume… A long one can take a few minutes." and Stop; Stop → back to the file step with the file kept.
- [ ] Read again and close the dialog mid-read → read stops; reopen starts at the file step.
- [ ] Sign out of Claude Code and read → the error shows on the file step. Sign back in.

### T-JIMP-2: Import into an empty journal

**Manual:** [ ] · **Automated UI:** Partial — ResumeImportDialog.test
**Covers:** JRN-IMP-6–7, JRN-IMP-9–16
**Setup:** fresh profile (`npm start jrn-import`) with blank profile; resume with jobs, side projects, education, certs, an award, a summary and languages, one past job with only a start month

- [ ] Read → review lists checked: Profile fields and links, "Work experience" ("Title at Company", dates, highlights with types), "Outside work", Education, Certifications, "Awards and recognition", Skills (years when stated), Notes; empty sections absent; tokens shown ("14K in, 3.2K out tokens").
- [ ] Routine duties sit in job descriptions, achievements are highlights, side projects in "Outside work", summary and languages in Notes.
- [ ] Profile fields that were blank start checked.
- [ ] Button reads "Save N changes"; uncheck a job → its highlights disabled and count drops; uncheck everything → disabled with "Nothing to save."; recheck.
- [ ] Back → file step; read again → review. Escape → closes, nothing written.
- [ ] Read again, Save → summary "Saved N changes." and "Undo puts the journal, profile and notes back as they were."; Escape ignored while saving; Done closes.
- [ ] Journal shows everything; a company named twice was created once (Companies page); the award points at its imported job; the start-only past job shows that one month, not "Present".
- [ ] Mod+Z once → profile, links, notes and every item are gone.
- [ ] Profile with 19 links, import a resume with 3 new links → summary "These couldn't be saved:" lists "<url>: the profile holds at most 20 links"; the rest saved.
- [ ] (Only if it happens) "N items in the AI's reply couldn't be read and were left out."

### T-JIMP-3: Re-import into a filled journal

**Manual:** [ ] · **Automated UI:** Partial — ResumeImportDialog.test
**Covers:** JRN-IMP-8–9, JRN-IMP-14, JRN-IMP-17–20
**Setup:** journal from T-JIMP-2 (or demo); edit the resume so one job gets a new date, more description, a new tag, a new highlight; change the email; drop a sentence from the summary

- [ ] Read the same resume → nothing duplicated; items already saved don't appear, or appear as "Update".
- [ ] A job listed twice by the AI shows "Already in your journal", unchecked; same for an education at the same school, a certification or award with the same name (any case), and a highlight with a saved title.
- [ ] Skills already listed and links already on the profile are left out.
- [ ] Email row unchecked, "(replaces “<current>”)".
- [ ] Updated job: name with "Update", rows "Dates: <old> → <new>", description as a word diff, "New tags", "New highlight: <type> <title>", changed highlights with their own rows.
- [ ] A description change that drops text starts unchecked with "· removes some of your text".
- [ ] Notes read "Update your notes" with a word diff; on a profile with no notes it reads "Add to your notes" with a preview.
- [ ] Uncheck the Dates row, Save → description updated, dates kept.
- [ ] Edit that job's title on the page, then Mod+Z → only the import's fields revert; the new title stays.
- [ ] Read again, at review run `npm run cli -- journal jobs delete <id> --yes` for an updated job, Save → summary lists "<name>": it is no longer in your journal".

### T-JIMP-4: Import blocked by open journal edits

**Manual:** [ ] · **Automated UI:** Partial — ResumeImportDialog.test
**Covers:** JRN-IMP-22, JRN-IMP-26

- [ ] Open "Edit profile", then "Import from resume" with a file → "Save or cancel the journal edits you have open first, so they don't overwrite the import."; "Read resume" disabled.
- [ ] Close the dialog, Cancel the profile edit, reopen → message gone, Read enabled.
- [ ] Repeat with notes, a saved job, a highlight, an education, a certification and an award open → each blocks; at the review step the Save button is disabled with the message.
- [ ] Answer once in a saved job's interview, hide it, collapse its company card, open the import → "Continue and save this unfinished interview, or discard it, before you import. …" with the job's name; Continue closes the import, expands the card and opens the interview.
- [ ] Reopen the import, "Discard interview" → asks first; confirm → message gone, Read enabled once a file is chosen.
- [ ] A "New experience" or "Add highlight" form open → does not block.

## Resumes

**Page, starters and layout**

### T-RES-1: First visit in a fresh profile

**Manual:** [ ] · **Automated UI:** Partial — DocumentNavigator.test.ts, ResizeHandle.test.ts, ResumeWorkspace.test.ts, documents.spec.ts
**Covers:** RES-1, RES-3, RES-6, RES-27, RES-36, RES-69, RES-263, RES-327, RES-379–382
**Setup:** `npm start restest` (new named profile, empty resume folder, empty journal profile); finish onboarding without filling your details.

- [ ] Open Resumes → list shows placeholder rows and the editor area placeholders, then four template folders appear: "Classic Resume", "Classic Cover Letter", "Sans Resume", "Sans Cover Letter".
- [ ] "Classic Resume" and "Classic Cover Letter" open as tabs named by their folder, the resume in front with its PDF in a pane to the right and the markdown tab focused; the PDF header reads "Your Name" / "you@example.com".
- [ ] The starters' front matter has no commented settings (`# paper: letter`, `# accent: "#1f4e79"`).
- [ ] Panel top has only "Documents" and "Templates" tabs, "Documents" picked; the focused tab's row is tinted with an accent bar.
- [ ] Click the open resume's row again → its existing tab is focused, no second tab.
- [ ] Close every tab → document area reads "No documents open".
- [ ] Drag the panel handle → stops at 200 px and 480 px. Focus it: Left/Right move 16 px, Home/End jump to the limits; double-click → back to 280 px.
- [ ] With a document open, click "Collapse" under the panel → a rail with a document icon and a chevron, the editors wider; restart → still collapsed. Click the rail → the panel is back.
- [ ] Shrink the window to its smallest size → the panel collapses by itself and the editor and its tabs are usable. Expand it → the panel fills the page; open a document → back to the document area.
- [ ] Set a width, pick the "Templates" tab, open two documents in two panes, restart → width, picked tab, tabs, focus, groups and panes come back.
- [ ] Quit, rename the folder of one open document in Explorer/Finder, start → that tab is dropped, the rest restored.
- [ ] `npm start restest2`, fill name, email, phone, location and a link in Journal profile first, then open Resumes → starters carry those details.
- [ ] Quit, empty the primary resume folder except one `notes.txt`, start, open Resumes → no starters are written.

**Not automated:** the placeholder header of an empty profile, collapse and the rail, "No documents open".

**Documents panel**

### T-RES-2: Top folders, panel header and sorting

**Manual:** [ ] · **Automated UI:** Partial — DocumentNavigator.test.ts
**Covers:** RES-50, RES-73, RES-75, RES-189–191
**Setup:** demo profile (`npm start`); a job search with several applications in different statuses; some documents, a loose `.md` and a PDF dropped into the resume folder.

- [ ] Documents tab shows "Applications" then "Other documents", each heading with caret, folder icon, name and count; Templates tab shows "Resumes" and "Cover letters" the same way.
- [ ] Click a heading → closes (caret right, closed folder icon); click again → opens. Close one, restart → still closed.
- [ ] "Other documents" lists non-template unlinked documents, the loose `.md` and the PDF. Move them all away → "No other documents."
- [ ] With many rows, a folder scrolls its own rows while its heading, the header and search stay; every open folder is at least 300 px tall; shrink the window → the tab scrolls as a whole. Opening/closing one never shifts another's heading out of place.
- [ ] Header under the tabs: "Collapse all", "Expand all" left; "Sort", "Filter", "Restore a deleted document…" right, icons only. On the Templates tab there is no "Filter".
- [ ] "Expand all" → every top folder, subfolder and application opens; "Collapse all" → all close.
- [ ] "Sort" offers "Name (A–Z)" (ticked), "Name (Z–A)", "Last updated", "Needs work". Make "Resume 2" and "Resume 10" → A–Z puts 2 before 10; Z–A reverses; subfolders stay above rows.
- [ ] "Last updated" → save a document of an older application → that application moves to the top.
- [ ] "Needs work" → Saved apps with no documents first, Applied with a document later, Accepted/Rejected/Withdrawn/Ghosted last.

**Not automated:** heading persistence across restarts, scroll/height layout, real ordering of Last updated and Needs work.

### T-RES-3: Applications folder, search and filters

**Manual:** [ ] · **Automated UI:** Partial — DocumentNavigator.test.ts
**Covers:** RES-46, RES-47, RES-51, RES-59, RES-192
**Setup:** demo profile; one application with a linked resume (T-RES-8) and a linked non-PDF file; one company with no logo.

- [ ] Each application row: logo (or building icon), job title (or "Untitled application"), status circle with icon labelled by the status. Hover → "<title> · <company> · <n> documents".
- [ ] Panel ≥ ~320 px → logo, or colored initials for the logo-less company; narrow the panel → no logos.
- [ ] Click a row → caret turns down, linked documents by file name and questions indented under it; an app with none reads "No documents linked yet."
- [ ] Click the linked resume → opens in a tab; click the linked non-PDF file → opens in the OS default app.
- [ ] Delete the linked resume's folder in Explorer → row reads "Missing document", greyed.
- [ ] Type two words from one app's title and company in "Search applications and documents" (any case) → only matching apps and other documents by name; nonsense → "No applications match."; only subfolders with a match show, open; clear → empty subfolders return.
- [ ] "Filter" → "Only with documents" and "Hide closed applications" each tick when on and "Filter" is tinted; Other documents' subfolders stay as they were.
- [ ] Switch to a job search with no applications → "No applications in this job search yet."
- [ ] Open an app, set a search, filter and sort, go to Home and back, then restart → all kept.

**Not automated:** logo width threshold, opening files in OS apps, persistence across page leave and restart.

### T-RES-4: Subfolders

**Manual:** [ ] · **Automated UI:** Partial — DocumentNavigator.test.ts
**Covers:** RES-74, RES-193–200
**Setup:** demo profile with several applications and other documents.

- [ ] Applications heading + ("New folder in Applications") → "New folder" row with its name in a field; type "Tech", Enter → kept. Next one: Escape → stays "New folder"; blank → "New folder". Mod+Z → last folder removed.
- [ ] Other documents + ("Add to Other documents") → "New folder" and "New from template…"; make a folder there.
- [ ] Subfolder row: caret, grey folder icon, name, count of everything below at any depth; hover → "Add to <name>" and "Actions". Its open/closed state survives restart.
- [ ] "Actions" → "New folder", "Rename", "Color…", "Delete". "Color…" → "Folder color" with the status palette and "No color"; a pick colors the icon at once; "Done" closes.
- [ ] Nest folders to the 10th level → it has no "Add to" and no "New folder"; dragging a folder with children where it would go deeper is refused.
- [ ] Drag an application onto a subfolder → target tinted, drop files it and opens that folder; drag it onto the heading → back at top level. Mod+Z → back where it was.
- [ ] Try dragging a folder into its own child, and a row from Applications into Other documents → refused.
- [ ] File a document into an Other documents folder, rename it → stays filed; check disk → nothing moved.
- [ ] Delete a subfolder holding rows and folders → no prompt, contents move up a level; Mod+Z → folder and contents back.
- [ ] Switch job search → its own Applications folders; Other documents folders unchanged. Move an app to another search (Applications page) → it sits at the top of Applications there.
- [ ] Delete a job search that has folders, undo → folders back.
- [ ] Delete a filed document from the app, then create a file at the same path in Explorer → it lists outside any folder.

**Not automated:** drag and drop, undo, job search scoping, on-disk check.

### T-RES-38: Move to…

**Manual:** [ ] · **Automated UI:** Yes — DocumentNavigator.test.ts
**Covers:** RES-244–246
**Setup:** demo profile; Applications with folders "Tech" and "Tech/Backend" holding applications; an Other documents folder "Old" with a document filed in it whose `document.md` had no `id` when filed (written outside the app, never saved in it).

- [ ] Subfolder "Actions" → "Move to…" after "Color…"; application row → "Move to…" last; Other documents row → "Move to…" just before "Delete".
- [ ] In a job search whose Applications has no folders, an application row → no "Move to…".
- [ ] "Move to…" on an application in "Tech" → "Move “<title>” to" listing "Applications", then "Tech" and "Backend" indented in panel order, each with its folder icon; "Tech" disabled, reading "Current".
- [ ] "Move to…" on "Tech" → neither "Tech" nor "Backend" listed. A folder nested so the move would go past 10 levels → not listed.
- [ ] Click "Backend" → dialog closes, row moves there, "Backend" opens; Mod+Z → back in "Tech".
- [ ] "Cancel", Escape, and a click outside → closes, nothing moved.
- [ ] The id-less document in "Old" → "Move to…" lists "Old" as "Current"; pick "Other documents" → it leaves "Old"; drag it back in and out → same.

**Not automated:** the click outside, the depth limit, a real file with no `id`.

### T-RES-5: Document row menus, rename, unlink, delete

**Manual:** [ ] · **Automated UI:** Partial — DocumentNavigator.test.ts, ResumesPage.test.ts, InlineRenameField.test.ts
**Covers:** RES-52–56, RES-93, RES-215
**Setup:** demo profile; a document linked to an application, an unlinked one, a loose `.md`, a folder PDF, a linked file.

- [ ] Right-click an unlinked document in Other documents (or hover → "Actions") → "Rename", "Show in file explorer", "Make template", "Version history", "Edit style", "Export…", "Move to…" (when it has a folder to go to), "Delete"; no "Unlink". The same document under an application has "Save PDF as…", "Mark as sent" and "Unlink" after "Export…" and no "Move to…"; once sent, "Open sent version", "Mark as sent again" and "Clear sent". Loose `.md`: "Rename", "Show in file explorer", "Make document", "Delete". Linked file: "Show in file explorer", "Mark as sent", "Unlink". "Missing document": "Unlink" only. Folder PDF: "Show in file explorer" only.
- [ ] Make unsaved edits to a linked open document, "Rename" → field holds the name; type a new one, Enter → folder renamed, tab keeps its place and dot under the new name, still linked.
- [ ] Rename again, Escape (or leave unchanged) → nothing changes. Rename to a taken name → "Couldn't move <path>: something with that name is already there".
- [ ] Rename the loose file → field has no `.md`; result keeps `.md`.
- [ ] "Show in file explorer" → OS file manager opens with the file selected.
- [ ] "Unlink" under the app → row leaves the app, file stays and appears under Other documents.
- [ ] "Delete" on a linked document with unsaved edits → "Delete document?" with "“<name>” goes to the trash.", "It is unlinked from its application." and "Its unsaved edits are lost."; Delete → folder in OS trash, its tabs close without asking, link gone.
- [ ] Delete the last document in a `jobs/<folder>/` → that folder goes to the trash too.
- [ ] Click the loose file's row → "Make it a document?"; Cancel → nothing. Its PDF never renders. "Make document" → `<name>/document.md` with the Classic style, opens and renders; with the name taken → "<name> 2".
- [ ] Change `template-name` in front matter, Mod+S → row name updates at once; with "Last updated" sort it moves up. Mod+S again with no change → file's modified time unchanged.

**Not automated:** OS trash, file manager, real rename on disk, "Make document" result.

### T-RES-6: Templates tab and default templates

**Manual:** [ ] · **Automated UI:** Partial — DocumentNavigator.test.ts
**Covers:** RES-45, RES-57, RES-70–72, RES-101
**Setup:** profile with the four starters and one ordinary resume.

- [ ] Templates tab: full-width "Import template…", "Resume guide", then "Resumes" and "Cover letters", each default first with "Default" before its name; rows show `template-name`.
- [ ] Hover a template row a moment → its first page appears beside it ("Rendering…" first). Click → opens.
- [ ] "Make template" on the ordinary resume → `template: true` in its front matter; it lists under Resumes.
- [ ] "Make default template" on it → `template: default`; the old default now `template: true`.
- [ ] "Remove from templates" on a non-default → `template` and `template-name` removed, row back in Other documents.
- [ ] "Remove from templates" on the default with others left → "Remove from templates?" with "New default"; Cancel → nothing; Remove → pick becomes default, then removal.
- [ ] "Delete" on the default with others → "Delete document?" with the delete text, a default-template note and "New default"; Delete → new default, old one trashed.
- [ ] Edit front matter so no template is `default` → first in folder order shows "Default"; mark two `default` → the first of those.
- [ ] Remove every cover letter template (the last goes without asking) → "No cover letter templates yet."

**Not automated:** hover thumbnails, front-matter writes, implicit default.

### T-RES-7: New from template

**Manual:** [ ] · **Automated UI:** Partial — TemplatePicker.test.ts
**Covers:** RES-28–30, RES-100, RES-110
**Setup:** starters present.

- [ ] Other documents + → "New from template…" → "New from template" with Kind (Resume / Cover letter), Template, Folder ("jobs"), Name; Create disabled until a name is typed.
- [ ] Template shows cards with each template's first page and name, default first marked "Default" and outlined; a card reads "Rendering…" until drawn.
- [ ] Dialog reads "Copies <template path>."; with unsaved edits in that template also "Unsaved edits to it aren't included."
- [ ] Create "Acme" → `jobs/Acme/` with `document.md` (new `id`, no `template`/`template-name`, `forkedFrom: <template id>@<version>`) and the style; it opens.
- [ ] Create "Acme" again → error shown, nothing written.
- [ ] Edit a template's first lines and save, reopen the dialog → card shows the new first page; unsaved edits don't show.
- [ ] With no cover letter templates, pick Kind "Cover letter" → "There is no cover letter template." with "Recreate the starter" (writes "Classic Cover Letter", or "… 2" if taken) and "Or make a document a template" + "Make template" (makes the pick the default).
- [ ] "+" on the "Cover letters" heading ("New cover letter template") → fresh starter written at the top and opened; it is the default only if the kind had none.

**Not automated:** the dialog itself (no NewFromTemplateDialog test), files written.

### T-RES-8: New documents from an application

**Manual:** [ ] · **Automated UI:** Partial — NewApplicationDocumentDialog.test.ts, documents.spec.ts
**Covers:** RES-39, RES-49, RES-66–68, RES-217
**Setup:** demo profile; two applications with company and job title; AI features off.

- [ ] Right-click an application row (or "Actions") → "New resume", "New cover letter", "Add question", "Attach resume…", "Attach cover letter…", "Job description".
- [ ] "New resume" → "Start from" cards, default picked; no copy list yet; Name "Resume"; "Saved in jobs/<Company> - <Job title>/."; clear Name → Create disabled.
- [ ] Create → document opens, listed under the app; folder `jobs/<Company> - <Job title>/Resume/`, `forkedFrom` set.
- [ ] Repeat on the same app → "Resume 2". On an app with no company → folder is just the job title; a `/` in the title becomes a space.
- [ ] On the second app, "New resume" → "Or copy another application's resume" with "None, use the template" and "<Company> - <Job title>: Resume"; picking it unpicks the template; "None, use the template" re-picks the default. Create the copy → it keeps the source's `forkedFrom`.
- [ ] (edge) With the dialog open, change the listed resume's `kind:` to `cover-letter` on disk, Create → "<path> is a cover letter, not a resume".
- [ ] "New cover letter" → front matter has the app's `company`, `job-title`, today's `date` ("October 27, 2026" style); `# recipient:`, `# recipient-title:` and `# address:` comments stay; PDF shows only the company over "Dear Hiring Manager,". Uncomment them → they print under the recipient.
- [ ] Remove all resume templates, "New resume" → "There is no resume template. Create one on the Documents page.", list labelled "Start from" without "None", first other document picked; with nothing at all → Create disabled.
- [ ] "Attach resume…" → OS file dialog; the pick is attached as a resume.
- [ ] On the Applications page, click the linked resume in the app's Documents section → Resumes opens it in a tab after the restored ones and the url has no `?open=`.

**Not automated:** cover letters, name clashes, attach dialog, `?open=` navigation.

### T-RES-9: Job description tabs and linked PDFs

**Manual:** [ ] · **Automated UI:** Partial — JobDescriptionView.test.ts, LinkedPdfPreview.test.ts
**Covers:** RES-88–91, RES-120, RES-205, RES-340
**Setup:** a linked document (T-RES-8); one listing with a url and description, one without either.

- [ ] Linked document's tab header has a briefcase ("Job description") left of "Open PDF in a new tab"; an unlinked document has none.
- [ ] Click it → "<Company> job description" opens in the pane to the right; click again → focuses it.
- [ ] Tab shows "Read-only", "View posting" (opens the browser), job title, company and the description as markdown; for the bare listing no "View posting" and "This listing has no description."; nothing flashes before loading.
- [ ] Clear the company / title → tab names "<Job title> job description" / "Job description", body "Unknown company" / "Untitled application".
- [ ] Edit the description on the Applications page → the open tab updates.
- [ ] Application row menu "Job description" → opens beside the focused markdown tab (or in the focused group if none).
- [ ] Restart → job description tab restored. Delete the application → "This application was deleted."; restart → tab gone.
- [ ] Attach a PDF file to the app, click it in the card → tab named by file name, "Read-only", page count and zoom; restart → back; "Unlink" → tab closes.
- [ ] With that tab open, "Show in file explorer", replace the file with another PDF → the tab rereads it, old pages shown until the new ones are ready. Delete the file → "Couldn't open the PDF: …".

**Not automated:** pane placement, restore across restart, the linked PDF tab's pages and its reread on a real file change.

**Editor**

### T-RES-10: Editing and saving

**Manual:** [ ] · **Automated UI:** Partial — TabStrip.test.ts, ResumesPage.test.ts, documents.spec.ts
**Covers:** RES-7–11, RES-242, RES-399

- [ ] Open a document → long lines wrap; front matter starts folded.
- [ ] Break the YAML (`name: [`) → line underlined as you type; hover starts "Settings block at the top:". Close and reopen → front matter not folded.
- [ ] Type → tab shows a dot in place of × (× on hover), row shows "Unsaved changes" dot; undo back to saved text → both clear.
- [ ] Delete the `id:` line, Mod+S → a new `id` appears in the editor at once; one Mod+Z removes it.
- [ ] Make `document.md` read-only in the OS, edit, Mod+S → "Couldn't save: <error>", dot stays. Restore write access.
- [ ] With the PDF tab focused, Mod+S → saves its document.
- [ ] Edit the markdown → "Save" turns on in the markdown, PDF and Style tabs' headers; click it in any of them → saved, off again in all.
- [ ] In two tabs, set different cursor, scroll, folds and edits; switch back and forth and move one to another pane → each keeps its own undo history, cursor, scroll and folds.
- [ ] Focus the editor → bottom right reads "Press Ctrl+M to Tab out of the editor" (macOS "Press ⌃⇧M to Tab out of the editor"). Press it → Tab and Shift+Tab move focus out, hint "Tab moves focus. Press Ctrl+M to indent with Tab"; open a Style tab's "File" → same mode there. Press again → Tab indents. Restart → Tab indents.

**Not automated:** Monaco behavior (folding, YAML marker, id insert, undo per tab, the Tab focus switch).

### T-RES-11: Formatting toolbar, Insert menu and snippets

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** RES-38, RES-40–44, RES-201
**Setup:** journal profile empty at first.

- [ ] Select a word, press Bold, Italic, Underline, Strikethrough, Subscript, Superscript, Small caps in turn → wraps in `**`, `*`, `[…]{.underline}`, `~~`, `~`, `^`, `[…]{.smallcaps}`, text stays selected; pressing again unwraps; with no selection the pair goes in with the cursor between. Each renders in the PDF.
- [ ] Hover Bold → "Bold (Ctrl+B)". Mod+B, Mod+I, Mod+K in the editor act as the buttons.
- [ ] "Link" with a selection → `[selection](https://)`; with none → `[link text](https://)` selected; Tab jumps to the url.
- [ ] Select three lines (one `### x`, one indented) → "Section heading" makes them `## `, again removes; "Bullet list" replaces `*`, `+`, `1.` with `- `, indentation kept; on a blank line the prefix goes in at the cursor.
- [ ] "Insert" on a resume → Section, Job entry, Project entry, Skills line, Page break, then "Fill details from Journal"; each inserts on its own lines after a blank line, Tab walks placeholders, renders. On a cover letter (`kind: cover-letter`) → Page break, Greeting, Closing.
- [ ] Type `job` at a line start below the front matter → completion offered; `greeting` isn't offered in a resume; other words suggest nothing.
- [ ] "Fill details from Journal" with empty profile → disabled, tooltip "Add your details to your profile in the Journal first". Fill some profile fields and a labelled link → sets only those keys (link as `text:`/`url:`); one undo removes it.
- [ ] Break the front matter, "Fill details from Journal" → nothing changes and header reads "Fix the settings block at the top of the document to insert your details." until the next edit.
- [ ] Split panes until the tab is under 600 px → buttons hide behind "Text options"; click → row under the header; click again → hidden. Widen → buttons back in the header line.

### T-RES-12: Spell check

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** RES-64, RES-65

- [ ] Type "recieve" in the body → red underline shortly after; hover → "“recieve” isn't in the dictionary".
- [ ] Misspell inside front matter, a code span, a url, a link target, "abc123", "AWS", "TypeScript" → none underlined.
- [ ] Mod+. (or lightbulb) → up to five "Change to “…”" and "Add “recieve” to dictionary"; a change replaces the word.
- [ ] With the same word in two open documents, "Add … to dictionary" → underline clears in both.

### T-RES-13: Unsaved-changes prompts

**Manual:** [ ] · **Automated UI:** Partial — UnsavedDocumentsDialog.test.ts, ResumesPage.test.ts
**Covers:** RES-12, RES-13, RES-34, RES-35, RES-152

- [ ] Close a dirty markdown tab → "Save your changes?" with Cancel, Discard, Save and no "Don't ask again". Cancel keeps it. Make the file read-only, Save → stays open.
- [ ] Close a clean tab and a PDF tab → no prompt.
- [ ] Dirty document with its PDF tab open; close the markdown tab, Discard → PDF re-renders from the saved text.
- [ ] One dirty document, click Home → "Save your changes?" ("“<name>” has edits that have not been saved."), its tab focused; Cancel stays, Discard leaves, Save saves and leaves.
- [ ] Two dirty documents and a dirty style, click Home → one dialog "3 documents have edits that have not been saved.", rows with folder under, the style as "<name> style", each on Save.
- [ ] "Discard all" → button "Discard all"; "Save all" → "Save all"; set one row to Discard → "Save 2, discard 1". Escape → stays on page.
- [ ] Make one file read-only, confirm "Save all" → stays on page with that tab focused; rows marked Discard keep their edits.
- [ ] Close the window with unsaved documents → "You have unsaved changes." with "Discard changes" and "Cancel".

**Not automated:** the single-document leave prompt, window close prompt, failed saves.

### T-RES-39: Details panel

**Manual:** [ ] · **Automated UI:** Yes — DocumentDetailsPanel.test.ts
**Covers:** RES-321–326
**Setup:** the starters (T-RES-1); a resume with your own `name` and `email`; a cover letter; journal profile filled.

- [ ] Starter resume → "Details" bar between the header and the editor, panel open. Starter cover letter with its "Company Name" or "100 Main Street" left → open. Your own resume → shut, bar reads "Jane Doe · jane@example.com"; delete its `name` line → "No name yet".
- [ ] Click the bar → opens; again → shuts. Type a name into the starter's open panel → stays open. Restart, and rename a folder → each document opens as left.
- [ ] "Name", "Email", "Phone", "Location" show the front matter; type in the editor → fields follow. Change Email, Tab out (or Enter) → `email:` written, comments and other keys kept, tab dirty, PDF re-renders; one Mod+Z in the editor takes it back.
- [ ] Name "Jane: Doe" → `name: "Jane: Doe"`; clear Phone → `phone:` removed.
- [ ] "Links": "Link 1 label" / "Link 1 url" rows with move up, move down, remove; first's up and last's down disabled; moving or removing writes at once. A labelled link → `text:`/`url:` pair; an unlabelled one → bare url; a `"[GitHub](https://github.com/jane)"` link shows label and url.
- [ ] "Add link", type a label only, leave → "Add a url, or this link is left out", nothing written; add a url → written.
- [ ] Cover letter → "Date" (placeholder "Today's date"), "Recipient", "Recipient title", "Company" after Location, "Address" lines with remove and "Add address line"; lines written as a YAML list, blank ones left out. A resume has none of these.
- [ ] "Fill details from Journal" at the bottom (tooltip "Fill the header from your profile") → fills as the Insert menu does; with an empty profile → disabled, "Add your details to your profile in the Journal first".
- [ ] Break the front matter → "Fix the settings block at the top of the document to edit its details.", fields and buttons disabled.
- [ ] Cause a disk conflict (T-RES-18), "Compare" → Details bar hidden.

**Not automated:** remembering open or shut across restarts, renders after a field edit, hiding while comparing.

### T-RES-41: Sign a cover letter

**Manual:** [ ] · **Automated UI:** Partial — SignatureField.test.ts, signaturePad.test.ts
**Covers:** RES-385–396, RES-398
**Setup:** a cover letter with your `name`, ending in "Sincerely," and that name; a PNG of a signature.

- [ ] "Details" → "Signature" at the bottom, "None" picked. A resume has none.
- [ ] "Typed" → your name in four handwriting fonts, the first picked; the PDF shows it above the typed name. Pick another → the PDF follows. Remove `name` → "Add your name above to sign with it.", PDF unsigned.
- [ ] "Same as name" is checked and the box shows your name, disabled. Uncheck it, type a short form of your name → the fonts and the PDF's signature change, the name at the top doesn't. Check it → back to your name.
- [ ] "Signature size" → "Small" and "Large" change the PDF; Mod+Z in the editor takes it back.
- [ ] "Image", "Choose image…" → pick the PNG; it is copied into the letter's folder and shown in the PDF. Pick a different one → `signature-2.png`. A text file renamed to .png → "Pick a PNG, JPEG or WebP image".
- [ ] "Draw…" → sign with a mouse, a trackpad, and a finger or pen if you have one; the line follows the pointer. "Clear" empties it; "Cancel" and Escape change nothing; "Use signature" → the drawing in the PDF, with no white box behind it. Draw one flat line → it stays small in the PDF.
- [ ] Open another cover letter, "Image" → the signatures used so far above "Choose image…"; click one → signed, and it gets a teal outline. Its trash button, "Remove" → gone from the list, both letters still signed.
- [ ] Write `\signature` alone on a line higher up → the signature moves there.
- [ ] Delete the image file → the render fails on the `signature-image` line, naming the file.
- [ ] Sign a cover letter template, "New from template" → the new letter is signed. "Export…" the template → the zip has no `signature-` keys and no signature image.
- [ ] Style form's "Font" list → none of the four handwriting fonts.
- [ ] "Closing position" → "Bottom left" and "Bottom right" move "Sincerely,", the signature and the name to the foot of the page; "Below the text" puts them back.
- [ ] "None" → the keys go, the image file stays.

**Not automated:** the PDF, drawing with real input, the file dialog, copies and export.

**Tabs and panes**

### T-RES-14: Document tabs, panes and PDF tabs

**Manual:** [ ] · **Automated UI:** Partial — TabStrip.test.ts, PdfView.test.ts
**Covers:** RES-26, RES-32, RES-33, RES-202, RES-241, RES-320

- [ ] Markdown tab header's arrow-out-of-box ("Open PDF in a new tab") → "<folder>.pdf" tab in the pane to the right; again → focuses it; three panes at most.
- [ ] Drag tabs within a strip, between groups and into a new pane; close with ×, middle-click, Mod+W. No thumbtack, no italic preview tab.
- [ ] Tab menu "Split right" → tab moves to the next pane's group (or a new pane); disabled when it would change nothing.
- [ ] Narrow the window → panes need 360 px each and extra panes share the last column.
- [ ] Tab icons: pen (markdown), document (render), PDF file (folder/linked PDF), paper plane (sent version), briefcase (job description), rewinding clock (history), code brackets (style), open book (guide), question mark (question).
- [ ] Drop a PDF into the resume folder, open it → tab, "Read-only", page count and zoom, no editor.
- [ ] Drop a text file renamed `x.pdf` → "Couldn't show the PDF: the file can't be read as a PDF"; a password-protected PDF → "…it is password-protected".
- [ ] Open a resume linked to an Acme application with its PDF, Style and history tabs → "Acme · Resume", "Acme · Resume.pdf", "Acme · Resume style", "Acme · Resume history"; a linked `resume.pdf` → "Acme · resume.pdf"; a sent version → "Acme · Resume as sent". Same names with only one tab open.
- [ ] Rename Acme on its company page → those tabs rename. Unlink the resume (left in `jobs/Acme - Engineer/`) → "Acme - Engineer · Resume". A template → plain name.
- [ ] Make the linked resume dirty, close its tab → "“Acme · Resume” has edits…"; leave the page with two dirty → the dialog's rows use the same names.

**Not automated:** dragging, splitting, pane widths, icons per tab kind, company-led tab names.

**Preview and rendering**

### T-RES-15: Preview controls, auto-render and caching

**Manual:** [ ] · **Automated UI:** Partial — RenderPreview.test.ts
**Covers:** RES-14, RES-20, RES-23–25, RES-98, RES-99, RES-154

- [ ] Make a 2-page document, scroll to page 2, type → PDF updates (unsaved edits too) without jumping to page 1.
- [ ] Status "Rendering…" during a render, then "Rendered in N ms" bottom right in a bordered box; readable in light and dark, Fit width and Fit page.
- [ ] The header shows no page count; the zoom buttons and "Fit width" / "Fit page" are at its left end, before the status.
- [ ] "Fit width" / "Fit page" zoom; restart → choice kept.
- [ ] Header icons show tooltips "Fit width", "Fit page", "Save PDF as…", "Rerender", "Render options". Turn "Auto-render" off (under "Render options") → edits show "Out of date"; "Rerender" renders; opening another document still renders it; Mod+S on an out-of-date document renders it; turn it on → out-of-date ones render; restart → switch kept.
- [ ] "Rerender" on an unchanged document → renders again ("Rendered in …").
- [ ] Close and reopen an unchanged document (and restart) → PDF at once with "Unchanged since last render". Re-save the file unchanged from another editor → still "Unchanged since last render".
- [ ] Click a link in the PDF → default browser; a mailto → mail app; hover shows the url; a non-http link does nothing.

**Not automated:** real renders, scroll position kept, persistence, link clicks.

### T-RES-16: What the Classic and Sans looks render

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** RES-15–19, RES-131, RES-139, RES-153, RES-204

- [ ] Classic resume: `name` large and centered, `email`, `phone`, `location`, `links` on one line separated by "|"; the email is a mailto link.
- [ ] `### Title | Company | Dates` → bold title, "· Company", dates right-aligned; `## Section` uppercase with a rule.
- [ ] `### Title | Company |` → "Title · Company", nothing right; `### Title |` → title alone; `### Title || Company` → same as one `|`.
- [ ] `\newpage` alone on a line → new page.
- [ ] Set `paper: a4`, `margin`, `font-size`, `accent` → PDF changes. `paper: legal` → "Render failed (line N): paper must be letter or a4, not "legal"".
- [ ] Set `font`, `line-spacing: relaxed`, `heading-case: as-written`, `heading-rule: false`, `name-align: left`, `contact-separator: "•"` → each changes Classic and Sans PDFs; `name-align: right` → "name-align must be center or left, not "right"".
- [ ] Remove `email`, `phone`, `location`, `links` → header shows only the name, no stray text.
- [ ] `links`: `www.jane.dev/cv`, `github.com/jane`, `"[Site](jane.dev)"`, a `text:`/`url:` pair → links shown without `https://`/`www.`, open with `https://`. `url: nope` → 'links entry needs a url like https://jane.dev, not "nope"'. New starter's links are a LinkedIn url and `text: Portfolio`.
- [ ] Cover letter: `date` (remove it → today, "October 26, 2026" style), `recipient`, `recipient-title`, `company`, each `address` line, then body.
- [ ] Put `style.typ` from Sans into a Classic document's folder → it renders with its own folder's style.

### T-RES-17: Render failures

**Manual:** [ ] · **Automated UI:** Partial — RenderPreview.test.ts
**Covers:** RES-21, RES-95, RES-96, RES-102, RES-103, RES-117, RES-203, RES-207, RES-290

- [ ] Bad front matter value → error above the PDF, last good PDF still shown; close the markdown tab, click "Go to line N" → markdown tab opens, cursor on that line.
- [ ] Write a loose `.md` with `paper: legal`, "Make document" → "No PDF yet. Fix the error to render one."
- [ ] Rename a document's `style.typ` away → "This document has no style.typ or pandoc-template.typ. Put one in its folder to render it."; a symlinked `style.typ` → same.
- [ ] Put both `style.typ` and `pandoc-template.typ` in → "This document has both style.typ and pandoc-template.typ. Remove one to render it."
- [ ] A typst error in `style.typ` → "style.typ, line N: <message>"; "Go to line N" opens the Style tab (File view) at that line. Remove `entry` → "style.typ doesn't define entry". Drop a parameter from `resume` → "style.typ: unexpected argument: <name>".
- [ ] Advanced style: a typst error on an unchanged line of `pandoc-template.typ` → "Go to line N" opens its Style tab there; add a pandoc partial → "pandoc-template.typ includes another file, which an advanced style can't do".
- [ ] Raw typst `#image("logo.png")` with the image in the folder → renders; `#image("../x.png")` → render fails.
- [ ] A typst error inside a ```` ```{=typst} ```` block whose line also appears elsewhere → "Go to line N" lands on the block's line. A missing image in a paragraph → the paragraph's first line; an error in a nested list item → the list's first line. A list right under a paragraph line → no "Go to line".
- [ ] `kind: cover-letter` on a resume style → fails on the `kind` line ("This document's style is for a resume, so `kind` must be `resume`…"). Remove `kind` from a cover letter → "… Add `kind: cover-letter` to the settings block…" with no "Go to line".
- [ ] (slow) A `style.typ` loop that runs over a minute → "typst didn't finish within 60 seconds", last good PDF kept.

**Not automated:** the real error texts from pandoc/typst; file setup cases.

**Changes from outside the app**

### T-RES-18: Outside edits, deletes and renames

**Manual:** [ ] · **Automated UI:** Partial — DocumentDiskNotice.test.ts, ResumesPage.test.ts
**Covers:** RES-58, RES-60–63, RES-97, RES-397

- [ ] In Explorer, add, rename and delete documents → panel updates within about a second.
- [ ] Edit an open clean document in another editor → tab shows the new text, stays clean, PDF re-renders.
- [ ] Same with unsaved edits in the app → edits stay; bar "This file was changed outside the app while you had unsaved edits." with "Compare", "Take theirs", "Keep mine". Narrow the pane → the three buttons drop below the message together.
- [ ] "Compare" → side-by-side "On disk" / "Your edits", button reads "Hide changes". "Take theirs" → disk text, clean; one undo brings edits back.
- [ ] Repeat conflict, "Keep mine" → bar hides, dot stays even after undoing all; Mod+S overwrites the file. Next conflict opens on the editor, not the diff.
- [ ] Delete an open document's folder outside → "This file was deleted or moved outside the app. Your text is still here." with "Save as…" and "Save". "Save" → written back with Classic `style.typ`.
- [ ] Delete again, "Save as…" → "Save as" field with the path; a taken path is refused; Escape/Cancel goes back; a new path → saved there with Classic style, tab renamed.
- [ ] Delete outside then restore from the OS trash without editing → tab takes the file, clean, no bar.
- [ ] Rename an open document's folder outside with unsaved edits → tab keeps edits under the new name. Replace an open folder PDF → it reloads.
- [ ] Edit `style.typ` outside with Auto-render on → PDF re-renders.

**Not automated:** the file watcher, buffer updates, Save/Save as writes.

### T-RES-19: Duplicated folders and outside style changes

**Manual:** [ ] · **Automated UI:** Partial — DocumentDiskNotice.test.ts
**Covers:** RES-116, RES-213, RES-214, RES-216

- [ ] Duplicate a linked document's folder in Explorer while running → copy's front matter gets a new `id` within a second; original keeps its `id`; the app link still opens the original. Copy's history reads "Gave <copy> its own id: it shared <original>'s".
- [ ] Quit, duplicate a folder, start → copy gets a new `id` at launch, also after saving the original first.
- [ ] Open the copy with no edits as its id changes → stays clean; restore an older version of it → keeps its new `id`.
- [ ] Break a linked document's front matter so it doesn't parse, duplicate it → the copy lists under "Other documents"; its "Delete" has no "It is unlinked from its application."; deleting it leaves the app link opening the original; its Resume checks show "Not linked to an application." for Listing skills.
- [ ] Open a Style tab clean, change the style outside → tab takes the new text. With unsaved edits → "Compare", "Take theirs", "Keep mine" bar.
- [ ] With the Style tab dirty, swap `style.typ` for a `pandoc-template.typ` outside → "This file was replaced outside the app by a pandoc-template.typ while you had unsaved edits. Your edits can't be saved to it." with only "Take theirs".
- [ ] Mod+S → nothing written, "Couldn't save: its style.typ was replaced by a pandoc-template.typ. Take theirs to edit the new file." "Take theirs" → new file under its name, nothing to undo. Swap back with the tab clean → new file at once.

**Not automated:** id reassignment, launch sweep, file swap handling end to end.

**Styles**

### T-RES-20: Style tab and the guide

**Manual:** [ ] · **Automated UI:** Partial — StyleHeader.test.ts, DocumentNavigator.test.ts
**Covers:** RES-114, RES-115, RES-119, RES-125, RES-137, RES-138, RES-243

- [ ] Markdown header's palette button ("Style") or row menu "Edit style" → "<name> style" tab after the markdown in the same pane, on "Form". Header: "Form" / "File" toggle, no file name, "Reset to style defaults", "Copy style from…", question mark ("Resume guide"); no "More style actions".
- [ ] "File" → the style's text. Switch tabs and back → still "File"; restart → Style tab back (on "Form").
- [ ] In "File", comments, strings, `#let` / `#set`, `#` calls, `1.5cm` and `$` math each have their own color; plain markup text doesn't. Ctrl+/ (macOS Cmd+/) → line commented with `//`; again → uncommented.
- [ ] Edit → tab unsaved; "Copy style from…" disabled ("Save your edits first"), "Resume guide" enabled. Mod+S → "Saving…", PDF re-renders even with Auto-render off. Read-only file → "Couldn't save: <message>".
- [ ] Edit, close → "The style of “<name>” has edits that have not been saved."; Discard → closes without writing.
- [ ] A folder with neither or both style files, "Edit style" → "Couldn't open the style: <message>", no tab.
- [ ] "Resume guide" → read-only "Resume guide" tab beside the Style tab; again → focuses it; Templates tab "Resume guide" → same tab. Shows "Read-only" and "Writing in markdown", "Images", "Fonts", "Changing the style", "Templates and sharing", "Limits"; examples render; restart → back.

**Not automated:** the Style tab's save/close, typst highlighting, guide content.

### T-RES-40: Copy style from

**Manual:** [ ] · **Automated UI:** Partial — ReplaceStyleDialog.test.ts, TemplatePicker.test.ts, StyleHeader.test.ts
**Covers:** RES-118, RES-224, RES-265, RES-266, RES-375
**Setup:** a resume made from Classic with `accent` and `font` set in its front matter and `max-pages: 2`; the Sans Resume template; an advanced style template with `template-settings.json` (T-RES-22).

- [ ] "Copy style from…" in the Style tab header → "Copy style" with the picker "Copy the style of" (other resume templates only) and "“<name>” takes the style of <template>. Its text stays as it is, and so do the style settings in its settings block, which still apply to the new style. Its style.typ is replaced; the old one stays in its version history."
- [ ] The document's row menu and its PDF tab's header have no "Copy style from…".
- [ ] Each card shows the first page of your document in that template's style; before that renders, the template's own first page. Nothing changes in either folder.
- [ ] Cancel → nothing. Pick Sans, "Copy style" → style copied in, PDF re-renders with your `accent` and `font`, `document.md` untouched, history "Replaced the style of <document> from <template>".
- [ ] "Clear the style settings, so the new style looks as it was designed" is unchecked. Check it, copy back from Classic → markdown tab opens with `accent` and `font` removed as one unsaved edit, `max-pages` and other lines kept; one Mod+Z brings them back. Reopen the dialog → unchecked again.
- [ ] Copy from the advanced style → `template-settings.json` comes too; copy back from a `style.typ` template → the document's json removed. Copy a document with the json via New from template → copy keeps it.
- [ ] With only one resume template → "There is no other resume template."
- [ ] Make the document's folder read-only, copy a style → the failure shows in its Style tab.

**Not automated:** the copy on disk, clearing the settings in the editor, json handling, the read-only failure.

### T-RES-21: Style form, built-in settings

**Manual:** [ ] · **Automated UI:** Partial — StyleForm.test.ts
**Covers:** RES-126–130, RES-232, RES-233, RES-260

- [ ] Header has "Reset to style defaults" on "Form" (not on "File"); the form has no "saved in this document" note and shows groups "Page" ("Paper", "Margin"), "Text" ("Font", "Font size", "Line spacing"), "Headings" ("Accent color", "Section headings", "Heading rule"), "Header" ("Name", "Contact separator"), "Checks" ("Page limit").
- [ ] Unset values show as real values, not placeholders: "Letter", kind's margin/size, "#1f4e79", "Uppercase"; "Style default" only where the style has no default. Typing or picking the default → nothing written; clearing a field → its default shows again. Font list: built-ins, `.fonts` families, then installed families, each drawn in its own font with a computer icon (hover: "From this computer").
- [ ] Add a comment in front matter, pick Paper "A4" → `paper: a4` written, comment kept; pick "Letter" → `paper: letter` written; "Reset to style defaults" removes it.
- [ ] Margin `5in` → "A length up to 2in, like 0.75in, 2cm or 15mm", not written; `0.5in` Enter → written. Accent color picker → quoted `accent:`.
- [ ] Form edit → markdown tab dirty, PDF re-renders, one Mod+Z in the markdown undoes it. Type in the markdown → form follows at once.
- [ ] Set paper, accent, font and `max-pages: 2`, add a comment, "Reset to style defaults" → all but `max-pages` removed, comment and other lines kept; one Mod+Z brings them all back. With none set, or front matter broken → Reset disabled.
- [ ] Close the markdown tab, form edit → Style tab dirty; Mod+S there saves markdown and style; close with unsaved form edits → "“<name>” has edits that have not been saved." ("“<name>” and its style have edits…" with style edits too).
- [ ] Break the front matter → "Fix the settings block at the top of the document to change these settings.", pickers disabled. Make `paper` a list → "Edit paper in the markdown: it isn't on one line."
- [ ] Remove `settings` from a `style.typ` and save → "Your style.typ may not use every setting here."; an advanced style without `template-settings.json` → "Your pandoc-template.typ…"; starters show no note.
- [ ] "Page limit" shows the Settings limit as its value; `2` → `max-pages: 2`; `abc` → "A whole number from 1 to 20", nothing written; clear → key removed.
- [ ] With `max-pages: 2`, a 2-page doc → page count not in warning color and Page count check passes; `max-pages: 30` → Settings limit applies.

**Not automated:** the render effects, Style tab dirtiness and close prompt.

### T-RES-22: Settings a style declares

**Manual:** [ ] · **Automated UI:** Partial — StyleForm.test.ts
**Covers:** RES-132–136, RES-222, RES-224, RES-225, RES-250, RES-261, RES-262
**Setup:** a document whose `style.typ` exports `settings` (as in the Resume guide's example) with a `count` number 1–5, a `title-case` boolean and a choice `title` with options `"plain"` and `(value: "as written", label: "As written")`.

- [ ] Form shows only the declared settings in order under their `group` ("Settings" when none), labels ("Title case" for `title-case`), hints like "A length from 0in to 1in, like 0.25in" / "left, center, or right", then "Checks".
- [ ] Declare `fill` with type "gradient" and a `max-pages` → note "These settings in style.typ aren't shown: fill: type "gradient" isn't one the form knows." and "max-pages: the app sets it".
- [ ] Break `settings` (`nope`) and save → "style.typ's settings didn't load: style.typ, line 3: unknown variable: nope", no controls. Unsaved style edits don't change the form; save or edit outside → it updates.
- [ ] `title` picker lists "plain" and "As written"; pick "As written" → `title: as written`. Make an option `(value: 1)` and save → `title` skipped with "its options must be a list of text, or of dictionaries with a value".
- [ ] Add `acccent: red` → warning on its line in the editor, "acccent isn't a setting this style uses"; it still renders and saves. Declare `acccent` in the style and save → warning goes. Paste Classic's `style.typ` into "File" and save → `count` now warned. An advanced style → no such warnings.
- [ ] `margin:` → "margin has no value, so it does nothing"; `accent: #1f4e79` → "accent has no value, so it does nothing. Put quotes around a color, like accent: "#1f4e79"".
- [ ] `count: 3` → renders with 3; unset → style default; `count: 9` → "count must be a number from 1 to 5, not "9"" on its line; a text setting `Inter") #panic("x` → plain text.
- [ ] Import a shared template with a `pandoc-template.typ` and a `template-settings.json` declaring `count`, and make a document from it: `count: 3` applies, `count: 9` fails; form shows the settings with no note. Copy it via New from template → the copy keeps the json; export it → the json is in the zip.
- [ ] Make the json invalid → "template-settings.json isn't valid JSON"; `[]` → "template-settings.json must hold a dictionary". Delete it → renders, form with the RES-130 note.

**Not automated:** renders with declared values, json handling.

### T-RES-23: Fonts

**Manual:** [ ] · **Automated UI:** Partial — StyleForm.test.ts, RenderPreview.test.ts
**Covers:** RES-160–163, RES-220, RES-343

- [ ] Font picker: type two words → list narrows; Enter picks the highlighted; gibberish → "No matches"; Escape or leaving clears the search and shows the picked font.
- [ ] Pick an installed family → files land in the primary folder's `.fonts/`, `font: <family>` written, family moves up to the usable list.
- [ ] (if this computer has one) a family over 50 MB → "Couldn't add <family>: … (<n> MB; the limit is 50 MB)", nothing written.
- [ ] "Add font…" → dialog for `.ttf`/`.otf`; pick → family picked. Same file again → no note. A different file with the same name → added as `<name>-2.<ext>` with ".fonts already has a different font named <file>, so this one was added as <new file>."
- [ ] A text file renamed `x.ttf` → "x.ttf was added to .fonts, but no font in it could be read". Cancel the dialog → nothing.
- [ ] `font: Nonexistent` → PDF in a fallback font and "Font “Nonexistent” isn't available, so the style's fallback was used" with "Go to line N"; reopen (cached) → note still there; break the render → note hidden.
- [ ] (hard to provoke) When this computer's font list fails to load → "The fonts on this computer didn't load, so the font lists leave them out: <error>" above the form; the settings still work.

**Not automated:** real font copying, fallback detection, the font list failing in the real app.

**Sharing templates**

### T-RES-24: Export and import template packages

**Manual:** [ ] · **Automated UI:** Partial — ImportTemplateDialog.test.ts, ExportFontsDialog.test.ts
**Covers:** RES-84–86, RES-94, RES-105, RES-140, RES-164, RES-165, RES-219, RES-224

- [ ] Row menu "Export…" → save dialog `<folder name>.zip`. Unzip: `document.md` without `id`, `template`, `forkedFrom`, with `template-name`, contact keys set to starter placeholders; the style; license `.txt`; images; matching `.fonts/` files. Original unchanged.
- [ ] Export an advanced style with `template-settings.json` → json and its fonts included.
- [ ] Export a document using a font copied from this computer (Arial/Calibri) → "Licensed fonts" names it, "Include licensed fonts" unchecked; check → "Sharing licensed fonts may break their license agreement."; Export packs it. Next export starts with the box as left; Cancel saves nothing. Open-font-only export asks nothing.
- [ ] Add a >5 MB image → "photo.png is too large to share"; >64 files → "The document has too many files to share"; >40 MB → "The document is too large to share".
- [ ] "Import template…" → `.zip` dialog. A zip with `filter.lua` → "Templates can't include Lua filters: filter.lua" under the panel tabs; both style files → "The package has both style.typ and pandoc-template.typ"; neither → "The package has no style.typ or pandoc-template.typ". Nothing installed.
- [ ] A good zip → "Import “<name>”" with Kind, Fonts (or "None"), rendered preview; Cancel → nothing installed.
- [ ] Install → template folder "<name>" ("<name> 2" if taken) at the top with a new `id`, default if the kind had none, opened; fonts into `.fonts/` (same bytes skipped).
- [ ] Import a zip whose font file name clashes with a different `.fonts/` file → ".fonts already has a different font named <file>, so this one will be added as <new file>."; Install → `-2` file, old one unchanged.
- [ ] Import a zip naming a font installed on this computer but not packaged → listed under "From this computer", preview uses it, installed into `.fonts/`.

**Not automated:** zip contents, licence filtering, refusals, install on disk.

**Version history**

### T-RES-25: Version history and restoring deleted documents

**Manual:** [ ] · **Automated UI:** Partial — DocumentHistoryView.test.ts, RestoreDeletedDialog.test.ts
**Covers:** RES-106–109, RES-206

- [ ] Clock button ("Version history") or row menu "Version history" → "<name> history" tab beside; "Versions of <name>", newest first with date/time and "Edited …", newest "(latest)". Rename the document → older versions still listed with "Renamed … to …".
- [ ] Quit, rename a document's folder in Explorer and edit its text (keep its `id`), start → its history still lists the versions from before.
- [ ] Before picking: "Pick a version to compare it with the document now." Pick one → "Changes": that version (headed with its time) vs "Now" including unsaved edits.
- [ ] "PDF" → that version rendered with its template then; a version that can't render → "Couldn't render this version: <message>".
- [ ] "Restore this version" → "Restore this version?" (with "Your unsaved edits are replaced too." when dirty); Cancel → nothing; Restore → text in the editor as one undo, other folder files untouched, history "Restored <document> to <time>".
- [ ] (hard to provoke) When the replaced text can't be saved to the history first → "Couldn't save this version to the history", nothing changed.
- [ ] (only by damaging history) remove object files under `userData/history/<hash>.git`, pick an old version → "Couldn't read this version: <message>", nothing beside "Restore this version".
- [ ] Delete two documents and rename a third (one in the app, one outside it keeping its `id`). "Restore a deleted document…" → "Restore a deleted document" with the two ("Deleted <time>", newest first), not the renamed ones.
- [ ] (hard to set up) With documents "Resume" and "Resume to Acme", quit, delete "Resume" and rename "Resume to Acme" in Explorer, start → "Resume" is listed.
- [ ] Restore one → folder recreated as when deleted and opened, no application links. Recreate a file at the other's path, Restore → "Couldn't restore <path>: something with that name is already there".
- [ ] In a fresh profile → "No deleted documents in the history."

**Not automated:** real history and restore writes.

### T-RES-26: Template changes reaching documents

**Manual:** [ ] · **Automated UI:** Partial — TemplateChangesBanner.test.ts
**Covers:** RES-110–113, RES-267, RES-268
**Setup:** a resume and a cover letter made from templates (T-RES-7), both closed.

- [ ] Front matter has `forkedFrom: <template id>@<version>`.
- [ ] Edit the template's text in two places, save; open the resume → "The template “Classic Resume” has changed since you made this." and "Its text has changed." with "Review changes", and "Mark as up to date". Rename the template folder → bar still shows.
- [ ] "Review changes" → "Changes to “Classic Resume”", each change with "Copy to this resume". Copy one whose old lines are still there → "Copied at line N.", one undo; nothing saved.
- [ ] Change those lines in the resume first, copy → "These lines weren't found, so the new text was added at line N. Move it where it belongs."
- [ ] The cover letter's list says "Copy to this cover letter".
- [ ] "Mark as up to date" on a clean document → `forkedFrom` updated, comments kept, saved, bar gone until the template's text or style changes again; on a dirty one → not saved.
- [ ] Edit only the template's `style.typ` and save; open the resume → bar with "Its style has changed." and "Update style", no "Review changes". Change text and style → both lines.
- [ ] "Update style" → the template's style copied in, `document.md` untouched, the style line goes. With unsaved style edits → disabled ("Save your edits first").
- [ ] Edit the resume's own style, then the template's style again, "Update style" → "Update the style?" ("This replaces your edited style with the one from “<template>”. Yours stays in the version history."); Cancel → nothing; "Update style" → replaced.
- [ ] Edit only the resume's own style → no bar.

**Not automated:** finding a renamed template, the style copy on disk.

**Several resume folders**

### T-RES-27: Several resume folders

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** RES-155–159
**Setup:** a second folder holding one document, one template and a `.fonts/` font; another with the same folder name elsewhere.

- [ ] Settings > Resume folders > "Add folder…" → its documents and templates show on Resumes with paths starting `.<folder name>/`; add the same-named folder → `.<folder name> 2`. They're in an app's "Pick from resumes" too.
- [ ] New from template, application copies, imports → go in the primary. The second folder's font works in a primary document.
- [ ] Add a file in the second folder in Explorer → shows within a second. Delete documents in both → "Restore a deleted document…" lists both, newest first.
- [ ] "Save as…" (disk notice) to a path under `.<other folder>/` → "Couldn't move <path>: it can't go to another resume folder"; to `.gone/x` → "gone is not one of your resume folders".
- [ ] (via the CLI) rename or delete `.<folder name>` itself → "<mount> is a resume folder".
- [ ] Rename the second folder on disk while listed, open one of its documents → "Couldn't open <path>: the resume folder <folder> can't be found".
- [ ] Open tabs from both, "Make primary" on the second → tabs follow to new paths. Remove a folder → its tabs close.
- [ ] Point the primary at a new empty folder while the other folder has a template → no starters written.

**PDF output**

### T-RES-28: Save PDF, drag the PDF, mark as sent

**Manual:** [ ] · **Automated UI:** Partial — DocumentNavigator.test.ts, PdfDragHandle.test.ts, documents.spec.ts
**Covers:** RES-121–124, RES-341, RES-342, RES-400
**Setup:** your name in the Journal profile; a resume and a cover letter linked to an app with a company; a linked file.

- [ ] PDF tab "Save PDF as…" → save dialog named "<your name> - <company> - Resume.pdf" ("Cover Letter" for the letter); clear profile name and doc `name` → part left out. Save → "Saved “<file name>”." Next time the dialog starts in that folder.
- [ ] Dirty document, "Save PDF as…" → "Save first?" ("“<name>” has unsaved edits. The PDF is made from the saved file, so save them first."); Cancel → nothing; Save → saves, then exports.
- [ ] App card document menu "Save PDF as…" → uses that card's company.
- [ ] Drag the grip after "Save PDF as…" on the PDF tab into a folder and into a browser upload field → named PDF arrives. Dirty → tooltip says "Unsaved edits aren’t in it". Hover a card row → grip drags the same.
- [ ] Tooltip reads "Drag the PDF into an upload or a folder, or press Enter to save it" ("Drag the saved PDF into an upload or a folder, or press Enter to save it. Unsaved edits aren’t in it." when dirty). Tab to the handle, and to a card row's grip, press Enter or Space → "Save PDF as…" dialog; hold the key → one dialog.
- [ ] Hover the handle, empty the profile's `pdf-exports/` folder, then drag → the PDF still drops, no error.
- [ ] Card menu "Mark as sent" → saves first, row shows "Sent <date>"; menu now "Mark as sent again", "Clear sent", "Open sent version". Mark the linked file as sent too.
- [ ] Attach a second, different file with the same name → both rows show "Attached <date>" on a line under the name, and the sent one "Sent <date>" on a line below that, with nothing cut off at the panel's narrowest (RES-400).
- [ ] Edit and save after sending, "Open sent version" → "<name> as sent" tab, "Sent <date>", "Read-only", showing the old text. Restart → tab back. "Unlink" → tab closes.

**Not automated:** OS drag out, the cleared `pdf-exports/` copy, the last-used folder, name parts left out, sent linked files.

**Resume checks**

### T-RES-29: Resume checks

**Manual:** [ ] · **Automated UI:** Partial — RenderPreview.test.ts
**Covers:** RES-141–151, RES-218, RES-291

- [ ] Starter resume rendered → outlined header button with a warning icon and "x/n" in warning color (tooltip "Show the resume checks"); click → "Resume checks" list over the right of the pages, which don't resize, and the button shows pressed; click again closes; restart keeps it open/closed.
- [ ] Rows (icon, name, message under): resume has Page count, File size, Readable text, Placeholder text, Contact details, Sections, Entry dates, Date order, Listing skills, Images and tables, Fonts; cover letter has Page count, File size, Readable text, Placeholder text, Images and tables, Fonts; a template has no Placeholder text or Listing skills.
- [ ] Placeholder text lists "Your Name", "you@example.com", … ; replace them → "No starter placeholders found."; "your name" in a sentence doesn't warn; "example.com" not listed when only inside "you@example.com".
- [ ] 2 pages → "2 pages; the limit is 1."; lower the file size limit in Settings → "<size>; the limit is <size>."
- [ ] "N words read."; a PDF whose text is only an image or icons → warning, and parser checks "Needs the PDF's text." skipped.
- [ ] Remove phone → "A parser didn't find your phone."; rename "Experience" heading → "A parser didn't find an experience section." with the heading hint.
- [ ] Remove a job's date → "1 entry has no date a parser can find."; remove all jobs/schools → "No jobs or schools found."
- [ ] Put an older job above a newer → "1 entry is not newest first." with '"<entry>" is above the newer "<entry>".'; one dated job only → "Needs two dated jobs, or two dated schools."
- [ ] Unlinked → "Not linked to an application."; linked with listing skills → "M of N listing skills aren't in the resume." / "All N listing skills are in the resume."; listing without skills → "The application's listing has no skills."
- [ ] Add a markdown table and an image → "1 image and 1 table. Parsers can't read text inside an image…"
- [ ] Fonts reads "Every font is available."; `font: Nonexistent` → "1 font isn't available, so the PDF uses a fallback." with '“Nonexistent” (line N)' and 'Add the font with “Add font…” on the Style tab, or pick another one.'; a font named only inside `style.typ` → its family in lowercase, no line. Also on a template.
- [ ] Break the render on a document whose PDF came from an earlier session → Fonts reads "Render again to check the fonts."
- [ ] Fix everything → check icon and "n/n". "Choose which checks run" → Settings > Resume checks; turn all off → no button.

**Not automated:** the parser results on real PDFs (UI tests stub them).

**AI chat** (all flows below: AI features on, Claude Code installed and signed in, unless noted)

### T-RES-30: AI chat panel and its settings

**Manual:** [ ] · **Automated UI:** Partial — ResumeChatPanel.test.ts, ResizeHandle.test.ts
**Covers:** RES-166–169, RES-211, RES-238

- [ ] Markdown header wand ("AI chat") → chat under the editor in every markdown tab; "Hide the AI chat" closes it; restart keeps the state. AI features off → no wand.
- [ ] Drag the line above the chat → 160–720 px, never over 70% of the tab; focus it: Up/Down 16 px, Home/End limits, double-click → 300 px; restart keeps the height.
- [ ] Header "Opus · Medium thinking", gear "AI chat settings" → dialog with "Model", "Thinking" ("Low thinking"–"Max thinking"), "Done"; Escape closes. Pick another model and level → header updates; next message starts a new session.
- [ ] Empty chat: "New chat with Claude Code"; Send and "New chat" disabled.
- [ ] Box placeholder "Ask for a change — Enter to send, Shift+Enter for a new line"; Shift+Enter → new line; Enter sends.
- [ ] With unsaved edits on a linked doc, ask "What job is this for, and what did I just add?" → answer uses the listing and the unsaved text; ask about a journal entry → it knows it.
- [ ] Each document has its own chat; hiding the chat keeps the conversation. Gear is disabled while the AI replies.
- [ ] Switch to Antigravity → empty chat reads "New chat with Antigravity". Make it unable to list models (signed out/offline) → "Couldn't list Antigravity's models." with "Try again" under the conversation and in the settings dialog; Send, Enter, "Tailor Resume" don't send until "Try again" works.

**Not automated:** what the AI receives, persistence across restarts, provider switching.

### T-RES-31: AI edits, undo, stop and failures

**Manual:** [ ] · **Automated UI:** Partial — ResumeChatPanel.test.ts, ChatMessages.test.ts
**Covers:** RES-170–175, RES-179, RES-180, RES-208–210, RES-226

- [ ] Ask "Shorten my summary" → your filled bubble right, reply streams as markdown in an outlined block left; spinner "Thinking…" / "Editing the document…" with seconds; Send reads "Stop"; finished reply shows time and tokens.
- [ ] Edits land live, unsaved; reply shows "Edited the document". Try typing during the reply → read-only, "The AI is replying. Stop it to edit."
- [ ] "Undo changes" (tooltip "Put the document back as it was before this reply") → document back in one step, "Edits undone", note "You undid the AI's edits". After typing into the document instead → disabled, "The document has changed since this reply". Mod+Z back past the reply → same note.
- [ ] Ask for a change and then its reverse in one message → no "Edited the document".
- [ ] "Stop" mid reply → text and edits so far kept; next message continues. "New chat" clears, leaves the document; disabled when empty.
- [ ] Send, switch to another window until it finishes → dot ("The AI has replied") on the tab; focus the window with that tab showing and chat open → dot gone.
- [ ] While it replies, change a setting in the Style form → "The document changed while the AI was replying, so its edits were not made." Go offline and send → provider's error in red.
- [ ] Paste more than 20,000 characters → box stops at the limit.
- [ ] Ask to rewrite the whole "Experience" section where a `\newpage` sits before the next heading → section replaced, `\newpage` kept.
- [ ] Document with curly quotes and en dashes, and one saved with CRLF line ends → edits to those lines apply; CRLF kept.
- [ ] (hard to provoke) Make two identical bullets and ask to change "the bullet about X" → if it fails twice: "Some edits could not be applied." with reasons quoting only the edit's own start; other edits stay.
- [ ] (hard to provoke) Settings > Prompts > "Resume AI chat" Notes: ask it to edit by finding only a heading line → reason 'The <find> text "<heading>" is only a heading…'. Notes asking it to skip the 🐤 line → "The AI lost track, so its reply was dropped.…" in red; next message carries on. Clear the notes after.

**Not automated:** live editing of Monaco, unseen dot with window focus, edit matching rules (only main-side tests).

### T-RES-32: Tailor, shorten, style edits and result checks

**Manual:** [ ] · **Automated UI:** Partial — ResumeChatPanel.test.ts
**Covers:** RES-176–178, RES-181, RES-234

- [ ] Linked doc: "Tailor Resume" before "New chat"; unlinked doc: none. Click → conversation cleared, sends "Tailor my resume to this job" in a new session; disabled while replying.
- [ ] Ask "Make the accent dark green in the style" → Style tab opens after the markdown in its pane, its text changed and unsaved, "Edited the style"; PDF changes only after saving the style.
- [ ] Ask for a body change plus a style change → "Edited the document and its style"; "Undo changes" reverts both. Close the Style tab → "Undo changes" disabled.
- [ ] Edit the style yourself while it replies → "The style changed while the AI was replying, so its edits to it were not made."
- [ ] With "Images and tables" on, ask for skills as a table → spinner "Checking the result…", AI fixes it unseen (no table, or "The edits left problems."). Turn the check off → it may add a table.
- [ ] Ask it to add a second "## Experience" heading → fix-up; if left: "The edits left problems." with "The heading "## Experience" is now in the document 2 times".
- [ ] Two-page doc with limit 1 → "Shorten to 1 page" before "Tailor Resume"; click → "Shorten to 1 page" sent in the same conversation; result fits or is sent back. `max-pages: 2` with 3 pages → "Shorten to 2 pages"; under the limit or Page count check off → button hidden.

**Not automated:** the style tab opening, fix-up loop, render checks after edits.

### T-RES-33: Claim check

**Manual:** [ ] · **Automated UI:** Partial — ClaimCheckView.test.ts
**Covers:** RES-227–231, 402

- [ ] "Check claims" (tooltip "Check the document's claims against your journal") after "Tailor Resume" on any markdown document; disabled while the chat replies or models can't be listed.
- [ ] Add "Led a team of 50 engineers" (not in the journal), click → "Claim check" card: "Checking claims against your journal…", spinner, "Stop". Stop → card shows nothing.
- [ ] Run again → "<k> of <n> claims aren't backed by your journal or master resume.", each with "Not in your journal" or "Says more than your journal", "Line N", the quoted claim and reason. The editor underlines it as a warning with the reason on hover. Conversation and document unchanged.
- [ ] A fully backed document → "Every claim checked (<n>) is backed by your journal or master resume."
- [ ] A question shows as an answer box ("Your answer, or leave it blank"); "Send answers" disabled until typed; send → "Turning your answers into journal changes…" with "Stop". An answer with no new facts → "Your answers add nothing new to the journal."
- [ ] Useful answer → "Proposed journal changes" with "New entry under <job>" / "Changes an entry under <job>", ticked, "Edit" (form with "Done"), word diff for a rewrite. Untick all → "Save to journal" disabled.
- [ ] "Save to journal" → "Saved <n> change(s) to your journal."; Journal shows them; one Undo removes the whole save. "Discard" on another run drops them.
- [ ] Type elsewhere on the underlined line → the underline stays on the claim; change a word of the claim → it goes; Mod+Z → it is back.
- [ ] With review on, ask the chat for two edits, one adding an unbacked claim, then "Check claims" → the claim is underlined in the diff, with the reason on hover. "Accept" it → underlined in the editor once the review ends; "Reject" on another run → no underline.
- [ ] Close ("Close the claim check") → card and underlines gone. Go offline and run → error in red on the card.
- [ ] Question tab chat has no "Check claims".

**Not automated:** how the underlines look, the AI round trip, journal save and undo.

### T-RES-34: Chat persistence, leaving the page, many chats

**Manual:** [ ] · **Automated UI:** Partial — ResumeChatPanel.test.ts
**Covers:** RES-212, RES-239, RES-240

- [ ] Chat with an edit and an undo, close the tab, reopen (and restart) → messages, reply text and "You undid the AI's edits" back; no "Edited the document" or "Undo changes"; next message continues.
- [ ] Rename the document's folder → chat kept. Set `id: abc` → nothing kept.
- [ ] Stop mid reply, close and reopen → text so far kept. "New chat" → reopen shows an empty chat.
- [ ] With three chats running, send the first message in a fourth → it sends and shows "4 AI chats are running, which uses more of your computer and AI plan. Close a tab to end its chat." until the next message. A stopped chat doesn't count.
- [ ] Send an editing request, go to Home at once → no prompt; come back after it finishes → reply, "Edited the document", "Undo changes" and the tab dot; edits in the editor unsaved.
- [ ] Repeat but edit the file on disk while away → edits left out with "The document changed while the AI was replying, so its edits were not made."
- [ ] Leave with an idle chat, come back → next message starts a new session. Ask a question chat to draft, leave → answer saved as if typed.
- [ ] Turn AI features off in Settings → kept chats end.

**Not automated:** keeping chats on disk, page-leave behavior, session counting across tabs.

### T-RES-35: New resume with AI

**Manual:** [ ] · **Automated UI:** Partial — ResumeBuildDialog.test.ts, DocumentNavigator.test.ts
**Covers:** RES-235–237

- [ ] Other documents + and an app's actions menu have "New resume with AI…"; with AI off neither does.
- [ ] Dialog "New resume with AI": "Template" (default picked), "Or start from another resume" with "None, use the template", "Target role", "Max pages" (Settings limit), "Job description", "Experiences to include" (all checked), "Name" ("Resume"), "Saved in <folder>/.".
- [ ] Max pages `0`, `21`, `abc` → "Enter a whole number, 1 to 20", Build disabled.
- [ ] Job description "Paste one" → "Paste the job description"; Build disabled while empty. Opened from an app → that app picked, folder shows the app's.
- [ ] Uncheck one experience, Build → copy in the app's folder, linked, opened, chat open, sends "Build this resume from my journal. Target role: <role>. At most <n> pages. Aim it at the job description."; the unchecked job doesn't appear.
- [ ] Its Page count check uses the dialog's limit until restart.
- [ ] Bar "Keep this new resume?" with "Discard" (trash, danger) and "Keep". Discard → "Delete document?" → deleted. On another build: Keep (or closing the doc) hides the bar.
- [ ] Make it the master: "Make template", then "Make default template".
- [ ] Make the primary folder read-only, Build → reason in red, dialog stays.

**Not automated:** the copy, linking, chat kickoff, banner.

### T-RES-36: Application questions and the question chat

**Manual:** [ ] · **Automated UI:** Partial — QuestionAnswerField.test.ts, ResumeChatPanel.test.ts
**Covers:** RES-182–188

- [ ] App actions "Add question" → "Add question" dialog; Add disabled while blank; Enter adds; the question's tab opens.
- [ ] Card lists it under documents with icon, text, count ("0/500" with a limit, red when over). Tab named by its start, tooltip the whole question; focused row tinted.
- [ ] Tab: "<job title> at <company>", briefcase opens the job description, "Question", limit, "Answer"; "Saving…" while saving. Edit here → shows on the Applications page, and back.
- [ ] Delete the question on the Applications page → tab reads "This question was deleted."; Undo → back. Restart → question tab restored; delete for good → dropped.
- [ ] Wand opens the chat (same open state and height as documents' chats), empty text "New chat with Claude Code", placeholder "Ask for an answer or a change — Enter to send, Shift+Enter for a new line"; header has "Draft answer", no "Tailor Resume" or "Check claims".
- [ ] "Draft answer" → clears and sends "Draft an answer to this question."; spinner "Writing the answer…" / "Counting characters…"; box read-only; answer written; "Wrote the answer" and "Undo changes" ("Put the answer back as it was before this reply"); edit the answer → disabled ("The answer has changed since this reply").
- [ ] Set a limit of 100 and ask for a long answer → shortened unseen; if still over: "The answer is <n> characters, <m> over the limit of 100." in red.
- [ ] Type in the answer while it replies → "The answer changed while the AI was replying, so its answer was not put in."
- [ ] Ask what it knows about the company (and agency) and listing → it answers from them; change the limit, ask again → follows it.
- [ ] "Stop", "New chat", unseen dot on the question tab and an offline error behave as for documents.

**Not automated:** the AI round trip, limit fix-ups, the deleted-question state.

**Recovery**

### T-RES-37: Render tools missing, history reset

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** RES-4, RES-92
**Setup:** dev build; quit the app before each change.

- [ ] Rename the pandoc binary under `vendor/` (e.g. `pandoc.exe` → `pandoc-off.exe`), start, open Resumes → "Resumes can't be rendered to PDF." with "pandoc can't run: <error>".
- [ ] Rename it back, click "Check again" → message gone, documents render.
- [ ] Quit, damage the folder's history (delete `HEAD` in the profile's `userData/history/<hash>.git`), start, open Resumes → "The resume folder's version history couldn't be read, so it started over. Your documents weren't changed." with "Dismiss".
- [ ] Dismiss; leave and return → not shown again this launch; documents unchanged; a `.broken.git` sits beside the new history.

## Settings

Setup for every Settings flow unless it says otherwise: `npm start` (demo profile, seeded), sidebar > Settings.
Every control writes immediately (watch the save status under the rail, SET-41). Use Mod+Z only where a flow
says so.

### T-SET-1: Page layout, section rail and save status

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** SET-35–41, SET-78, SET-79

- [ ] Open Settings → no visible "Settings" title; the first heading is "General". With a screen reader (or the accessibility tree in DevTools) the page heading is "Settings".
- [ ] Scroll the page → groups in order General, Job searches, Application statuses, Default calendar, Auto pros and cons, Resume checks, Keyboard shortcuts, AI features, Data, Command line (not on Linux or in dev), Experimental, Support two weeks, About.
- [ ] Left rail (nav "Settings sections") shows the rail labels as dots on a line; scroll slowly → the filled dot follows the group being read; scroll to the very bottom → "About" is current.
- [ ] Click "Calendar" in the rail → page scrolls to "Default calendar" and its heading has focus. Click "About" → it stays current although it can't reach the top.
- [ ] Hover each switch row (General switches, Application goal, Mark quiet applications as ghosted, each resume check, "Use my own prompt", the "AI features" and "Experimental" headings, "Developer features", "Share anonymous usage data") → the whole row tints.
- [ ] From Home's goal band link, the sidebar job search menu link (both `/settings#job-searches`), a resume preview's checks link (`#resume-checks`) and the Companies research queue link (`#ai`) → Settings opens scrolled to that group.
- [ ] Narrow the window until the content area is under 768px → rail hidden; a sticky "Jump to section" select shows the current group; pick "Data" → jumps there.
- [ ] Toggle any switch → status reads "Saving…" (at least ~0.5s), then "Saved" with a check for ~2s, then nothing. Flip a switch 4 times quickly → stays "Saving…" until the last write, then one "Saved". In narrow mode the status sits beside "Jump to section".
- [ ] Turn on the OS reduced-motion setting (Windows: Accessibility > Visual effects > Animation effects off) → rail clicks and "Jump to section" land without smooth scrolling.

### T-SET-2: General switches, theme, tour and company links

**Manual:** [ ] · **Automated UI:** Partial — ThemeSetting.test.ts
**Covers:** SET-1, SET-4, SET-5, SET-21, SET-76

- [ ] "Theme": "Light", "Dark", "System" with "System" selected on a fresh profile. Pick "Dark" → app goes dark at once; restart → still dark. Pick "System", then change the OS theme → app follows.
- [ ] Turn "Complete timeline events automatically" off → a step dated in the past that nobody marked shows as not happened; turn it on → it shows as happened. A step you marked by hand keeps its marking either way.
- [ ] Turn "Save edits without asking" on → edit an application's listing, then navigate away/close the tab → no unsaved-changes dialog and the edit is saved. Turn it off → the same leave asks.
- [ ] "Guided tour" > "Take the tour" → the tour starts at its first stop (ONB-19).
- [ ] "Company links": LinkedIn, X, Facebook, Instagram, YouTube, GitHub, Crunchbase, Glassdoor, Wikipedia, each a switch labelled "Show <site> links", all on. Turn "Show LinkedIn links" off, open a company page with a LinkedIn link → link gone; turn it back on → it returns.

**Not automated:** everything but the theme picker (and its effect on the live app/OS following).

### T-SET-3: Resume folders

**Manual:** [ ] · **Automated UI:** Partial — ResumeFolderSettings.test.ts
**Covers:** SET-22, SET-23, SET-54–58
**Setup:** a few scratch folders: `A`, `A/sub`, `B`, `Big` (more than 500 files, dot files not counted), and a folder that contains `B`.

- [ ] "Resume folders" lists the primary first, marked "Primary", default `Documents/two weeks Dev` (dev). No "Use default" on it.
- [ ] Primary's "Change…" → pick `A` → `A` is the primary at once; the old default leaves the list; no files moved. "Use default" now shows on the primary. "Change…" then Cancel → nothing changes.
- [ ] "Add folder…" → pick `B` → added below. Each non-primary row has "Make primary" and "Remove".
- [ ] "Add folder…" → pick `B` again → "<path> is already a resume folder"; pick `A/sub` → "<path> is inside <A>, which already includes all its subfolders"; list unchanged.
- [ ] "Add folder…" → pick the folder holding `B` → "Use the folder that holds them?" with "<path> includes all its subfolders, so it will be used instead of <B>." Cancel → unchanged; repeat, "Use folder" → it replaces `B`.
- [ ] "Add folder…" → pick `Big` → "Use a large folder?" with the 500-files text; "Use folder" adds it. (A large folder that also holds a listed folder shows both messages in one question.)
- [ ] "Add folder…" → pick `profiles/demo` (two weeks' own data) → "<path> holds two weeks' own data, so it can't be a resume folder"; pick a folder inside it → "<path> is inside two weeks' own data folder, so it can't be a resume folder".
- [ ] Rename `B`'s folder on disk, revisit Settings → its row reads "Not found" and its "Make primary" is disabled. "Remove" → off the list; files untouched.
- [ ] "Make primary" on a found folder → swaps with the primary without asking. "Use default" on the primary → the default is primary again.

**Not automated:** the real folder dialog, on-disk effects (folder created when missing, files not moved), the own-data refusals (SET-58), the default path.

### T-SET-4: Job searches: add, edit, select, delete, undo

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** SET-2, SET-3, SET-27, SET-28

- [ ] Job searches list: open ones first, newest start first; each with icon, name, "Current" badge on the current one, dates and "<n> applications".
- [ ] "New job search" → icon, Name, Started (today) and Ended fields. Save blank → "A job search needs a name"; 61 characters → "Keep the name to 60 characters"; Ended before Started → "The end date is before the start date".
- [ ] Fill a valid name → "Start search" → created and marked "Current"; the sidebar switcher shows it.
- [ ] Edit another search → change icon and name → Cancel drops it; Edit again → Save keeps it. Give it an end date → reads as finished; "Select" still makes it current.
- [ ] Trash on a search with applications → "Delete "<name>" and its N applications?" → confirm → gone everywhere (switcher, Applications). If it was current, the newest open one becomes current.
- [ ] "Deleted "<name>"." with "Undo" → Undo → search and its applications back, current again if it was.
- [ ] Delete again, then press Mod+Z on Settings → same restore.
- [ ] Delete searches until one is left → its trash is disabled; hover → "The last job search can't be deleted".

### T-SET-5: Goal, ghosting, pay target, home address

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** SET-29, SET-30, SET-45, SET-50

- [ ] "Application goal" > "Set an application goal" on → count and period fields slide open, prefilled from the saved goal. Type 0 → "Enter a whole number, 1 to 999", nothing saved (no "Saved"); type 15 and pick a period → saved; Home's goal band follows. Switch off → fields slide shut, goal cleared on Home.
- [ ] "Mark quiet applications as ghosted" on → "Mark as ghosted after" days field with 14, 30, 60 presets slides open. 400 → "Enter a whole number of days, 1 to 365", not saved; click 14 → saved. Off → shut. (New value applies at next hourly check or relaunch: relaunch and see a quiet application get Ghosted.)
- [ ] "Pay target": "Yearly target" `lots` → "Enter a yearly amount, like 150k"; `150k` → saved, marked on Home's pay spread. "Currency" `US` → "Use a 3-letter code, like USD."; `EUR` → saved; blank → most common currency.
- [ ] "Home address" (hint "Used for commute links.", no label of its own): type an address → saves ~0.5s after typing stops; type and leave the page at once → still saved. An application's commute link uses it (LIST-12); it never appears on a resume. Clear it → cleared.

### T-SET-6: Application statuses

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** SET-7–10, SET-123

- [ ] Rows show color/icon, name and "Counts as". "Add status" → new row form with default color; Add disabled until a name is typed.
- [ ] Type "Phone screen" → "Counts as" follows the guess (Interview); keep typing "Offer call" → guess changes; pick a kind by hand, then keep typing → stays on your pick. Add.
- [ ] Edit it: change name, Counts as, icon and color → Save (disabled when the name is emptied). Remove → gone, no confirm. Past timeline events keep their copy.
- [ ] "Reset to defaults" → "Replace all statuses with the defaults?" with "Reset"/"Cancel". Cancel → unchanged; Reset → Saved, Applied, Recruiter Screening, Interview, Followed up, Offer Received, Counteroffer, Offer Accepted, Ghosted, Rejected, Withdrawn.
- [ ] Remove every status → "No statuses configured. The "Add event" popup still takes free text."; an application's "Add event" still takes free text. Reset to defaults afterwards.
- [ ] Start this version on data from 1.0.0-beta.7 → Counteroffer sits after the last Offer status and Withdrawn after the last Rejected one, the rest unchanged. Remove Withdrawn, restart → it stays gone.

### T-SET-7: Default calendar

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** SET-51–53

- [ ] "Default calendar" select offers "Calendar file (.ics)" (selected by default), "Google Calendar", "Outlook.com", "Office 365", "Custom link". Pick "Google Calendar" → a timeline step's "Add to calendar" opens Google Calendar.
- [ ] Pick "Custom link" → "Custom link" field appears with {title}, {details}, {location}, {start}, {end}, {startCompact}, {endCompact}, {startDate}, {endDate}, {allDay} listed under it.
- [ ] Type `https://cal.example/add?t={nope}` → "{nope} isn't a placeholder.", not saved; `ftp://x` → "The link must start with http:// or https://."; a 5000-character link → "The link is too long."
- [ ] Type `https://cal.example/add?t={title}&s={start}` → saves ~0.5s after typing stops (and on leaving the page); "Add to calendar" opens it filled. Blank → cleared.

### T-SET-8: Auto pros and cons rules

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** SET-11–14, SET-70
**Setup:** applications in the current search with: pay ≥150k in the spread's currency, pay <150k, no pay, pay in a second currency, no benefits, onsite / hybrid (3 days) / remote, a company review rating.

- [ ] With no rules: empty state text shows. "Add rule" → form: Pro or Con, Condition, its input, optional Title (placeholder describes the condition), weight.
- [ ] Walk the Condition list: "Pays at least", "Pays less than", "Offers", "Unlimited PTO", "No benefits listed", "Workplace is", "Engagement is", "Employment is", "Onsite days at least", "Review rating at least", "Review rating below", "Location contains". Invalid input (amount `abc`, onsite 8, rating 5.5, blank location) → Add disabled, tooltip gives the reason.
- [ ] Pick Con → selected weight, focused borders and the Add button turn red.
- [ ] Add pro "Pays at least" 150k → row "+3 Pays 150K+/yr". Applications ≥150k (spread currency) show it under Pros and cons; <150k, no pay and other-currency pay don't.
- [ ] Add con "No benefits listed" → matches the application with no benefits only. Add "Onsite days at least" 4 → matches onsite (counts 5), not hybrid 3 or remote (0).
- [ ] Give a rule a custom title → row shows title and the condition under it; application shows the custom title. Edit / Remove (no confirm) work.
- [ ] Add pay in a second currency to an application in the active search → "Pays at least" generated title becomes "Pays $150K+/yr" (list, placeholder and application pros/cons); custom titles unchanged. Remove it → back to "Pays 150K+/yr".
- [ ] (needs a db edit) `npm run db:studio`, set one `proConRule_table.condition` to `{"type":"bogus"}`, reload → row says "Its condition could not be read; edit it to pick a new one." and matches nothing; Edit lets you pick a new condition.

### T-SET-9: Resume checks

**Manual:** [ ] · **Automated UI:** Partial — ResumeValidationSettings.test.ts
**Covers:** SET-48, SET-49, SET-75

- [ ] Switches, all on: Page count, File size, Readable text, Placeholder text, Contact details, Sections, Entry dates, Date order, Listing skills, Images and tables, Fonts; each but Page count and File size has a description. Placeholder text reads 'Starter text like "Your Name" has been replaced.'
- [ ] "Page limit" shows 1; type 21 → "Enter a whole number, 1 to 20", not saved; 2 → saved. "Size limit" 1024 KB; 0 → "Enter a whole number of KB, 1 to 51200"; 2048 → saved.
- [ ] Turn Page count off → "Page limit" hides; a resume preview's checks list no longer has Page count. Turn "Placeholder text" off → no preview lists it. Turn both back on.

**Not automated:** the effect on a resume preview's checks list (RES-142, RES-218).

### T-SET-10: Keyboard shortcuts

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** SET-15–18

- [ ] "Keyboard shortcuts" groups actions (Everywhere, Applications, Resumes, Tabs (applications and resumes)), each with its key or "Unassigned", "Map", and "Reset" disabled while unchanged. "Reset all" on the heading line is disabled.
- [ ] "Map" on "Add application" → 'Map "Add application"' dialog; hold Ctrl+Shift → the held modifiers show; press K → combination shown with Retry, Cancel, Save. Retry → listening again; Escape → closes, nothing changed.
- [ ] Map and press plain K → "Reserved for typing and editing. Add Ctrl, Alt or a function key."; Ctrl+C → same; F6 alone → accepted.
- [ ] Map "Add application" to the key "Search applications" uses (Mod+F) → 'Saving removes it from "Search applications".' Save → Search now "Unassigned". Map an Applications action to a Resumes action's key → no warning (different pages).
- [ ] Changed rows' "Reset" and "Reset all" are enabled; Reset one → default back; "Reset all" → all defaults.
- [ ] Check a remapped shortcut works on its page (Mod+N replaced by your key opens Add).

### T-SET-11: AI provider and models

**Manual:** [ ] · **Automated UI:** Partial — AiTaskModelSetting.test
**Covers:** SET-6, SET-25, SET-26, SET-42–44, SET-72, SET-94–95
**Setup:** Claude Code installed and signed in; Antigravity installed for the provider-switch steps (optional). Developer features on.

- [ ] "AI features" heading with its switch on the heading line. Off → the group's settings slide shut and AI tools disappear app-wide (no "Read with AI", "Research with AI", interview…). On → slide open.
- [ ] With AI on: "AI provider" select lists only installed providers; under it "Version <n>" and "Check again".
- [ ] "Listing reader model" defaults to the small model ("Haiku"); change it → "Read with AI" uses it (visible with "Show full AI messages", DEV-16).
- [ ] "Company research": model (default small) and, for a model with thinking levels, a thinking level (default "Low"). Change both → saved.
- [ ] "Interview": model (default "Sonnet") and thinking level (default "Low"). Change both, open "Interview me" on a role → its Model and Thinking match; change them there → Settings shows the new pick. "Import from resume" keeps its own Model and Thinking.
- [ ] "Resume editor": model (default "Sonnet") and thinking level (default "Medium"). Change both → a resume's AI chat shows the same picks.
- [ ] Switch provider to Antigravity → every model choice resets to its defaults; research selects enabled. Research a company → it finishes with cited sources.
- [ ] (needs Antigravity with a failing `agy models`, e.g. a shim `agy` earlier on PATH that exits 1 for `models`) → "Models" shows "Couldn't list Antigravity's models." with "Try again"; no model selects. Fix the shim, "Try again" → model choices return, saved models kept.
- [ ] Uninstall/rename the saved provider's CLI → "<provider> isn't installed. Pick another."; "Check again" after reinstalling → version shows without a restart.
- [ ] Dev tools panel (Ctrl+D) > "Pretend no AI tools are installed" → AI group shows "No supported AI tools found" list with "Check again" in place of "AI provider" and "Listing reader model".

### T-SET-12: Claude Code sign-in

**Manual:** [ ] · **Automated UI:** Partial — AiSignIn.test.ts
**Covers:** SET-66, SET-67, SET-77
**Setup:** Claude Code installed; sign it out (in a terminal: `claude`, then `/logout`).

- [ ] Open Settings > AI → under "AI provider": "Claude Code isn't signed in", "AI features need it signed in to your account. Signing in opens your browser." and "Sign in".
- [ ] "Sign in" → "Opening the sign-in page…" with "Cancel", then "Finish signing in in your browser.", "Open the sign-in page" link, "If the page shows a code, paste it here", "Submit code" (disabled while blank), "Cancel".
- [ ] Paste a wrong code, press Enter → "Couldn't sign in: That code didn't work. Sign in again and paste the new code." over "Sign in".
- [ ] Start again, then leave Settings → sign-in cancelled; come back → "Sign in".
- [ ] Complete the browser sign-in and submit the code → card disappears.
- [ ] Sign out again; run "Read with AI" in the Add modal → "Claude Code isn't signed in, or its login has expired. Sign in from Settings > AI, then <retry>."
- [ ] Still signed out, send a message in a journal job's interview (and in a resume's AI chat) → same error with the sign-in card under it; sign in there → "Signed in to Claude Code."; next message runs in a new session, the error stays until cleared.
- [ ] With Antigravity picked, no card shows in Settings or chats.

**Not automated:** the real browser/CLI round trip and the Read with AI error text.

### T-SET-13: AI prompts: notes, own prompt, app prompt changes

**Manual:** [ ] · **Automated UI:** Partial — AiPromptSettings.test.ts
**Covers:** SET-59–65
**Setup:** AI on, Claude Code signed in, Developer features on and Dev page "Show full AI messages" on (DEV-16) to see what each session is sent.

- [ ] "Prompts" lists one collapsed row each: Work experience interview, Resume AI chat, Application question AI chat, Import from resume, Check claims, Read with AI, Company research, Spreadsheet import: suggest mapping, Spreadsheet import: rewrite rows. Right side blank.
- [ ] Expand "Resume AI chat", type Notes → saved ~0.5s later; row reads "Notes". Start a resume AI chat → system prompt has your notes after the instructions under "## Notes from the user", before the reply format; an interview's prompt doesn't.
- [ ] Paste 10,001 characters → "Keep notes to 10,000 characters.", not saved.
- [ ] "Advanced" > "Use my own prompt" on → "Instructions" box filled with the app's text (the interview row also has "Reviewing a saved job"); row reads "Own prompt, notes". Edit it → next session runs with your text, then notes, then the reply format. 100,001 characters → "Keep your prompt to 100,000 characters." under the boxes.
- [ ] "Reset to app prompt" disabled while unchanged; enabled after an edit, and restores the app text.
- [ ] Turn it off → the app's instructions are used; on again → your text is back.
- [ ] With an own prompt on the interview / resume chat / question chat / Import from resume / Company research → the session still contains the app's writing rules after your instructions, before the notes.
- [ ] (needs a code change to an app prompt, e.g. a dev build where the prompt text changed since your copy) → "The app's prompt changed" with a word diff, "Reset to app prompt" and "Keep mine"; "Keep mine" hides it until the text changes again.
- [ ] Full AI messages: each reply's 🐤 line is marked hidden, never shown in the chat. Give "Read with AI" an own prompt saying to start every reply with "OK" instead → Read with AI fails with "The AI lost track, so its reply was dropped. Try again." (best effort; the model may still comply with the reply format). Turn the own prompt off.

**Not automated:** what the sessions are actually sent (SET-60, SET-61, SET-64), the 🐤 drop (SET-65).

### T-SET-14: AI failures: killed and stalled CLIs, launcher PATH

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** SET-68, SET-71, SET-74
**Setup:** AI on, Claude Code signed in.

- [ ] (macOS/Linux) Start a resume AI chat reply, then `kill -TERM <claude pid>` → "The Claude CLI exited unexpectedly (signal SIGTERM)" (Antigravity: "The Antigravity CLI exited unexpectedly (signal <name>)").
- [ ] Start an interview reply and suspend the CLI (`kill -STOP <pid>`, Windows: Resource Monitor > Suspend process) for 3 minutes → "The AI sent nothing for 3 minutes, so the app stopped waiting for this reply. <Retry>."; resume the process → late text never shows; Send works again in the same session. Repeat the stall on the next reply → after that error the next message starts a new session.
- [ ] (packaged build) Launch from Finder / desktop launcher with Claude Code installed via npm under Homebrew Node, nvm, fnm or Volta (macOS/Linux) or npm/pnpm global (Windows, also off the app's PATH) → "Claude Code" listed with its version in onboarding and Settings; AI tasks run without "The Claude CLI exited unexpectedly (code 127)".

### T-SET-15: Data: import, export, backup, old AI conversations, usage data

**Manual:** [ ] · **Automated UI:** Partial — DataSettings.test.ts (backup and restore only), DataExportDialog.test.ts, backup.spec.ts
**Covers:** SET-24, SET-47, SET-80–82, SET-105–109, SET-115–119, SET-137
**Setup:** some AI interviews / kept AI chats, one untouched for 30+ days (back-date the system clock or edit `updatedAt` in `npm run db:studio`).

- [ ] "Data" > "Import applications" > "Import applications…" → the import dialog opens (APPS-IMP-1); Escape closes it.
- [ ] "Export data" > "Export…" → everything checked, Excel. Export → save dialog in Downloads; open the file in Excel with no repair prompt: a sheet each, header filled and frozen, statuses colored; pick another status from a cell's dropdown → its color changes. Export again over the open file → the "Couldn't save the export" message.
- [ ] Same with "CSV" → pick a folder → "two weeks export <date>" in it with three files; accents read right in Excel. Import `applications.csv` into an empty search → same applications.
- [ ] "Back up now…" → save dialog in Downloads named "two weeks backup <date>.zip"; Cancel → nothing. Save → "Backup saved."
- [ ] Delete an application and change a company logo, then "Restore from file…" with that zip → "Restore this backup?" names its date; Cancel → nothing. "Restore and restart" → a packaged build comes back by itself (start a dev build again); the application and logo are back, and `backups/` in the profile has a `before-restore-….zip`.
- [ ] Again with unsaved edits in a resume tab, and keep them at the quit's prompt → the app stays open; quit and relaunch → nothing was restored.
- [ ] Restore any other zip → "That file isn't a two weeks backup, or it's damaged."
- [ ] Add a folder `drizzle/20990101000000_broken/` with a `migration.sql` of `ALTER TABLE missing ADD COLUMN x text` and start → "two weeks could not start" with the backup's path; "Show backup" shows it. Remove the folder → starts with everything there.
- [ ] On a copy of a profile, change that folder's SQL to `CREATE TABLE newer (id text)`, start once, quit, remove the folder and start → "two weeks could not start" says a newer version updated the data and gives the releases page; `backups/` is as it was. Put the folder back → starts.
- [ ] "Old AI conversations" > "Delete old conversations" → popover "Delete AI conversations not touched in 30 days?" with "Delete"/"Cancel". Cancel → nothing. Delete → "Deleted 1 conversation." (or N); the old interview/chat is gone, newer ones and a running one stay. Again → "No conversations were older than 30 days."
- [ ] Last row "Share anonymous usage data" with the onboarding text minus its last sentence; on unless it was turned off in onboarding. Turn it off and on again, open onboarding from the Dev page → its switch shows on; turn it off there → Settings shows off.
- [ ] (needs a build with `TWOWEEKS_CRASH_KEY`/`TWOWEEKS_USAGE_KEY` and access to the Sentry/Aptabase projects) Off: provoke an error and add an application → nothing arrives. On: add an application with url `https://acme.greenhouse.io/jobs/1` → "listing added" with `greenhouse.io`; one without a url → `none`; a spreadsheet import → nothing. Errors from before turning it on never arrive. Turning it off stops sends at once.
- [ ] (same build) With sharing on, focus the window → one "active-this-month" arrives and `active-month.json` in the profile holds this month; refocus and restart → no more. Quit, set the file to last month, relaunch → one more.

### T-SET-16: Support, About and developer features

**Manual:** [ ] · **Automated UI:** Partial — AboutSettings.test.ts, SupportLinks.test.ts
**Covers:** SET-19, SET-20, SET-31–34, SET-46, SET-69, SET-73

- [ ] "Support two weeks": "Star on GitHub", "Sponsor" and "Buy me a coffee" open the repo, GitHub Sponsors and buymeacoffee.com/joehahn in the browser. "Share two weeks" → "Link copied. Paste it wherever you like."; paste shows a line with the site link.
- [ ] About: "Checking…" on the pandoc and typst rows, then "two weeks <version>" with each version.
- [ ] Rename `vendor/<target>/pandoc(.exe)`, reopen Settings → pandoc row "Can't run: <reason>" in red, typst still OK. Restore it, reopen → version back (rechecked on each visit).
- [ ] "Free software under the GNU Affero General Public License, version 3 or later." then, on its own line, a "Source code" link to the GitHub repo at tag `v<version>`.
- [ ] "Terms accepted on <long date>." (in an unonboarded `npm start <name>` profile: "Terms not accepted yet.").
- [ ] "Device ID: <8 chars>"; relaunch → same; `npm start other` profile → different.
- [ ] Quit, overwrite `profiles/demo/device.json` with `garbage`, relaunch → starts normally, same Device ID.
- [ ] "License" → "License" dialog with the AGPL-3.0 text; Escape closes. "Third-party notices" → dialog with pandoc's and typst's licenses, pandoc's source offer, then npm package licenses; "Close" closes.
- [ ] "Developer features" is the last setting; turn it off → sidebar Dev item gone at once; on → back. Restart → choice kept. (Packaged build: off by default.)

**Not automated:** Support links/clipboard, real tool failure, device.json recovery, Developer features switch in the page.

## Keyboard shortcuts

### T-KEY-1: Shortcut table pass

**Manual:** [ ] · **Automated UI:** Partial — shortcuts.test.ts
**Covers:** KEY-3, KEY-4
**Setup:** Demo profile; default bindings (Settings > shortcuts "Reset" if changed). Walk every row of the features.md table.

- [ ] Everywhere: Alt+Left/Right go back/forward; Mod+Z/Mod+Shift+Z undo/redo (toast shows).
- [ ] Applications: Mod+N opens Add; Mod+F focuses and selects the search box (also while typing in another field); Mod+S saves an edited application while typing in it.
- [ ] Resumes: Mod+S saves the document; Mod+B / Mod+I / Mod+K bold, italic, insert link in the markdown editor.
- [ ] Each page-scoped shortcut does nothing on another page (Mod+N on Home).
- [ ] With a dialog open (e.g. "Log activity"), Mod+N / Alt+Left do nothing. With a text field focused, a non-"typing" shortcut (Alt+Left, Mod+N) does nothing.
- [ ] Hold Shift (or macOS Option) with a letter shortcut, e.g. switch keyboard layout to one where the key prints a different character → shortcut still follows the physical key.
- [ ] Press and release Alt alone, then F10 → nothing happens (no menu mode; next keypress isn't swallowed).

**Not automated:** real page-level handlers, layout-independent keys on a real keyboard, Alt/F10.

### T-KEY-2: Tab shortcuts on Applications and Resumes

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** KEY-1, KEY-2, KEY-6, KEY-8
**Setup:** 4+ application tabs across two panes; same on Resumes with documents.

- [ ] Mod+W closes the focused tab (also while typing in it).
- [ ] Ctrl+PageDown / Ctrl+PageUp → next/previous tab across groups and panes, wrapping; focus moves into the tab's pane.
- [ ] Alt+1..9 → that tab in the focused group; Alt+0 → last (macOS Ctrl+1..9 / Ctrl+0). Mod+1..3 → focus pane 1–3.
- [ ] Hold Ctrl, press Tab repeatedly → walks the group's tabs in most-recent order; release → walk ends on that tab. Ctrl+Shift+Tab → least recent first.
- [ ] During a held walk, close a tab with the mouse → the walk never stops on it. Click another tab while held, press Tab again → walk restarts from the focused group's order. Alt+Tab away mid-walk → walk ends.
- [ ] Settings shortcuts → tab shortcuts listed under "Tabs (applications and resumes)". Try mapping "Close tab" to Mod+N → refused/warned since Applications uses it.

### T-KEY-3: Reserved keys: dev tools and the editors' Tab switch

**Manual:** [ ] · **Automated UI:** Partial — ShortcutSettings.test.ts
**Covers:** KEY-7, KEY-9
**Setup:** Dev build, then a packaged build.

- [ ] Dev build: Ctrl+D (macOS Cmd+D) → "Dev tools" panel toggles.
- [ ] Settings shortcuts "Everywhere" → "Dev tools" row with its key and "Reserved in dev builds", no Map or Reset.
- [ ] Map any action to Ctrl+D → "Reserved for dev tools in dev builds.".
- [ ] (packaged) An action mapped to Ctrl+D in packaged keeps it; the same profile in dev shows it "Unassigned". Packaged has no "Dev tools" row and allows Ctrl+D.
- [ ] Settings shortcuts "Resumes" → "Toggle Tab moving focus out of the editor" with Ctrl+M (macOS "⌃⇧M") and "Fixed", no Map or Reset. Map any action to Ctrl+M → "Reserved for switching Tab between indenting and moving focus in the editors."
- [ ] Ctrl+M in a resume editor switches Tab (T-RES-10), and no mapped action runs.

**Not automated:** the dev tools row and reservation, the Ctrl+M mapping refusal, Ctrl+M in the editor.

## Accessibility

### T-A11Y-1: Keyboard-only pass over every page

**Manual:** [ ] · **Automated UI:** Partial — SegmentedControl.test.ts, TemplatePicker.test.ts, TabStrip.test.ts, ApplicationSummaryCard.test.ts, CompaniesPage.test.ts, IconPicker.test.ts, ConfirmButton.test.ts
**Covers:** A11Y-3–16, A11Y-33, TL-53, A11Y-34
**Setup:** Demo profile. Mouse put away; walk Home, Applications, Companies, a company, Journal, Resumes, Settings.

- [ ] Tab through each page → every focusable control shows a visible focus ring.
- [ ] Delete something from the keyboard (an application tab's close, a pro/con) and change route with a shortcut, then press Tab → focus continues inside the page, not at the sidebar.
- [ ] Segmented controls (e.g. Settings "Theme"), ColorSwatches, Resumes TemplatePicker, onboarding provider cards → one Tab stop each; arrows, Home, End check the adjacent/first/last option.
- [ ] ColorSwatches (status option edit) → hover titles "Teal", "Blue", "Violet", "Pink", "Amber", "Green", "Red", "Slate", "No color".
- [ ] IconPicker grid → only the chosen icon (or "No icon") is a Tab stop; Left/Right one cell, Up/Down a row of six, Home/End first/last.
- [ ] PageTabs (a company page's tabs, the Companies page tabs, the Resumes navigator tabs) → Left/Right wrap, Home/End; only the selected tab is tabbable. The bar slides to the picked tab, also when switching back mid-slide; with the system's reduced motion on it jumps.
- [ ] Application and document tab strips → one Tab stop; Left/Right move focus without opening; Enter/Space opens. Close a tab with its close button → focus on the shown tab.
- [ ] Shift+F10 or the Menu key on a navigator row or tab → its context menu under it; Up/Down wrap, Home/End, Tab closes, Escape returns focus.
- [ ] "Add to calendar" chevron and Documents "Add" menu → first item focused; Up/Down; Escape back to the button.
- [ ] Open a ConfirmButton (any trash) → focus lands on its cancel button.
- [ ] Companies grid and In play cards, company rows → Tab reaches each, Enter opens the company; Ctrl+Enter opens its website.
- [ ] Applications card → one button plus a separate favorite Tab stop; Enter/Space opens a preview tab; Ctrl+Enter opens it pinned.
- [ ] Tag input (listing skills) → remove a chip with the keyboard → focus stays in its text box.
- [ ] Resumes navigator → focus a row → its hover actions appear.

**Not automated:** focus rings, focus rescue in the real layout, ColorSwatches/PageTabs/ContextMenu/popover menus focus, IconPicker scrolling a cell into view, tag input focus, navigator row actions.

### T-A11Y-2: Screen reader pass

**Manual:** [ ] · **Automated UI:** Partial — ChatMessages.test.ts, ApplicationSummaryCard.test.ts, CompanyDetailsPage.test.ts, CompaniesPage.test.ts, TextField.test.ts, ToggleSwitch.test.ts
**Covers:** A11Y-1, A11Y-2, A11Y-17–24, A11Y-27, A11Y-28
**Setup:** NVDA or Narrator (Ctrl+Win+Enter). For names/roles, Accessibility Insights for Windows, or the renderer-web config in a browser's accessibility pane. An AI provider for the chat steps.

- [ ] Landmarks list → one main per page; sidebar outside it. Document language is English.
- [ ] Click through the sidebar → hears "Home page", "Applications page", ... "Dev page"; go from one company page to another → "Company page" again.
- [ ] Mod+Z / Mod+Shift+Z → hears "Undo"/"Redo", or "Undo not possible"/"Redo not possible", on every press.
- [ ] Companies search → "N companies found"/"1 company found"; no match → "No companies match "<query>"."; narrow Applications → "N of M applications shown".
- [ ] AI interview and resume chat → messages region named "Conversation"; a reply is read once when finished; a reply failing partway isn't read.
- [ ] Provoke a save error (held db lock) → announced; a field validation message (e.g. "Give it a name.") isn't, but the field is invalid and described by it.
- [ ] Open any dialog → named by its heading, described by its message.
- [ ] A button spinner is silent; the import modal's bars read "Rewriting rows" and "Reading listings".
- [ ] Field names: application details "Job title"; pro/con "Title" and "Notes"; rule form "Yearly amount", "Days a week onsite", "Rating", "Location contains", "Title"; status options "Status"; goal "Goal period".
- [ ] Headings list on Applications and Resumes → hidden h1 "Applications"/"Resumes".
- [ ] Start company research, move focus elsewhere → finishing is announced.
- [ ] Company with applications in 2+ searches → search names are h3, card titles h4; one search, and Applications page, card titles h3.

**Not automated:** route announcements, undo announcements, list counts, alert/aria-invalid sweep, dialog naming sweep, field names, research announcement.

### T-A11Y-3: Contrast and reduced motion

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** A11Y-25, A11Y-26
**Setup:** A contrast checker (e.g. Colour Contrast Analyser). Windows "Animation effects" off for reduced motion.

- [ ] In light then dark theme, spot-check text, field edges, segmented control edges and the toggle track → AA contrast. Filled primary buttons and the on toggle are the same teal in both, white text.
- [ ] AI interview draft → an entry marked for removal isn't dimmed; red "Remove" badge marks it.
- [ ] Reduced motion on → nothing slides/scales/rotates (onboarding steps, sidebar collapse chevron, popovers); "Scroll to top" jumps; split-pane drop target fades; spinners turn slower (3 s a turn); indeterminate bar pulses.

## Undo and redo

### T-UNDO-1: Undo and redo across pages

**Manual:** [ ] · **Automated UI:** Partial — deleteUndo.spec.ts
**Covers:** UNDO-1–7, UNDO-10, CO-44, CO-47
**Setup:** Demo profile.

- [ ] Applications: create an application with a new company in Add → Mod+Z removes both in one press; Mod+Shift+Z brings both back. Icon toast shows under a second (mirrored for redo).
- [ ] Add an application, type in its description, click the timeline, Mod+Z → grey shaking toast, application and text stay. Same in the board's modal.
- [ ] Delete an application with tabs open → Mod+Z brings it back with its steps and the tab in its old place.
- [ ] Add/delete a timeline step and a pro/con → each undoes. Close several tabs at once → one undo reopens all. Pin/unpin a tab → undoes.
- [ ] Switch job search → Mod+Z doesn't undo the other search's changes; switch back → it does.
- [ ] Companies: delete a company (CO-25) with a contact and a work experience → undo brings it back, and both show it again. Delete a location an application is at, add a step to the application, undo → its Office shows the location again. Journal: create/delete a work experience, entry, contact, reference → each undoes. A new job with interview entries → one undo.
- [ ] Resumes: create, move, delete a navigator folder and drag a document into one → each undoes.
- [ ] Settings: delete a job search → undo brings it back.
- [ ] Not undoable: edit and Save an application's details, then Mod+Z → no change; change a Settings switch → no change; the automatic pin on edit isn't undone.
- [ ] Inside a text field, Mod+Z → the field's own undo, no toast.
- [ ] Delete a step, delete its application via CLI, back in the app Mod+Z on the step → grey shaking toast; press again → the next entry below runs.
- [ ] Restart → history is empty (Mod+Z shows the grey toast).

**Not automated:** every step but undo and redo of a deleted application and undo of a deleted company.

### T-UNDO-2: Pay and Settings undo

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** UNDO-8, UNDO-9
**Setup:** An application whose listing has pay and a step with pay marked as the user's counter.

- [ ] Clear the listing's pay and Save with another field changed → Mod+Z brings the pay package back on the listing; the other field change stays.
- [ ] On a step, "Remove pay" → Mod+Z restores it, still marked as the counter; with the tracker closed, undo opens it first.
- [ ] Remove pay, then add different pay to it, Mod+Z → grey shaking toast (fails).
- [ ] Settings: delete a status option and an "Auto pros and cons" rule → Mod+Z returns each in its old place.
- [ ] "Reset to defaults" → Mod+Z brings old statuses back and removes defaults; Mod+Shift+Z resets again.

## Background behavior

### T-BG-1: Ghosting

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** BG-1–3
**Setup:** An open search with an application whose latest happened step (Applied) is 2+ days old, nothing today or later, current status not offer/accepted/rejected/withdrawn/ghosted.

- [ ] Settings ghost days to 1, relaunch → the application gets a "Ghosted" step dated its ghost day; open details and cards show it.
- [ ] An application with a future step, or in a finished search, or never sent (only Saved) → no Ghosted step.
- [ ] Delete the Ghosted step, relaunch → not written again. Add a new happened step dated 3 days ago, relaunch → ghosted again from the new date.
- [ ] Turn ghosting off, relaunch → no new Ghosted steps.
- [ ] (optional) Leave the app running an hour after making an application eligible → ghosted without a restart.

### T-BG-2: Time ticking and focus

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** BG-5
**Setup:** Auto-complete (SET-4) on; a step today timed 2 minutes ahead.

- [ ] Stay on Applications with the details open → within a minute after the time passes the step reads happened, without leaving the page. Same on Home and the company page.
- [ ] Minimize the window past the time, restore → updates at once on focus.
- [ ] (optional) Set the clock to 23:59 → after midnight "today" in the Upcoming sort and dates roll over.

### T-BG-3: Logo lookup at launch

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** BG-4

- [ ] Add a company with a real website and no logo, relaunch → a logo appears.
- [ ] Choose a custom logo on one company and remove the logo on another, relaunch → neither is replaced.
- [ ] A company with an unreachable site → monogram stays on every launch (no retry).

### T-BG-4: Resume version history

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** BG-6
**Setup:** A resume folder with a few markdown files; Resumes row menu "Version history" (RES-106).

- [ ] Edit `jobs/acme.md` and save, wait ~2 min → history shows "Edited jobs/acme.md".
- [ ] Rename a.md to b.md, move jobs/a.md to the root, create from master.md, delete a file, closing each document's tabs → "Renamed a.md to b.md", "Moved jobs/a.md to a.md", "Created jobs/x.md from master.md", "Deleted a.md" right away on tab close.
- [ ] Edit a.md in Notepad while the app runs → within 5 min "Edited a.md (outside edit)". Edit one while the app is closed → recorded at next launch.
- [ ] Render a PDF → no entry for it. The folder has no new hidden files.
- [ ] Add a second resume folder (SET-54) → its own history with paths inside it; switch back → old history still there.

### T-BG-5: Purging old deletes

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** BG-7, BG-8
**Setup:** A spare named profile. A company with a logo, a contact with a photo, a work experience with an interview transcript.

- [ ] Delete an application, relaunch → `two-weeks restore` still lists/restores it.
- [ ] Delete the company, contact and work experience; note the db file size. Set the clock 31 days ahead (or move the rows' deleted dates back with a SQLite tool), relaunch → restore can't bring them back; their logo/photo files are gone from the image folder and transcripts gone; db file shrank.
- [ ] A listing that pointed at the purged company shows no company; an application in a purged folder shows at the top level.

## Developer features

### T-DEV-1: Dev page

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** DEV-1–6, DEV-21, DEV-23–28
**Setup:** Dev build with developer features on; a packaged build for the gallery check.

- [ ] Dev page → "Onboarding", "Animation tester", "Open log window", "Pretend no AI tools are installed", "Show full AI messages", "Slow machine", "Page load timings", and (dev only) "Icons".
- [ ] "Icons" → each icon file and each size inside `icon.ico`, `icon.icns`, `favicon.ico` with path, pixel size, purpose, byte size. "Checker"/"Light"/"Dark" switch the backdrop. Rename one generated icon temporarily → its card reads "Couldn't load", others show. Packaged → no "Icons".
- [ ] "Animation tester" → splash box right of its controls; "Loop" on → it replays after each play; drag a slider → its value box follows, release → splash replays; type a value + Enter → applies; moved slider shows a reset; "Replay" and Space replay; "Show loader" → progress bar under the logo, the "Loader" sliders and "Easing" change it without a replay; ring panel stand-ins ring with the ring sliders; "Back" → Dev page.
- [ ] "Pretend no AI tools are installed" on → Settings AI group and onboarding show every provider missing, even after "Check again". Turn developer features off → no effect. Restart → switch is off.
- [ ] "Open log window" → "two weeks Logs" window with this run's lines (time, level, "[main]"/"[renderer]"), new ones appended; click again → same window focused.
- [ ] "Filter" narrows case-insensitively; level menu ("All levels", "Info and up", "Warnings and errors", "Errors only") and source menu ("Main and renderer", "Main", "Renderer") narrow further; "Clear" empties only the window; scrolled up it stays put on new lines; footer "Also written to <path>" (or "Not written to a file" with no log file).
- [ ] Open `logs/main.log` (repo, dev) → same lines; restart → last run's moved to `main.previous.log`.
- [ ] Settings > Data > "App log" > "Open log folder" → the folder opens in Explorer/Finder; `main.log` starts with the version, "database opened", "services ready" and "ready", and names no company, path or email.
- [ ] With the app running from `npm start`, add a blank line to a file under `src/main/` and save → a red warning icon shows in the title strip, hover "Main process code changed. Restart the app to apply it."; undo the edit and save → it goes away. Edit a renderer file → no icon.
- [ ] Visit Applications, then Dev page > "Reset timings" → button reads "Timings reset", disabled; Chromium DevTools > Application > Local Storage shows `pageRenderTimes` as `{}`. Reload the window and visit Applications → `pageRenderTimes` has an `applications` time again.
- [ ] Turn developer features off → Dev item gone and Dev, Onboarding and Animation tester pages don't open.

### T-DEV-2: Dev tools panel

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** DEV-7–11
**Setup:** Dev build.

- [ ] Ctrl+D → "Dev tools" panel at bottom left with the route, page options and an "App" section. Ctrl+D again → closes. Sidebar "Dev tools" button (above Settings) does the same.
- [ ] On Home → "No dev options on this page.". On onboarding → panel still opens.
- [ ] Typing in a text field or the markdown editor, Ctrl+D → toggles. With a modal open → doesn't open.
- [ ] Escape inside the panel, or its close button → closes.
- [ ] Companies → "Show the empty list" shows "No companies yet." with companies saved; "Open "Add company"" opens the add dialog. Leave Companies and return → options back to defaults.
- [ ] Click a switch's label → it flips.
- [ ] "Dark theme" → whole app switches at once; restart → choice kept.
- [ ] Packaged build → no panel, no button, Ctrl+D does nothing.

### T-DEV-3: Slow machine

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** DEV-12–15

- [ ] Dev page "Slow machine" and the panel's "Slow machine" → "Slow data", "Slow network", "Slow CPU", each a switch with an amount menu below, all off. Flip one in the panel → same on the page.
- [ ] Change an amount while off, then turn on → that amount is used.
- [ ] "Slow data" "1 s" → list loads and saves show loading states; several quick saves still apply in order.
- [ ] "Slow network" "2 s"/"8 s" → reading a listing url or a company logo is delayed; "Flaky" → some fail; "Offline" → all fail; cancel a read → stops at once.
- [ ] "Slow CPU" "6×" → UI visibly sluggish; reload the window → still on. If it can't start → switch goes off with "Couldn't throttle the CPU: <reason>".
- [ ] Reload the window → all stay; restart the app → all off.

### T-DEV-4: Full AI messages

**Manual:** [ ] · **Automated UI:** Partial — AiTraceView.test.ts, InterviewDialog.test.ts, ResumeChatPanel.test.ts
**Covers:** DEV-16–20
**Setup:** AI provider set up; developer features on.

- [ ] Dev page "Show full AI messages" off; turn on, restart → still on.
- [ ] AI interview header, document chat header and application question chat header → bug button "Full AI messages", pressed while on; clicking flips the same switch.
- [ ] With it on, send a message → full exchange replaces bubbles: "Session started · <model>", "System prompt", "To the model" per turn, "From the model" per reply; box, Send, Stop, "Thinking…" and errors stay. Reply updates as it streams.
- [ ] Key above: "System", "Hidden model output", "Shown in the chat"; hover a part → names its kind.
- [ ] A "System" part over 800 characters starts folded as "<n> characters from the app"; click → shown.
- [ ] Continue a chat in a new session → each session in turn. "New chat" → cleared.
- [ ] A chat started with developer features off → nothing; a chat with none recorded → "No full messages for this chat yet. They are kept for sessions that start while developer features are on.". Developer features off → button gone, chats normal.

**Not automated:** restart persistence, the question chat header, live streaming updates.

## Known gaps

### T-GAP-1: Confirm known gaps are still open

**Manual:** [ ] · **Automated UI:** None — none
**Covers:** GAP-3, GAP-5, GAP-9, GAP-11

- [ ] Sidebar and Settings → there is no contacts page; contacts only via Journal references, application People and company pages (GAP-3).
- [ ] Resumes → no "Tailor with AI", ATS score or job scraper (GAP-5).
- [ ] Journal > import from resume → the import's AI tools have no model picker of their own; they use the interview's saved model or the provider default (GAP-9).
- [ ] Work search report (T-HOME-6) → one job search per report (GAP-11).
- [ ] If any of these now exist, move them out of "Known gaps" in features.md.

## CLI and headless

Setup for every CLI flow: Git Bash (or any POSIX shell) at the repo root, then define

```
two-weeks() { npx tsx src/cli/index.ts "$@"; }
```

(the same as `npm run cli -- <command>`, but without npm's banner, so `--json` output stays clean and printed
"Undo with: two-weeks restore …" lines paste as-is). The CLI reaches the demo profile (`npm start`) and starts it
headless if it isn't running. Ids: copy the 8-character id from a list into a shell variable, e.g. `A=1a2b3c4d`.
After each command, `echo $?` checks the exit code where a step names one (1 failed, 2 bad usage, 3 unreachable).
Keep the window open beside the shell where a step says "window".

### T-CLI-1: Help, usage errors and JSON output (no app needed)

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: run.test.ts
**Covers:** CLI-12, CLI-16, CLI-17
**Setup:** quit the app (`two-weeks quit`), so you can see nothing below starts it.

- [ ] `two-weeks` → "Usage: two-weeks <command> [--json] [--ui]" and every command; `two-weeks --help`, `two-weeks -h` → same.
- [ ] `two-weeks searches --help` → only the searches commands; `two-weeks apps edit --help` → only apps edit.
- [ ] `two-weeks frobnicate` → "Unknown command: frobnicate" then "Run `two-weeks --help` for every command."; exit 2. `two-weeks apps frobnicate` → points to `two-weeks apps --help`.
- [ ] `two-weeks --version` → "two-weeks <version>".
- [ ] `two-weeks apps show` → "Missing id"; `two-weeks searches use` → "Missing name|id"; exit 2.
- [ ] `two-weeks apps show abcd extra` → "Unexpected argument: extra"; `two-weeks apps list --bogus` → refused with apps list's usage; exit 2.
- [ ] `two-weeks apps list --bogus --json` → on stdout `{ "ok": false, "error": { "kind": "usage", … }, "appStarted": null }`.
- [ ] `two-weeks call` → missing channel; `two-weeks call jobSearch:getAll '{}'` → "Arguments must be a JSON array"; exit 2.
- [ ] `two-weeks status` → "Not running." — none of the above started the app.

### T-CLI-2: Headless mode: status, open, quit, idle quit, concurrent start

**Manual:** [ ] · **Automated UI:** Partial (CLI) — headless.spec.ts; CLI tests: run.test.ts, connection.test.ts
**Covers:** CLI-1–5, CLI-12, CLI-16, CLI-17, CLI-169
**Setup:** demo profile, app not running.

- [ ] `two-weeks status` → "Not running." then "Last closed at <time>." (if the app was quit before).
- [ ] `two-weeks searches list` → stderr "two weeks was closed at <time>; started it headless." (first run ever: "two weeks was not running; started it headless."), then the list; no window. `two-weeks searches list 2>/dev/null` → only the table. (First start can take up to 90 s; log in `logs/dev-headless.log`.)
- [ ] `two-weeks status` → "Running headless (pid N), started by the CLI, quits after 15 idle minutes without a window.", "Version: <version>" and "Database: <path>".
- [ ] `two-weeks open` → window appears, "Opened."; `status` → "Running with a window (pid N), …".
- [ ] Close the window → app keeps running headless (`status`). (macOS dev: the dock still shows it.)
- [ ] `npm start` in another terminal while headless → the running app opens its window; no second instance.
- [ ] Close the window; `two-weeks apps list --ui` → prints the list, then the window opens.
- [ ] `two-weeks searches list --json` → `{ "ok": true, "data": [...], "appStarted": null }`.
- [ ] `two-weeks call jobSearch:getAll` → the searches as JSON. `two-weeks call window:isFullScreen` → "unknown method window:isFullScreen"; exit 1.
- [ ] `two-weeks quit` → "Quit."; again → "Not running."; `status` → "Last closed at <time>.".
- [ ] `TWOWEEKS_IDLE_MINUTES=1 two-weeks open`, close the window, make no CLI calls for ~2 min → `two-weeks status` → "Not running." and "Last quit idle at <time>."; `two-weeks searches list` → "two weeks had quit after 1 idle minutes (at <time>); started it again headless.".
- [ ] `two-weeks quit`; then `two-weeks apps list & two-weeks searches list & wait` → both print; only one says it started the app; `two-weeks status` → one pid (Task Manager: one app).
- [ ] `TWOWEEKS_USER_DATA=/tmp/tw-empty two-weeks searches list` with nothing using that folder → "Nothing is serving <pipe>"; `echo $?` → 3; no app starts.
- [ ] `two-weeks quit`, then start the app with `npm start` (normal launch) → `two-weeks status` → "Running with a window (pid N), started normally.".

### T-CLI-3: Job searches

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: settings.test.ts
**Covers:** CLI-11, CLI-13, CLI-14, CLI-15, CLI-76–80
**Setup:** window open on Settings > Job searches.

- [ ] `two-weeks searches list` → ID, `*`, NAME, START, END, APPS, in the sidebar switcher's order; `*` on the current one.
- [ ] `two-weeks searches add "CLI test"` → "Added <id>  CLI test, now the current search"; window shows it "Current" without a reload.
- [ ] `two-weeks searches add Bad --start 2026-05-01 --end 2026-04-01` → "The end date is before the start date"; not added.
- [ ] `two-weeks searches add Old --start 2025-01-01 --end 2025-03-01 --icon rocket` → added, rocket icon in Settings, reads finished.
- [ ] `two-weeks searches add "$(printf 'x%.0s' {1..61})"` → "Keep the name to 60 characters" (the app's error).
- [ ] `two-weeks searches edit "cli test" --name "CLI renamed"` → "Updated <id>  CLI renamed (from <start>)"; `--finish` → "(<start> to <today>)".
- [ ] `two-weeks searches edit "CLI renamed" --finish --end 2026-12-01` → "Give --end or --finish, not both"; no flags → "Nothing to change. Give --name, --icon, --start, --end or --finish.".
- [ ] `two-weeks searches use nurse` → "Now using <id>  Nurse"; window switches; `searches list` marks Nurse `*`. `searches use <first 4 chars of an id>` works; 3 chars → "Give at least 4 characters of the job search id"; `searches use zzzz` → no match message.
- [ ] `two-weeks searches delete Old` (no applications) → 'Deleted "Old"' without `--yes`.
- [ ] `two-weeks searches delete Accountant` → "This also deletes its N applications. Run again with --yes to delete."; exit 2. `--yes` → 'Deleted "Accountant" and its N applications' and "Undo with: two-weeks restore search <id>"; paste it → "Restored search <id>"; `searches list` shows the same APPS count.

### T-CLI-4: Applications: list, add, show, star

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: commands.test.ts
**Covers:** CLI-6–8, CLI-10, CLI-13, CLI-15, CLI-19, CLI-165, CLI-170, CLI-171
**Setup:** window open on the Applications page.

- [ ] `two-weeks apps list` → the window's current search, most recently updated first, under ID, star column, TITLE, COMPANY, STATUS, PAY, UPDATED.
- [ ] `--search nurse`, `--search <id prefix>`, `--all`, `--status applied --status INTERVIEW`, `--favorites` each filter; `--status nosuch` → "No applications.".
- [ ] `two-weeks apps add` → "Give --url or --title"; `two-weeks apps add --url notaurl` → "That is not a web address", exit 2.
- [ ] `two-weeks apps add --title "CLI Engineer" --company "stripe"` → "Added <id>  CLI Engineer — Stripe  to <search>" (existing Stripe reused); card appears in the window without reload. `A=<id>`.
- [ ] `two-weeks apps add --title "Widget Maker" --company "Zyxw Corp" --location "Denver, CO"` → Zyxw Corp created (Companies page). `B=<id>`.
- [ ] `two-weeks apps add --url <a real listing url>` → title/company read as the Add modal does; with `--title X --company Y` those win.
- [ ] `two-weeks apps add --url https://example.com/missing-page` → the read error, nothing added; with `--title "Fallback"` → added, then "The page wasn't read: <reason>". A readable page with no job title, no `--title` → "No job title found on the page. Give one with --title.".
- [ ] Five `two-weeks apps add --url <a real listing with JSON-LD, on one site> --json &` at once → all add; the reads arrive about 2 seconds apart (slower to finish, no 429).
- [ ] Hard to set up (a server that returns 429): `two-weeks apps add --url <it> --title X --json` → `error.kind` "rateLimited" with `host` and `retryAfterMs`, nothing added; plain output "<host> is limiting requests. Try again in <n> seconds.". A second add to the same host within the wait fails the same way without the server seeing a request.
- [ ] `two-weeks apps add --title "Other Search Job" --search <another search's name>` → "… to <that search>"; it lists under that search in the window, not the current one.
- [ ] `two-weeks apps add --title "Back-dated" --date 2026-11-01 --applied` → output ends ", applied <date>"; timeline: Saved and a happened Applied on that date.
- [ ] `two-weeks apps add --title X --company "Never Made Co" --date 2099-01-01` → "That date hasn't happened yet", exit 2; Companies has no "Never Made Co".
- [ ] `two-weeks apps show $A` → "CLI Engineer — Stripe", set fields one per line padded to 11 characters, "Timeline" lines "<id> ✓|· <date|undated> <status> — <title>" in stored order, "Description" last. An application without company reads "no company".
- [ ] `two-weeks apps favorite $A` → "Starred <id>  CLI Engineer — Stripe"; star in the window; `apps show` header starts "★ ". `--off` → "Unstarred …".
- [ ] `two-weeks apps show abc` → "Give at least 4 characters of the application id"; `apps show zzzz` → "No application with id zzzz".

### T-CLI-5: Applications: edit the listing and notes

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: apps.test.ts
**Covers:** CLI-14, CLI-15, CLI-20–29
**Setup:** `$A`, `$B` from T-CLI-4; `two-weeks companies locations add Datadog --address "620 8th Ave, New York, NY" --name "NYC HQ"`. Window showing `$A`'s details.

- [ ] `two-weeks apps edit $A` → "Nothing to change. Give --title, --company, …, --notes"; exit 2. `--title ""` → "job title is required"; nothing saved.
- [ ] `--title "Senior CLI Engineer" --location "Remote, US" --url https://example.com/job --date-posted 2026-11-20` → "Updated <id>  Senior CLI Engineer — Stripe"; window shows it without reload.
- [ ] `--employment "Part-time" --seniority SENIOR --engagement contract --contract-months 6` → saved as values (`apps show`: contract "6 months"); `--employment "Gig work"` → saved as typed.
- [ ] `--workplace hybrid --onsite-days 3` → onsite "3 days a week"; `--workplace remote` → onsite days cleared; `--workplace remote --onsite-days 2` → "Not saved: Onsite days apply only to hybrid jobs.".
- [ ] `--engagement permanent --contract-months 4` → "Not saved: Contract length applies only to an engagement other than permanent."; contract cleared.
- [ ] `--workplace hybrid --onsite-days 9` → "onsite days 9 is out of range"; nothing saved.
- [ ] `--company datadog --workplace onsite --office "nyc hq"` → office set. `--workplace remote --office "NYC HQ"` → "Not saved: An office applies only to onsite and hybrid jobs.". `--company Stripe` → office back to none.
- [ ] `--company ""` → no company; then `--office x` → "The listing has no company, so it has no offices."; on `$B` (Zyxw Corp, no locations) `--office x` → "Zyxw Corp has no offices.".
- [ ] `--listed-by "Robert Half"` → agency created; "Listed by" shows in the window. `--company "Ghost Co Q" --title ""` → "job title is required"; Companies has no "Ghost Co Q".
- [ ] `--skills "TypeScript:3, Go, ISO 27001:2022 cert"` → three skills, the last one name; `--skills "Go:999"` → "skills must be a list of names with valid years"; `--skills ""` clears.
- [ ] `printf '# Role\n\nBuild things.' > /tmp/desc.md; two-weeks apps edit $A --description /tmp/desc.md` → description set; `echo "From stdin" | two-weeks apps edit $A --description -` → replaced; `--description ""` clears.
- [ ] `two-weeks apps edit $A --origin "cold email you sent"` → "Origin Cold email you sent" in the window, `coldEmailSent` in `apps show`; `--origin ""` → none.
- [ ] `--notes "Call back Friday"` → notes in the window; `--notes "   "` → none; `echo hi | two-weeks apps edit $A --notes-file -` → "hi"; `--notes a --notes-file b` → "Give --notes or --notes-file, not both", exit 2.
- [ ] With an unsaved draft edit open in the window, run an edit → behaves as APPS-DET-7.

### T-CLI-6: Applications: move, delete and people

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: apps.test.ts
**Covers:** CLI-30–34, CLI-47, CLI-48
**Setup:** `$A`; a contact id `C=<id>` from `two-weeks contacts list`.

- [ ] `two-weeks apps move $A` → "Give --search <name|id>"; `--search nurse` → "Moved <id>  … — …  to Nurse"; in the window it's at the top of Nurse's resume navigator. Again → "<id>  … — … is already in Nurse".
- [ ] `two-weeks apps contacts add $A $C --role recruiter` → "Added <name> (recruiter) to <id>  …"; again → "That person is already on this application".
- [ ] `two-weeks apps show $A` → "People" with "  <contactId>  <name>  (recruiter)". `P=<that contactId>`.
- [ ] `two-weeks apps contacts edit $A $P` → "Nothing to change. Give --role"; `--role "hiring manager"` → "Updated <name> (hiring manager) on …"; `--role ""` → "Updated <name> on …".
- [ ] `two-weeks apps contacts remove $A $P` → "Removed <name> from …" and "Undo with: two-weeks restore app-contact <link id>"; paste → person back (window People).
- [ ] `two-weeks apps delete $A` → "This also deletes its job listing and its timeline (N steps). Run again with --yes to delete.", exit 2. `--yes` → "Deleted <id>  … — …. Linked files stay where they are." and "Undo with: two-weeks restore application <full id>"; card gone in the window; paste → back with its timeline.

### T-CLI-7: Applications: pros, cons and questions

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: apps.test.ts
**Covers:** CLI-35–42, CLI-47, CLI-48
**Setup:** `$A`; a rule that matches it (e.g. `two-weeks rules add --no-benefits` on an application with no benefits).

- [ ] `two-weeks apps pros add $A pro "Great team"` → 'Added <proId>  pro "Great team" (3) to …'; `apps pros add $A con "Long commute" --weight 5 --notes "90 min"`; `apps pros add $A meh x` → "The side must be one of: pro, con", exit 2.
- [ ] `two-weeks apps pros edit $A $PRO` → "Nothing to change. Give --title, --notes, --weight"; `--weight 7` → "weight 7 is not 1 to 5"; `--weight ""` → "--weight takes a number from 1 to 5", exit 2; `--title "Great team!" --weight 4` → 'Updated <proId>  pro "Great team!" (4)'.
- [ ] `two-weeks apps show $A` → "Pros and cons", heaviest first, the rule match with the rule's id and "  (auto, from a rule)".
- [ ] `apps pros edit $A <rule id>` and `apps pros delete $A <rule id>` → '"<title>" comes from a pro/con rule in Settings, so it can't be changed here. Change the rule instead.'
- [ ] `apps pros delete $A $PRO` → 'Deleted <proId>  pro "Great team!" (4)' and "Undo with: two-weeks restore procon <full id>"; paste → back.
- [ ] `two-weeks apps questions add $A "Why us?" --answer "Because." --limit 200 --block` → 'Added <qid>  "Why us?" (8 / 200) to …'.
- [ ] `printf 'Line one\n  line two\n' > /tmp/ans.txt; two-weeks apps questions add $A "More" --answer-file /tmp/ans.txt` → count without the final line break; window keeps the indent and line break.
- [ ] `--answer a --answer-file /tmp/ans.txt` → "Give --answer or --answer-file, not both"; `--block --no-block` → "Give --block or --no-block, not both"; exit 2.
- [ ] `apps questions edit $A $Q` → "Nothing to change. Give --question, --answer, --answer-file, --limit, --block"; `--question "Why us, really?" --limit ""` → 'Updated <qid>  "Why us, really?" (8)'.
- [ ] `apps show $A` → "Questions" line "  <qid>  <question>  (<count>[ / <limit>])" with the answer indented below.
- [ ] `apps questions delete $A $Q` → 'Deleted <qid>  "Why us, really?" (8)' and "Undo with: two-weeks restore question <full id>"; paste → back.

### T-CLI-8: Applications: documents

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: apps.test.ts
**Covers:** CLI-18, CLI-43–48
**Setup:** two applications `$A`, `$B`; window on the Documents page.

- [ ] `two-weeks apps docs new $A "CLI Resume"` → "Created resume <path> for <id>  …"; the Resumes navigator shows it in the application's folder without reload; the application's Documents section lists it.
- [ ] `two-weeks apps docs new $A "CLI Letter" --kind cover-letter` → a cover letter; `--from <path of an existing doc>` → a copy of that doc.
- [ ] `two-weeks apps docs link $B "<path printed above>"` → "Linked <docId>  resume <path> to …"; the same with `\` separators also works; `--kind cover-letter` overrides the kind.
- [ ] `two-weeks apps show $B` → "Documents" line "  <docId>  <kind>  <name>  <path>". `D=<docId>`.
- [ ] `two-weeks apps docs sent $B $D` → "Sent <Mon d, yyyy>: <docId>  <name>"; window shows it sent; `apps show` adds "Sent <date>". `--off` → "Not sent: <docId>  <name>".
- [ ] Attach two different files with the same name to `$B` → `apps show $B` adds "Attached <date>" to both, with the time when they are from the same day.
- [ ] `two-weeks apps docs unlink $B $D` → "Unlinked <docId>  <name> from …. The file stays where it is." and "Undo with: two-weeks restore document <full id>"; file still on disk; paste → linked again.

### T-CLI-9: Timeline steps

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: steps.test.ts, commands.test.ts
**Covers:** CLI-9, CLI-49–63, CLI-164, CLI-165
**Setup:** `$A`; window showing its timeline. `two-weeks statuses list` for names.

- [ ] `two-weeks apps step $A interview --date 2026-12-10 --time 9:15 --location Zoom --title Panel` → "Interview on 2026-12-10 added to <id>  …"; window: 09:15, 1 hour, Zoom.
- [ ] `apps step $A nope` → 'No status named "nope". The statuses are: …'; `--date 12/10/2026` → "Not a date: 12/10/2026 (use yyyy-mm-dd)"; `--done --not-done` → "Give --done or --not-done, not both"; `--time 25:00` → "--time must be HH:MM, like 14:30" (exit 2); `--duration 30` alone → "A duration needs a time.".
- [ ] `two-weeks steps add $A applied --date 2026-11-01 --done` → same output shape as `apps step`.
- [ ] `apps show $A` → copy step ids `S1` (Interview) and `S2` (Applied).
- [ ] `two-weeks steps edit $S1` → "Nothing to change. Give --status, --title, --date, --time, --duration, --location, --done, --not-done or --auto.", exit 2.
- [ ] `steps edit $S1 --title "" --location ""` → cleared; `--status "recruiter screening"` → kind, icon and color follow (unless you changed the step's icon/color first, TL-10); unknown status → the 'No status named …' line.
- [ ] `steps edit $S1 --date ""` → "Updated <id>  Recruiter Screening, no date — <job title>"; time and duration gone.
- [ ] `steps edit $S1 --done`, `--not-done`, `--auto` → each reflected in the window; `--done --auto` → "Give only one of --done, --not-done or --auto", exit 2.
- [ ] On an Offer step that has pay: `steps edit <id> --status applied` → "Only a step that counts as Offer, Counteroffer or Accepted can carry pay. Remove its pay first.".
- [ ] `two-weeks steps done $S1 $S2` → "Marked 2 steps happened:" with a line each; `steps done $S1 zzzz` → "No step with id zzzz", neither changed; `steps done $S1 --not-done` → "Marked 1 step not happened:".
- [ ] If two step ids share a 4-character prefix (hundreds of demo steps), `steps edit <prefix> --title x` → "<given> matches more than one step:" with "  <full id>  <status> on <date> — <job title>" lines.
- [ ] `two-weeks steps move $S2` and `--before $S1 --last` → "Give --before <stepId> or --last", exit 2. `steps move $S1 --last` → "Moved … to the end".
- [ ] Move a dated step before an earlier-dated one → "<status> is dated <date>. Moving it there puts it out of date order, so its date will be cleared. Run again with --clear-date to move it.", exit 2; with `--clear-date` → moved, line ends ", date cleared".
- [ ] `two-weeks steps delete $S2` → "Deleted <id> <status> on <date> — <job title>" and "Undo with: two-weeks restore step <full id> --after <prev id>" (no `--after` for the first step); paste → back in place. `apps show` lists steps in the same order move/delete use.

### T-CLI-10: Pay on listings and steps

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: pay.test.ts
**Covers:** CLI-64–75
**Setup:** `$A` with no pay; window showing its pay. The default statuses.

- [ ] `two-weeks apps pay $A` → "Nothing to change. Give --base, --bonus, --sign-on, --equity, --period, --currency, --hours, --notes, --yearly, --package or --clear.", exit 2.
- [ ] `apps pay $A --base 120k-150k --bonus 10% --currency USD` → "Pay set on <id>  …: <pay headline>"; window shows it.
- [ ] `--sign-on 20k --equity 50k --hours 40 --notes "plus 401k" --yearly 150k-190k` → those set, base and bonus kept; `--bonus ""` → bonus removed.
- [ ] `--base abc` → "Base pay: 'abc' isn't a number."; `--period hour` alone → "--period is the base pay's; give --base too" (exit 2); `--base 60 --period hour` → hourly.
- [ ] `echo nope | two-weeks apps pay $A --package -` → "--package must be a compensation package as JSON"; `--package - --base 1` → "--package is the whole package; leave out the other pay flags" (exit 2). Save another app's package from `two-weeks apps show $B --json` to `/tmp/pay.json`, `apps pay $A --package /tmp/pay.json` → same pay as `$B`.
- [ ] `apps pay $A --clear --base 1` → "Give --clear alone"; `--clear` → "Removed the pay on …" and "Undo with: two-weeks restore pay <package id> --listing <listing id>"; `--clear` again → "There is no pay to remove on …".
- [ ] Set new pay, then paste the old undo → "That listing has other pay now (<id>). Remove it first to restore this one."; clear, paste again → old pay back.
- [ ] `two-weeks apps step $A "offer received"`, then `steps pay <offer step> --base 160k` → "Pay set on …" and "Started from the listing." (or "Started from “<step>”." when an earlier step has pay).
- [ ] `steps pay <applied step> --base 1` → "Only a step that counts as Offer, Counteroffer or Accepted can carry pay. Remove its pay first."; no package left behind.
- [ ] `steps pay <offer step> --counter` → "Counter set on …" (only the flag changes); `--not-counter` → back.
- [ ] `apps step $A counteroffer`, `steps pay <that step> --base 170k` → "Counter set on …"; with `--not-counter` it isn't a counter.
- [ ] On an application with no pay anywhere: add an Offer step, `steps pay <it> --counter` → "There is no pay to save. Give --base, …" (exit 2).
- [ ] `steps pay <offer step> --clear` → "Removed the pay on <id>  <desc>" and "Undo with: two-weeks restore pay <package id> --step <step id>"; paste → back, still a counter if it was. Clear again, change the step to Applied, paste → fails and the package stays deleted.

### T-CLI-11: Statuses, pro/con rules and settings

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: settings.test.ts
**Covers:** CLI-14, CLI-15, CLI-81–92
**Setup:** window on Settings.

- [ ] `two-weeks statuses list` → ID, NAME, COUNTS AS ("None" for none), ICON, COLOR in picker order.
- [ ] `two-weeks statuses add "Phone screen"` → "Added <id> Phone screen (counts as interview)"; appears last in Settings with the default color, live.
- [ ] `statuses add "Take-home" --counts-as none --icon laptop --color '#ff8800'` → counts as None; `--color red` → the app's error.
- [ ] `statuses edit "phone screen" --name "Offer call"` → kind moves to the new guess (offer); `statuses edit "Offer call" --counts-as applied --name "Screening call"` → kind stays applied. `--icon ""` clears the icon. No flags → "Nothing to change. Give --name, --icon, --color or --counts-as.".
- [ ] `statuses delete "Screening call"` → "Deleted <id>  Screening call" and "Undo with: two-weeks restore status <id>"; paste → back in its place.
- [ ] `statuses reset` → "This replaces all statuses with the defaults. Run again with --yes to reset.", exit 2; `--yes` → "Reset statuses to the defaults: …" listing the defaults; Settings matches.
- [ ] `two-weeks rules add` → "Give a condition, like --pays-at-least 150k"; `--pays-at-least 150k --no-benefits` → "Give one condition, not several"; `--condition notjson` → "--condition must be JSON, like '{"type":"noBenefits"}'"; `--pays-at-least lots` → "--pays-at-least must be a yearly amount, like 150k"; `--rating-at-least 7` → "--rating-at-least must be a rating from 1.0 to 5.0" (all exit 2).
- [ ] `rules add --pays-at-least 150k` → "Added <id>  +3 …"; `rules add --con --weight 2 --rating-below 3.5 --title "Low rating"` → "−2 Low rating"; `rules add --condition '{"type":"noBenefits"}'`. Settings and matching applications show them.
- [ ] `two-weeks rules list` → ID, "+N"/"−N", TITLE, CONDITION. (After the db edit in T-SET-8, the bad row's condition reads "can't be read; edit it".)
- [ ] `rules edit $R` → "Nothing to change. Give --pro, --con, --title, --weight or a condition."; `--title ""` → title falls back to the condition; `--con --workplace remote` → "Updated <id> −3 …".
- [ ] `rules delete $R` → "Deleted <id>  ±N <title>" and "Undo with: two-weeks restore rule <id>"; paste → back.
- [ ] `two-weeks settings show` → SETTING/VALUE: auto-complete, save-without-asking, ai, goal, goal-period, ghosted-after, pay-target, currency, home-address, calendar, calendar-link, check-page-count … check-images-and-tables, page-limit, size-limit-kb.
- [ ] `settings set auto-complete off` → "auto-complete is now off", Settings switch flips live; `settings set auto-complete maybe` → "auto-complete takes on or off".
- [ ] `settings set goal 5`, `goal-period week`, `goal off` (→ off); `ghosted-after 45`, `ghosted-after 999` → the app's range error.
- [ ] `settings set pay-target 150k`; `pay-target lots` → "pay-target must be a yearly amount, like 150k"; `currency eur` → "currency is now EUR"; `home-address ""` → "Cleared home-address".
- [ ] `settings set calendar custom`, `calendar-link 'https://cal.example/?t={title}'`, `check-placeholder-text off`, `page-limit 2`, `size-limit-kb 0` → the app's error; `ai off` → AI group shuts in the window. `settings set nope 1` → 'Unknown setting "nope". Settings: …', exit 2. Restore what you changed.

### T-CLI-12: Companies: list, show, add, edit

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: companies.test.ts
**Covers:** CLI-95–105
**Setup:** window on Companies.

- [ ] `two-weeks companies list` → ID, NAME, WEBSITE, RATING, APPS (as company or agency, any search), by name. `companies list strip` → ranked/filtered as the grid's search; `companies list qqqzz` → 'No companies match "qqqzz".'.
- [ ] `two-weeks companies show "stripe inc"` → finds Stripe; id, website, rating "<n.n> of 5", reviews; "Applications" "<id>  <title>  <status>  (<search>)" newest first; "Contacts"; "Locations" ("None yet." when empty); "Profile"; "Notes".
- [ ] Profile: tagline, summary, facts, "Jobs board  <url>", "Updated <yyyy-mm-dd>" or "Not looked up yet."; a company with no website → "Add a website to look the company up."; one whose website is a LinkedIn page → "That's a page on LinkedIn, not the company's own site.".
- [ ] `two-weeks companies add` → "Give --website or --name"; `--website notaurl` → "That is not a web address" (exit 2), nothing created.
- [ ] `companies add --website https://www.rust-lang.org` → named from the site; "Added <id>  <name>"; logo appears on Companies.
- [ ] `companies add --website https://acme-rockets.com` (unreadable) → "Acme Rockets"; `companies add --website http://127.0.0.1:9` → "No name found for that site. Give one with --name.".
- [ ] `companies add --name stripe` → "Stripe is already in your companies: <id>" (exit 1); `--website https://stripe.com/about` → same; nothing created.
- [ ] `two-weeks companies edit "Zyxw Corp"` → "Nothing to change. Give --name, --website, --phone, --rating, --reviews or --notes." (exit 2); `--name ""` → "name is required".
- [ ] `--rating 3.8` → saved, window shows "Checked" today; `--rating 6`, `abc`, `3.85` → "--rating must be from 1.0 to 5.0" (exit 2); `--rating ""` clears.
- [ ] `--reviews https://glassdoor.com/x`; `echo "# Notes" | two-weeks companies edit "Zyxw Corp" --notes -` → notes shown in the window.
- [ ] `--website https://www.python.org` → "Updated <id>  Zyxw Corp" and "Looked up its logo and profile." (or just "logo"/"profile").

### T-CLI-13: Companies: locations, logo, profile, delete

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: companies.test.ts, restore.test.ts
**Covers:** CLI-106–115
**Setup:** Zyxw Corp with one application (`$B`) and a contact who works there (`two-weeks contacts add --first Zed --company "Zyxw Corp"`).

- [ ] `two-weeks companies locations add "Zyxw Corp"` → "address is required"; `--address "1 Main St, Denver, CO" --name HQ --commute 25 --distance 12` → "Added <id>  HQ  at Zyxw Corp"; `--commute 2.5` → "--commute must be a whole number" (exit 2); an out-of-range commute → the app's error.
- [ ] `companies show "Zyxw Corp"` → Locations "<id>  HQ  1 Main St, …  25 min, 12 mi one way".
- [ ] `companies locations edit "Zyxw Corp" $L` → "Nothing to change. Give --address, --name, --commute or --distance." (exit 2); `--name ""` → only the name cleared; a Datadog location id → "No location with id <given>".
- [ ] `companies locations delete "Zyxw Corp" $L` → "Deleted <id>  1 Main St…" and "Undo with: two-weeks restore location <full id>"; paste → back.
- [ ] `two-weeks companies logo find Stripe` → "<id>  Stripe: Found on <url>" (or another listed outcome); a company without website → "Add a website to look a logo up automatically."; one with an image chosen in the app → "Using an image you chose." (left alone).
- [ ] `companies logo clear Stripe` → "Removed the logo of <id>  Stripe"; Companies shows the monogram and it stays removed until `logo find`.
- [ ] `companies profile refresh Stripe` → "<id>  Stripe" and the profile lines; a company with no website → "Add a website to look the company up".
- [ ] `companies delete "Zyxw Corp"` → "This also deletes Zyxw Corp from 1 application. Run again with --yes to delete." (exit 2).
- [ ] `--yes` → "Deleted <id>  Zyxw Corp", "1 application (1 open) now have no company.", "1 contact worked here and now have no company.", "Undo with: two-weeks restore company <full id> --deletion '<json>'"; window: `$B` has no company. Paste → company, its locations and `$B`'s link back.
- [ ] `companies delete "Zyxw Corp" --move-to Stripe --yes` → "Moved 1 application (1 open) to Stripe." instead of the no-company line; paste the undo → `$B` back at Zyxw Corp.
- [ ] A company with no applications (`companies add --name Temp`, `companies delete Temp`) deletes without `--yes`.

### T-CLI-14: Contacts

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: contacts.test.ts
**Covers:** CLI-116–125
**Setup:** a journal job `$J` (`two-weeks journal jobs list`) and an application `$A`.

- [ ] `two-weeks contacts list` → ID, NAME, TITLE, WORKS AT, EMAIL, PHONE by name.
- [ ] `contacts add --last Only` → "first name is required".
- [ ] `contacts add --first Ada --last Lovelace --title Engineer --company stripe --email ada@example.com --phone 5551234567 --profile https://linkedin.com/in/ada --prefers email --reference --notes "met at meetup"` → "Added <id>  Ada Lovelace (Stripe)".
- [ ] `contacts show "ada lovelace"` → id, title, works at "Stripe (<id>)", email, phone "(555) 123-4567", profile, prefers, "Agreed to be a reference"; "Applications" and "Reference on" "None."; "Notes".
- [ ] `contacts add --first Grace --phone "+44 20 7946 0958"` → "Added <id>  Grace" (no company), phone kept as typed.
- [ ] `contacts edit Ada --prefers fax` → "--prefers must be one of: email, phone, linkedin, text"; `--reference --no-reference` → "Give --reference or --no-reference, not both"; no flags → "Nothing to change. Give --first, …, --no-reference or --notes." (all exit 2).
- [ ] `contacts edit "Ada Lovelace" --company "" --title ""` → "Updated <id>  Ada Lovelace"; other fields kept.
- [ ] Add a second "Grace" → `contacts show Grace` is refused as ambiguous; an id prefix works.
- [ ] `apps contacts add $A <Ada id>` and `journal refs add $J <Ada id>`; `contacts show Ada…` lists both. `contacts delete <Ada id>` → "This also deletes them from a reference on 1 job and 1 application. Run again with --yes to delete." (exit 2).
- [ ] `--yes` → "Deleted <id>  Ada Lovelace" and "Undo with: two-weeks restore contact <full id>"; paste → contact, application link and reference back.
- [ ] A contact on nothing (`contacts delete <Grace id>`) deletes without `--yes`.
- [ ] Choose a photo for a contact in the app, `contacts photo clear <id>` → "Removed the photo of <id>  <name> (<company>)"; window shows initials.

### T-CLI-15: Journal: profile and notes

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: journal.test.ts
**Covers:** CLI-126–128, CLI-130–132
**Setup:** window on Journal > Profile.

- [ ] `two-weeks journal profile show` → full name, email, phone, location (each when set), then "<label or site>  <url>" per link.
- [ ] `journal profile edit` → "Nothing to change. Give --first, --last, --email, --phone, --location, --link" (exit 2).
- [ ] `--email bad` → "That doesn't look like an email."; `--link notaurl` → "A link doesn't look like a web address."; nothing saved.
- [ ] `--phone 5551234567 --link "Portfolio=https://ada.dev" --link https://github.com/ada` → "Updated profile" and the profile with "(555) 123-4567" and both links; window updates. `--link ""` → links cleared.
- [ ] `two-weeks journal notes show` → the notes markdown (or "No notes.").
- [ ] `journal notes edit` → 'Nothing to change. Give --file <path|-> (--file "" clears)' (exit 2); `echo "# My notes" | two-weeks journal notes edit --file -` → "Saved notes"; `--file ""` → "Cleared notes"; `: > /tmp/empty.md; two-weeks journal notes edit --file /tmp/empty.md` → "Cleared notes".

### T-CLI-16: Journal: jobs and highlights

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: journal.test.ts
**Covers:** CLI-132–146
**Setup:** window on Journal > Work experience; a contact `$C`.

- [ ] `two-weeks journal jobs list` → ID, TITLE, COMPANY, DATES ("Jan 2021 – Present"), HIGHLIGHTS, REFS, current first.
- [ ] `journal jobs add --company acme` → "Add a title."; `--title "Staff Engineer" --company kestrel --start 2022-03` → "Add an end month, or mark this as your current role."; add `--current` → "Added <id>  Staff Engineer at Kestrel Labs" (existing company matched). `J=<id>`.
- [ ] `--start 2022-3` → "--start must be a month: yyyy-mm" (exit 2); `--start 2023-01 --end 2022-01` → "The end month is before the start month."; `--current --end 2024-01` → "Give --current or --end, not both".
- [ ] `journal jobs add --title X --company "Brand New Employer" --start 2023-01 --end 2022-01` → refused; Companies has no "Brand New Employer". Same with a valid range → created.
- [ ] `journal jobs edit $J --description a --description-file b` → "Give --description or --description-file, not both"; `--tag "Go, Rust" --tag Kubernetes` → tags Go, Rust, Kubernetes; `--tag ""` clears.
- [ ] `journal jobs edit $J` → "Nothing to change. Give --title, …" (exit 2); `--end 2026-10` ends it; `--current` makes it current; `--company ""` clears the company.
- [ ] `journal jobs show $J` → "Staff Engineer at Kestrel Labs", dates, id, tags, description, "Highlights" and "References" ("None" when empty).
- [ ] `journal highlights list` → Outside work ("No highlights outside a job." if none); `journal highlights list $J` → "No highlights on this job."; `--all` → JOB column ("Outside work"); `list $J --all` → "Give a job id or --all, not both".
- [ ] `journal highlights add $J --title "Cut build time" --metric "40%=faster builds" --metric "3=teams" --start 2023-01` → "Added <id>  project: Cut build time"; `--type ""` → "Pick a type. Types: project, accomplishment, shoutout" plus used types; `--metric 40%` → '--metric takes value=label, e.g. "40%=faster builds"' (exit 2).
- [ ] `journal highlights add --type accomplishment --title Volunteer` → Outside work.
- [ ] `journal highlights edit $H --job ""` → "Updated <id>  project: Cut build time", now under Outside work; `--job $J` moves it back; `--metric ""` clears metrics.
- [ ] `journal highlights delete $H` → "Deleted <id>  project: Cut build time" and "Undo with: two-weeks restore highlight <full id>"; paste → back.
- [ ] Add a reference (`journal refs add $J $C`), then `journal jobs delete $J` → "This also deletes its 1 highlight and its 1 reference. Run again with --yes to delete."; `--yes` → "Deleted <id>  Staff Engineer at Kestrel Labs" and "Undo with: two-weeks restore job <full id>"; paste → job with its highlight and reference back. A job with neither deletes without `--yes`.

### T-CLI-17: Journal: education, certifications, awards, skills, references, export

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: journal.test.ts
**Covers:** CLI-132–134, CLI-147–163
**Setup:** job `$J`, contact `$C`; window on Journal.

- [ ] `two-weeks journal education list` → ID, SCHOOL, DEGREE, FIELD, DATES. `education add --degree BS` → "Add a school."; `--school "State U" --degree BS --field CS --gpa 3.7 --start 2014-09 --end 2018-05` → "Added <id>  State U — BS".
- [ ] `education add … --did-not-graduate --graduated` → "Give --did-not-graduate or --graduated, not both"; `education edit $E --did-not-graduate` → DATES "did not graduate"; `--end 2013-01` → "The end month is before the start month."; no flags → "Nothing to change. Give --school, …".
- [ ] `journal certs list` → ID, NAME, ISSUER, ISSUED, EXPIRES, newest first. `certs add --issuer AWS` → "Add a name."; `--name CKA --issuer CNCF --issued 2024-01 --expires 2023-01` → "The expiry month is before the issue month."; `--url notaurl` → "That url doesn't look right."; valid → "Added <id>  CKA — CNCF".
- [ ] `journal awards list` → ID, NAME, GIVEN BY, RECEIVED. `awards add --given-by X` → "Add a name."; `--name "Hackathon winner" --given-by Kestrel --received 2023-06 --job $J` → "Added <id>  Hackathon winner — Kestrel"; `awards edit $W --job ""` → "Updated …", unlinked.
- [ ] `journal education delete $E`, `certs delete $CE`, `awards delete $W` → each without `--yes`: "Deleted <id>  <description>" and an undo naming `education`, `cert`, `award`; paste each → back.
- [ ] `journal skills list` → ID, SKILL, YEARS ("3 yrs"), "NOTE OR TAGGED ON"; a tag-only skill has a blank ID and its tagged places; an untagged saved one reads "Not tagged anywhere".
- [ ] `journal skills add Terraform --years 3 --note IaC` → "Added <id>  Terraform"; again → the app's duplicate error.
- [ ] `journal skills edit terraform --years ""` → "Updated Terraform  … · IaC"; `journal skills edit Nope --years 1` → 'No skill named "Nope"'.
- [ ] On a tag-only skill (e.g. Kubernetes from `$J`'s tags) `skills edit Kubernetes --years 2` → list now shows an ID; `--years "" --note ""` → row dropped, ID blank again.
- [ ] `journal skills delete Terraform` → "Deleted <id>  Terraform" and "Undo with: two-weeks restore skill <full id>"; `skills delete Kubernetes` → '"Kubernetes" is tagged on <titles>, so it goes when its tags do. Clear its years and note with journal skills edit.'.
- [ ] `journal refs add $J $C --relationship manager` → "Added <id>  <name> as a reference on <title> at <company>"; again → "That person is already a reference for this job".
- [ ] `journal refs edit $J $R --relationship peer` → "Updated <id>  <name> — peer"; `--relationship ""` → "— no relationship".
- [ ] `journal refs remove $J $R` → "Removed <name> from <title> at <company>" and "Undo with: two-weeks restore reference <full id>"; contact still in `contacts list`; paste → back.
- [ ] `two-weeks journal export` → JSON with `profile`, `experiences` (each with `highlights`, `references`) in Journal order, `highlights`, `education`, `certifications`, `awards`, `notes`, `skills`. `--json` → same object under `data`. Delete a highlight and a reference's contact, export again → neither appears.

### T-CLI-18: Restore and undo lines

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: restore.test.ts
**Covers:** CLI-47, CLI-93, CLI-94, CLI-168

- [ ] `two-weeks restore widget abc` → 'Can't restore "widget". Kinds: application, step, …', exit 2.
- [ ] `two-weeks restore application 00000000-0000-0000-0000-000000000000` → "Nothing to restore: no deleted application with id …".
- [ ] Delete an application with `--yes`, paste its undo → "Restored application <id>"; paste again → "Nothing to restore: …".
- [ ] `two-weeks restore pay <id>` → "Give --listing <id> or --step <id>, as the delete printed".
- [ ] Delete a company with an application; `restore company <id> --deletion notjson` → "--deletion must be the JSON the delete printed"; `restore company <id>` → the company comes back alone (the application stays without company).
- [ ] Delete a middle step; `restore step <id>` without `--after` → it comes back first in the timeline.
- [ ] Delete something, `two-weeks quit`, run any command (restarts), paste the undo → still works.
- [ ] (optional, changes the clock) Delete something, set the system date 31 days ahead, restart the app → the undo prints "Nothing to restore: no deleted <kind> with id <id>". Reset the clock.

### T-CLI-19: Fresh profile: empty states, no search, no profile

**Manual:** [ ] · **Automated UI:** None (CLI) — CLI tests: settings.test.ts, journal.test.ts, run.test.ts
**Covers:** CLI-6, CLI-11, CLI-13, CLI-81, CLI-86, CLI-95, CLI-116, CLI-126, CLI-129, CLI-130, CLI-135, CLI-141, CLI-147, CLI-149, CLI-151, CLI-155, CLI-167
**Setup:** `npm start clitest` (new profile, stops at onboarding; don't finish it yet). In the shell: `export TWOWEEKS_USER_DATA="$(cygpath -w "$PWD/profiles/clitest")"` (macOS/Linux: `"$PWD/profiles/clitest"`). With it set the CLI never starts an app.

- [ ] `two-weeks searches list` → "No job searches."; `two-weeks apps list` → "There is no job search yet. Start one with `two-weeks searches add <name>`, or in the app.".
- [ ] `two-weeks journal profile edit --first Ada` and `journal notes edit --file ""` → "There is no profile yet. Open the app to finish setting up.".
- [ ] `rules list` → "No rules."; `companies list` → "No companies yet."; `contacts list` → "No contacts."; `journal profile show` → "No profile details yet."; `journal notes show` → "No notes."; `journal jobs list` → "No work experience."; `journal highlights list` → "No highlights outside a job."; `--all` → "No highlights."; `journal education list` → "No education."; `journal certs list` → "No certifications."; `journal awards list` → "No awards."; `journal skills list` → "No skills.".
- [ ] Finish onboarding in the window → `searches list` shows one "<Mon YYYY> search"; `apps list` → "No applications.".
- [ ] `two-weeks searches delete "<that name>"` (with or without `--yes`) → "The last job search can't be deleted"; `two-weeks call jobSearch:delete '["<its id>"]'` → same message; nothing deleted.
- [ ] Delete every status (`statuses delete <name>` each) → `statuses list` → "No statuses."; Settings shows SET-10's empty text. `statuses reset --yes` to restore.
- [ ] Quit the clitest app, then `two-weeks status` → "Not running."; `two-weeks searches list` → "Nothing is serving <pipe>" (exit 3), the app is not started. `unset TWOWEEKS_USER_DATA` when done.

### T-CLI-20: Installed command, short name and easter egg

**Manual:** [ ] · **Automated UI:** Partial — CommandLineSettings.test.ts
**Covers:** CLI-201–205, SET-120–122
**Setup:** Packaged installs on Windows, macOS and Linux. Needs a release build (the workflow's dry run makes one).

- [ ] Windows: install, open a new terminal → `two-weeks status` and `tw status` answer. With another `tw` on PATH before the install, `tw` still runs that one.
- [ ] Windows: leave `two-weeks mcp` running, update from the previous release → the update goes through, and `two-weeks apps list` from a new terminal starts the new version.
- [ ] Settings > "Command line": turn it off → a new terminal has no `two-weeks`; it stays off after an update. Turn it on, change "Short name" to "jobs" → `jobs status` answers and `tw` is gone. "git" is refused with where it is.
- [ ] Turn AI features off → the text under "Use two-weeks in a terminal" doesn't mention an AI agent; on → it does.
- [ ] Uninstall → the user PATH has no `two_weeks\bin` and every other entry is as it was.
- [ ] macOS: turn it on and cancel the password prompt → stays off, no error. Turn it on with the password → a new terminal runs both names. Update the app → they still run.
- [ ] Linux (deb and rpm): the menu entry opens the app; `two-weeks open` does too; removing the package removes `two-weeks` and `tw`.
- [ ] A source checkout with `TWOWEEKS_CLI_APP=packaged` and the app open: `apps list` → the note on stderr only. The same from a beta 4 checkout reads and writes, and a failing command ends with the note.
- [ ] `two-weeks easter-egg` → the dogs' names and a path that opens the picture. Over MCP, the agent can describe the picture.

**Not automated:** everything outside the Settings section.

### T-CLI-21: Browsers connected to the installed app

**Manual:** [ ] · **Automated UI:** Partial — BrowserExtensionSettings.test.ts, ExperimentalSettings.test.ts
**Covers:** SET-124–126, SET-130, SET-131, CLI-210, EXT-7
**Setup:** Packaged installs on Windows and macOS, no Node on PATH, the extension loaded as in `docs/extension.md` but without its `npm run` step. Run `npm run extension:chrome -- --remove` and `extension:firefox -- --remove` first if a checkout set them up.

- [ ] A new install → Settings > "Experimental" is off with only its text. Turn it on → "Browser extension" shows under it, with the known issue about security checks above its switches; restart → still on.
- [ ] Every switch off → the popup in each browser says to turn on Settings > "Experimental", then that browser under it.
- [ ] Turn on Chrome, Edge and Firefox (restart Firefox) → Save works in each, with the app open and with it closed.
- [ ] Windows: Edge off, Chrome on → the note under Edge, and Save still works in Edge.
- [ ] Update from the previous release that has this, with a browser open → Save works before and after the app restarts, and starts the new version.
- [ ] With a browser connected, turn "Experimental" off → Save still works in it. Turn it on → the browser's switch is still on.
- [ ] Turn each off → the popup can't reach the app; the registry key (Windows) or `net.two_weeks.host.json` (macOS) is gone.
- [ ] Windows: connect all three and uninstall → no `net.two_weeks.host` key under `HKCU\Software` in `Google\Chrome`, `Microsoft\Edge` or `Mozilla`, and no `two_weeks\browsers` folder.
- [ ] macOS: open the app from the disk image → "Move two weeks to your Applications folder to connect a browser."
- [ ] Ubuntu: note whether Save works in the Snap Firefox.

**Not automated:** a real browser, an installed build, an update.

## Browser extension

### T-EXT-1: Safari extension in the installed Mac app

**Manual:** [ ] · **Automated UI:** Partial — SafariExtensionSettings.test.ts, extension/popup.test.ts
**Not automated:** everything in Safari itself, the signature and the update.
**Covers:** SET-127, SET-128, EXT-7, EXT-17
**Setup:** A signed, notarized release build (the workflow's dry run from `main` makes one) in Applications, on a Mac where Safari's Developer > "Allow unsigned extensions" is off. Remove a checkout's extension first: `npm run extension:safari -- --remove`.

- [ ] Run the app from the disk image → Settings > "Experimental", turned on, asks under "Save job listings from Safari" to move it to Applications. Move it and open it → "Open Safari settings…" shows.
- [ ] Click it → Safari opens its settings at "two weeks". Turn it on, quit and reopen Safari → it is still on.
- [ ] With the app open, click the two weeks button on a job listing, then "Save" → the application is in the app.
- [ ] Quit the app, open another listing, "Save" → "Saved …", and "Open two weeks" shows the application.
- [ ] Update the app to a newer build and open it once → the extension is still on, and both saves above still work.
- [ ] On an Intel Mac, or with the app opened under Rosetta: turn it on and save once.
- [ ] On a Mac with Safari older than 18.4 → "Save job listings from Safari" shows the version it needs and no button.

### T-EXT-2: The popup in Chrome, Edge and Firefox from a checkout

**Manual:** [ ] · **Automated UI:** Partial — extension/popup.test.ts, extension/background.test.ts
**Not automated:** a real browser, the real host, a real page's read. `npm run extension:check` clicks through most of it in Chrome and Edge, on its own pages: not Firefox, a real board, the app closed, "Open two weeks" or the host not set up.
**Covers:** EXT-1–11, EXT-15, CLI-209
**Setup:** `npm run extension:chrome` and `npm run extension:firefox`, then load `extension/web/` in each browser (`docs/extension.md`). The dev app closed to begin with. Walk the flow once per browser; the steps marked "once" need only one.

- [ ] `chrome://extensions` and `edge://extensions` → the ID is `kmhnalhjdnhnnlpkpniibebfljnoedad`.
- [ ] On a new tab or `about:blank`, click the two weeks button → "This tab isn't a web page." and no buttons.
- [ ] On a job listing with the app closed → "Checking two weeks…", then the tab's title, "two weeks isn't running. Saving starts it in the background, which can take a minute." and both buttons. No app process started.
- [ ] "Save" → "Saving…" with both buttons disabled, then "Saved <title> — <company> to <search>." and "Open two weeks" alone. Click it → the app's window opens with the application, a Saved step dated today, and the popup closes.
- [ ] Reopen the popup on that tab → "Already saved as <title> — <company>.", "Open two weeks" first, "Save again". Add `?utm_source=x` or a trailing slash to the url → the same.
- [ ] "Save again" → the message ends "It was already saved, so you now have it twice."
- [ ] With the app running, a listing not yet saved → "Save this listing to your current job search." "Save as applied" → the message ends ", as applied." and the application has Saved and Applied steps.
- [ ] One listing each on a board the app reads (Greenhouse or Lever) and on a site with no source (a company's own careers page) → title and company are right in each.
- [ ] Any LinkedIn page, with the app closed → "LinkedIn's terms don't allow extensions to read its pages, so two weeks can't save from here. Open the job on the company's own site to save it, or add it by hand in the app." and no buttons; no app process started. Jobright's recommended jobs → "Couldn't read that page", and nothing is added.
- [ ] Once: quit the app, "Save" and close the popup at once → the application is there when the app opens. Reopen the popup while it still saves → "Saving…", then that save's result, and one application.
- [ ] Once: type into a form's text box, a select and a rich-text box on the page, then "Save" → the saved listing's description holds none of it.
- [ ] On the browser's own store page (`chromewebstore.google.com`, `microsoftedge.microsoft.com/addons`, `addons.mozilla.org`), "Save" → "<browser> doesn't let extensions read this page."
- [ ] Once: `npm run extension:chrome -- --remove`, reopen the popup → "Couldn't reach two weeks. In the app, turn on Settings > "Experimental", then "Chrome" under it." and the browser's error in parentheses. Run the setup again → it answers.

## Not testable by hand

These IDs have no flow: each needs a state you can't reach from the app or the CLI.

- KEY-5: needs two app versions whose default bindings differ, to see a changed default reach an existing user.
- CLI-166: needs the listing/step write to be refused, or a second writer removing the pay between the CLI's read and its `--clear`; a race not reproducible by hand (pay.test.ts covers it).
- APPS-DET-6: deleted applications lose their tab first (APPS-TAB-26), so "Application not found" isn't reachable by hand.
- TL-38: needs the step deleted between pressing Save and the write; the form closes first (TL-41), so not reproducible by hand.
- TL-40: needs the write recording the dialog as shown to fail.
- JRN-WE-11: a highlight main refuses can't be produced by hand, since the form and the interview's draft validate every highlight first; only main tests reach it.

These steps can be done but are hard to set up, and are marked in their flows: APPS-IMP-28 and CLI-170 (a server that returns 429),
APPS-IMP-5 (a file over 20 MB or 5,000 rows), APPS-ADD-11 (a failed Add), COMP-10 (pay written outside the form),
RES-207's 64 MB output limit, RES-206 (a damaged history), RES-108's failed history save, RES-109's rename in the
same save, RES-343 (the font list failing), RES-171, RES-179, RES-210 and RES-226 (the AI misbehaving), and RES-157's
refusal to rename its own folder (CLI only).

## Component index

Every `.vue` file under `src/components/` and `src/pages/`, and the flows that render it. A row with
**none** is a component no flow is known to reach.

| Component | Flows |
| --- | --- |
| `application/AddToCalendarButton.vue` | T-HOME-4, T-TL-3, T-TL-7, T-SET-7, T-A11Y-1 |
| `application/ApplicationBoard.vue` | T-APPS-6 |
| `application/ApplicationBoardView.vue` | T-APPS-6 |
| `application/ApplicationContactsSection.vue` | T-PPL-1 |
| `application/ApplicationDetailsModal.vue` | T-APPS-6 |
| `application/ApplicationDocumentsSection.vue` | T-TL-6, T-DOC-1, T-DOC-2, T-DOC-3 |
| `application/ApplicationListHeader.vue` | T-APPS-2, T-APPS-3, T-APPS-4, T-APPS-6 |
| `application/ApplicationListView.vue` | T-APPS-1, T-APPS-2, T-APPS-3, T-APPS-4, T-APPS-5, T-TABS-1, T-DET-1 |
| `application/ApplicationOverview.vue` | T-DET-1, T-DET-2, T-PROS-2 |
| `application/ApplicationQuestionsSection.vue` | T-Q-1, T-Q-2 |
| `application/ApplicationSummaryCard.vue` | T-APPS-1, T-APPS-3, T-COMP-2, T-TABS-1, T-TABS-3, T-CO-1, T-CO-4, T-A11Y-1, T-A11Y-2 |
| `application/ApplicationSummaryCardList.vue` | T-APPS-1, T-APPS-2, T-APPS-5, T-APPS-6, T-TABS-1 |
| `application/ApplicationTabs.vue` | T-TABS-1, T-TABS-2, T-TABS-3, T-TABS-4, T-DET-3, T-Q-1 |
| `application/ApplicationTimelineDetails.vue` | T-DET-3, T-TL-1, T-TL-2, T-TL-3, T-TL-4, T-TL-5, T-TL-6, T-TL-7, T-TL-8, T-TL-9 |
| `application/ApplicationTimelineSummary.vue` | T-APPS-1 |
| `application/ApplicationsViewSwitch.vue` | T-APPS-6 |
| `application/ApplicationTrackerDetails.vue` | T-APPS-6, T-LIST-1, T-LIST-2, T-LIST-3, T-COMP-2, T-TABS-1, T-TABS-2, T-DET-1, T-DET-2, T-DET-3, T-DET-4, T-DET-5 |
| `application/BoardDropDialog.vue` | T-APPS-6 |
| `application/BoardZoomControl.vue` | T-APPS-6 |
| `application/CommuteField.vue` | T-LIST-3, T-CO-4 |
| `application/CompensationEditor.vue` | T-APPS-3, T-ADD-1, T-COMP-1, T-COMP-2, T-DET-2, T-DET-4, T-TL-5 |
| `application/CompensationTotals.vue` | T-ADD-1, T-COMP-1, T-COMP-2 |
| `application/EarlierEventsPopover.vue` | T-TL-3 |
| `application/FavoriteToggle.vue` | T-APPS-1, T-APPS-4, T-DET-1 |
| `application/FinishedSearchDialog.vue` | T-APPS-5, T-ADD-4 |
| `application/ImportApplicationsModal.vue` | T-APPS-5, T-ADD-4, T-IMP-1, T-IMP-2, T-IMP-3, T-IMP-4, T-SET-15 |
| `application/ImportRowsTable.vue` | T-IMP-2, T-IMP-3, T-IMP-4 |
| `application/JobListingFields.vue` | T-ADD-1, T-ADD-2, T-LIST-1, T-LIST-2, T-LIST-3, T-LIST-4, T-DET-2, T-DET-4, T-CO-4 |
| `application/ListingSkillsInput.vue` | T-ADD-3, T-LIST-4, T-DET-2 |
| `application/NewApplicationModal.vue` | T-ADD-1, T-ADD-2, T-ADD-3, T-ADD-4, T-LIST-4, T-COMP-1 |
| `application/OfferAcceptedDialog.vue` | T-TL-8 |
| `application/PayComparison.vue` | T-TL-5 |
| `application/ProConForm.vue` | T-DET-3, T-PROS-1 |
| `application/ProsConsSection.vue` | T-DET-3, T-PROS-1, T-PROS-2 |
| `application/QuestionAnswerField.vue` | T-Q-2 |
| `application/QuestionEditor.vue` | T-Q-1, T-Q-2, T-RES-36 |
| `application/QuestionLimitControls.vue` | T-Q-2 |
| `application/ResumeSentPicker.vue` | T-TL-6 |
| `application/StatusEventEditor.vue` | T-APPS-6, T-DET-3, T-TL-2, T-TL-3, T-TL-6 |
| `application/StatusPayForm.vue` | T-DET-3, T-TL-5, T-TL-9 |
| `application/TimelineMarker.vue` | T-APPS-1, T-TL-1, T-TL-3, T-RES-3 |
| `application/TimelineRail.vue` | T-TL-1, T-TL-2, T-TL-4 |
| `company/CompanyCard.vue` | T-COS-1, T-COS-2, T-A11Y-1 |
| `company/CompanyContacts.vue` | T-CO-4 |
| `company/CompanyDetailsLayout.vue` | T-CO-1 |
| `company/CompanyInPlayCard.vue` | T-COS-1 |
| `company/CompanyInPlayRow.vue` | T-COS-1 |
| `company/CompanyLayoutMenu.vue` | T-COS-1 |
| `company/CompanyListControls.vue` | T-COS-2 |
| `company/CompanyLocationModal.vue` | T-LIST-3, T-CO-4 |
| `company/CompanyLocations.vue` | T-CO-4, T-CO-5 |
| `company/CompanyLogo.vue` | T-APPS-1, T-ADD-2, T-TABS-1, T-DET-1, T-TL-8, T-COS-1, T-CO-2, T-JRN-5, T-RES-3 |
| `company/CompanyPicker.vue` | T-ADD-1, T-ADD-2, T-LIST-4, T-DET-4, T-CO-4, T-JRN-4, T-JAI-4 |
| `company/CompanyProfile.vue` | T-CO-3, T-CO-6, T-SET-2 |
| `company/CompanyResearchQueue.vue` | T-COS-4, T-CO-6 |
| `company/CompanyResearchStatus.vue` | T-CO-6 |
| `company/CompanyRow.vue` | T-COS-1 |
| `company/CompanyRowButton.vue` | T-COS-1 |
| `company/ContactAvatar.vue` | T-PPL-1, T-CO-4, T-JRN-12, T-JRN-13 |
| `company/ContactModal.vue` | T-PPL-1, T-CO-4, T-JRN-13 |
| `company/DeleteCompanyDialog.vue` | T-CO-5 |
| `company/InPlaySteps.vue` | T-COS-1 |
| `company/NewCompanyModal.vue` | T-COS-3 |
| `company/ResearchReviewModal.vue` | T-COS-4, T-CO-6 |
| `dev/AiTraceToggle.vue` | T-JAI-2, T-RES-30, T-DEV-4 |
| `dev/AiTraceView.vue` | T-JAI-2, T-JAI-4, T-DEV-4 |
| `dev/DevIconGallery.vue` | T-DEV-1 |
| `dev/DevSlider.vue` | T-DEV-1 |
| `dev/DevThrottleOptions.vue` | T-TOUR-3, T-DEV-3 |
| `dev/DevToolsPanel.vue` | T-KEY-3, T-DEV-2, T-DEV-3 |
| `dev/LogWindow.vue` | T-DEV-1 |
| `home/ActivityChart.vue` | T-HOME-7 |
| `home/ExportEventsDialog.vue` | T-HOME-4 |
| `home/GoalBand.vue` | T-HOME-1 |
| `home/JobSearchActivityDialog.vue` | T-SHELL-2, T-HOME-5 |
| `home/OtherActivities.vue` | T-HOME-5 |
| `home/PaySpreadChart.vue` | T-HOME-7 |
| `home/ResponseRate.vue` | T-HOME-7 |
| `home/SkillsCloud.vue` | T-HOME-7 |
| `home/UpcomingEvents.vue` | T-HOME-4 |
| `home/WaitingOnYou.vue` | T-HOME-3 |
| `home/WeekBoard.vue` | T-HOME-2 |
| `home/WorkSearchReportDialog.vue` | T-HOME-6 |
| `journal/AwardForm.vue` | T-JRN-10 |
| `journal/AwardItem.vue` | T-JRN-10 |
| `journal/AwardSection.vue` | T-JRN-1, T-JRN-10 |
| `journal/CertificationForm.vue` | T-JRN-9 |
| `journal/CertificationItem.vue` | T-JRN-9 |
| `journal/CertificationSection.vue` | T-JRN-1, T-JRN-9 |
| `journal/EducationForm.vue` | T-JRN-8 |
| `journal/EducationItem.vue` | T-JRN-8 |
| `journal/EducationSection.vue` | T-JRN-1, T-JRN-8 |
| `journal/EntryDraftView.vue` | T-JAI-2, T-JAI-4, T-JAI-6, T-RES-33 |
| `journal/InterviewDialog.vue` | T-SHELL-3, T-JAI-1, T-JAI-2, T-JAI-3, T-JAI-4, T-JAI-5, T-JAI-6, T-JAI-7, T-SET-12, T-SET-13, T-SET-14, T-A11Y-2, T-DEV-4 |
| `journal/InterviewDraftPanel.vue` | T-JAI-2, T-JAI-3, T-JAI-6 |
| `journal/InterviewJobForm.vue` | T-JAI-3 |
| `journal/JournalEntryForm.vue` | T-JRN-6, T-JRN-7, T-JAI-3, T-JAI-4, T-RES-33 |
| `journal/JournalEntryItem.vue` | T-JRN-6, T-JRN-7 |
| `journal/JournalFormButtons.vue` | T-JRN-2, T-JRN-3, T-JRN-8, T-JRN-9, T-JRN-10, T-JRN-11 |
| `journal/JournalSection.vue` | T-JRN-1, T-JRN-2, T-JRN-3, T-JRN-11 |
| `journal/JournalTagInput.vue` | T-JRN-4, T-JRN-7, T-JRN-10 |
| `journal/KeyMetricsEditor.vue` | T-JRN-6 |
| `journal/NotesSection.vue` | T-JRN-1, T-JRN-3, T-JIMP-4 |
| `journal/PendingEntryList.vue` | T-JAI-4 |
| `journal/ProfileSection.vue` | T-JRN-1, T-JRN-2, T-JIMP-2, T-JIMP-4 |
| `journal/ReferenceList.vue` | T-JRN-12, T-JRN-13 |
| `journal/RelationshipField.vue` | T-PPL-1, T-JRN-12 |
| `journal/ResumeChangeList.vue` | T-JIMP-3 |
| `journal/ResumeImportDialog.vue` | T-JAI-1, T-JIMP-1, T-JIMP-2, T-JIMP-3, T-JIMP-4 |
| `journal/SkillsSection.vue` | T-JRN-1, T-JRN-11 |
| `journal/StandaloneEntriesSection.vue` | T-JRN-1, T-JRN-7 |
| `journal/WorkExperienceForm.vue` | T-JRN-4, T-JRN-5, T-JAI-4 |
| `journal/WorkExperienceRole.vue` | T-JRN-4, T-JRN-5, T-JRN-6, T-JRN-12, T-JAI-1, T-JAI-6, T-JAI-7 |
| `journal/WorkExperienceSection.vue` | T-JRN-1, T-JRN-4, T-JRN-5, T-JAI-1, T-JAI-4, T-JAI-5, T-JAI-7 |
| `layout/AppLogo.vue` | T-SHELL-1, T-DEV-1 |
| `layout/AppSidebar.vue` | T-NAV-1, T-NAV-3, T-NAV-5, T-DEV-2 |
| `layout/EditorSkeleton.vue` | T-SHELL-3, T-RES-1 |
| `layout/JobSearchMenu.vue` | T-SHELL-1, T-SHELL-2, T-NAV-2, T-TOUR-2 |
| `layout/PageLoadError.vue` | T-SHELL-3 |
| `layout/PageSkeleton.vue` | T-SHELL-3 |
| `layout/SidebarGoal.vue` | T-NAV-3 |
| `layout/SplashScreen.vue` | T-SHELL-1, T-DEV-1 |
| `layout/UndoToast.vue` | T-HOME-5, T-A11Y-2, T-UNDO-1, T-UNDO-2 |
| `onboarding/AiFeaturesStep.vue` | T-ONB-1, T-ONB-2 |
| `onboarding/FirstJobSearchStep.vue` | T-ONB-1 |
| `onboarding/OnboardingStepShell.vue` | T-ONB-1, T-ONB-2 |
| `onboarding/TermsAndTelemetryAgreement.vue` | T-ONB-1 |
| `onboarding/ThemeToggle.vue` | T-ONB-1 |
| `onboarding/WelcomeStep.vue` | T-ONB-1 |
| `pages/AppLayout.vue` | T-SHELL-3, T-NAV-4, T-TOUR-2, T-A11Y-1, T-A11Y-2, T-UNDO-1 |
| `pages/ApplicationsPage.vue` | T-NAV-4, T-TOUR-2, T-HOME-2, T-APPS-1, T-APPS-2, T-APPS-3, T-APPS-4, T-APPS-5, T-APPS-6, T-ADD-1, T-ADD-4, T-TABS-1, T-DET-1, T-DET-5, T-CO-4, T-KEY-1, T-KEY-2, T-A11Y-2, T-CLI-4, T-CLI-5, T-CLI-6, T-CLI-9, T-CLI-10 |
| `pages/CompaniesPage.vue` | T-NAV-1, T-TOUR-2, T-COS-1, T-COS-2, T-COS-3, T-COS-4, T-CO-1, T-CO-5, T-A11Y-1, T-A11Y-2, T-DEV-2, T-CLI-4, T-CLI-12, T-CLI-13 |
| `pages/CompanyDetailsPage.vue` | T-NAV-1, T-DET-1, T-CO-1, T-CO-2, T-CO-3, T-CO-4, T-CO-5, T-CO-6, T-SET-2, T-A11Y-2, T-BG-2, T-CLI-12, T-CLI-13 |
| `pages/DevPage.vue` | T-ONB-3, T-DEV-1, T-DEV-3, T-DEV-4 |
| `pages/DevAnimationTester.vue` | T-SHELL-1, T-DEV-1 |
| `pages/HomePage.vue` | T-TOUR-2, T-HOME-1, T-HOME-2, T-HOME-3, T-HOME-4, T-HOME-5, T-HOME-6, T-HOME-7 |
| `pages/JournalPage.vue` | T-TOUR-2, T-JRN-1, T-JIMP-1, T-JIMP-4, T-UNDO-1, T-CLI-15, T-CLI-16, T-CLI-17 |
| `pages/OnboardingPage.vue` | T-ONB-1, T-ONB-2, T-ONB-3, T-SET-15, T-A11Y-3, T-CLI-19 |
| `pages/ResumesPage.vue` | T-SHELL-3, T-RES-1, T-RES-5, T-RES-7, T-RES-8, T-RES-13, T-RES-24, T-RES-25, T-RES-35, T-RES-36, T-SET-9, T-KEY-1, T-KEY-2, T-BG-4, T-CLI-8 |
| `pages/SettingsPage.vue` | T-NAV-2, T-TOUR-2, T-SET-1, T-SET-2, T-SET-3, T-SET-4, T-SET-5, T-SET-6, T-SET-7, T-SET-8, T-SET-9, T-SET-10, T-SET-11, T-SET-12, T-SET-13, T-SET-14, T-SET-15, T-SET-16, T-KEY-2, T-KEY-3, T-UNDO-1, T-UNDO-2, T-CLI-3, T-CLI-11 |
| `resume/ClaimCheckView.vue` | T-RES-33 |
| `resume/ClosingField.vue` | T-RES-41 |
| `resume/DocumentDetailsPanel.vue` | T-RES-39, T-RES-41 |
| `resume/DocumentDiff.vue` | T-RES-18, T-RES-25 |
| `resume/DocumentDiskNotice.vue` | T-RES-18, T-RES-19 |
| `resume/DocumentHeader.vue` | T-RES-9, T-RES-11, T-RES-14, T-RES-20, T-RES-25, T-RES-30 |
| `resume/DocumentHistoryView.vue` | T-RES-19, T-RES-25, T-BG-4 |
| `resume/DocumentNavigator.vue` | T-SHELL-3, T-RES-1, T-RES-2, T-RES-3, T-RES-4, T-RES-5, T-RES-6, T-RES-7, T-RES-8, T-RES-28, T-RES-35, T-RES-38, T-A11Y-1, T-UNDO-1, T-CLI-6, T-CLI-8 |
| `resume/DocumentRow.vue` | T-RES-1, T-RES-5, T-RES-6, T-RES-10, T-RES-38 |
| `resume/DocumentSaveButton.vue` | T-RES-9 |
| `resume/DocumentTabs.vue` | T-RES-1, T-RES-9, T-RES-13, T-RES-14, T-RES-20, T-RES-26, T-RES-28, T-RES-35, T-RES-39, T-RES-40 |
| `resume/EditorTabHint.vue` | T-RES-10, T-KEY-3 |
| `resume/ExportFontsDialog.vue` | T-RES-24 |
| `resume/GuideView.vue` | T-RES-20 |
| `resume/ImportTemplateDialog.vue` | T-RES-24 |
| `resume/JobDescriptionView.vue` | T-RES-9 |
| `resume/LinkedPdfPreview.vue` | T-RES-9 |
| `resume/MarkdownEditor.vue` | T-RES-10, T-RES-11, T-RES-12, T-RES-22, T-RES-31, T-RES-33 |
| `resume/NavigatorApplicationRow.vue` | T-RES-3, T-RES-8, T-RES-36, T-RES-38 |
| `resume/NavigatorFolderRow.vue` | T-RES-4, T-RES-38 |
| `resume/NavigatorFolderTree.vue` | T-RES-4 |
| `resume/NavigatorHeader.vue` | T-RES-2, T-RES-3, T-RES-25 |
| `resume/NavigatorMoveDialog.vue` | T-RES-38 |
| `resume/NavigatorRowsSkeleton.vue` | T-RES-1 |
| `resume/NavigatorSection.vue` | T-RES-2, T-RES-3, T-RES-4, T-RES-6 |
| `resume/NewApplicationDocumentDialog.vue` | T-DOC-2, T-RES-8 |
| `resume/NewDefaultDialog.vue` | T-RES-6 |
| `resume/NewFromTemplateDialog.vue` | T-RES-7 |
| `resume/NewQuestionDialog.vue` | T-RES-36 |
| `resume/PdfDragHandle.vue` | T-RES-28 |
| `resume/PdfFilePreview.vue` | T-RES-9, T-RES-14 |
| `resume/PdfPreview.vue` | T-RES-14, T-RES-15, T-RES-25 |
| `resume/PdfView.vue` | T-RES-9, T-RES-14, T-RES-15, T-RES-24 |
| `resume/QuestionView.vue` | T-RES-36 |
| `resume/RenderPreview.vue` | T-RES-15, T-RES-17, T-RES-23, T-RES-29 |
| `resume/ReplaceStyleDialog.vue` | T-RES-40 |
| `resume/RestoreDeletedDialog.vue` | T-RES-25, T-RES-27 |
| `resume/ResumeBuildBanner.vue` | T-RES-35 |
| `resume/ResumeBuildDialog.vue` | T-RES-35 |
| `resume/ResumeChatPanel.vue` | T-SHELL-3, T-RES-30, T-RES-31, T-RES-32, T-RES-33, T-RES-34, T-RES-36, T-SET-12, T-SET-13, T-SET-14, T-A11Y-2, T-DEV-4 |
| `resume/ResumeEmptyState.vue` | T-RES-1 |
| `resume/ResumeWorkspace.vue` | T-RES-1, T-RES-37 |
| `resume/StyleEditor.vue` | T-RES-10, T-RES-20 |
| `resume/SavedSignatures.vue` | T-RES-41 |
| `resume/SignatureField.vue` | T-RES-41 |
| `resume/SignaturePadDialog.vue` | T-RES-41 |
| `resume/StyleForm.vue` | T-RES-21, T-RES-22, T-RES-23 |
| `resume/StyleHeader.vue` | T-RES-20, T-RES-40 |
| `resume/TemplateChangesBanner.vue` | T-RES-26 |
| `resume/TemplatePicker.vue` | T-RES-7, T-RES-8, T-RES-20, T-RES-35, T-RES-40, T-A11Y-1 |
| `resume/TemplateThumbnail.vue` | T-RES-6, T-RES-7, T-RES-40 |
| `resume/UnsavedDocumentsDialog.vue` | T-RES-13 |
| `resume/ValidationPanel.vue` | T-RES-29 |
| `settings/AboutSettings.vue` | T-ONB-1, T-ONB-3, T-SET-16 |
| `settings/AiPromptSettings.vue` | T-SET-13 |
| `settings/BrowserExtensionSettings.vue` | T-CLI-21 |
| `settings/CalendarSettings.vue` | T-SET-7, T-CLI-11 |
| `settings/CommandLineSettings.vue` | T-CLI-20 |
| `settings/DataExportDialog.vue` | T-SET-15 |
| `settings/DataSettings.vue` | T-SET-15 |
| `settings/ExperimentalSettings.vue` | T-CLI-21 |
| `settings/GhostDaysField.vue` | T-ONB-1, T-SET-5 |
| `settings/GoalAndGhostSettings.vue` | T-NAV-3, T-HOME-1, T-SET-5, T-BG-1, T-CLI-11 |
| `settings/GoalCountField.vue` | T-ONB-1, T-SET-5 |
| `settings/HomeAddressSettings.vue` | T-SET-5, T-CLI-11 |
| `settings/JobSearchFields.vue` | T-SET-4 |
| `settings/JobSearchSettings.vue` | T-NAV-2, T-HOME-5, T-SET-4, T-UNDO-1, T-CLI-3 |
| `settings/PayTargetSettings.vue` | T-HOME-7, T-SET-5, T-CLI-11 |
| `settings/ProConRuleForm.vue` | T-SET-8 |
| `settings/ProConRulesSettings.vue` | T-SET-8, T-UNDO-2, T-CLI-11 |
| `settings/ProfileLinkSettings.vue` | T-SET-2 |
| `settings/ResumeFolderSettings.vue` | T-SHELL-3, T-SET-3, T-BG-4 |
| `settings/ResumeValidationSettings.vue` | T-SET-9, T-CLI-11 |
| `settings/SafariExtensionSettings.vue` | T-EXT-1 |
| `settings/SettingsGroup.vue` | T-SET-1 |
| `settings/SettingsRail.vue` | T-SET-1 |
| `settings/SettingsSaveStatus.vue` | T-SET-1 |
| `settings/ShortcutMapDialog.vue` | T-SET-10, T-KEY-2, T-KEY-3 |
| `settings/ShortcutSettings.vue` | T-SET-10, T-KEY-2, T-KEY-3 |
| `settings/StatusOptionsSettings.vue` | T-SET-6, T-A11Y-1, T-UNDO-2, T-CLI-11, T-CLI-19 |
| `settings/SupportSettings.vue` | T-SET-16 |
| `settings/ThemeSetting.vue` | T-SHELL-1, T-SET-2, T-A11Y-1 |
| `support/BugReportDialog.vue` | T-NAV-5 |
| `support/SupportLinks.vue` | T-TL-8, T-SET-16 |
| `tour/TourLayer.vue` | T-TOUR-1, T-TOUR-2, T-TOUR-3, T-SET-2 |
| `tour/TourRings.vue` | T-TOUR-1, T-DEV-1 |
| `ui/AiChatSignIn.vue` | T-JAI-7, T-SET-12 |
| `ui/AiModelsError.vue` | T-JAI-1, T-RES-30, T-SET-11 |
| `ui/AiProvidersMissing.vue` | T-ONB-2, T-SET-11 |
| `ui/AiSignIn.vue` | T-ONB-2, T-JAI-7, T-SET-12 |
| `ui/AnchoredPopover.vue` | T-TOUR-2, T-TOUR-3, T-APPS-4, T-LIST-4, T-TL-3, T-TL-7, T-DOC-1, T-DOC-2, T-JRN-4, T-JRN-11, T-RES-11 |
| `ui/AppButton.vue` | T-ONB-1, T-TOUR-2, T-HOME-1, T-APPS-4, T-APPS-5, T-ADD-1, T-IMP-1, T-DET-1, T-TL-2, T-PROS-1, T-DOC-1, T-Q-1, T-COS-3, T-CO-1, T-RES-1, T-RES-7, T-RES-18, T-RES-20, T-RES-24, T-RES-26, T-RES-35, T-SET-2, T-SET-3, T-SET-4, T-SET-6, T-SET-8, T-SET-10, T-SET-11, T-SET-12, T-SET-13, T-SET-15, T-SET-16, T-DEV-1 |
| `ui/AutoGrowTextarea.vue` | T-HOME-5, T-PROS-1, T-CO-4, T-JRN-3, T-JRN-4, T-JRN-8, T-JRN-13, T-RES-35, T-SET-13 |
| `ui/ChatInput.vue` | T-JAI-2, T-JAI-3, T-JAI-5, T-RES-30, T-RES-31 |
| `ui/ChatMessages.vue` | T-JAI-2, T-JAI-5, T-JAI-7, T-RES-31, T-RES-34, T-A11Y-2, T-DEV-4 |
| `ui/CollapseToggle.vue` | T-COMP-2, T-JRN-1, T-JRN-5 |
| `ui/ColorSwatches.vue` | T-TL-1, T-TL-2, T-RES-4, T-SET-6, T-A11Y-1 |
| `ui/ComboField.vue` | T-PPL-1, T-JRN-6, T-JRN-12 |
| `ui/ConfirmButton.vue` | T-SHELL-1, T-HOME-5, T-DET-5, T-TL-3, T-TL-5, T-PPL-1, T-CO-4, T-JRN-5, T-JRN-6, T-JRN-8, T-JRN-9, T-JRN-10, T-JRN-11, T-JRN-12, T-JRN-13, T-JAI-3, T-JAI-5, T-SET-4, T-SET-15, T-A11Y-1 |
| `ui/ConfirmDialog.vue` | T-TL-4, T-DOC-3, T-RES-5, T-RES-6, T-RES-20, T-RES-25, T-RES-26, T-SET-3 |
| `ui/ContextMenu.vue` | T-TABS-2, T-TABS-3, T-RES-5, T-RES-6, T-RES-8, T-RES-38, T-A11Y-1 |
| `ui/IconPicker.vue` | T-TL-2, T-SET-4, T-SET-6, T-A11Y-1 |
| `ui/ImageOrMonogram.vue` | T-APPS-1, T-LIST-4, T-TABS-1, T-PPL-1, T-COS-1, T-CO-2, T-JRN-4 |
| `ui/InlineRenameField.vue` | T-RES-4, T-RES-5 |
| `ui/MarkdownField.vue` | T-LIST-2, T-DET-2, T-CO-1, T-CO-6 |
| `ui/MarkdownView.vue` | T-LIST-2, T-DET-1, T-DET-2, T-CO-1, T-JRN-3, T-JRN-4, T-JAI-2, T-JIMP-3, T-RES-9, T-RES-20 |
| `ui/PageTabs.vue` | T-COS-4, T-CO-1, T-RES-1, T-A11Y-1 |
| `ui/PaneSection.vue` | T-LIST-1, T-LIST-2, T-DET-1, T-PPL-1, T-PROS-1, T-DOC-1, T-Q-1 |
| `ui/ProgressBar.vue` | T-IMP-3, T-IMP-4 |
| `ui/ProgressRing.vue` | T-ADD-2, T-ADD-3, T-COS-3, T-COS-4, T-CO-6, T-JAI-2, T-JIMP-1, T-RES-31, T-RES-33, T-A11Y-2 |
| `ui/ResizeHandle.vue` | T-RES-1, T-RES-30 |
| `ui/ScrollToTopButton.vue` | T-APPS-1, T-A11Y-3 |
| `ui/SearchPicker.vue` | T-ADD-1, T-LIST-4, T-TL-2, T-TL-6, T-PPL-1, T-CO-5, T-JRN-4, T-JRN-12 |
| `ui/SegmentedControl.vue` | T-TL-2, T-COS-2, T-RES-41, T-SET-2, T-A11Y-1 |
| `ui/SelectField.vue` | T-SHELL-2, T-HOME-5, T-ADD-1, T-IMP-1, T-IMP-2, T-LIST-1, T-LIST-3, T-COMP-1, T-TL-2, T-Q-2, T-CO-4, T-JRN-10, T-JRN-13, T-JAI-1, T-JIMP-1, T-RES-6, T-RES-7, T-RES-8, T-RES-21, T-RES-23, T-RES-30, T-RES-35, T-SET-1, T-SET-5, T-SET-6, T-SET-7, T-SET-8, T-SET-11, T-DEV-3 |
| `ui/SkillChip.vue` | T-ADD-3, T-LIST-4, T-DET-1, T-JRN-4, T-JRN-11 |
| `ui/SwapTransition.vue` | T-JRN-2, T-JRN-4 |
| `ui/TabArea.vue` | T-TABS-1, T-TABS-2, T-TABS-3, T-TABS-4, T-RES-14, T-KEY-2, T-A11Y-1 |
| `ui/TabStrip.vue` | T-TABS-1, T-TABS-2, T-TABS-3, T-RES-10, T-RES-14, T-KEY-2, T-A11Y-1 |
| `ui/TagInput.vue` | T-LIST-4, T-JRN-4, T-JRN-7, T-A11Y-1 |
| `ui/TagList.vue` | T-CO-3, T-JRN-4, T-JRN-6, T-JRN-8 |
| `ui/TextDiff.vue` | T-JIMP-3, T-RES-33, T-SET-13 |
| `ui/TextField.vue` | T-ONB-1, T-HOME-4, T-HOME-5, T-HOME-6, T-ADD-1, T-LIST-1, T-COMP-1, T-DET-2, T-TL-2, T-PROS-1, T-COS-3, T-CO-1, T-CO-4, T-JRN-2, T-JRN-4, T-JRN-8, T-JRN-9, T-JRN-10, T-JRN-11, T-JRN-13, T-RES-7, T-RES-8, T-RES-21, T-RES-35, T-RES-39, T-SET-4, T-SET-5, T-SET-6, T-SET-7, T-SET-8, T-SET-9 |
| `ui/ToggleSwitch.vue` | T-ONB-1, T-ONB-2, T-COMP-1, T-TL-5, T-Q-2, T-JRN-4, T-JRN-13, T-RES-15, T-SET-2, T-SET-5, T-SET-9, T-SET-11, T-SET-13, T-SET-15, T-SET-16, T-DEV-1, T-DEV-2, T-DEV-3 |
| `ui/UnsavedChangesDialog.vue` | T-NAV-2, T-NAV-4, T-ADD-4, T-TABS-2, T-DET-3, T-Q-1, T-RES-13 |
| `ui/WeightPicker.vue` | T-PROS-1, T-SET-8 |
