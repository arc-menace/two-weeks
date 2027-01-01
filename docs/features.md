# two weeks feature list

What the app does today, written as behaviors a UI test can check. Each item has an ID so a test can
name the behavior it covers (`// covers APPS-ADD-7`). IDs are never reused or renumbered: a removed
behavior is deleted, a new one takes the next free number in its section.

UI text is quoted as it appears on screen, with the app's curly quotes written as straight ones.

## Testing notes

- Dev builds (`npm start`, data in `profiles/demo/`) seed demo data on an empty db (five job searches at
  real companies, `src/db/seed/`) and skip the onboarding redirect. Onboarding is reached from the Dev page. `npm start <name>` starts an
  unseeded profile in `profiles/<name>/` (its own db and userData, created on first use) that redirects
  to onboarding like a packaged build. Make as many as you like; delete a folder to start that one over.
- Packaged behavior differs from dev in four places: the onboarding redirect (APP-3), the default for
  developer features (SET-34), the Dev page's icon gallery (DEV-2) and the Add modal's saved urls
  (APPS-ADD-14).
- Modals are native `<dialog>`s: Escape closes them (a changed form modal asks first, A11Y-31) and the
  page behind is inert.
- Confirm popovers (`ConfirmButton`) open under their button. The destructive action needs a second
  click on the popover's red button; the left button cancels.
- Most forms keep a draft. Nothing is written until Save, and Cancel or Revert drops the draft.
  Exceptions are called out: timeline events, pros/cons, logos, photos, skill years and every Settings
  control write immediately.
- Dates typed into date inputs are local midnight. Tests that cross midnight or run west of UTC are
  where off-by-one bugs show.

## App shell

- APP-1: On launch a splash plays the logo animation, holds the finished logo for at least one second,
  then shows the app. The dark square pops in and the teal one spins into place beside it. As it
  lands it sends out two quick ripples that pass under the other square, and "two weeks" slides out once they
  fade; with reduced motion the finished logo is just there. If loading outlasts the animation, an indeterminate progress bar shows under the
  logo until it finishes. The title strip's logo (APP-4) stays hidden until the splash is gone.
- APP-2: If the initial load fails, the window shows "two weeks could not load your data. See the
  console for details." and nothing else.
- APP-3: Packaged builds redirect to onboarding on launch until its Finish succeeds, so quitting
  partway, even after accepting the terms, brings it back. Dev builds redirect only in a named
  profile (`npm start <name>`).
- APP-4: The window has no native title bar. A strip across the top drags the window and shows the
  logo (left on Windows and Linux, right on macOS). In macOS full screen the strip shrinks and the
  logo moves to the sidebar (APP-18).
- APP-5: Dragging the window closes any open menu or popover.
- APP-6: Theme follows the OS until the user picks light or dark (SET-1, ONB-1), and again after
  picking "System" in Settings. The native window controls recolor with the theme.
- APP-7: Links to websites open in the default browser, never inside the app. Only http, https and
  mailto links open.
- APP-8: Every select opens the app's own list below the field (above it when there is no room), at
  least as wide as the field, with a check on the current choice. Arrow keys, Home and End move through
  it, Enter or Space picks, and Escape or clicking away closes it without closing a dialog it is in.
  App shortcuts don't run while a select has focus.
- APP-25: A select that filters as you type (such as a style's font) shows the text cursor over its text
  and the pointer over its caret. Clicking the caret opens the list, or closes it when open.
- APP-9: A popover that would run off the window's right or bottom edge opens toward the other side
  instead, so it stays fully on screen.
- APP-24: Menus, popovers, select lists and search lists fade in over 0.18 s as they slide 6px away
  from what opened them (up when they open above it) and grow from 96% to full size, and reverse over 0.12 s on closing, when they no longer take clicks and
  keep the rows they had. Right-click menus grow from the pointer without the slide. With reduced
  motion they only fade. The tour's popover opens and closes at once.
- APP-26: Every modal fades in over 0.18 s as it grows from 97% to full size and the page behind it dims,
  and reverses over 0.12 s on closing, when it no longer takes clicks or keys and keeps what it showed. The
  offer accepted dialog fades without growing. With reduced motion they only fade.
- APP-27: In "Interview me", the resume import and the AI chat's settings, picking a model with thinking levels
  slides the level's select in over 0.2 s, and picking one without slides it out, as in Settings (SET-134). The
  limited model warning slides in and out too.
- APP-10: Clicking a sidebar link switches pages at once. The first visit to Applications, Companies,
  a company, Journal, Resumes or Settings shows a pulsing outline of the page (`Loading` status) while it
  draws. The outline appears, without fading in, only once the page has taken 100 ms, and once it
  shows it stays at least 300 ms, then fades out over the page. A page that drew in under 100 ms on its
  last first visit shows directly, as do later visits. A page that has shown never has the outline
  appear over it. On Resumes, the document list shows placeholder rows until the folder has been read,
  and the editor area shows a placeholder tab per tab left open last time (at most five) until the
  editor has loaded and those tabs are back. Both appear on the same 100 ms timing, or at once with no
  blink if the page outline was showing; with no tabs left open the editor area shows "No documents
  open" from the start.
- APP-28: On a page switch the old page goes at once and the new one fades in where it is over 0.16 s, usable
  from the start. One that showed its outline (APP-10) only has the outline fade away.
- APP-11: A page whose code fails to load shows "This page could not load." with "Try again", which
  shows the outline and loads it again. If the documents folder can't be read, the Resumes document
  list shows the error without placeholder rows.
- APP-12: Closing the window (even on macOS, where the app keeps running), reloading it, or
  a renderer crash stops every running AI interview, resume chat and question chat, mid-reply
  included; an interview comes back as in JRN-AI-19. Company research keeps running.
- APP-13: After a renderer crash the window asks "two weeks stopped working." with "Reload
  the window to carry on. Changes that were not saved yet are lost." and "Reload" (default) or
  "Close window".
- APP-14: The app is in English. Dates, times and numbers follow the system language's format when it
  is a kind of English (English (UK) shows "4 Mar 2026"), and US English formats otherwise
  ("Mar 4, 2026"). Counts of a thousand or more show a thousands separator ("1,234 rows"). Text written
  into documents uses US English formats either way.
- APP-15: The window opens in the saved theme from its first frame, with no flash of the other one,
  including a window reopened after the theme changed (macOS, or an app the CLI started).
- APP-16: Controls that run an AI tool are cobalt blue rather than teal, in both themes: "Read with
  AI", "Tailor with AI", "Answer with AI", "Research with AI" and "Research again", "Research
  remaining", "Interview me", "Import from resume", "Read resume", "Suggest mapping", "Rewrite rows
  with AI", "Build", "Send answers", research's "Try again", the interview's "Start interview" (or
  "Start over") and "Send", and the AI chat's quick buttons, "Check claims" and "Send". The
  AI chat switches, the AI chat's message box focus
  ring and the user's message bubbles, the AI's spinners and rewrite progress bar, the "The AI has
  replied" dot, the proposed-edits bar, the "New resume with AI" banner, Tailor steps and the
  interview draft's changed entries are cobalt too. The navigator's "Tailor with AI" and "New resume
  with AI…" menu items are cobalt with a sparkles icon, and so is the review's "Accept all" (in the
  bar and the reply). Other buttons that save or accept what the AI made (Save changes, Save to
  journal, Review) stay teal.
- APP-17: On Windows, hovering minimize or maximize shades it in both themes, whatever the OS theme and
  after switching the theme; close turns red.
- APP-18: In macOS full screen the sidebar's top shows the logo above the job search switcher,
  centered: the mark and "two weeks" when expanded, just the mark when collapsed. Leaving full screen
  moves it back to the title strip.
- APP-19: The app icon (Dock, taskbar, window, installed app, installer) shows which build is running. A
  packaged build with a pre-release version (1.0.0-beta.3) has a blue band reading "BETA" across the foot of
  the icon, a dev build an amber one reading "DEV", and a stable build the plain icon. At 32 px and under
  the Windows and older macOS icons show the band without the word.
- APP-20: A tag beside the title strip's logo, in the icon band's colors, reads "beta" in a packaged
  pre-release build and "dev" in a dev build. A stable build has none. Like the logo it is hidden until the
  splash is gone. In macOS full screen it shows with the sidebar's logo (APP-18), under it when the
  sidebar is collapsed.
- APP-21: Once `Setup.exe` has been installing on Windows for about 4 seconds, a borderless dark window shows
  the logo, "two weeks" and a looping progress bar, like the launch splash (APP-1), until the install is done.
  A faster install and an update show nothing.
- APP-22: The button that saves, adds, creates, restores or answers yes is solid teal with white text in both
  themes, including Save on a con rule. In a dialog that deletes, removes or discards something, that button
  is red instead ("Delete document?", "Remove from templates?"). The timeline's "Mark as happened" is teal;
  "Mark as not happened" is grey. The bars over a document (changed outside, template changes) keep grey
  buttons.
- APP-23: A button named by its text has a visible fill without hovering: grey, light red for a red "Remove", or a
  light tint for a colored one ("Tailor", "Interview me", "Accept"). Bare text is for "Cancel", "Close", "Back",
  "Later", "Not now" and "Dismiss", and for another answer in the same row as a bare "Cancel" or "Later", like
  "Retry" when mapping a shortcut or "Discard" in "Save your changes?". Icon-only buttons have no fill.
- APP-29: (sc-184) A change that saves as it is made and can't be saved shows a notice at the bottom of the
  window, "Your change wasn't saved: <why>", until its "Close" button is clicked or another failure replaces
  it. A switch or picker goes back to what is saved. This covers Settings, the theme (and its button in
  onboarding), the language (the page doesn't reload), switching the job search in the sidebar, a task's
  model and thinking pickers, "Add to dictionary", a company research job's Cancel and Dismiss, and opening
  an application from a company ("The application didn't open: <why>"), a document folder's changes and
  moves, a skill's years on a tag, the chat's settings, and a question's typing that
  can't be saved as its editor closes (a failed save is tried once more then).
  Over an open dialog the notice shows, but its Close works only once the dialog shuts. Forms with a Save
  button show the error beside it instead.

### Sidebar

- NAV-1: Items are Home, Applications, Companies, Documents, "Career Journal" (then Dev while developer
  features are on, SET-34), with Settings at the bottom above Collapse. The current page's item is
  filled. A company's page highlights Companies.
- NAV-2: "Collapse" shrinks the sidebar to icons, with each item's name as its tooltip and
  aria-label. The choice survives restarts (per machine).
- NAV-3: When the user leaves a company's page for another page, the Companies item links back to
  that company. Visiting the companies grid clears it. A deleted company falls back to the grid.
- NAV-4: The job search switcher at the top shows the current search's icon, name and dates ("Since
  Oct 3" while open, "Oct 3 – Dec 1" once ended, the year only when it is not this year). With no
  search it reads "No job search".
- NAV-5: The switcher's menu groups searches under "Ongoing" and "Finished", open ones first, newest
  start first within each. Each row shows dates and "N applications". The current search has a check.
- NAV-6: Picking another search switches the applications list, home stats and tabs to it. If an open
  application has unsaved edits, the unsaved-changes prompt (APPS-TAB-20) runs first and Cancel keeps
  the old search.
- NAV-7: "Manage job searches" in the menu goes to Settings, scrolled to "Job searches".
- NAV-11: With an application goal set, the sidebar shows it under the job search switcher
  on every page: "Today", "This week" or "This month", "count/goal", a progress bar, and "N to go · D
  days left" (D counts today, "1 day left" for one; a daily goal reads "N to go"), or "Goal met!" at
  or over the goal.
  Collapsed it is a ring around the count. Its hover text reads "N of M applications this week" (or
  "today", "this month"). Clicking it goes to Home. With no goal it is hidden; setting or clearing
  the goal slides it in or out.
- NAV-12: Home's item shows how many "Waiting on you" cards there are (HOME-24, uncapped) as
  a badge, hidden at zero, and the item's accessible name reads "Home, N waiting on you". Collapsed,
  the badge sits on the icon's corner and the tooltip reads the same.
- NAV-13: Sidebar items can't be dragged; pressing one and moving the mouse does not pick up a link.
- NAV-14: "Report a bug" sits above Settings (above "Dev tools" in dev builds). Collapsed it is a bug
  icon with "Report a bug" as its tooltip. Clicking it opens the "Report a bug" dialog.
- NAV-15: The dialog offers "Open a GitHub issue", "Copy diagnostics" and "Save as zip", and "Close"
  closes it. Every option carries the app version and whether it is packaged or dev, the OS, its
  version and architecture, and the Electron, Chrome and Node versions. Nothing is read from the
  database. Log lines hold no user data to begin with (DEV-30), and any quoted text, links, emails,
  file paths and ids are replaced (`<quoted>`, `<url>`, `<email>`, `<path>`, `<id>`) and are cut at 300 characters. If the details fail to load,
  the error shows and the issue and copy options stay disabled.
- NAV-16: "Open a GitHub issue" opens the repo's bug report form in the browser with its
  "Diagnostics" field filled in. It carries no log lines and stays under 8,000 characters.
- NAV-17: "Copy diagnostics" copies the diagnostics and, under "Recent log:", the last 50 log lines,
  then shows "Diagnostics copied.". If the clipboard refuses it shows "Couldn't copy. Save as zip
  instead.". It needs no browser.
- NAV-18: "Save as zip" opens a save dialog starting in Downloads as "two weeks bug report.zip".
  The zip holds `diagnostics.txt`, `main.log` and, when there is one, `main.previous.log` (each
  log's last 10,000 lines). Saving shows "Bug report saved."; cancelling shows nothing.
- NAV-19: Once an update has downloaded (Windows, and macOS when the app is in Applications), "Restart to update" sits above "Report a bug", with
  "Quits two weeks and installs the update" as its tooltip; clicking it quits and installs the update.
  On Linux, or on macOS outside Applications, once a newer release is found, "Update available" sits there instead and opens
  the release's GitHub page in the browser; its tooltip reads "Version <version> is available. Opens its
  download page." Collapsed, each is an arrow icon named by its label. Neither shows while checking,
  after a failed "Check for updates", or in a dev build.
- NAV-20: In a window too short for every item, everything below the divider (the page links through
  "Collapse") scrolls, while the job search switcher and goal stay put. Expanded, it has the
  system's scrollbar; collapsed, it scrolls without one.
- NAV-21: The switcher's menu opens and closes as APP-24, but slides out sideways from the button.

### History navigation

- NAV-22: On a page switch the old item's teal fades out and the new one's fades in over 0.2 s.
- NAV-8: Back and forward walk the in-app page history: mouse buttons 4 and 5, the keyboard's
  Back/Forward keys, and the `navigation.back`/`navigation.forward` shortcuts (Alt+Left/Right, Cmd+[
  and Cmd+] on macOS).
- NAV-9: Leaving the applications page with unsaved edits runs the unsaved-changes prompt; Cancel
  stays on the page.
- NAV-10: After finishing onboarding, Back does not return to it.

## Onboarding

Four steps with a "Step N of 4" counter and a progress bar. Back is hidden on the first step. Steps
slide in the direction of travel.

- ONB-1: Welcome shows the two weeks logo, "Welcome" and "Let's get you hired." The button reads "Get
  started", with the theme toggle on the opposite side in place of Back.
- ONB-38: The language list of SET-110 sits beside the theme toggle on the first step. Picking one there also
  rewords the default statuses the user hasn't renamed.
- ONB-39: With German, Spanish or French picked, the first step shows the note of SET-112 at the
  bottom of the step, above the line over the buttons. In English it shows no note.
- ONB-40: The line over the buttons stays at the same height on every step, in every language.
- ONB-2: Terms. Next is disabled until "I accept the terms" is checked. "Read the terms" expands the
  terms and a license summary. A "Share anonymous usage data" switch is optional, on by default, and
  reads "Crash reports go to Sentry, and which features you use and which job sites your listings come
  from go to Aptabase. Nothing that identifies you, and none of your notes, contacts or resumes. You can
  turn it off in Settings."
- ONB-3: Leaving the terms step saves acceptance right away (before Finish). Re-running onboarding
  keeps the original acceptance date and shows the usage data switch as last saved.
- ONB-5: First job search: "I started looking on" date (required, today or earlier; a future date
  shows an error).
- ONB-6: "Set an application goal" switch reveals a count (1 to 999, default 10) and a period (day,
  week, month). Next is disabled with an invalid count while the switch is on.
- ONB-7: "Mark quiet applications as ghosted" switch reveals "Mark as ghosted after" days (1 to 365,
  default 30) with 14, 30 and 60 day presets. Next is disabled with an invalid value while on.
- ONB-8: AI features: "Use AI features" switch, with nothing under it. The button reads "Finish".
- ONB-9: Finish saves the user fields and creates a job search named "<Mon YYYY> search" from the
  start date, makes it current and goes to Home. If a job search already exists, Finish sets that
  one's start date and makes it current instead of creating another.
- ONB-10: A failed save shows "That could not be saved. Check the console and try again." and stays
  on the step.
- ONB-11: Re-running onboarding (dev) prefills every field from the saved user, and the start date
  from the current job search.
- ONB-12: Onboarding does not ask for name or email; those are set in the journal profile.
- ONB-13: "Use AI features" starts off. Turning it on checks for installed AI tools (ONB-43) and
  shows a card under "Pick an AI provider" for each installed one, with
  its version. The saved provider is preselected if installed, else the first installed one.
- ONB-43: While the check runs, rings ripple out above "Looking for AI tools on this computer…"; "Pick an AI
  provider" isn't shown yet. It shows for at least 1.2 s, then the cards come in one after another. With
  reduced motion one still ring fades in and out, the cards come in together and the check shows no longer
  than it takes.
- ONB-14: With none installed it reads "No supported AI tools found. Install one of these, then check
  again." over a list of every supported provider, each linking to its install page, and shows "Check
  again". Finish is disabled while AI is on and no installed provider is
  picked.
- ONB-15: Finish saves the picked provider. Picking a different provider than the saved one resets
  both model choices to the provider's defaults.
- ONB-16: In dark mode the primary button's label is white, as in light mode, so an enabled "Get
  started", "Next" or "Finish" never reads as disabled.
- ONB-17: When the picked provider is installed but not signed in, the sign-in card of SET-66 shows
  under the provider cards. Signing in there checks for AI tools again. Finish isn't held by it.

### Guided tour

- ONB-18: After a successful Finish, Home opens with "Take a quick tour?" centered over a dimmed page,
  with "Not now" and "Show me" ("Show me" has focus). Clicks behind it do nothing and Tab stays inside it.
  It shows once per Finish; "Not now" or Escape closes it and it doesn't come back on its own.
- ONB-19: "Show me" starts the tour. Each stop dims the window except the element it points at, with a
  popover beside it: "N of M", a title, a sentence, "Back" (not on the first stop), "Next" ("Done" on the
  last) and an icon button labelled "End tour". Next has focus; on a stop that waits for a click
  (ONB-28) there is no Next and the popover itself has focus.
- ONB-20: Stops in order: the whole Home page; the Applications list of summary cards with "Add" below it, lit from the cards' left edge to Add's right (short of the scrollbar), 1rem wider on each side, and down off the window's bottom (waits on "Add", ONB-28); in the new
  application dialog, "Listing URL" and then "Company"; the details pane of the example's application
  that is only saved, scrolled to its timeline (waits on "Add event", ONB-28); its new event form (ONB-33); the applications board (ONB-42); the whole Companies page
  (waits for a company,
  ONB-28); that company's page; its "Research with AI" button (only when company research can run, SET-44); the
  whole Documents page; the open document's "AI chat" button (only with AI features on); the whole
  "Career Journal" page; the first job's "Interview me" (only with AI features on). The tour opens each
  page itself, and the dialog or a company's page (the first company) when Back or Next reaches them
  without the user's click. Leaving the dialog's stops for an earlier stop closes the dialog.
- ONB-22: A stop whose element doesn't appear within 3 seconds is skipped, in the direction of travel;
  Back with nothing earlier to show stays put.
- ONB-44: In a window too narrow for a company's two columns, the "Research with AI" stop switches
  the company's page to its "Profile" tab, so the stop shows rather than being skipped. (sc-782)
- ONB-23: Escape or "End tour" ends it; Enter, Right arrow or Next steps forward; Left arrow or Back steps
  back. Tab stays inside the popover. App shortcuts don't run while the tour has focus.
- ONB-24: Clicks outside the popover do nothing while the tour runs, except on what a waiting stop asks
  the user to click (ONB-28).
- ONB-25: In a small window the popover stays fully on screen, flipping above or to the other
  side of its element as APP-9 describes. A card placed over part of the page (ONB-34) never flips;
  one in the middle moves just far enough to stay on screen and off the button it asks for, unless no side
  of the button has room. One wider than what it goes over (the collapsed list, APPS-CARD-14) spreads
  away from the lit area, and goes above it when that isn't enough and there is room;
  "Interview me"'s stays on screen because the stop scrolls the button to the middle of the page.
- ONB-26: A stop taller than the window is lit only where it is on screen, and its popover sits inside
  the lit area's bottom-left corner when there is no room above or below it.
- ONB-27: While the tour runs, the app shows "Example search" instead of the user's data: six
  applications at made-up companies (steps this week, after it and in the past), and two jobs in the
  Journal. The sidebar's search menu shows it too. When the tour ends, however it ends, the user's own
  searches, applications, companies and journal come back, with no example rows or tabs left anywhere.
  Nothing in the example is saved.
- ONB-28: The Applications "Add" stop, the "Add event" stop and the Companies stop wait for the user:
  clicks reach that button, or the company list, and nothing else. Pressing it, or picking a company,
  moves the tour on to the next stop by itself. Enter or Right arrow in the popover does the click for
  them: the button, or the first company in the list.
- ONB-29: The "Listing URL" stop reads "Paste the link to a job listing here and two weeks will try to
  fill in the details for you. From there, you or an AI assistant can edit them." with AI features on,
  and ends "From there, you can edit them." with them off.
- ONB-30: The new application dialog's stops show their popover above the dialog, and nothing in the
  dialog takes a click while they show. Ending the tour on one leaves the dialog open, empty.
- ONB-31: The example's companies open with their profile already filled in (a site and a job board
  with 8 openings), and their page shows no lookup error.
- ONB-32: While the tour runs, the Documents page shows an example folder instead of the user's: it
  fills with the starter templates (RES-27) and opens the resume with its PDF. When the tour ends, the
  user's own documents and open tabs come back, and the example folder and its history are deleted.
  Nothing is written to the user's resume folders.
- ONB-33: The new event stop shows the timeline's new event form with "Applied" already picked, and
  nothing in it takes a click. Moving off the stop, either way, or ending the tour on it closes the form
  without adding the event. Reaching it with Back or Next opens the form itself. The timeline's top is
  scrolled into view on this stop and the one before.
- ONB-34: Some cards sit over part of the page instead of beside what is lit: Home's at the page's right
  edge, halfway down; the Applications "Add" stop's in the middle of the details pane; both event
  stops' in the middle of the application list, or beside it when it is collapsed (ONB-25); the company page stop's in the page's bottom-right
  corner; the "Research with AI" stop's beside the button on its left, centered on it; "Interview me"'s above the button.
- ONB-35: Each stop outside the new application dialog lights the sidebar item of its page too: Home,
  Applications, Companies (also on a company's page), Documents, "Career Journal", lit exactly in its own
  pill shape with no padding around it. In a window too short for the whole sidebar, that item is
  scrolled into view.
- ONB-36: The tour's popover has a 2px border in the brand color.
- ONB-37: What the tour asks the user to press is ringed: two rings in its shape (on the page, with corners at least as
  round as a card's) keep growing out of it and fading. That is "Next" ("Done") on every stop that has one,
  "Add" and "Add event" on the stops waiting for them, and on the Companies stop the first company card or row
  (Lumen Robotics in the example), though any company still moves the tour on. With reduced motion, one
  still ring marks each instead.
- ONB-41: The rings stay whole: near the window's edge they grow only as far as 2px short of it ("Add" on
  Applications), and "Add event" is scrolled far enough down that its rings clear the line above it.
- ONB-42: The board stop, after the new event form: the Applications page switches to its board (Board)
  with the example's applications in their status columns, lit whole, and the popover at the board's
  bottom right reads "Board view": "Prefer columns? The view switch next to the search box turns the
  list into a board with a column for each status. Drag a card to a new column as the application
  moves along." It is look-only, like every stop. Back returns to the list and the new event form;
  Next goes on to Companies.

## Home

- HOME-32: Top to bottom the page holds the goal band (with a goal set), the week board, "Waiting on you" beside
  "After this week", "Other work search activity", then "This search so far".
- HOME-2: All numbers on the page cover the current job search only.
- HOME-8: The goal band reads "Today", "This week" or "This month" for the goal's period,
  then "· N to go", or "· Goal met!" at or over the goal, with "count/goal" at its right end. A goal of
  20 or fewer shows one pip per application, filled for each one sent; a larger goal shows one bar.
- HOME-54: An application counts as sent on Home and in the sidebar's goal as soon as it is added
  as "Applied" or gets an Applied step dated now, in the app or from the command line. (sc-831)
- HOME-9: With no goal the page has no goal band; the week board is first.
- HOME-33: The week board has a column for each day of the current week, Monday first, headed
  by the short weekday and the day of the month. Today's column is headed "Today" and outlined; earlier
  days are dimmed. In a narrow window the board scrolls sideways.
- HOME-34: A day's column lists its dated steps in timeline order (status icon and name,
  "<title> · <company>", and the time when the step has one, TL-29), then the applications sent that
  day (HOME-4's day) as job title over company, "Unknown company" without one. Saved-kind steps are
  left out, and so is the Applied-kind step the application was sent on; a later Applied step shows as
  a step. A step from today on that has not happened (TL-3) and whose time has not passed is tinted.
  Hover text is "<step> · <title> · <company>" on a step and "Sent · <title> · <company>" on a sent
  application.
- HOME-35: A column shows up to six entries, then "and N more", which shows the rest of that
  column when clicked. Clicking an entry opens that application's tab and goes to Applications.
- HOME-36: Today's column has an "Add" button that goes to Applications and opens "Add an
  application" there, asking first when the search is finished (APPS-ADD-21).
- HOME-24: "Waiting on you" shows one card per item: offers to decide on, then steps to
  confirm, then follow-ups. With none the section is hidden and "After this week" takes the full width.
- HOME-26: An "Offer to decide on" card is an application whose current step is Offer-kind,
  oldest first, with that step's icon, "<title> · <company>" and "Since <date>".
- HOME-27: A "Did this happen?" card is a step on an open application dated before today, or
  timed earlier today, that has not happened and was never marked either way, oldest first, with
  "<step> · <title> · <company>" and its date. With auto-complete on there are none.
- HOME-37: A "Did this happen?" card has "Yes" (primary color) and "No" buttons that mark the
  step happened or not happened; their accessible names read "Yes, <step> · <title> · <company>
  happened" and "No, <step> · <title> · <company> did not happen". Either removes the card. A failure
  shows the error under the cards.
- HOME-25: A "Follow up" card is an application whose current step (APPS-HDR-9) is
  Interview-kind and that would ghost (BG-1) after 7 days of quiet, or half the ghost days when that is shorter, longest
  quiet first, with "<title> · <company>" and "No response in N days". An application with no reply
  since Applied is left out, since there is usually no one to follow up with. With ghosting off it
  still uses 7 days; with ghosting after 1 day there are none.
- HOME-40: A "Follow up" card has a "Followed up" button (primary color, accessible name
  "Followed up on <title> · <company>") that adds a done, all-day, Follow-up-kind step dated today to
  the application, titled "Followed up on <step>" after the interview step waiting on a reply (its
  title, else its status), and does not open it. Its status, icon and color are the user's first
  Follow-up-kind status option's, else "Followed up" with the reply icon in slate. That counts as
  activity, so the card goes and comes back only after another full wait with no reply. A failure
  shows the error under the cards.
- HOME-28: Up to eight cards show, then "and N more", which shows every card when clicked.
  Clicking a card opens that application's tab and goes to Applications.
- HOME-10: "After this week" lists up to five dated steps from next Monday on that have not
  happened (TL-3), soonest first. Undated steps never appear. Each row shows month/day, status icon and
  name, "<title> · <company>", and the weekday (or "Tomorrow"), plus a time when the step has one
  (TL-29).
- HOME-12: With nothing after this week the card stays and reads "Nothing scheduled after this
  week.", centered.
- HOME-11: Clicking an "After this week" row opens that application's tab and goes to
  Applications.
- HOME-23: Each "After this week" row has an icon-only "Add to calendar" button and "Choose a
  calendar" chevron that work as TL-33 to TL-35. Entries on the week board have none.
- HOME-29: "After this week"'s header has an icon-only "Export events" button whenever any application in the
  active search has a dated step, past ones included. It opens "Export events" with "Upcoming events"
  (the default: every dated step from today on that has not happened, TL-3), "All events" (every dated step, past and done
  ones included) and "Date range". Each open starts on "Upcoming events". Date range shows "From" and
  "To", reset on each open to today and 30 days on,
  and keeps steps on any day from From through To, past days included.
- HOME-30: The dialog reads "1 event" or "N events" for the choice, "No events to export." when there
  are none, "Pick both dates." when a range date is blank and "The end date is before the start
  date." when To is before From; "Export" is disabled in each of the last three.
- HOME-31: "Export" always asks where to save one .ics ("Export events", default name "two weeks
  events.ics"). Cancelling leaves the dialog open; saving closes it and the card reads "Exported N
  events." ("Exported 1 event.") until "Export events" is opened again or the search's applications
  change. Each event keeps the id and sequence of its single export (TL-37),
  so re-importing updates rather than duplicates. Steps deleted while the dialog was open are left
  out; if none remain the dialog reads "There are no events to export.", which clears once the
  choice or a range date changes.
- HOME-13: The page updates once a minute, so a step whose time passes loses its tint and
  the board moves to the new day at midnight.
- HOME-38: "This search so far" is captioned "N applied · N interviews · N offers · N
  companies", singular for one: applications with an Applied-kind step dated today or earlier, or
  undated; applications with any Interview-kind step; with any Offer or Accepted-kind step; and
  distinct companies among the applied ones. Each counts applications, not steps.
- HOME-39: With fewer than 5 applications sent, the section reads "Stats show here
  once you've sent 5 applications." in place of its four cards.
- HOME-41: "This search so far"'s header has a "Work search report" button at its right end
  whenever the active search has an application or a logged activity (HOME-49). It opens "Work search report", with "From" and
  "To" date fields reset on each open to the Sunday and Saturday of the week before this one.
- HOME-42: An activity is a step that has happened (TL-3), dated on a day from From through
  To and not after today, of any kind but Saved, Rejected, Withdrawn and Ghosted; steps of no kind
  count. A logged activity (HOME-49) dated from From through To and not after today counts too. The dialog lists every Sunday-to-Saturday week the range touches as "<first day> – <last
  day>" (only the days in the range) with "1 activity" or "N activities", weeks with none included,
  then "N activities over W weeks" ("1 activity", "1 week").
- HOME-43: The dialog reads "No activities in those dates." when there are none, "Pick both
  dates." when a date is blank, "The end date is before the start date." when To is before From and
  "Pick a range of two years or less." past 731 days; "Save PDF" is disabled in each and the week
  list is hidden in the last three.
- HOME-44: With both dates picked and no range problem (HOME-43), the dialog adds "1 step
  with no date is left out. Give it a date to include it." ("N steps with no date are left out. Give
  them a date to include them.") for the search's undated steps of an activity kind (HOME-42) that
  are marked happened, or marked neither way while auto-complete is on, wherever the range falls.
- HOME-45: "Save PDF" asks where to save one PDF ("Save work search report", default name
  "Work search report <From> to <To>.pdf" with yyyy-mm-dd dates, starting in Downloads). Cancelling
  leaves the dialog open; saving closes it and the header reads "Saved a report of N activities."
  ("Saved a report of 1 activity.") until the dialog is opened again or the search's applications
  change. A failure shows its message in the dialog until a date changes.
- HOME-46: The PDF is landscape US Letter, titled "Work Search Activity Report", with the
  user's name as "Claimant" when the profile has one, the "Period", and a "Summary" such as "6
  activities over 2 weeks: 3 applications submitted, 2 interviews, 1 follow-up". Each week is headed
  "Week of <Sunday> – <Saturday>" with its count, a note of the days covered when the range holds
  only part of it, and "No work search activities recorded for this week." when empty. Each page's
  foot reads "Generated <date> by two weeks from the claimant's own job search records." and "Page
  N of M".
- HOME-47: A week's table has one row per activity, oldest first, under "Date", "Activity",
  "Employer and contact details", "Person contacted", "How contacted", "Position sought" and "Result
  so far". Activity is "Application submitted", "Interview", "Follow-up", "Offer received",
  "Counteroffer" or "Offer accepted" by the step's kind, or the step's status when it has no kind,
  with the step's title (else its status, when that says more than the kind) and its location,
  unless that is a link, under it. Employer is the listing's company (else its agency, else "Unknown employer") with "Through
  <agency>", the listing's office address (else its location), the phone (CO-42) and site of the
  company (else the agency) and the listing's link. Person contacted lists the application's people with their role (else job title), email and
  phone. How contacted is the step's own "How contacted" (TL-42) as "In person", "Phone", "Email",
  "Mail" or "Online"; unrecorded, it reads "Online" for an Applied step on a listing with a
  link or a step whose location is a link, and is blank otherwise. Result is where the application stands now: "Awaiting
  response", "Interviewing", "Offer received", "Negotiating offer", "Offer accepted", "Not
  selected", "Withdrew", "No response", "Not applied yet" (a Saved step is current), the current
  step's status when it has no kind, or blank with no current step. It is the standing when the
  report is made, not at the end of the range.
- HOME-48: The report never names a deleted application, step, company, office or contact.
- HOME-49: "Other work search activity" lists the active search's logged activities, newest first, each
  as its date ("Tue, Nov 10"), name and type. It shows the 5 newest with "Show all N" under them when
  there are more, which toggles to "Show fewer". With none it reads "Log job fairs, workshops and
  classes for your work search report." Logged activities don't show on the week board or count toward
  the goal or stats.
- HOME-50: The + button (labeled "Log activity") in the section's header opens "Log activity" with "Type" (Job
  board, the default, Job fair, Networking, Referral, Job search workshop, Reemployment service,
  Skills development, Other activity) and a line under it saying what the type covers, "Name"
  (placeholder "Denver Tech Job Fair, Posted resume on Indeed"), "Date" (today), "How contacted
  (optional)" (as TL-42), "Place or link (optional)", "Person or confirmation number (optional)" and
  "Notes (optional)" ("Printed on the work search report: what you did or learned."). Clicking a
  listed activity opens it as "Edit activity" with a trash button ("Delete activity") that asks
  "Delete this activity?" with "Keep" and "Delete". Saving with no name reads "Give it a
  name.", with no date "Give it a date."; Cancel drops the changes, and Escape does after asking when
  there are any (A11Y-31).
- HOME-51: Logging and deleting an activity can be undone (UNDO); an edit can't. Deleting a
  job search deletes its activities, and restoring it brings them back.
- HOME-52: A logged activity's report row reads its type under Activity ("Job fair") with its
  notes under it, its name under Employer with its place, or its link when the place is a web
  address, under it, the person or confirmation number under Person contacted, its How contacted
  (else "Online" for a link, else blank), and no position or result. It sorts with the steps by day,
  and the summary counts each type ("2 job fairs") after the application kinds, with Other activity
  joining "other activities".
- HOME-53: While the activity dialog saves or deletes, "Cancel" is disabled and Escape does nothing,
  so a failure shows its error in the dialog. A save or delete that lands closes the dialog even if
  the list's re-read after it fails.
- HOME-4: Activity chart counts applications by the day of their earliest Applied step.
  Ranges are 5d, 10d, 30d (default) and All. Empty days show as gaps on a real time axis.
- HOME-5: "All" switches to weekly bars (weeks start Monday) when the span is over 60 days. Bar labels
  then read "Week of <date>".
- HOME-6: The summary reads "N applications in the last D days · X.X per day", or "N applications all
  time" for All. One application is singular.
- HOME-7: Hovering or focusing a bar shows its count and date. The y axis labels 0 and an even top
  value.
- HOME-14: "Pay spread" is a 10-bar histogram of each application's yearly pay (the Pay sort's figure,
  APPS-HDR-6), saved ones included. The summary reads "N applications · median $X/yr". Hovering or
  focusing a bar shows its count and range.
- HOME-15: Pay spread shows one currency: Settings' currency, else the one most applications state. Pay
  with no currency is in other currencies unless no package names one. Under the chart: "N without pay listed" and "N in other
  currencies left out (showing <code>)", each only when nonzero.
- HOME-16: With a pay target set (SET-45) a dashed line marks it, the axis widens to include it, and
  "Your target: $X" shows under the chart.
- HOME-17: With no pay: "No applications with pay yet." With 1 or 2: "Add pay to at least 3
  applications to see the spread."
- HOME-18: "Responses" shows the response rate (applications with an Applied step that also have an
  Interview, Offer, Accepted or Rejected-kind step) with "N of M applications got a reply", and the
  median days from Applied to the first such step with "across N replies". Ghosted, withdrawn and
  silent applications count as no reply. A step logged before its date counts from when it was logged.
- HOME-19: With no replies the median side of Responses reads "No replies yet."
- HOME-20: "Skills in demand" shows up to 30 skills, alphabetical, from listings with any step past
  Saved, sized by how many listings name each (matched case-insensitively). Hover text "N of M
  listings".
- HOME-22: With fewer than 5 such listings naming any skill: "Add skills to at least 5 applications to
  see which come up most."

## Applications page

Left: the header's search box over a column of cards and an Add button. Right: the header's sort and
filters over the tabbed details panes. The header's view switch swaps both for a board (Board).

### List header (search, sort, filter)

- APPS-HDR-1: Search ("Search title or company") matches every whitespace-separated term,
  case-insensitively, against the job title and company name together.
- APPS-HDR-2: Escape in the search box clears it. An x button clears it too and shows only when there
  is text.
- APPS-HDR-3: Sort options: Last Update (default), Pay, Upcoming, Pros/Cons. Clicking the active sort
  flips its direction; the chevron rotates. Picking another sort resets to its natural direction.
- APPS-HDR-4: Natural directions: Last Update newest first, Pay highest first, Upcoming soonest first,
  Pros/Cons highest score first. Applications missing the value sort last in both directions.
- APPS-HDR-5: Last Update is the newest change to the application, its listing, its pay packages or
  its steps. Starring, pros/cons and deleting a step do not move it.
- APPS-HDR-6: Pay sorts by the summary package's yearly figure (APPS-CARD-4), ranking only pay in the
  pay spread's currency (HOME-15). Pay in another currency, or naming none when that currency is set,
  follows it in list order, then applications with no pay, in either direction. Upcoming sorts by the soonest dated step from the start of today, happened or not.
- APPS-HDR-7: "Favorites" shows only starred applications. Its tooltip reads "Only favorited applications".
- APPS-HDR-8: "Saved only" shows only applications whose every step is a Saved-kind step. Its tooltip
  reads "Only applications with nothing past their Saved step".
- APPS-HDR-9: "Statuses · N selected" opens a checklist of statuses: the user's status options, then
  any status an application currently sits at that is not an option. An application is filtered by its
  current status: its last step, in timeline order, that has happened and is not Follow-up-kind,
  so a follow-up leaves it at the step it chased. Follow-up-kind options are not in the checklist.
  Matching is by lowercased text.
- APPS-HDR-10: By default applications whose current status counts as Rejected or Ghosted are hidden,
  whatever the status is named (a "Declined" of kind Rejected too), and the statuses of those kinds are
  unchecked. Checking or unchecking one status keeps the others as they were shown, in every job search.
  A status is unchecked when any application at it is hidden; checking it shows them all. "Show all" checks
  everything; "Default" restores the default. A new status shows without opting in.
- APPS-HDR-11: An application with no happened step always shows, whatever the status filter.
- APPS-HDR-12: Search, sort and filters last for the session only (reset on restart). They are shared
  across job searches.
- APPS-HDR-13: Any change to search, sort or filters scrolls the list to the top.
- APPS-HDR-14: When the header row does not fit, it goes compact: search stays, and a "Sort & filter"
  toggle shows the rest on a second row. Widening the window back restores the single row.
- APPS-HDR-15: The active sort's hover text gives its current order and what a click does ("Highest
  pay first. Click for lowest first."); it changes when the direction flips. An inactive sort's hover
  text gives the order it starts in ("Highest pay first"). Hover nouns: Last Update "update", Pay
  "pay", Upcoming "step", Pros/Cons "pros/cons score".
- APPS-HDR-16: Each sort button's accessible name includes its direction, e.g. "Pay (highest first)".
- APPS-HDR-17: Whether "Sort & filter" is open is kept across page changes and restarts, for the list and the
  board together, and while a wide window shows the single row. It starts closed.

### Cards

- APPS-CARD-1: The list shows only the current job search's applications. Empty states: "No
  applications yet." and, when filters hide everything, "No applications match."
- APPS-CARD-2: Title, or "Untitled application". Company name, or italic "Unknown company".
  "via <agency>" when the listing has a hirer. With a company, its logo (or its monogram, CO-5) shows
  at 40px on the card's left, beside the title and company; "Unknown company" cards have none.
- APPS-CARD-3: A pay line shows base pay and total, tagged "Offer" when it came from an offer (listing
  pay has no tag). The total is the package's yearly override when it has one (COMP-15), shown even
  beside a yearly base.
- APPS-CARD-4: Summary pay falls through: the latest happened event's pay from the company (a counter
  is skipped), then the listing's stated pay. A package with no figure and no yearly override falls
  through.
- APPS-CARD-5: With any pros or cons: "N pros · N cons · Score +N", score green above zero, red below.
- APPS-CARD-6: A mini timeline shows the last two happened steps and the next two not yet happened, in
  timeline order. With no steps it reads "No timeline events yet." A step's full status is its hover
  text; hovering doesn't resize it. The mini timeline is not clickable.
- APPS-CARD-7: The star toggles favorite without opening the card. aria-label reads "Add to favorites"
  or "Remove from favorites". A failed toggle shows the error as its tooltip.
- APPS-CARD-8: Border: solid for the focused tab's card, faint for other open tabs, none otherwise.
- APPS-CARD-9: Click opens the application as the preview tab. Ctrl/Cmd+click, middle-click and
  double-click open it pinned.
- APPS-CARD-10: A card can be dragged onto the tab strip, a details pane or the split zone (see Tabs).
- APPS-CARD-11: The list scrolls the focused tab's card into view on load and whenever focus changes.
- APPS-CARD-12: The scroll-to-top button appears once the list is scrolled past half its height.
- APPS-CARD-13: With no job search at all, the list reads "No job search yet." with a "Start a job
  search" button in place of the import link. It makes a default search (APPS-ADD-22) and makes it
  current; a failure shows the error under the button.
- APPS-CARD-14: A "Card size" dropdown left of the search box, an icon with the picked size as its tooltip, offers
  "Large cards" (the default), "Compact cards" (APPS-CARD-18) and "Logos only". "Logos only" collapses the cards
  to a rail of company logos (a building icon with no company), with a plus in place of "Add" under them. When filters
  hide everything, the rail shows a magnifying glass with
  the tooltip "No applications match." The rail scrolls without a scrollbar. A logo's tooltip and accessible name read "<title> — <company>", or the
  title alone; it opens, pins, drags and is bordered as its card is (APPS-CARD-8 to APPS-CARD-10). The choice is
  kept per machine.
- APPS-CARD-15: With no application open the list is never collapsed and the dropdown has no "Logos only".
- APPS-CARD-16: When the page is too narrow for the cards beside a usable details pane (under 768px for large cards,
  so a window under about 1000px with the sidebar expanded; under 648px for compact ones), the list starts as logos
  whatever the choice in APPS-CARD-14. Picking a size of card that doesn't fit there gives the cards the whole page and
  hides the details, unsaved edits kept, until
  an application is picked or added, or "Logos only" is picked. Until then the tab shortcuts do nothing
  and cards have no pane to be dragged to. With no application open the cards have the whole
  page. Widening the window goes back to that choice. A size of card picked in a narrow window becomes the choice; "Logos only"
  picked there does not.
- APPS-CARD-17: Picking a size, and picking a card in a list that has the page to itself,
  slides the list's edge over 0.2 s. As it closes to logos, each card shrinks into its logo while its text fades. It switches at once when the window is
  resized, when the card picked is the first application open, and with the system's reduced motion setting.
  Between large and compact cards, each card also grows or shrinks to its new height.
- APPS-CARD-18: A compact card shows only the logo, title, company (with "via <agency>") and pay line: no star, pros and cons or
  timeline. It is shorter than a large card, and the list is 280px wide instead of 400px. A company's page always
  shows large cards.

### Board

- APPS-BOARD-1: The header has a "View" switch after the search box, with "List" and "Board" as icon
  buttons named by their tooltips. "Board" replaces the cards column and the details panes with the
  board; "List" brings them back. The choice is kept per machine. Leaving the list first asks about each
  tab's unsaved edits (APPS-TAB-20) and stays on the list at the first Cancel.
- APPS-BOARD-2: The board has a column per status, in the status checklist's order (APPS-HDR-9) until
  a column is moved (APPS-BOARD-19): the
  user's status options, then any status an application sits at that is not an option. A column's header
  shows the status's icon in its color (a dot when it has no icon), its name and its number of cards.
  An application is in the column of its current status (APPS-HDR-9). A column with no cards reads "No
  applications". Applications with no happened step are in a first column, "No status", which shows
  only when there are any.
- APPS-BOARD-3: The header's search, sort and filters apply to the board as to the list (APPS-HDR-1 to
  APPS-HDR-12), except "Saved only" (APPS-HDR-8): the board's header has no such button, and one left on
  in the list does not filter the board. Cards in a column are in the sort's order. A status unchecked in "Statuses" has no
  column unless a shown application sits at it, so by default there are no columns for Rejected- and
  Ghosted-kind statuses (APPS-HDR-10). Any change to search, sort or filters scrolls every column to
  its top.
- APPS-BOARD-4: A board card shows what a list card does (APPS-CARD-2 to APPS-CARD-5, APPS-CARD-7)
  without the mini timeline, and has no border for open tabs.
- APPS-BOARD-5: "Add", with a plus, after the view switch opens the Add dialog, as Mod+N does. The new
  application opens in the modal (APPS-BOARD-6).
- APPS-BOARD-6: Clicking a card, or Enter or Space on it, opens the application in a modal holding its
  details as a tab shows them (Application details, Timeline, Pay over time, People, Pros and cons,
  Documents, Application questions), with a "Close" x button after Delete. The modal is centered in the
  window and its sections fill its width, with no gap at the right. The modal is named for the
  job title, or "Untitled application". The list view's tabs are not changed.
- APPS-BOARD-7: "Close", Escape and a click outside the modal close it. With unsaved edits they run the unsaved-changes
  prompt first (APPS-TAB-20, APPS-TAB-21); Cancel, or a Save that fails, keeps the modal open. An Escape
  that closes a select list, a popover, the event form or the new question field inside the modal does
  not close it, nor does a click outside that closes a select list or popover, or a drag from inside the modal
  let go outside it. Deleting the application (APPS-DET-3), here or outside the window, closes the modal, and
  focus goes to the next card on the board, else the one before, else "Add".
- APPS-BOARD-8: In the modal the "Save application" shortcut (Mod+S unless remapped) saves the details
  as the header's Save does, and the modal stays open. Undo and Redo (Mod+Z, Mod+Shift+Z unless
  remapped) work there as on the page (UNDO-1), outside text fields.
- APPS-BOARD-9: With the board showing, an application opened from Home or a company page opens in
  the modal. An undo or redo with the modal closed does not open it.
- APPS-BOARD-10: During the guided tour the page shows the view each stop is on, whatever the choice:
  the list, and the board for the tour's board stop (ONB-42). The choice is back when the tour ends, and
  the view switch changes neither while the tour runs.
- APPS-BOARD-11: With no job search, or none of its applications, the board shows the list's empty
  states (APPS-CARD-1, APPS-CARD-13) in place of columns.
- APPS-BOARD-12: Columns are 18rem wide. A board wider than the page scrolls sideways, and each column
  scrolls its own cards.
- APPS-BOARD-13: A card can be dragged onto another status's column, which outlines in teal under it.
  The column the card is in, and "No status", take no drop. What the drop does is APPS-BOARD-17 and
  APPS-BOARD-18. There is no keyboard way to move a card; the modal's timeline does it.
- APPS-BOARD-17: A drop opens "Move “<title>” to <status>" with the timeline's "New event" form (TL)
  without its own heading and buttons, filled in with the column's status, today's date and "Happened:
  Yes". Under it a footer that stays put while the form scrolls holds a checkbox "Don't ask again, just
  set the status" at the left and "Cancel" and a primary "Add event" at the right; "Add event" is
  disabled with no status. When the application has a step dated after today the date starts
  empty, so the event goes last on the timeline and is its current status. "Add event" adds the event
  and the card moves; "Cancel" or Escape adds nothing. An Escape that closes an open list or the icon
  picker leaves the dialog open, and Escape does nothing while the event is being saved. An event that can't be saved shows its error in
  the dialog. Once the event is saved the dialog closes; if a new status then can't be added to the
  options, or the resume can't be marked sent, the board's bottom corner says so ("The event was
  saved, but …"). With the checkbox ticked on "Add event", later
  drops add the event as the form would open (dated today with no time, happened, no title, pay or
  note) without the dialog; one that fails shows its error at the board's bottom corner until the next
  drop. The header's "Ask on drop" switch (tooltip "Set up the event when a card is dropped on another
  column") is off then, and turning it on brings the dialog back. The choice is kept per machine. The
  new event can be undone (UNDO-2), and one of Accepted kind shows the offer-accepted dialog.
- APPS-BOARD-18: A drop on a Saved- or Applied-kind column, when the application already has a
  happened step with that status and events after it, opens "Move “<title>” back to <status>?" instead:
  "N events come after <status> on its timeline. Remove them, or keep them and add a new <status> event
  at the end?" ("1 event comes after …"), with "Cancel", "Add a new event" and a red "Remove N events".
  Remove deletes every event after that step, happened or not, and one undo brings them all back.
  "Add a new event" goes on as APPS-BOARD-17. "Remove N events" has a trashcan icon. Escape
  does nothing while they are being removed. A failed removal shows its error in the dialog and removes
  none of them. When the events after that step are no longer the ones counted, or the step is gone, it
  removes nothing and the dialog reads "This application's timeline has changed, so nothing was removed.
  Cancel and drop the card again to see its events now."
- APPS-BOARD-19: Each status column has a grip left of its icon and title ("Drag to move this
  column", named "Move the <status> column"). Dragging it carries a picture of that column alone, cut
  to 320px tall, and dims the column itself. A teal bar shows in the gap before or after the column
  under the pointer, by which half the pointer is over; no column moves until the drop, and no bar
  shows where a drop would leave the order as it is. A drop on the column or on the bar's gap puts the column there, where it settles to
  full strength over 0.22 s (at once with the system's reduced motion setting). With the grip focused, Left and Right move the column one place past its neighbour, and
  focus stays on the grip. "No status" has no grip and stays first. The order is the board's own and
  is kept per machine: the status options in Settings and the "Statuses" checklist keep theirs. A
  column hidden by the filter keeps its place for when it shows again, as does one only another job
  search has, and a status added later sits after the one it follows in the checklist.
- APPS-BOARD-20: While a card or a column is dragged, holding it within 96px of the board's left or
  right edge scrolls the board that way, faster nearer the edge, also while the pointer is still. It
  stops when the pointer moves away from the edge or off the board, and when the drag ends.
- APPS-BOARD-15: The board's header has a zoom group after "Add": "Zoom out" (minus), the level as a
  percent, and "Zoom in" (plus). Levels are 50%, 60%, 70%, 80%, 90%, 100% (default), 110% and 125%; the
  button at an end is disabled. Clicking the percent ("Reset zoom") goes back to 100% and is disabled
  there. Zooming scales the columns and their cards, so more columns fit at a lower level; the header,
  the modal, the drop dialog and a failed drop's error are not scaled. Ctrl or Cmd with the mouse wheel over the board, but not over a dialog, zooms one level per
  notch; smaller turns, as a trackpad pinch sends, add up to a notch first. The level is kept per machine.
- APPS-BOARD-16: Switching between the list and the board fades the old view out over 0.12 s, then
  fades the new one in over 0.2 s as it grows from 98.5% to full size. With the system's reduced motion
  setting only the fades show.
- APPS-BOARD-14: The modal is at most 60rem tall and leaves 3rem of the window above and below it,
  so the title strip's window controls never cover its header.

### Add an application

- APPS-ADD-1: "Add" (or Mod+N) opens "Add an application". The Listing URL field has focus. Every open
  starts blank and picks a random example job title as the title placeholder.
- APPS-ADD-2: Pasting a url reads the listing in the background, with a spinner in the url field.
  Typing a url does not read it. A url needs no scheme ("boards.example.com/job/1" is read as https),
  and Add never refuses one for lacking it.
- APPS-ADD-3: A read fills every field it found that the user has not changed: title, description,
  date posted, employment, engagement, workplace, onsite days, location, travel, seniority, company, pay
  and skills. A field the user edited after the fill is left alone.
- APPS-ADD-4: A parsed company name that matches an existing company (ignoring case, punctuation and
  legal suffixes like Inc) selects it. Otherwise the name waits in the company box unpicked.
- APPS-ADD-5: A failed read shows "Error getting job info" (full error as tooltip) and Retry. Retry
  keeps the message in place while it spins.
- APPS-ADD-6: Changing the url, pressing Add or closing the modal cancels a read in progress.
  Changing the url keeps fields already filled.
- APPS-ADD-7: Add is disabled with no job title, an invalid onsite days, contract length or travel, or
  an invalid pay draft. With a title typed, the footer shows the reason; otherwise it shows the pay
  estimate line (COMP-12).
- APPS-ADD-8: Add writes the listing, the application and its pay in one step and opens the new
  application pinned in the focused pane.
- APPS-ADD-9: Every new application starts with one happened "Saved" step, using the user's first
  Saved-kind status option's text, icon and color. An Applied step can follow it (APPS-ADD-27).
- APPS-ADD-10: A company name left in the box (not picked) on Add selects a matching company, or
  creates one with just that name.
- APPS-ADD-11: If Add fails, the error shows in the footer, and a company created for it is deleted.
- APPS-ADD-12: Cancel or Escape closes the modal and writes nothing; Escape asks first once the form has
  changed (A11Y-31). A company created from the picker's "Create" option is the exception: it stays.
- APPS-ADD-13: One undo removes the new application and any company Add created for it.
- APPS-ADD-14: Dev builds offer saved listing urls as suggestions in the url field. Picking one reads
  it like a paste.
- APPS-ADD-15: A read's base pay comes from the range after "salary", "pay" or "compensation" when
  there is one, never from funding ("$50 - $100 million"), bonus or stipend ranges, or "401(k)".
  "$120-150K" is 120,000-150,000; "Up to $150,000" fills only the max. CA$, C$, A$, AU$, NZ$, HK$,
  S$, SG$, MX$ and R$ set their own currency, and "€50.000" is fifty thousand.
- APPS-ADD-16: With AI features on (SET-6), a "Read with AI" button shows under the url once a read
  has filled the form, and stays while an AI read runs or after one fails. Hidden with AI features off
  or before a read succeeds.
- APPS-ADD-17: "Read with AI" reads the page again with the model picked in SET-25, spinning in the
  button. Its answer fills fields under the APPS-ADD-3 rule; it outranks what was read off the page
  text but not a board's own data or the page's JSON-LD. Invalid values (an unknown workplace, onsite
  days outside 0-7, travel outside 0-100, pay out of range) are left empty.
- APPS-ADD-18: A failed AI read shows "The AI couldn't read the listing" beside the button, with the
  full error as tooltip, and leaves the form as it was. Changing the url, Add or closing stops the
  AI read like any other (APPS-ADD-6).
- APPS-ADD-19: While an AI read runs, a timer beside "Read with AI" counts up from "0:00" (m:ss). It
  hides when the read ends.
- APPS-ADD-20: "Import from a spreadsheet" beside the title closes "Add an application", dropping
  anything typed, and opens "Import applications". It is disabled while Add is saving.
- APPS-ADD-21: When the current search has an end date, "Add" (or Mod+N) first asks ""<name>" is
  finished". With an open search it offers "Switch to "<newest open name>"", otherwise "Start a new
  search" (named like SET-3's default, starting today). Either makes that search current, after the
  unsaved-edits prompt, then opens "Add an application". "Add here anyway" opens it in the finished
  search; Cancel and Escape open nothing.
- APPS-ADD-22: With no job search at all, "Add" (or Mod+N) first asks "No job search yet". "Start a
  job search" makes a search named like SET-3's default, starting today, makes it current and opens
  "Add an application". Cancel and Escape open nothing.
- APPS-ADD-23: A company that Add creates (APPS-ADD-10) from the read company name gets the company's
  own site as its url when the read found one (on Jobright, Ashby or any board whose JSON-LD names it,
  or from "Read with AI"). A link back to the job board or to a LinkedIn, X or other profile is never
  used. The url stays empty if the user retyped the name, and an existing company is never changed.
  `two-weeks add --url` does the same unless `--company` is given.
- APPS-ADD-24: A read fills Travel from the listing's text: "No travel" and "Travel: None" read as 0,
  "25% travel" and "Up to 25% travel" as 25, and a range ("Travel: 10-20%") as its upper figure, 20. A
  percent that isn't about travel ("401(k) 4% match", "Travel Nurse - earn 20% more", "Travel: 100%
  reimbursed"), "Little to no travel", "Minimal to no travel" and "no travel reimbursement" leave it empty.
  "100% remote, no travel" reads as 0. With several figures, the first in the text wins ("Up to 25% travel.
  Travel and lodging covered 100%" → 25).
- APPS-ADD-25: A read fills Seniority from a board's stated level (the page's
  JSON-LD), else from the job title: "Intern" → Intern, "Junior"/"Jr." → Entry level, "Senior"/"Sr."
  → Senior, "Staff Software Engineer"/"Principal" → Staff / principal, "Lead" → Lead / manager,
  "Director"/"Head of" → Director, "VP"/"Chief"/"CMO" → Executive. The highest level in the title wins ("Senior
  Director" → Director). It stays empty for a plain title even when the description mentions "senior
  engineers", for "Product Manager", "Account Executive", "Staff Accountant" and "Lead Abatement
  Technician", for a JSON-LD occupationalCategory like "Executive Assistant", and for a stated
  "Mid-Senior level", "Associate" or "Not Applicable" unless the title names a level.
- APPS-ADD-26: Above the listing, "Status" starts on "Saved" and the date beside it on today, labeled
  "Date saved". Picking "Applied" relabels it "Date applied". Every open starts back on Saved and
  today.
- APPS-ADD-27: With "Applied", Add writes the Saved step and then a happened Applied step, both on
  the picked date, using the user's first Applied-kind status option's text, icon and color (the
  default Applied look without one). With "Saved", only the Saved step, on the picked date. A step
  dated today keeps the time Add was pressed; another day is that day at midnight.
- APPS-ADD-28: Add is disabled with a date after today ("That date hasn't happened yet") or no date
  ("Give a date"); the message shows under the date field.
- APPS-ADD-29: "Read with AI" fills Skills from the whole description, each with the years the listing
  asks for where it states them ("5+ years of Python" is Python, 5+ yrs), else with no years. When it
  finds any, they replace the skills the page's JSON-LD listed; when it finds none, those stay. The
  model is given every skill name in the journal and asked to use the journal's name for the same
  skill ("JavaScript" for "JS"), so it shows as in the journal (SKILL-3).
- APPS-ADD-30: A company that Add creates with the read site (APPS-ADD-23) gets its logo looked up
  right after Add, as "Find logo" would (CO-2), without waiting for the next launch. A company made
  with no site gets no lookup. `two-weeks add --url` does the same before it prints "Added".
- APPS-ADD-31: When a read fills a company name that matches no company and found its site
  (APPS-ADD-23), the site's logo shows at the start of the company box, where a picked company's logo
  sits, once it has loaded. A site with no logo shows none. Retyping the name or picking a company
  hides it. Add saves that logo without fetching it again.
- APPS-ADD-32: A Listing URL that matches an application's url under the import's rule (APPS-IMP-12),
  pasted or typed, shows "Already added: <title> at <company>" ("Already added: <title>" with no
  company) under the field. A match in another search reads "Already added in <search>: <title> at
  <company>"; a match in the current search wins. It is only a warning: Add stays enabled.
- APPS-ADD-33: A site that answers 429 to the read shows the failed read (APPS-ADD-5) as "<host> is
  limiting requests. Try again in <n> seconds."; while that wait lasts, Retry fails the same way at
  once without asking the site. Reads of one site are spaced 2 seconds apart, so pasting several of
  its links in a row can take a moment each.
- APPS-ADD-34: The Listing section ends with "Origin" (APPS-DET-16), blank on every open. It saves
  with Add; a read never fills it.
- APPS-ADD-35: A pasted job link on Workable (`apply.workable.com/<account>/j/<code>` or `/j/<code>`), ADP
  Workforce Now (`workforcenow.adp.com/…/recruitment.html` with a `cid` and `jobId`) or Flo Recruit
  (`florecruit.com/v2/app/<firm>/jobs/<id>`) fills title, description, date posted, employment, location and any
  stated pay; Workable also fills Company and Workplace. ADP and Flo Recruit leave Company empty. An Avature
  (`*.avature.net/…/JobDetail/…`) link also fills company, location, date posted, employment and workplace from
  the page's labels, and "Remote Eligible: No" leaves Workplace empty unless another label
  states it. Several locations are joined with "; ". Workable or ADP pay with only a maximum reads as "up to".
  A closed ADP job shows "That page no longer exists".
- APPS-ADD-36: A LinkedIn url (linkedin.com, its country sites, or a lnkd.in link), pasted or typed, is never
  read. Under the field it shows "LinkedIn's terms don't allow apps to read its listings automatically. Fill in
  the details yourself, or paste the link to the same job on the company's own site.", with no spinner, Retry or
  "Read with AI", until the url changes. The url saves with Add. A pasted link on another site that redirects to
  LinkedIn shows the same once the redirect is seen, and LinkedIn isn't asked.
- APPS-ADD-37: When a listing says what its base pay range is for, a read puts that in the Base pay row's
  Notes, in the listing's words ("Ontario Pay Range"), which opens the row's details. With other pay ranges for the
  same period nearby, the notes add "Other pay ranges in the listing: " and each one with its
  heading ("All other states: $146,000–$206,000"), up to six. Which range is filled in doesn't change
  (APPS-ADD-15), and a heading that only says it is pay ("Annual Salary") adds nothing. (sc-813)
- APPS-ADD-38: A read description drops a "\n" that stands alone between paragraphs, as Lever's do; one inside
  a sentence stays. (sc-813)

### Import from a spreadsheet

- APPS-IMP-1: "Import applications…" in Settings' Data section, "Import from a spreadsheet" under
  "No applications yet." on an empty list, or "Import from a spreadsheet" in "Add an application"
  (APPS-ADD-20), opens "Import applications". Steps show as "File",
  "Columns", "Listings" (only when reading listings, APPS-IMP-24), "Statuses" (only when a status
  column has values) and "Review". Back returns a step;
  Cancel or Escape closes it and writes nothing.
- APPS-IMP-2: "Choose file…" opens a dialog for .csv, .xlsx, .xls and .ods files. Once read, the file
  name and the count of non-blank rows from "Data starts at row" on show, and the button reads
  "Choose another file…".
- APPS-IMP-32: The File step's dashed box around "Choose file…" reads "or drop a file here" until a
  file is read, and highlights while a file is dragged over it. Dropping a file there reads it like
  a pick (APPS-IMP-2, APPS-IMP-5's errors); dropping more than one shows "Drop one file at a time."
  and keeps the current file.
- APPS-IMP-3: A workbook with more than one sheet shows a "Sheet" select, starting on the first sheet.
  Changing it resets the header row, data row and column mapping.
- APPS-IMP-4: "Import into" lists job searches and starts on the current one.
- APPS-IMP-5: Next on File is disabled with "Choose a file to import.", "The data must start below
  the header row.", "There are no rows from that row on." or "Sheets over 5,000 rows can't be
  imported." Files over 20 MB fail with "The file is over 20 MB."
  and unreadable ones with "The file couldn't be read as a spreadsheet."
- APPS-IMP-6: Columns lists each column's header, sample values and a field select: "Don't import",
  "Job title (required)", Company, Listing URL, Date applied, Current status, Location, Pay,
  Description, Notes, Employment type, Workplace type, Date posted, Travel, Seniority, Origin. Headers that name a
  field (the field's label or a common alias, ignoring case and punctuation) start mapped.
- APPS-IMP-7: A field fills one column: picking a field already used moves it off the other column.
- APPS-IMP-8: Next on Columns is disabled with "Choose the job title column." until one is mapped.
  Once it is, "Preview" shows the first 3 rows as they'd be created.
- APPS-IMP-9: Statuses lists each distinct status value (ignoring case) with its row count and a
  select: "Create option", each status option, and "Ignore". A value matching an option's name
  (ignoring case) starts on that option; others start on "Create option".
- APPS-IMP-10: Review lists every row: an import checkbox, row number, job title, company (with
  "New" when it will be created), status, date applied, pay ("<range> / year", "Up to <range> / hour"; a
  one-time or unrecognised period shows the range alone) and issues. Chips "All N", "Errors N"
  and "Duplicates N" filter it; a chip that leaves nothing reads "No rows.". The footer counts "N to
  import · N skipped · N with errors".
- APPS-IMP-11: A row with no job title shows "No job title" and can't be checked. Unreadable values
  show as warnings ("Listing URL isn't a web address", "Date applied isn't a date", "Pay couldn't be
  read", "Date posted isn't a date", "Travel couldn't be read") and the row imports without
  them.
- APPS-IMP-12: A row is a duplicate when its url (ignoring host case, a trailing slash and utm_*
  params) or its company and title (ignoring case) match an application in the chosen search
  ("Duplicate: Already in <search>") or an earlier row ("Duplicate: Same as row N"). Duplicates start
  unchecked and can be checked.
- APPS-IMP-13: The import button reads "Import N applications" ("Import 1 application") and is
  disabled with "No rows to import." when nothing is checked.
- APPS-IMP-14: Each row is saved on its own, so one failure doesn't stop the rest. The summary reads
  "Created N · Skipped N · Failed N" and lists each failed row with its reason. Done closes it.
  Imports aren't undoable.
- APPS-IMP-15: Each imported application starts with a happened "Saved" step dated the date applied
  (or now). With a date applied, a happened Applied step follows on that date, using the user's first
  Applied-kind option. Then the current status, undated and happened, unless it is a Saved-kind
  option, or Applied-kind with a date applied. In those two cases the Saved or Applied step takes
  that option's text, icon and color instead.
- APPS-IMP-16: "Create option" makes one status option per value, named as first written, with its
  "Counts as" guessed from the name, added at the end of the list.
- APPS-IMP-17: A company name matching an existing company (ignoring case, punctuation and legal
  suffixes) links it; otherwise one company is created per name, shared by every row naming it.
- APPS-IMP-18: Dates are local midnight of the cell's day. A date with no year ("May 6", "5/3") is
  the latest one not after today. Pay reads ranges, "k", symbols, currency
  codes and bare numbers (the period guessed from the size, hourly or yearly); it becomes the
  listing's base pay. Employment and workplace text map to the app's values.
- APPS-IMP-19: "Header row" lists the sheet's first 20 non-blank rows as "Row N: <cells>" and starts
  on the first. "Data starts at row" starts on the next non-blank row after the header, and picking
  another header row resets it. Rows between the two are not imported. Blank header cells read
  "Column <letter>".
- APPS-IMP-20: With AI features on, Columns shows a box saying the sheet's contents go to the model
  through the user's AI provider, with "Suggest mapping" and "Rewrite rows with AI". With them off, the
  box isn't shown. Both use the model and thinking level saved from the interview (JRN-AI-2).
- APPS-IMP-21: "Suggest mapping" sends the header and first 20 data rows, then fills the field selects
  and the status choices it names, and shows "Suggested by AI. Check it before going on." Both stay
  editable. Fields and status options the reply names that don't exist are dropped. Picking another
  header row clears the note.
- APPS-IMP-22: "Rewrite rows with AI" adds an "AI rewrite" step after Columns showing "Rewriting rows…
  N of N" with a progress bar and Stop. When it ends it reads "Rewrote N of N rows." or, after Stop or a
  CLI error, "Stopped after N of N rows. Only those go to review.", plus "N rows show as errors in
  review." when a batch's reply couldn't be read. Next is disabled with "Rewriting rows…" while it runs
  and "No rows were rewritten." when none were.
- APPS-IMP-23: Rewritten rows go through Statuses (when they have status values) and Review like mapped
  ones, with the same warnings and duplicate checks; nothing is saved before the import button. Rows the
  AI marks as not an application show "Not an application, per the AI", rows it leaves out show "The AI
  left this row out", and rows of an unreadable batch show "The AI's reply couldn't be read"; none can be
  checked. Back from "AI rewrite" stops a running rewrite and returns to the column mapping.
- APPS-IMP-24: With a Listing URL column mapped, Columns shows an unchecked "Read each listing URL to
  fill an empty description, pay, workplace and date posted". Checked, Next goes to a "Listings" step
  that reads the url of each row missing one of those four, showing "Reading listings… N of N" with a
  progress bar and Stop. Next is disabled with "Reading listings…" while it runs. It also applies to
  AI-rewritten rows.
- APPS-IMP-25: Listings fill only fields the sheet left empty (or couldn't read); the sheet's values
  always win. Pay fills the listing's pay package, shown in Review's pay column. A row that is read
  also fills an empty travel and seniority, but a row missing only those two isn't read.
- APPS-IMP-26: When it ends it reads "Read N of N listings.", or after Stop "Stopped after N of N
  listings. Rows not read keep the sheet's values." A url that couldn't be read adds "N listings
  couldn't be read. Those rows keep the sheet's values and are flagged in review.", and the row shows
  the warning "Listing not read: <reason>" but still imports. A LinkedIn url is one of these, without a request:
  "LinkedIn's terms don't allow apps to read its listings automatically". With nothing to read it reads "No rows
  have a listing URL and an empty field to fill."
- APPS-IMP-27: Listings already read are kept while the dialog is open: Back stops a running read,
  and running it again reads only the urls not yet read or that failed.
- APPS-IMP-28: Requests to one site are spaced 2 seconds apart, up to 4 sites at once. A site that
  answers 429 is waited out (its Retry-After, else 20 seconds, at most 60) and retried up to 3 times
  before the row is flagged.
- APPS-IMP-29: A row whose date applied is after today shows the warning "Date applied is in the
  future", shows no date applied, and still imports. Its Applied step is written undated, and its
  Saved step is dated now; the current status follows as in APPS-IMP-15.
- APPS-IMP-30: In the review table, a row with a date applied (even one after today) and no status
  shows the user's first Applied-kind option's text as its status, or "Applied" without one.
- APPS-IMP-31: Travel reads "25%", "25", "up to 25%", "10-20%" (the upper bound, 20) and
  prose like "Up to 25% domestic travel"; "none", "no travel" and FALSE read as 0. A percent-formatted
  workbook cell reads as shown (100% is 100), and a fraction with no % (0.25) as 25. A value over 100
  or one that can't be read leaves travel empty with
  the warning "Travel couldn't be read". Seniority maps level labels ("Senior", "Sr.", "Entry level",
  "Staff") to the listing form's levels; a value it doesn't know ("Band 4") is kept as written. Both are
  empty when their column isn't mapped, the cell is blank or it reads "N/A", "Unknown", "TBD" or "-".
- APPS-IMP-33: A rewrite that ends after Back from "AI rewrite" shows neither its result nor its
  error on Columns, and "AI rewrite" stays out of the step list.
- APPS-IMP-34: Leaving Columns with Next or Back while "Suggest mapping" is still loading drops its
  answer: the field selects and status choices keep what they had, "Suggested by AI. Check it before
  going on." doesn't show, and a failed suggestion shows no error.
- APPS-IMP-35: A column headed "Origin", "Source", "Found via", "How found" or "Referral source" starts
  mapped to Origin and saves on the application (APPS-DET-16). A value naming a suggestion in any case, by
  the Origin field's wording or an export's ("Cold email sent"), saves as that suggestion; other text saves
  as written, and a blank cell as none.

### Listing form

Shared by the Add modal and the details pane.

- LIST-1: Listing section: Listing URL, Job title, Company, "Listed by (agency)", Date posted. Two
  columns when the container is wide enough. The details pane's form leaves out Job title, which is
  edited from the header (APPS-DET-15).
- LIST-2: Position section: Employment, Engagement and Workplace selects. Each has "Not specified".
  A saved value the app does not know is kept as an extra option.
- LIST-3: "Onsite days per week" shows only when Workplace is Hybrid. A whole number 0 to 7, else
  "A whole number from 0 to 7".
- LIST-4: "Contract length" (months) shows only when Engagement is set and is not Permanent. A whole
  number 1 to 120.
- LIST-5: Switching away from Hybrid or to Permanent clears the hidden field on save.
- LIST-6: Location is free text.
- LIST-7: Description shows rendered markdown with an Edit button when it has text, and the textarea
  when empty. Edit/Preview toggles. Each new draft starts in preview. The button is always shown,
  disabled ("Preview") while the text is empty, so typing the first character doesn't move the field.
- LIST-8: Markdown links open in the browser. Forms, buttons, styles and remote images are stripped;
  task list checkboxes render disabled.
- LIST-9: "Office" shows only when Workplace is Onsite or Hybrid and a Company is picked. It lists "Not
  specified", the company's locations (by name, else address, CO-32) and "Add location…", which opens
  "New location" (CO-33) and picks the new location on Save; Cancel leaves the pick as it was.
- LIST-10: Changing the Company, or deleting the picked location, sets Office back to "Not specified".
  Switching Workplace to Remote or "Not specified" clears the office on save.
- LIST-11: With an office picked, a line reads "<time>, <distance> one way · <time> round trip · <time>
  a week" from the location's figures ("35 min, 18 miles one way · 1h 10m round trip · 5h 50m a week"),
  leaving out what isn't known. A week is onsite days × 2 × one way; Onsite with no day count is 5 days.
- LIST-13: With an office picked, "Edit commute" ("Add commute" when the location has no time or
  distance) opens "Edit location" (CO-33) for that office. Saving updates the line at once and every
  listing at that office; deleting it sets Office back to "Not specified".
- LIST-14: Position section has a Seniority select: "Not specified", "Intern", "Entry level", "Mid
  level", "Senior", "Staff / principal", "Lead / manager", "Director", "Executive". A saved value the app
  does not know is kept as an extra option.
- LIST-15: "Travel" (%) beside Location. Empty means unknown, 0 means no travel. A whole number 0 to
  100, else "A whole number from 0 to 100", which also disables Add and Save ("Travel: A whole number from 0
  to 100").
- LIST-12: With an office picked and a home address set (SET-50), "Google Maps: arrive 8:00 AM" opens
  driving directions from home to the office arriving by 8:00 AM on the next Tuesday, and "Google Maps:
  leave 5:00 PM" from the office home leaving at 5:00 PM. On macOS "Apple Maps" opens the Maps app with
  driving directions from home, with no time. Without a home address they are replaced by "Add your home
  address in Settings to open directions."

### Pickers and chips

- PICK-1: Company pickers search the user's companies, prefix matches first then alphabetical, and
  offer `Create "<typed>"` when no company has that name. Create writes the company at once.
- PICK-2: Arrow keys move through the list, Enter picks, Escape closes the list without closing the
  modal around it.
- PICK-3: A picked value shows as a button with an x to clear. Clicking it goes back to searching;
  leaving without picking restores the value.
- PICK-4: A company matching the typed name as in APPS-ADD-4 ("Acme, Inc." for Acme) is listed first,
  and no Create is offered.
- SKILL-1: Skills input: Enter or a comma turns text into a chip; Backspace in the empty box removes
  the last chip; text left in the box is added on blur. Duplicates (ignoring case) are dropped.
- SKILL-2: A listing skill's pencil opens "Years required" (whole number 0 to 50, else an error). The
  chip shows "5+ yrs". Saving 0 clears the years, so the chip shows none, as does a 0 from "Read with
  AI".
- SKILL-3: A listing skill also tagged anywhere in the journal, or listed in its Skills section
 , has a brand outline and the tooltip "In
  your journal" (with the user's years when known). One the user has fewer years with than required
  shows its years in red. Unknown years on either side count as a match.

### Compensation editor

Used for listing pay (Add modal and details pane) and for pay attached to a timeline event.

- COMP-1: Package fields: Currency (3-letter code, suggestions offered, else "Use a 3-letter code,
  like USD."), Hours a week (1 to 168, placeholder 40), Notes.
- COMP-2: Pay and Benefits sections, each with "No pay listed." / "No benefits listed." when empty.
- COMP-3: "Add pay" / "Add benefit" adds a row with the first kind not already used.
- COMP-4: Pay kinds: Base pay, Bonus, Sign-on bonus, Equity, Commission, Tips, Overtime, Retirement
  match, Stipend, Relocation. Benefit kinds: Health insurance, Dental, Vision, Paid time off, Sick
  leave, Parental leave, HSA contribution, Life insurance, Tuition assistance.
- COMP-5: Each row picks a measure: Amount (min to max, per hour/day/week/month/year/one time),
  Percent (min to max, of base pay/revenue/the premium), Count (with days/weeks/hours), and Unlimited
  for Paid time off and Sick leave only. Only the chosen measure's fields are saved.
- COMP-18: In German and French, figures are read and filled in with a decimal comma: "60.000" is 60000 and
  "7,5" is 7.5. "60,000" shows as not a number there.
- COMP-6: Figures accept "150k", "1.2m", commas, spaces, currency symbols and %. Unreadable text
  shows "'<text>' isn't a number."; min above max shows "The low end is above the high end."; a
  non-whole count shows "Use a whole number."
- COMP-7: Pay rows have a "Guaranteed" switch. Variable pay counts toward Expected, not Guaranteed.
- COMP-8: A details toggle reveals Label and Notes, plus "Vests over (years)", "Cliff (months)",
  Shares and Strike price for Equity. Rows open on load when they hold label, notes or equity details,
  or are Equity.
- COMP-9: The x on a row removes it. A second click as the row slides out does nothing more.
- COMP-19: A row added or removed slides in or out over 0.2 s as it fades, moving what is below, and the
  "No pay listed." or "No benefits listed." it replaces does the same. With reduced motion they only fade.
- COMP-10: A saved kind, period or unit the app does not know stays selectable.
- COMP-11: The first problem in the package blocks the form's save, phrased "<item>: <problem>".
- COMP-12: The estimate line under the editor reads "Expected $X/yr · Guaranteed $Y/yr · One-time $Z ·
  Benefits $W/yr", each part only when present, Guaranteed only when it differs from Expected.
- COMP-13: Anything the estimate cannot annualize is listed as a warning under the line.
- COMP-14: A grip ("Reorder <item>") left of each row drags it within its section; a line marks where it
  will land. With the grip focused, Up and Down move it one place. The order is saved and shows the
  same on reload.
- COMP-16: A section with only one row shows no grip.
- COMP-15: "Your yearly estimate" takes a low and high end per year, under the hint "Replaces the
  calculated yearly figure when it doesn't reflect the job.". One end alone saves as both. Set, the
  estimate line leads with "Your estimate $X/yr" and labels the calculated figure "Calculated", and the
  override replaces the calculated figure for sorting (APPS-HDR-6), the card total and pros/cons pay
  rules. A package with only an override still counts as pay. Bad input shows under the fields and
  blocks save as "Your yearly estimate: <problem>" (COMP-6 messages).
- COMP-17: A new package's Currency starts as Settings' currency (SET-45), and one saved with Currency
  blank (from the app, CLI, import or a parsed listing) takes it. Blank stays blank when Settings has
  none.

### Tabs and panes

- APPS-TAB-1: With nothing open, the details area reads "Nothing is open", centered both ways.
- APPS-TAB-2: A plain card click replaces the one unpinned (preview) tab, or opens one. The preview tab
  shows a thumbtack button ("Keep open") that pins it.
- APPS-TAB-3: Double-clicking a tab pins it. A pinned tab's thumbtack ("Unpin") makes it the preview;
  the old preview closes.
- APPS-TAB-4: Editing the preview tab's listing pins it, so a card click never replaces a draft. A
  tab with unsaved edits cannot be unpinned (its thumbtack is disabled, with the tooltip "Kept open while it
  has unsaved edits").
- APPS-TAB-5: Pinned opens go just after the group's active tab.
- APPS-TAB-6: A tab shows the job title (or "Untitled application"), with "<title> — <company>" as its
  tooltip. A dirty tab shows a dot in place of its close button until hovered; that button is labeled
  "Close (unsaved edits)".
- APPS-TAB-7: Close (x), middle-click or Mod+W closes a tab, asking first when it has unsaved edits.
- APPS-TAB-8: Right-click menu: "Keep open" or "Unpin" (APPS-TAB-29), "Close all to the right", "Close all to
  the left", "Close all others", "Close group", the moves of APPS-TAB-28, "Split right", "Create tab group",
  "Unsplit panes". Closes act on the tab's own group, ask about each dirty tab in turn, and stop at the first
  Cancel. "Split right" moves the tab to the end of the next pane's shown group, or into a new pane (sc-660).
  Items with nothing to act on are disabled.
- APPS-TAB-9: "Create tab group" moves the tab into a new group right after its own (needs at least
  two tabs in the group). A pane shows one group at a time, its most recently focused.
- APPS-TAB-10: With more than one group, each group has a grip handle ("Drag to move this group") to drag it to another spot in
  the strip or another pane. A bar shows where it will land.
- APPS-TAB-11: Dragging a tab or card onto a strip shows an insertion bar and drops it there. Dropping
  on a details pane adds it to the end of that pane's group. A moved tab is pinned and focused.
- APPS-TAB-12: While dragging, if there is room for another pane (each needs 480px, three at most), a
  "Drop to open side by side" zone appears at the right and a drop there opens a new pane. Without
  room, a "New pane" target appears on the last strip instead.
- APPS-TAB-13: Dropping on the empty details area opens a pane.
- APPS-TAB-14: When the window is too narrow for every pane, the extra panes share the last column:
  its strip shows all their tabs, and its body shows the most recently focused one. Widening restores
  the columns.
- APPS-TAB-15: "Unsplit panes" puts every group into one pane.
- APPS-TAB-16: Clicking in or tabbing into a pane's body focuses its tab. Card clicks open in the
  focused pane.
- APPS-TAB-17: Moving a tab between groups or panes keeps its unsaved draft.
- APPS-TAB-18: Layouts are saved per job search and per machine and restored on launch. A search with
  no saved layout opens its first application. Deleted applications drop out of the layout.
- APPS-TAB-19: The mouse wheel scrolls a strip sideways, gliding about half a tab per notch; quick notches
  add up. With reduced motion it moves without the glide. The selected tab in each group scrolls into
  view.
- APPS-TAB-20: The unsaved-changes prompt ("Save your changes?") offers Cancel, Discard and Save. Save
  that fails keeps the tab open with its error. Escape is Cancel.
- APPS-TAB-21: The prompt has "Don't ask again, always save", which disables Discard and turns
  on SET-5. With SET-5 on, closing or leaving saves without asking and asks only if the save fails.
- APPS-TAB-22: The tab the pane shows stays in view while its group scrolls: it pins to the group's
  left or right edge and the other tabs scroll behind it. No tab shows left of the pane's edge. Pinned
  on the left edge, it meets a square top-left corner on the pane, except when groups have grips.
  Pinned on the right edge of the strip, it is flush with the pane's right edge, whose top-right
  corner is square.
- APPS-TAB-23: Each tab shows its company's logo (or monogram, CO-5) at 16px left of the title; a tab
  with no company shows a building icon there instead.
- APPS-TAB-24: With a tab focused, Enter or Space activates it. With its thumbtack or close
  button focused by a click, Enter or Space presses that button and does not activate the tab.
- APPS-TAB-25: Double-clicking a tab's thumbtack counts as one click on it, and double-clicking
  the thumbtack or close button does not pin the tab (APPS-TAB-3).
- APPS-TAB-26: An application deleted outside the window (for example by the CLI) loses its
  tab, in every job search's layout; its group shows its next most recently used tab.
- APPS-TAB-27: (sc-660) Ctrl+Shift+PageUp and Ctrl+Shift+PageDown move a tab left and right: past its
  neighbour, then from the end of its group to the near end of the next group or pane. They do nothing at either
  end of the strip. With a tab focused they move that tab and focus stays on it; otherwise they move the open
  tab and focus stays in its pane. The moved tab is pinned and shown, as after a drag.
- APPS-TAB-28: (sc-660) The tab menu's "Move left" and "Move right" do the same. With more than one group it
  also has "Move group left" and "Move group right", which move the tab's whole group past the group beside it,
  then into the next pane, and right from the last pane into a new one while there are fewer than three and the
  group isn't alone in its pane. Each is disabled where it can go no further, and focus lands on the tab.
- APPS-TAB-29: (sc-661) Delete on a focused tab closes it as its close button does, once per press. The tab
  menu's first item is the thumbtack's: "Keep open" on the preview tab, "Unpin" on a pinned one, disabled while it
  has unsaved edits.

### Application details

- APPS-DET-1: Header: star, title (or "Untitled application"), a pen ("Edit job title"),
  "View listing" (APPS-DET-9), then Revert, Save (primary) and a trash button ("Delete") at the right.
  Revert and Save are disabled until the listing, its pay, the origin or the notes change, or an open event,
  event-pay or pro/con form is changed (APPS-DET-5); Save also while the draft has a problem.
  The header stays put while the body scrolls. When the pane is under 42rem wide, the header takes two
  rows: star, title and pen on the first; "View listing", Revert, Save and Delete on the second.
- APPS-DET-2: Save (or Mod+S) writes the listing, its stated pay, the origin and the notes. A failure shows under the header
  and keeps the draft.
- APPS-DET-3: Delete asks "Delete this application, its job listing and its timeline? Linked files stay
  where they are.". Confirming removes the application, its listing, steps, pay, pros/cons, people
  (never the contacts) and document links (never the linked files), and closes its tab.
- APPS-DET-9: With a listing url saved, the header shows "View listing" beside the title, opening it in
  the browser. Without one it is hidden.
- APPS-DET-4: The overview, under the header: the company logo, its name (goes to the company page),
  its website link and "via <agency>", or "No company"; one line of whatever is set among the
  location, workplace ("Hybrid, 3 days onsite"), employment, engagement ("Contract, 6 months"), seniority
  ("Senior"), travel ("Up to 25% travel", or "No travel" for 0) and "Posted <date>"; "Pay <base> · <yearly>" from the listing's stated pay, or "Offer <pay> · Listed
  <pay>" once a happened step carries the company's pay (the card's package, APPS-CARD-4);
  "Benefits <names>"; and the skills as chips with their years. Lines with nothing to show are left
  out. It reflects the draft before saving.
- APPS-DET-10: "Edit details" replaces the overview with the "Details" form: Listing URL, Company,
  "Listed by (agency)", Date posted, Origin (APPS-DET-16), the Position fields (LIST-2 to LIST-6, LIST-14, LIST-15), Skills and Compensation.
  "Done" shows the overview again, keeping the edits unsaved; it is disabled while the draft has a
  problem. "Cancel", left of it, also shows the overview and drops what was changed in the form since it
  opened; unsaved edits from before that, and to the title, description and notes, stay. Save, Revert and
  Reload close the form too.
- APPS-DET-17: Opening or closing the "Details" form fades the overview (or the form) out over 0.12 s, then the
  other in over 0.2 s while what is below moves with the height. With reduced motion the height changes at once.
  Switching to another application shows it at once.
- APPS-DET-18: The "Details" form's header, with "Cancel" and "Done", stays at the top of the pane (and of the
  board's modal) while the form scrolls under it. Closing the form from partway down it scrolls to the overview.
- APPS-DET-11: Below the overview: Timeline, Description, Notes, People, Documents, Application
  questions, Pros and cons. When the pane is at least 64rem wide, People, Documents and Application
  questions sit in a side column at the right instead,
  and the timeline's event panel (view, edit and pay) fills the main column's width; narrower, it is
  at most 40rem wide.
- APPS-DET-12: "Description", right under the timeline, is the listing's description (LIST-7); its rendered view is at
  most 20rem tall and scrolls.
- APPS-DET-5: The timeline, pay comparison, pros/cons and documents write immediately on their own Save.
  An open event, event-pay or pro/con form with changes makes the tab dirty: it pins the preview, and
  closing or leaving runs the unsaved-changes prompt, whose Save (or the header's Save, or Mod+S) saves
  that form and Discard closes it. An event with no status shows "Add a status before saving the
  event."; a pro/con with no title shows "Add a title before saving.".
- APPS-DET-6: A tracker that no longer exists shows "Application not found".
- APPS-DET-7: When the CLI changes the open application's listing or pay, an untouched
  draft follows the change. A draft with unsaved edits keeps them and shows "Changed outside the app.
  Save keeps your edits on top of it; Reload drops them." with "Reload", which drops the edits. Save
  writes only the fields (and pay) the user edited, so the outside change to the rest stays.
- APPS-DET-8: "Notes", under the timeline, is markdown on the application (not the listing), shown
  like the description (LIST-7). Edited notes make the tab dirty and save with Save; blank notes save
  as none. A notes change from outside is handled like APPS-DET-7.
- APPS-DET-13: The listing and its stated pay save together: when Save fails on the listing (say its
  company was deleted in another window), the stated pay stays as it was too.
- APPS-DET-15: The header's pen ("Edit job title") swaps the title for a "Job title" field with focus and a
  "Done" button; the star and "View listing" hide meanwhile. Enter or "Done" returns to the title, which
  shows the edit. An empty title shows "Add a job title." beside the field and disables Save. Save and Revert
  close the field. The title and field fade into each other (out over 0.12 s, in over 0.2 s), and the header
  keeps its height throughout.
- APPS-DET-14: The description is read when the pane opens and after any change to the listing; its
  field shows once it has loaded. A Save that did not change the description leaves it as stored.
- APPS-DET-16: "Origin" (placeholder "How you found it"), after Date posted in the "Details" form, is how
  the user found the job, saved on the application. It suggests "Online job board", "Recruiter", "Referral",
  "Event", "Cold email you sent" and "Cold email you received", and takes any other text; blank saves as none.
  A suggestion typed in any case saves as that suggestion, and shows in the app's language after a language
  change; other text stays as typed. The overview shows "Origin <origin>" under the benefits, and nothing for
  none. An unsaved origin makes the tab dirty, and a change from outside is handled like APPS-DET-7.

### Timeline

- TL-1: The rail shows every step in timeline order: marker (filled when happened), title (custom
  title, else status), and date or "No date". "Add event" sits at the right end and stays visible
  while the rail scrolls.
- TL-46: When the rail scrolls, it opens (and reopens on returning to its tab) on the next event: the
  first step in timeline order that has not happened, with the step before it at the left edge.
  When every step has happened it opens scrolled to the end; with a step selected, on that step.
- TL-43: In light mode every color the status color picker offers carries a white icon on a filled
  marker; a light color set another way (the CLI takes any hex) gets a dark ink icon instead, in
  Settings too. In dark mode every status color, the picker's swatches included, is drawn lighter than
  stored and a filled marker's icon is dark ink. A step's status chip text is darker than its color in
  light mode and lighter in dark mode.
- TL-2: On open no step is selected; nor after cancelling "Add event" or losing the open step. Clicking
  a step selects it; clicking it again deselects. With none selected nothing shows under the rail,
  except "No events yet." when there are no steps.
- TL-3: A step has happened when the user marked it so; else, with auto-complete on (SET-4), when its
  time has passed. A step with a date but no time, given that date on an earlier day, reads as not
  happened until its day is over; one given its date on that day or later has happened, even if
  the step was added earlier. With
  auto-complete off, only marking counts.
- TL-4: The selected step's panel shows its title, its status as a chip when it has a custom title,
  its date with a relative day ("tomorrow", "3 days ago"), its pay, and "Happened (marked by you)",
  "Happened (by date)", "Not happened yet" and so on.
- TL-5: "Mark as happened" / "Mark as not happened" flips what the step currently reads as and pins
  that choice.
- TL-44: A step of the Saved kind has neither "Mark as happened" / "Mark as not happened" nor "Add to
  calendar"; Edit (and its Happened field) still works.
- TL-6: Marking a step happened (by the button, or saving it with Happened "Yes" when it wasn't) offers
  to mark earlier steps that haven't happened: it lists up to four ("and N more"), with "Just this
  one" and "Mark it too" / "Mark all N".
- TL-7: The trash button asks "Delete this event? It comes off the timeline for good." and removes it.
- TL-8: "Add event" and Edit open the editor under the rail. While it is open other steps and Add are
  disabled, and the rail previews the draft where it will land.
- TL-9: Editor fields: Status (search the user's statuses or type a new one), Date (defaults to today
  for a new event, or empty when a step is dated after today), "Title (optional)", "Happened?" (By date / Yes / Not yet, with a hint for each),
  Icon, Color.
- TL-10: Picking a status copies its kind, and its icon and color unless the user already changed
  them.
- TL-45: When the only step is of the Saved kind, "Add event" opens with Status set to the user's first
  status of the Applied kind, with its icon and color. Without such a status it opens blank. Leaving
  the prefilled status as it is doesn't count as an unsaved edit.
- TL-11: A typed status shows "Added to your statuses in Settings, with this icon and color, when you
  save." Saving the event adds it to the options (unless one with that name exists). If that add fails
  the event is still saved and the error says so.
- TL-12: A status with no matching option shows "Counts as" (None, Saved, Applied, Interview, Offer,
  Counteroffer, Follow-up, Accepted, Rejected, Withdrawn, Ghosted), preselected by guessing from the name
  ("Counter offer", "Counteroffer" or "Countered" guesses Counteroffer; "Followed up" guesses
  Follow-up, but "Follow-up interview" guesses Interview).
- TL-13: Save / "Add event" is disabled until a status is set. Escape or Cancel closes the editor
  without saving. An Escape that closes an open list or the icon picker leaves the editor open. With no options it reads "You have no statuses to pick from. Add some in Settings."
- TL-47: The editor opens with a heading, "New event" when adding and "Edit event" when editing, with
  Cancel and Save / "Add event" on its right, above every field. Any save error shows under that row.
  Status is the first field, then Date beside "Time (optional)".
- TL-49: Under the rail, pills suggest the next event, each with a status's icon, color and name from
  Settings. By the latest step: none or Saved offers Applied; Applied offers the first two Interview
  statuses and Rejected; an Interview offers the next Interview status in the list and Rejected, or, when
  it is the last (or not in the list), the last one again, Offer Received and Rejected; an Offer offers
  Offer Accepted, Counteroffer and Withdrawn; a Counteroffer offers Offer Received, Offer Accepted,
  Rejected and Withdrawn. These go by what a status counts as, using the first of that kind; with none
  of that kind, its pill doesn't show. Interview statuses with the same name count as one.
- TL-50: For TL-49 an upcoming step counts as the latest. Steps marked not happened, Ghosted, Follow-up
  and "None" steps are passed over for the one before. Once the current status is Accepted, Rejected or
  Withdrawn, no pills show, even with a step still to come.
- TL-51: Clicking a pill opens the "New event" form with that status, icon and color picked; nothing is
  saved until "Add event", and leaving it as it is doesn't count as an unsaved edit. For an Accepted,
  Rejected or Withdrawn status "Happened?" starts on Yes, so saving makes it the current status even with
  a step still to come or auto-complete off; for others it starts on By date. The pills hide while the
  event or pay form is open.
- TL-14: A new or redated step goes before the first step on a later day. An undated new step goes
  last.
- TL-15: Steps can be dragged along the rail. Moving a dated step past one on another day asks "Clear
  the date?"; "Clear date and move" clears its date, Cancel leaves it. Undated and same-day steps move
  freely. Dragging is off while the editor is open. TL-52 does the same from the keyboard.
- TL-16: "Attach pay" / "Edit pay" opens a pay form for the step. A step with no pay starts from a
  copy of the closest earlier package, saying "Starts from "<step>"." or "Starts from the listing."
  Nothing is written until Save.
- TL-17: "This is my counter" marks the pay as the user's ask; the card's pay then skips it. "Remove
  pay" asks "Remove this event's pay?".
- TL-18: Statuses, icons and colors on existing steps never change when Settings options are edited
  or removed.
- TL-19: Adding a step whose status counts as "Accepted" and has happened, or marking one happened
  (or changing a happened step to "Accepted"), opens a dialog headed "Congratulations!" with "You
  accepted an offer.", the company logo, job title, company, pay, and "\"<search>\" took N days and
  N applications." Confetti falls behind and over it for a few seconds.
- TL-20: The dialog shows once per application. Later edits, undo and redo, an import or the CLI never
  open it, and it doesn't wait for or block the save.
- TL-28: Deleting an application's last "Accepted" step lets the dialog show again the next time it
  accepts an offer (TL-19). Undoing that delete doesn't open it.
- TL-40: If recording that the dialog was shown fails, it can show again the next time the application
  accepts an offer.
- TL-21: With reduced motion on, the dialog opens with no confetti.
- TL-22: "Finish this job search" (primary) gives the application's search today's end date and
  closes the dialog; other open applications are left as they are. It is hidden when the search
  already has an end date, and then "Close" is primary. "Close" or Escape changes nothing.
- TL-23: Under a divider it reads "If two weeks helped, you can help it reach the next person." with
  the support actions of SET-46.
- TL-24: "Attach pay" shows only on a step that counts as Offer, Counteroffer or Accepted, and "Edit
  pay" only on one of those with pay; no step of another kind can hold pay. Changing a step with
  pay to another kind fails with "Only a step that counts as Offer, Counteroffer or Accepted can carry
  pay. Remove its pay first."
- TL-25: The pay form of a Counteroffer step with no pay yet opens with "This is my counter" on.
- TL-26: While the editor's step counts as Applied it shows "Resume sent (optional)" (placeholder
  "Search your resumes", hint "Saving marks it sent and keeps this version."): the resumes linked to the
  application first (tagged "Linked"; a resume folder link no document has reads "Missing document"),
  then the resume folder's other resumes, newest first, templates left out. A failed read of the folder
  shows its error in place of the hint. Adding or editing a step opens it on the linked resume most
  recently marked sent. A linked file with an attached date in Documents (APPS-DOC-19) shows the
  same "Attached <date>" after its name, in the list and once picked.
- TL-27: Saving with a different resume than the field opened on marks it sent (APPS-DOC-12), linking
  it to the application first when it wasn't, and unmarks the one it opened on. Clearing the field
  only unmarks. Leaving the field alone changes no marks. If marking fails the event is still saved
  and the error says so.
- TL-29: The editor has "Time (optional)" under Date, disabled while Date is empty, with the hint "No
  time makes it an all-day event." A new event starts with no time.
- TL-30: With a date and a time set, "Duration" shows beside Time: 15 min, 30 min, 45 min, 1 hour
  (the default), 1.5 hours, 2 hours, 3 hours, 4 hours. A stored length not in the list is offered
  too. Clearing the time drops the duration on save, and the step then counts as all-day from the
  start of its day.
- TL-31: "Location (optional)" (placeholder "An address or a meeting link") is free text. Blank
  saves as none.
- TL-42: "How contacted (optional)" offers "Not recorded" (the default), "In person", "Phone", "Email",
  "Mail" and "Online", with "For the work search report. Left blank, steps with a link count as Online."
  under it: an Applied step on a listing with a link, or a step at a link. The work search report prints
  it (HOME-47).
- TL-32: The selected step's panel shows its time range ("10:00 – 11:00 AM", one hour when no
  duration is set) after the date when it has a time, and its location under the title, as a link
  when it is a web address, with or without http:// or https:// ("zoom.us/j/123").
- TL-33: A dated step's panel has "Add to calendar", which sends it to the default calendar (SET-51),
  and a chevron ("Choose a calendar") whose menu lists "Calendar file (.ics)", "Google Calendar",
  "Outlook.com", "Office 365" and, once one is set, "Custom link", with "Default" beside the
  default. A default of "Custom link" with no link set uses the calendar file. Undated steps have no
  button.
- TL-34: "Calendar file (.ics)" opens a one-event file in the computer's calendar app. When nothing
  opens .ics files it asks where to save it ("Save calendar event") and then reads "Saved. Open the
  file to add it to your calendar."
- TL-35: Google Calendar, Outlook.com, Office 365 and a custom link open the provider's new-event page
  in the browser, filled in. A custom link that doesn't fill in to a web link reads "Your custom link
  didn't make a web link. Check it in Settings."
- TL-36: The event's title is "<title or status>: <job title> at <company>" (leaving out what the
  application lacks). A step without a time is an all-day event; one with a time lasts its duration.
  The description lists "Status: <status>" when the step has its own title, "Listing: <url>", and
  the application's people under "Contacts:" as "- Name (role), email, phone". The location is the
  step's.
- TL-37: Every .ics export of a step carries the same event id, so a calendar that tracks ids updates
  the event from an earlier export instead of adding a second one.
- TL-38: A step's pay form saves the pay and the step together: when the step can't be saved (say it
  was deleted meanwhile), its pay and "This is my counter" stay as they were.
- TL-39: An exported event (TL-34, HOME-31) never names a deleted company, application or person:
  a step of a deleted application isn't exported, a deleted company is left out of the title as
  TL-36 leaves out what the application lacks, and a person removed from the application or deleted
  isn't under "Contacts:".
- TL-41: If the step under an open editor or pay form goes away (undo, or a delete
  elsewhere), the form closes, the rail unlocks on the TL-2 default step, and the panel reads "This
  event was removed, so your changes to it were not saved."
- TL-48: When the CLI changes a step while its edit form or its pay form is open, an untouched form
  follows the change. One with unsaved edits keeps them and shows "Changed outside the app. Save keeps
  your edits on top of it; Reload drops them." with "Reload", which drops the edits. Save writes only
  the fields the user changed, so the outside change to the rest stays. A new step's form isn't
  affected.

- TL-52: (sc-660, sc-188) With a step on the rail focused, Mod+Shift+Left and Mod+Shift+Right move it one place
  earlier or later, and its right-click menu has "Move earlier" and "Move later", each disabled at its end of the
  rail. Both follow TL-15, its "Clear the date?" included, are off while the editor is open, and leave focus on
  the step.
- TL-53: (sc-188) A step on the rail is read with "Happened" or "Not happened yet" after its name and date.

### Pay over time

- PAY-1: Shown once any step carries pay. Columns: "Listed" (when the listing has pay), then each step
  with pay in timeline order. Rows: Base and Yearly ("—" when missing).
- PAY-2: Column subtitles show "Your counter", "Listing", the date, and "On card" for the package the
  card summarizes.

### People

- APPS-PPL-1: "People" lists each person on the application with photo or monogram, name, role, and
  job title · company, oldest first. With none, only the header's "Add" shows.
- APPS-PPL-2: "Add", in the section header: Person picker (people already on this application are left out; typing a
  new name offers Create, which makes a contact at the listing's company), Role (suggests recruiter,
  hiring manager, interviewer, referrer; free text allowed). Add is disabled until a person is
  picked. Add writes immediately; undo removes the person from the application.
- APPS-PPL-3: The pen button ("Edit role") changes the role inline, under the person, with Save and
  Cancel. The trash button ("Remove") asks "Remove from this application?" and leaves the contact. Undo brings the link back.
- APPS-PPL-4: Clicking a name opens the contact modal (JRN-REF-4); edits there show here at once.
- APPS-PPL-5: Deleting the contact removes it from every application; undoing the delete brings the
  links back.
- APPS-PPL-6: One form is open at a time: "Add" closes an open role edit, and "Edit role"
  closes the add form, dropping what was typed.
- APPS-PPL-7: When the CLI changes a person's role while "Edit role" is open on them, an untouched role
  follows the change; an edited one stays and shows "Changed outside the app. Save keeps your edits on
  top of it; Reload drops them." with "Reload", which drops the edits.

### Pros and cons

- PROS-1: "Pros and cons" with "Score +N" (pros' weights minus cons' weights), green above zero, red
  below, grey at zero.
- PROS-2: Pros and Cons columns (side by side when wide). Each entry shows "+3" or "−3", title and
  notes.
- PROS-3: "Add pro" / "Add con" opens a form: Title (required), weight 1 to 5 (default 3), Notes.
  Add writes immediately.
- PROS-4: The pen button ("Edit") opens the same form with Delete (no confirm).
- PROS-5: Entries from rules in Settings show an "Auto" badge, have no Edit, and update live when the
  rule or the application changes.
- PROS-6: With no entries and no form open, the section is only its header, with "Add pro" and "Add
  con" at its right; the Pros and Cons columns show once a form opens or an entry exists. A side with no
  entries shows only its heading and its Add button.
- PROS-7: When the CLI changes a pro or con while its edit form is open, an untouched form follows the
  change. One with unsaved edits keeps them and shows "Changed outside the app. Save keeps your edits on
  top of it; Reload drops them." with "Reload", which drops the edits. Save writes only the fields the
  user changed.

### Documents

- APPS-DOC-1: "Documents" has a "Resume" and a "Cover letter" row, each with an "Add" menu ("Add
  resume" / "Add cover letter") offering "New resume" (or "New cover letter"), "Attach file…" and "Pick
  from resumes", and its links (any number) listed under it. Each link shows its file name and, under
  it, "File" or "Resume folder". An empty kind is just its row.
- APPS-DOC-2: "Attach file…" opens the OS file dialog ("Attach a resume" / "Attach a cover letter"; Documents
  filter: pdf, docx, doc, md, odt, rtf, txt; or All files) and attaches a copy of the pick. Cancelling attaches
  nothing. A file over 50 MB shows "That file is <size> MB. Attached files are limited to 50.0 MB." and
  attaches nothing.
- APPS-DOC-3: "Pick from resumes" swaps the menu for a list of every document in the resume folder by its
  folder's path, or "No documents in your resume folder yet.". Clicking one links it and closes the menu; a document with no `id` in
  its front matter gets one written.
- APPS-DOC-4: Linking a document already linked to the application shows "That file is already
  linked to this application" and adds nothing. Attaching a file whose contents match one already attached,
  whatever its name, shows "That file is already attached to this application".
- APPS-DOC-5: Clicking a file link's name opens the app's copy with the OS default app. Clicking a resume folder
  link goes to the Documents page with that document open in a tab.
- APPS-DOC-6: A file link whose copy is gone shows "File not found" under its name, with no "Relink".
  A resume folder link whose id no file has shows "Not in your
  resume folders". Both are checked again when the window regains focus.
- APPS-DOC-7: A resume folder link follows its document through renames and moves, since it is matched by
  the front matter `id`.
- APPS-DOC-8: The trash button ("Unlink") removes the link without asking and never touches the file.
  Undo brings it back, with its attached copy.
- APPS-DOC-9: Links survive a restart.
- APPS-DOC-10: "New resume" / "New cover letter" open the dialog of RES-66; Create goes to the Documents page
  with the new document open in a tab.
- APPS-DOC-11: Clicking a file link whose file is a PDF goes to the Documents page with it open in a read-only
  tab (RES-120) rather than the OS default app.
- APPS-DOC-12: A link that was marked sent (RES-123) shows "Sent <date>" ("Sent Nov 2, 2026") under its
  name. One not marked has a paper-plane button ("Mark as sent"; a sent one, APPS-DOC-14), which marks it the same way. Marking never changes the application's status.
  An Applied step's "Resume sent" (TL-26) marks one too.
- APPS-DOC-13: Clicking a sent resume folder link's name goes to the Documents page with the version that was
  sent open (RES-124); "Open current", after the sent date, opens the document as it is now. A sent file link opens as in
  APPS-DOC-5.
- APPS-DOC-14: A sent link's paper-plane button reads "Mark as sent again" and marks it with
  today's version and date. "Clear sent", among the links under the name, unmarks it, also when its file is missing;
  the row then shows no sent date and the button reads "Mark as sent". A link whose file is missing has
  no paper-plane button, so "Clear sent" is its only sent action.
- APPS-DOC-15: "Mark as sent again" and "Clear sent" first ask "Mark as sent again?" / "Clear
  sent?", quoting the link's "Sent <date>" and saying it can't be undone; Cancel keeps the mark as it was.
  Marking a link not yet sent doesn't ask.
- APPS-DOC-16: An attached file keeps opening, from the application and the Documents page, after the
  original is moved, renamed or deleted, since the app keeps its own copy.
- APPS-DOC-17: With AI features on, a resume folder resume link has a wand button ("Tailor with AI")
  before its paper-plane button. It goes to the Documents page with that document's tab and chat open
  and starts "Tailor Resume" there (RES-176), unless that chat is already replying, when the tab just
  opens. File links and links whose document is missing don't have it.
- APPS-DOC-18: With AI features on and no resume folder resume linked (none, only attached files, or
  only missing documents), the "Resume" row has a "Tailor with AI" button (tooltip "Copy your master
  resume here and tailor it to this job with AI") before "Add". It copies the default resume template
  into `jobs/<Company> - <Job title>/` as "Resume", links it, and continues as APPS-DOC-17. When the copy
  fails (no default template) its error shows in red under the section and nothing opens.
- APPS-DOC-19: Attached files with the same file name on one application, in either row, each show
  "Attached <date>" ("Attached Nov 2, 2026") after "File" and before any "Sent <date>". Those attached on the
  same day show the time too ("Attached Nov 2, 2026, 3:05 PM"). A file with a unique name and a resume folder
  link show none. Unlinking all but one removes its date, and undo brings the dates back unchanged.

### Application questions

- APPS-Q-1: "Application questions" lists the application's questions, oldest first, each with its
  question, its answer's first line ("No answer yet" when empty) and a count: "123" with no limit,
  "123 / 500" with one, red when over. With none it reads "No questions yet. Add the ones the
  application form asks, to draft your answers here."
- APPS-Q-2: "Add" opens a "Question" box with Cancel and Add; Add is disabled while it is
  blank. Enter adds, Shift+Enter is a new line, Escape cancels. The new question opens for editing.
  A typed question that wasn't added counts as an unsaved edit when leaving the application.
- APPS-Q-3: Clicking a question opens it under its row: "Question", the character limit controls
  (APPS-Q-5) and "Answer" with its counter; clicking again closes it. Edits save on their own half a
  second after typing stops, and on closing or leaving. A question left blank isn't saved and shows
  "Add the question before it can be saved."
- APPS-Q-4: An open question has "Answer with AI" (hidden with AI features off), which goes
  to the Documents page with that question open in a tab (RES-182), and a "Delete question" button, which deletes it without asking; Undo
  brings it back. Deleting the application deletes its questions.
- APPS-Q-5: The character limit is off for a new question. Its switch ("Character limit") turns it on
  at 500, with a number box ("Characters allowed", 1 to 50,000; anything else shows "Use a whole number
  from 1 to 50,000." and keeps the last good limit) and a picker: "Highlight extra characters"
  (the default) or "Block extra characters". Turning it off keeps the answer as it is.
- APPS-Q-6: The answer's counter, above the box on the right, reads "N characters" ("1 character") with
  no limit and "N / limit" with one. With "Highlight extra characters", typing past the limit goes on: the
  characters past it get a red background, the counter turns red and the box's border too. With
  "Block extra characters", the box takes no more characters once it reaches the limit, and a paste
  is cut at it; an answer already over the limit (switched from highlight, or written by the AI)
  keeps its text and shows red until shortened. Spaces and line breaks count.
- APPS-Q-7: When the CLI changes a question while it is open, it follows the change unless an edit is
  waiting: one still in its pause saves on top of the change, keeping the outside change to the fields
  the user didn't touch. One that can't save (a blank question) stays and shows "Changed outside the
  app. Save keeps your edits on top of it; Reload drops them." with "Reload", which drops the edits.

## Companies

- COMP-LIST-1: Each company shows as a card or a row with its logo (or monogram, CO-5) and name.
  Clicking one opens the company. Ctrl+click (Cmd+click on macOS) opens its website in the browser
  instead, when it has one that is a web address. The tooltip is the name, the url and "Ctrl+click to
  open the website" ("⌘-click to open the website" on macOS), or the name alone without a website.
- COMP-LIST-2: Search ranks by name (3), notes (2) and website (1) matches, best first, ties in the
  chosen sort's order (COMP-LIST-19). Results are one grid of cards (rows in the List layout) with no
  sections, within the chosen Show filter. Empty states: "No companies yet." and "No companies match "<term>"."
- COMP-LIST-3: The primary + button ("Add company") opens a modal with Website and Name. Create is disabled until a name or a
  valid website is entered. A website needs no scheme: "google.com" and "www.google.com" are valid. Creating goes to the new company's page, and saves the website so the
  profile and logo lookups run.
- COMP-LIST-4: Companies list every job search's companies, not just the current one.
- COMP-LIST-5: A name matching an existing company (as in APPS-ADD-4), or a website on the same host
  (ignoring scheme, "www." and path), shows "<name> is already in your companies." and Create reads
  "Open <name>", which goes to that company. Platform pages (LinkedIn and the like) never match by host.
- COMP-LIST-6: Leaving or pasting into Website with Name empty reads the site, with a spinner beside the
  field, and fills Name with the site's own name (og:site_name, then its schema.org name, then
  legalName), or the host ("acme-rockets.com" is "Acme Rockets") when the site has none or can't be read.
- COMP-LIST-7: A typed name is never replaced, even one typed while the site is being read. A filled-in
  name is replaced when the website changes.
- COMP-LIST-8: With Name blank, the placeholder shows the host's name and Create uses it, without
  waiting for the site. Create or closing the modal cancels a read still running.
- COMP-LIST-9: Each card (not an In play card; for rows see COMP-LIST-24) shows how many applications the user has at
  that company in any job search, as the company or the agency: "No applications" (a search result
  only), "1 application" or "<n> applications".
- COMP-LIST-11: With AI features on, "Allow web search" on (SET-101) and a provider that can search the web (any but Local model),
  tabs "Companies" and "Research" sit at the top of the page; "Research (<n>)" counts jobs
  queued, running or ready. Search and "Add company" show on the Companies tab only. The tab is in the url (`/companies?tab=research`), so Back from another page
  returns to it. Without AI there are
  no tabs.
- COMP-LIST-12: The Research tab lists every research job with its company (a link to its page):
  "Waiting" with Cancel, a spinner and "Researching…" with Cancel, "Ready" with a primary Review, or the
  error with "Try again" and Dismiss. Empty: "Nothing is being researched." Under the company, once the
  run starts: the model, the thinking level (left out for a model without one) and "<n> in, <n> out
  tokens" in short form, rising after each model call while it runs ("41K"), joined by " · ".
- COMP-LIST-13: "Research remaining (<n>)" queues every company never researched and not
  already listed; disabled at 0. Jobs run one at a time in the order queued. A link "Model and thinking
  level" goes to Settings' AI group.
- COMP-LIST-14: Research jobs keep running and stay listed when leaving the page, and after a restart
 : waiting, ready and failed jobs come back as they were, a job that was "Researching…"
  comes back as "Waiting" and runs again, and a job whose company was deleted is gone. A failed job doesn't stop the ones after it. Cancel on a running job stops it and starts the
  next.
- COMP-LIST-15: Without a search the list has up to three sections, each headed by its name and how
  many companies it holds: "In play" (COMP-LIST-16), "Other applications" (cards: companies with an
  application in any job search, none in play) and "No applications yet" (rows). A section with no
  companies is left out.
- COMP-LIST-16: In play lists companies with an application in the current job search, as the company
  or the agency, whose current step (the last one done) is not a Saved, Accepted, Rejected, Withdrawn
  or Ghosted kind. A step planned ahead does not count until it is done. Its heading adds "· open
  applications in your current search". Soonest dated step ahead first, then newest update, then
  name. The first 6 show; past that "Show all <n>" shows the rest and reads "Show fewer". The rest fade in
  or out over 0.2 s as the list's height eases, moving what is below. With reduced motion they only fade.
- COMP-LIST-17: An In play card shows the logo at 48px, the name, and one application's job title (or
  "Untitled application"): the one with the soonest dated step ahead, else the newest update, with
  " + <n> more" when the company has other open applications in the search. Under it: the current
  step's name with its icon (or a dot) on a tint of its color and how long ago it was dated ("today",
  "yesterday", "6 days ago"; by when it was logged if undated, nothing if dated ahead); then, with a
  dated step ahead, a calendar icon and "<step title or name> · <when>", where when is "Today",
  "Tomorrow" or the date, plus ", <time>" for a timed step.
- COMP-LIST-18: A card's second line is "<industry> · <headquarters>" from the profile and kept
  research (the first industry only; one alone when only one is known), else the website's host
  ("stripe.com"), else nothing. Its last line shows a star and the rating ("4.1") when rated and
  "<n> open roles" ("1 open role") when the profile counted them. A row shows the same in columns.
- COMP-LIST-19: Above the list, hidden with no companies: an unlabelled group "All <n>", "With
  applications <n>" and "No applications <n>" (All by default), and "Sort by:" with "Recent activity"
  (the default; tooltip "Newest application update first"), "Name" ("A to Z"), "Rating" ("Highest
  rating first"; unrated last) and "Open roles" ("Most open roles first"; unknown last). Ties go by
  name. The sort orders "Other applications" and "No applications yet", never In play. Both choices
  last until the app restarts. A choice that lists no companies reads "No companies with
  applications yet." or "Every company has an application."
- COMP-LIST-20: The page has no visible title. One row above the list holds, left to right, search
  ("Search companies"), the groups (COMP-LIST-19), the layout button (COMP-LIST-22) and the + button right
  after them; it never wraps.
- COMP-LIST-21: When that row is narrower than 75rem, the groups become two dropdowns: "All (<n>)",
  "With applications (<n>)", "No applications (<n>)" and "Sort: Recent activity", "Sort: Name",
  "Sort: Rating", "Sort: Open roles". They hold the same choices as the groups.
- COMP-LIST-22: The layout button, hidden with no companies, shows the current layout's icon and is
  named "Layout: Medium cards" (or the current one). Its menu holds "Small cards", "Medium cards" (the
  default), "Large cards" and "List", the current one ticked. Picking one closes the menu and applies at
  once. The choice survives restarts (per machine).
- COMP-LIST-23: The card layouts size the "In play", "Other applications" and search result cards.
  Medium is as COMP-LIST-9, COMP-LIST-17 and COMP-LIST-18 describe. A small card leaves out the second line
  and the open roles; a large one adds up to two lines of the company's own description (its site's, else
  Wikidata's) when the profile has one. An In play card says the same at every size, with a 36, 48 or 64px
  logo. "No applications yet" is rows in every layout.
- COMP-LIST-24: In List every section and the search results are rows. An In play row holds what its
  card does; the others hold COMP-LIST-18's columns and the application count, which "No applications yet"
  leaves out. In play rows drop the job title when the list is narrower than 50rem, and how long ago the
  step was under 44rem, where rows with a count drop the open roles.

### Company page

- CO-1: "← Back" goes to the companies grid. An unknown id shows "Company not found".
- CO-39: The logo is a button, "Edit logo": hovering or focusing it fades it and shows a pencil, and
  clicking it opens the "Logo" modal (no heading; "Logo" is its accessible name): the logo,
  with its status (CO-3) and buttons (CO-2) to its right, a drop zone under it (CO-41), and "Cancel"
  and "Done" at the bottom. The page itself shows no logo buttons or status. The logo stays faded
  with a spinner while the lookup after saving a new website (CO-7) runs.
- CO-2: The "Logo" modal's buttons, under its status: a refresh icon ("Find logo", or "Find logo
  again" when a logo shows; disabled without a website), "Select" (file picker), and a trash icon,
  "Remove" (only while a logo shows). Only the pressed button spins; the others, the drop zone and
  "Done" are disabled meanwhile.
- CO-40: The modal's buttons and drop zone change only the logo it shows. "Done" saves that ("Saving…")
  and closes; "Done" with nothing changed just closes. "Cancel" closes and keeps the saved logo, and
  Escape with a change asks "Discard changes?". A lookup that finds nothing changes neither.
- CO-41: Dropping an image file on "Drop an image here" shows it in the modal as "Select" would
  ("Reading the image…" meanwhile). A file over 8 MB or not an image shows why instead.
- CO-3: Beside the logo in the "Logo" modal: "Looking…", "Waiting for a file…", "Reading the
  image…", "Saving…", "Using an image you chose.", "Found on <url>", "No logo found on that site.",
  "This website blocks automatic logo fetching. Select an image instead.", "Add a website to look a
  logo up automatically.", "No logo yet.", or the error.
- CO-4: A logo the user chose is never replaced by an automatic lookup (launch, a new website). The
  modal's refresh can find the site's logo over it, which "Done" saves as found on the site.
- CO-21: A removed logo stays removed: launch and a new website don't look it up again. The modal's
  refresh still does.
- CO-5: Without a logo, companies show a colored monogram of their initials: the first two capital
  letters when the name has two ("Corvane (Blue Harbor)" reads "CB", "GitHub" "GH"), else the first
  letters of the first two words, punctuation skipped.
- CO-35: In dark mode every company logo (not monograms or contact photos) sits on an off-white
  rounded tile, inset from its edges.
- CO-6: Form: Name, Website, Phone (CO-42), Rating ("of 5"; 1.0 to 5.0 with at most one decimal, else "A
  rating from 1.0 to 5.0") with Reviews to its right, Notes. Save is disabled unless something
  changed, the name is filled and the rating is valid. Revert drops the edits. Save (primary), Revert
  and the delete button (trash, danger color) sit in a row beside the logo, under the name, their
  bottom level with the logo's, not under the form.
- CO-42: Phone is the employer's own number, printed on the work search report (HOME-47). Leaving the
  field or saving formats it as JRN-REF-12 does ("5551234567" becomes "(555) 123-4567"); cleared, the
  company has none.
- CO-7: Saving a new website looks up the logo and the profile automatically.
- CO-8: Applications: every application at this company, as the company or as the agency, newest
  first. Grouped under each job search's name when there is more than one, current search first.
  "None yet." when empty.
- CO-9: Clicking an application card switches to its job search if needed, opens or focuses its tab,
  and goes to Applications.
- CO-10: Profile: "Look up" / "Refresh" (disabled without a website). Status reads "Looking them up…",
  the error, "Add a website to look the company up.", "Out of date.", or "Updated <date>".
- CO-11: Opening a company whose profile is missing or older than 30 days looks it up automatically.
  A lookup where the website, the job board and Wikidata all failed and nothing was found (offline)
  counts as older than 30 days once it is an hour old, both on opening and in the launch pass.
- CO-12: A found profile shows a tagline, a summary, facts (each with its source as tooltip), open
  roles on their job board with teams and locations, and social links. A saved Reviews url appears as
  "Reviews" in place of Glassdoor; otherwise Glassdoor always appears, as a search link when no profile
  link was found. Sites turned off in Settings' "Company links" are left out (Glassdoor's search
  link too); a saved Reviews url still shows. "Nothing found on Wikidata, a job board." lists sources
  that came back empty; one that couldn't be reached (offline, timeout, server error) isn't listed.
- CO-46: A summary taken from the company's own about page gives each paragraph once, without the number of a
  numbered list, and leaves out the text under a heading that is only an executive's job title ("CEO and
  Co-Founder"), up to the next heading. When that heading is in a list item, the rest of that item is left
  out and the text after the item is kept. (sc-813)
- CO-13: Contacts: everyone whose "Works at" is this company, by name, with photo or monogram, name,
  job title, "Prefers <method>" and their email, phone and profile url, the preferred one first.
  "None yet." when empty.
- CO-16: The email opens the mail app, the phone the phone app (Messages when they prefer Text), and
  the profile url the browser. A profile url that isn't a web address is plain text. An extension
  ("x12", "ext. 12", "#12") is left off the number dialed.
- CO-14: Clicking a name opens the contact modal (JRN-REF-4).
- CO-17: "Open" beside Reviews opens the typed url in the browser, before saving too; it is hidden
  when the field isn't a web address. Under Rating, "Checked <date>" shows when the rating was last
  saved with a new value, and goes away when the rating is cleared.
- CO-22: "Open" beside Website opens the typed url in the browser, before saving too; it is hidden
  when the field isn't a web address.
- CO-15: "Add contact" opens the modal titled "New contact" with "Works at" set to this company, no
  photo buttons and no "Delete contact". Save is disabled without a first name and creates the
  contact; Close (X) or Escape creates nothing, Escape asking first once something is typed (A11Y-31).
  Photos can be added once it is saved.
- CO-18: Saving a new name shows it at once on application cards, tab tooltips, Home's week
  board and Applications search, without a restart.
- CO-19: A website that is a page on a shared site (LinkedIn, GitHub, Crunchbase, Glassdoor, Notion,
  Google Sites, a job board...) is not looked up. Profile and logo status read "That's a page on
  <platform>, not the company's own site." The platform's own homepage (linkedin.com), and any of its
  pages when the company is that platform (GitLab at about.gitlab.com), is looked up as usual.
- CO-20: The profile sits in its own column on the right; both columns scroll together. When the page is
  under 800px wide, it moves to a "Profile" tab beside "Details" instead, with no horizontal scroll. The logo
  and name stay above the tabs. At 800px and wider the tabs are not shown. Resizing across that width keeps unsaved edits and a lookup in progress.
- CO-23: A trashcan ("Delete company") at the right of the name opens "Delete <name>?". It reads "You have no
  applications at <name>." or "<name> has <n> open application(s)" (or "no open applications") with " and
  <m> closed" when any are closed. Open means the current step isn't Accepted, Rejected, Withdrawn or
  Ghosted. Counts cover every job search, as company or agency.
- CO-24: With applications, a primary "Move" button sits right of the count. Clicking it hides the button
  and shows a closed "Move to" search over the other companies (no Create). Delete is red and always
  enabled; it reads "Move and delete" once a company is picked, and with none picked leaves the
  applications without a company. With contacts at the company it adds "<n> contacts work here and will
  have no company." Cancel and Escape change nothing.
- CO-25: Delete removes the company and goes to the companies grid. Moved applications show the new
  company, as company or as agency; an agency that would equal the application's own company is cleared.
  Left applications show no company. Undo on the grid brings the company back and moves its applications
  back.
- CO-44: Undoing a company delete, or restoring the company with the CLI, shows it again at once on its contacts,
  the work experiences there, references who work there and the applications left without it. (sc-832)
- CO-36: A moved application's Office reads "Not specified" (LIST-10); undoing the delete moves it back
  with the office it had.
- CO-26: With AI on (as COMP-LIST-11), the profile column starts with "Research with AI" ("Research
  again" once saved, beside "Researched <date>"). While queued it reads "Waiting to research…", while
  running "Researching…", each with a spinner, Cancel and "Go to research", which opens the Research tab. Done: "Research is ready." and a primary
  Review, disabled with the tooltip "Save or revert your edits first" while the form has unsaved edits.
  Failed: the error, "Try again" and Dismiss.
- CO-43: With AI on and a provider that can search the web but "Allow web search" off (SET-101), the profile
  column starts with "Research with AI" (or "Research again" and "Researched <date>") disabled, over
  "Research needs web search, which is turned off." and a link "Turn on "Allow web search" in Settings" to
  Settings' AI group. No research job's state shows. With AI off or a provider that can't search the web,
  there is no button.
- CO-27: Review opens "Research on <name>": a "Changes" list with a ticked checkbox per change, each
  "<label>: <old, struck through> → <new>" (no old value when there was none), the reason for Website,
  Reviews and Rating changes, and its source as a link. Then "Notes to add" ("Added after your notes.
  Clear to skip."), rendered as markdown with Edit/Preview, and "<n> sources" that expands to links. With nothing found it reads
  "Nothing new found."
- CO-28: Save (primary) is disabled with nothing ticked and the notes empty. It writes the ticked
  Website, Reviews and Rating values (a new Rating dates "Checked", a new Website looks up logo and
  profile as CO-7), appends the notes after the user's notes with a blank line, keeps the ticked facts
  and closes; the job leaves the list. "Later" closes and keeps the job; Discard drops it.
- CO-29: Facts kept from research replace the profile's fact of the same label and show "From AI
  research" as tooltip with a "source" link after the value; ones the profile lacks (Funding, say) are
  added after. They stay through a profile refresh and show even with no profile.
- CO-38: Research sends the AI only the company's name, website, reviews page, rating and known facts:
  never the company's notes or the user's applications there.
- CO-31: The logo, name and the Save/Revert/delete row (and the Details/Profile tabs
  under 800px) stay at the top, ruled off by a thin line. Only the content under the line scrolls, and its
  scrollbar starts at the line.
- CO-32: Locations: the company's offices sorted by name, each its name (else its address), the address
  under a name, and "<time>, <distance> one way" when known. "None yet." when empty. "Add location"
  opens "New location"; clicking a name opens "Edit location".
- CO-33: The location modal has Address, "Name (optional)", "Commute, one way" (min) and "Distance, one
  way" (miles). Save is disabled without an address or with a figure that isn't a whole number from 0 to
  600 minutes or 0 to 1000 miles, which shows "A whole number from 0 to <max>". Cancel and Escape save
  nothing; Escape asks first once something has changed (A11Y-31).
- CO-34: "Edit location" has a trashcan ("Delete location") asking "Delete this location? Applications at
  it will have none." Undo brings it back, and the applications at it show it again. Deleting the
  company deletes its locations; undoing that brings them back.
- CO-47: Undoing a location delete, or restoring the location with the CLI, sets Office back to it at once on
  the applications at it, even after a step was added to one meanwhile. Saving one then keeps it. One whose
  details were saved while the location was deleted stays at "Not specified". (sc-832)
- CO-30: Notes are markdown. With text they show rendered, with "Edit" to switch to the textarea and
  "Preview" back; empty, they are the textarea. Opening a company, Save and Revert show them rendered
  again.
- CO-37: When the CLI changes the company while its page is open, an untouched form follows the change.
  One with unsaved edits keeps them and shows "Changed outside the app. Save keeps your edits on top of
  it; Reload drops them." with "Reload", which drops the edits. Save writes only the fields the user
  changed. The location modal and the contact modal ("Edit location", an existing contact) do the same;
  a new one isn't affected.
- CO-45: (sc-185) Leaving the company's page with unsaved edits, for another page, another company or one of its
  applications, asks "Save your changes?" ("“<name>” has edits that have not been saved.") with Cancel,
  Discard, Save and "Don't ask again, always save", as APPS-TAB-20. Cancel stays with the edits. A save
  that fails, or can't go (no name, a bad rating), stays too, and a notice at the bottom of the window
  reads "Your change wasn't saved: <why>". Switching the job search in the sidebar doesn't ask.

## Journal

- JRN-1: Sections: Profile, Notes, Work Experience, "Outside work", Education, Certifications,
  "Awards and recognition" and Skills. Each section
  collapses; collapse state survives leaving the page (not restarts). Collapsing a section keeps an edit
  open in it, unsaved, for when it expands. Each "Add ..." or "Edit profile"
  button expands its section.
- JRN-2: Empty state: "No work experience yet. Add your jobs, in as much detail as you like."
- JRN-3: When the CLI changes an item while its edit form is open (profile, notes, a job, a highlight,
  education, a certification, an award, a skill's note, a reference's relationship), an untouched form
  follows the change. One with unsaved edits keeps them and shows "Changed outside the app. Save keeps
  your edits on top of it; Reload drops them." with "Reload", which drops the edits. Save writes only
  the fields the user changed. Forms for new items aren't affected.
- JRN-4: The add buttons in the section headers ("Add experience", "Add highlight", "Add education",
  "Add certification", "Add award", "Add skill") are a bare + named by their label and tooltip, with
  no background until hovered or focused, when it fills with the primary color. An item's Edit and
  Delete (a reference's Edit and Remove) are a pencil and a red trash button, named by their label.
  A profile link row and a key metric row are removed with a red trash button. "Edit profile" and
  "Edit notes" in the section headers are pencil buttons named by those labels.
- JRN-5: The page heading is "Career Journal", with no subtitle under it.
- JRN-6: (sc-185) Leaving the page with a form changed (any section's, in an edit or a new item) asks "Save your
  changes?" ("This page has edits that have not been saved."), once for all of them, as CO-45. Save saves
  each. If a form isn't ready to save (a
  highlight with no title, say) none is saved; if a save is refused the rest stay open. Either way the
  notice gives the reason. A form opened but not
  changed doesn't ask. A new experience, education or award an interview filled counts as changed, with
  its highlights; Discard drops it with its conversation, as Cancel does. An interview not yet saved to
  its form doesn't ask, since it comes back (JRN-AI-19), unless JRN-AI-43 applies. If the card was typed in
  since the interview's last reply it asks even with SET-5 on, without "Don't ask again", adding "Saving ends
  the interview, and answers it hasn't put in the form yet stay only in its history."; Discard drops only the
  typing. After "Discard interview" the card's text counts as unsaved again.
- JRN-7: (sc-185) While a form is open on any job card (a job, a highlight, a reference), or a job's interview
  has an unsent answer or an edit open in its draft panel, a job saved with a new company or dates stays on
  the card it was on, with its new company beside its title if the card has another job, and a new job gets
  its own card at the top. They regroup once those are closed or cleared, so a half-typed highlight survives
  its job's Save.

### Profile

- JRN-PR-1: "Edit profile" opens First name, Last name, Email, Phone, Location and Links in place,
  prefilled from the user. It is disabled while the form is open.
- JRN-PR-2: Links are rows of a label (suggests LinkedIn, GitHub, Portfolio, Website; free text
  allowed) and a url, with "Add link" and a trash button per row. "Add link" is disabled at 20 rows.
  Blank rows are dropped on save.
- JRN-PR-3: Save is disabled with an email that is not blank and not an address ("That doesn't look
  like an email."), a link with a label but no url ("Add a url to each named link.") or a link url
  that isn't a web address ("A link doesn't look like a web address."). A url without a scheme is
  fine ("linkedin.com/in/you").
- JRN-PR-4: Saved, the card shows the full name, then email (a mailto link), phone and location, then
  each link labelled by its label or, with none, its site ("alexmorgan.example"). Links open in the
  browser. Cancel drops the edits.
- JRN-PR-5: With nothing filled in it reads "Add your name, contact details and links for your
  resume header."
- JRN-PR-6: Saving the profile writes only the fields edited, so one changed meanwhile by the CLI
  (`journal profile`) keeps its new value.
- JRN-PR-7: Save writes only the fields edited since "Edit profile" opened the form; a field changed
  meanwhile (an undo of a resume import) keeps its new value unless it was edited.
- JRN-PR-8: Removing a link moves focus to the "Remove link <n>" button of the link that took its place,
  else of the link before it, else to "Add link".
- JRN-PR-9: A saved link shows its site's icon (looked up on the site's home) in place of the link icon;
  a site with no icon, or one that can't be reached, keeps the link icon. Each site is looked up once a session.

### Work experience

- JRN-WE-1: "Add experience" opens a "New experience" card at the top and expands the section. It is
  disabled while that card is open.
- JRN-WE-2: Form: Title, Company (picker), Start and End months, "Current role" (hides End), Description
  (markdown), "Skills and tags".
- JRN-WE-3: Save is disabled with no title ("Add a title."), a start with no end and not current
  ("Add an end month, or mark this as your current role."), or an end before the start ("The end month
  is before the start month.").
- JRN-WE-4: Roles sort current first, then by end month, then start month, newest first. Roles with no
  dates go last.
- JRN-WE-5: Consecutive roles at the same company share one card under the company's logo and name
  (a link to its company page). A return to an employer after another job is a separate card. Roles
  with no company are never grouped and show "No company".
- JRN-WE-6: Each company card collapses. A collapsed card shows its date span, or "N roles · span".
- JRN-WE-7: A role shows title, dates, description and tags (with the user's years). Edit swaps in the
  form; Delete asks "Delete this job, its highlights and its references?".
- JRN-WE-8: Saving a new experience with interview highlights is one undo.
- JRN-WE-9: A role's title is larger and in the accent color, and its header (title, dates, actions)
  sticks to the top of the page while the role scrolls by, until the next role's header takes over.
- JRN-WE-10: Descriptions render markdown lists, including lines starting with "•".
- JRN-WE-11: A new experience saves with all its interview highlights or not at all: if any is
  refused, the error shows on the "New experience" card, starting 'Highlight "<title>": ' (or
  "A highlight: " if untitled), and the card stays open with its highlights and interview.
- JRN-WE-12: A collapsed company card stays collapsed when one of its roles is deleted or re-dated,
  including the role shown first, and when a newer stint at the same company is added.
- JRN-WE-13: A name typed in Company without picking or creating one is matched as in APPS-ADD-4 when
  the job is saved, or created with it; a save that fails creates no company.

### Highlights

A role's projects, accomplishments and shoutouts ("entries" in the code).

- JRN-EN-1: "Add highlight" opens a form under the role's "Highlights": Type (suggests project, accomplishment,
  shoutout and types used before; free text allowed), Title, optional Start and End months,
  Description, "Key metrics" (value + label rows, "Add metric"), Tags.
- JRN-EN-2: Save is disabled with no type ("Pick a type."), no title, or an end before the start.
  Blank metric rows are dropped.
- JRN-EN-3: An entry shows its type badge, title, dates, metrics, description and tags. Edit and
  Delete ("Delete this highlight?").
- JRN-EN-4: A role's highlights list in the order they were added, including several saved at once
  with the role or from its interview. Undoing a highlight's delete puts it back in its place.
- JRN-EN-5: Removing a key metric moves focus to the "Remove metric <n>" button of the metric that took its
  place, else of the one before it, else to "Add metric", and each remaining row keeps what was typed in it. (sc-720)

- JRN-EN-6: "Add highlight" under a role fades out over 0.12 s, then its form in over 0.2 s while what is below
  moves with the height, and back on Save or Cancel. A saved highlight slides in as it fades, and a deleted one
  slides out. In "Outside work" the form slides open and shut under the list, or trades places with the empty
  state the same way as a role's. With reduced motion the height changes at once.

### Outside work

Highlights that belong to no job: side projects, volunteering, mentoring.

- JRN-OW-1: "Add highlight" in the section header opens the JRN-EN-1 form at the end of the list and
  expands the section. It is disabled while that form is open. Type starts as "project".
- JRN-OW-2: Save and the entry's view, Edit and Delete work as JRN-EN-2 and JRN-EN-3. Entries list
  in the order they were added, as JRN-EN-4. Adding and deleting are undoable.
- JRN-OW-3: Empty state: "Nothing yet. Add side projects, volunteering or mentoring."
- JRN-OW-4: Their tags show in Skills like any other journal tag, named by the highlight's title.
- JRN-OW-5: With AI features on (SET-6), the section header shows "Interview me" ("Continue interview"
  once started, with "Discard interview" as in JRN-AI-10). The AI is given every highlight outside a
  job, asks about what is thin or missing and about work not recorded yet. The dialog reads "Interview:
  Outside work".
- JRN-OW-6: Its draft panel, "Outside work", lists only highlights ("No highlights yet." without any),
  with "New", "Updated", "Remove" and "Keep highlight" as on a saved role (JRN-AI-27). There are no
  fields above them.
- JRN-OW-7: "Save changes" writes each highlight the interview added, rewrote or marked "Remove"
  together, and ends the interview. Rewrites that change nothing, and changes to highlights deleted or
  moved to a job meanwhile, are left out. If any of it is refused, nothing is saved: the error shows
  under the section and the interview is kept. New and removed highlights are one undo (UNDO-4).
- JRN-OW-8: Save keeps the conversation as history: later Outside work interviews are given it, newest
  first, as in JRN-AI-21. "Start over" keeps the old conversation as history if it had an answer.

### Education

- JRN-ED-1: "Add education" opens a "New education" card: School, Degree, Field of study, Start, "End
  (or expected)", GPA (free text), a "Did not graduate" checkbox, Description (markdown), "Skills and
  tags". Ticking the checkbox relabels the end month "Left".
- JRN-ED-2: Save is disabled with no school ("Add a school.") or an end before the start ("The end
  month is before the start month."). Months are optional.
- JRN-ED-3: Each shows school, dates ("Aug 2014 – May 2018"; a start with no end reads "– Present"
  unless "Did not graduate" is ticked), "Degree, Field · GPA x", ending "· Did not graduate" when
  ticked, then description and tags. Ordered like jobs: in progress first, then newest
  end. One left with no end month is not in progress; it sorts by its start.
- JRN-ED-4: Edit swaps in the form. The trash button asks "Delete this education?"; deleting is
  undoable. Empty state: "No education yet."
- JRN-ED-5: With AI features on, the "New education" card and each saved education show "Interview me"
  ("Continue interview" once started, with "Discard interview" as in JRN-AI-10). The dialog reads
  "Interview: <school>" ("Interview me" with no school yet).
- JRN-ED-6: Its draft panel, "Education", shows the education's own fields and no highlights; Edit
  opens the education form (JRN-ED-1) in the panel. "Save changes" is disabled with "The education
  needs a school first." while it has none.
- JRN-ED-7: On the new card, "Save changes" fills the form from the draft and ends the interview (the
  card shows "Interview me" again); the card's Save writes it, and Cancel on the card discards the
  conversation. On a saved education, "Save changes" saves it at once; if
  it is refused, the error shows under the education and the interview is kept. Either way the
  conversation becomes that education's history for its later interviews (JRN-AI-21). An unfinished
  new-education interview reopens the card with the form as last sent (JRN-AI-19).
- JRN-ED-8: A saved education's interview is told which of the user's educations it is about.

### Certifications

- JRN-CE-1: "Add certification" opens a "New certification" card: Name, Issuer, Issued, Expires,
  "Credential ID", "Credential url", Description, "Skills and tags".
- JRN-CE-2: Save is disabled with no name ("Add a name."), an expiry before the issue month ("The
  expiry month is before the issue month.") or a url that isn't a web address ("That url doesn't look
  right.").
- JRN-CE-3: Each shows name and issuer, then "Issued Feb 2024 · Expires Feb 2027 · Credential ID x"
  and a "View credential" link. Past its expiry month it reads "Expired Feb 2027" in place of "Expires". Newest issue first,
  undated last.
- JRN-CE-4: Edit swaps in the form. The trash button asks "Delete this certification?"; deleting is
  undoable. Empty state: "No certifications or licenses yet."

### Awards and recognition

- JRN-AW-1: "Add award" opens a "New award" card: Name, "Given by", Received (month), "Work
  experience" (None, or one of the user's roles as "Title at Company"), Description (markdown),
  "Skills and tags".
- JRN-AW-2: Save is disabled with no name.
- JRN-AW-3: Each shows a trophy, name and giver, then "Mar 2024 · Title at Company", description and
  tags. Newest first, undated last. Deleting the role leaves the award, which then shows no role.
- JRN-AW-4: Edit swaps in the form. The trash button asks "Delete this award?"; adding and deleting
  are undoable. Empty state: "No awards yet."
- JRN-AW-5: Award tags show in Skills like any other journal tag.
- JRN-AW-6: With AI features on, the "New award" card and each saved award show "Interview me"
  ("Continue interview" once started, with "Discard interview" as in JRN-AI-10). The dialog reads
  "Interview: <name>" ("Interview me" with no name yet).
- JRN-AW-7: Its draft panel, "Award", shows the award's name, issuer, received month, description and
  tags, and no highlights; Edit opens the award form there ("Name", "Given by", "Received",
  "Description", "Skills and tags") without "Work experience". "Save changes"
  is disabled with "The award needs a name first." while it has none.
- JRN-AW-8: "Save changes" fills the new card or saves a saved award as JRN-ED-7 does, keeping the
  "Work experience" picked on the card or saved on the award. A saved award's interview is told which
  award it is about.

### Notes

- JRN-NO-1: "Edit notes" opens one markdown box in place with Save and Cancel; saved, it renders as
  markdown. Saving it blank clears it.
- JRN-NO-2: Empty state: "Anything about you that doesn't fit another section."
- JRN-NO-3: Save with the notes untouched writes nothing, so notes changed while the box was open (an
  undo of a resume import) stay.

### Skills

- JRN-SK-1: A journal tag's pencil opens "Your experience" years. The value saves immediately (not with
  the form) and is shared by every tag with that name, ignoring case. Clearing it removes the years
  but keeps the skill. A tagged skill left with no years and no note keeps no saved row, so it goes
  when its tags do.
- JRN-SK-2: The Skills section lists every skill once, ignoring case, sorted by name: tags on jobs,
  highlights, education, certifications and awards, plus skills added here. Each shows its years (editable as in
  JRN-SK-1) and its note, or with no note where it is tagged ("Not tagged anywhere" if nowhere). With a
  note, where it is tagged moves to the note's tooltip ("Tagged on ...").
- JRN-SK-3: "Add skill" opens Skill, "Your experience" (years, optional) and Note (optional). Save is disabled with no
  name ("Name the skill."), a name already listed ("Already in your skills.") or years outside 0 to 50
  ("Years must be a whole number from 0 to 50.").
- JRN-SK-4: A skill tagged nowhere has a trash button ("Delete this skill?"). Adding and deleting are
  undoable. A tagged skill has no delete; it goes when its tags do, unless it has years.
- JRN-SK-5: Empty state: "No skills yet. Add one here, or tag your jobs and highlights."
- JRN-SK-6: Each skill's pencil ("Edit note") opens a one-line note box in place with Save and
  Cancel; Enter saves, Escape cancels. Up to 500 characters. Saving it blank removes the note. A note
  on a tag with no saved skill saves one.
- JRN-SK-7: One form is open at a time: "Add skill" closes an open note, and "Edit note"
  closes the add form, dropping what was typed.

### References and contacts

- JRN-REF-1: A role's References list each person with photo or monogram, name, relationship, "Agreed
  to be a reference" badge, and job title · company.
- JRN-REF-2: "Add reference": Person picker (people already on this job are left out; typing a new
  name offers Create, which makes a contact with first word as first name), Relationship (suggests
  manager, peer, direct report, client, mentor; free text allowed). Add is disabled until a person is
  picked.
- JRN-REF-3: Edit changes the relationship inline. Remove asks "Remove from this job?" and leaves the
  contact.
- JRN-REF-4: Clicking a name opens the contact modal: photo ("Choose photo…", Remove, both immediate),
  First name, Last name, Job title, "Works at", Email, Phone, Profile url, "Preferred contact method"
  (No preference, Email, Phone, LinkedIn, Text), "Agreed to be a reference", Notes.
- JRN-REF-5: Save and Revert are disabled until something changes, and Save also without a first
  name. Revert puts the fields back to the saved contact. Close (X) drops the edits; Escape does too,
  asking first when there are any (A11Y-31).
- JRN-REF-6: The trash button ("Delete contact") asks "Delete this contact?", or, when they are a
  reference, "...They are a reference on N jobs and will be removed from all of them." Keep cancels.
  When they are on applications it reads "...They are on N applications..." or "...They are a
  reference on N jobs and on M applications..."
- JRN-REF-12: A North American number is formatted on leaving the field and on save: "5551234567"
  becomes "(555) 123-4567", "15551234567" "+1 (555) 123-4567", and an extension " ext. 89". The
  profile's Phone (JRN-PR-1) does the same, and saved numbers show formatted (JRN-PR-4, CO-13).
- JRN-REF-7: Other numbers are free text and save as typed, international numbers included ("+44 20 7946
  0958").
- JRN-REF-8: Profile url accepts an address without a scheme ("linkedin.com/in/jane").
- JRN-REF-9: Notes grows with its text up to 8 lines, then scrolls.
- JRN-REF-10: Deleting the contact from elsewhere while its modal is open closes the modal.
- JRN-REF-11: The name, photo, Delete, Revert and Save stay fixed at the top of the modal; only the
  fields below them scroll.
- JRN-REF-13: One form is open at a time in a role's References: "Add reference" closes an
  open relationship edit, and Edit closes the add form, dropping what was typed.
- JRN-REF-14: "Add reference" and its fields trade places, and references slide in and out, as in JRN-EN-6. A
  reference's Edit and Remove buttons trade places with its relationship field, Save and Cancel the same way,
  which open out from the row's end and close back to it.

### AI interview

Needs AI features on (SET-6) and the chosen AI provider (SET-26) installed.

- JRN-AI-1: The new-experience card shows "Interview me" ("Continue interview" once started). It is
  hidden with AI features off.
- JRN-AI-2: The dialog picks a Model from the AI provider's list (Claude Code: Haiku, Sonnet default,
  Opus, each its family's latest model; Antigravity: what `agy models` lists, a model's thinking levels
  (XHigh included) as one model, with Gemini 3.8 Flash as the default, or the first listed when it isn't
  there, and Max runs XHigh where the model has it (sc-735); Codex: what it lists, with its own default model as the default; GitHub Copilot:
  "Auto" only) and Thinking (low default, medium, high, max; hidden for a model or provider
  without it, such as Haiku or GitHub Copilot). The choice is saved and kept across launches.
- JRN-AI-3: "Start interview" starts it with what the form already holds, which is also where the
  draft panel (JRN-AI-22) starts. Replies stream in as markdown, each in its own outlined block on
  the left, the user's in filled blocks on the right. While the AI replies a spinner shows under the
  conversation, with "Thinking…" before text arrives.
- JRN-AI-4: Enter sends, Shift+Enter is a new line. Send is disabled while the AI replies or the box
  is empty.
- JRN-AI-6: On a new experience, "Save changes" (JRN-AI-38) fills the experience form from the draft (matching
  the company as APPS-ADD-4 does, or else typing its name in Company for Save to create as in JRN-WE-13,
  so Cancel leaves no company) and lists the highlights under it as "Highlights from the
  interview", each with Edit (save label "Done") and Remove. It also ends the interview: the dialog
  closes and the card's button goes back to "Interview me", with no "Discard interview". It can be used whenever the user has the
  turn; when it can't, a note beside it says why ("The job needs a title first.", "Wait for the
  reply."), or it waits for an open edit (JRN-AI-25, JRN-AI-35). A company already in the form stays
  unless the AI names another, which replaces it, also on a second fill.
- JRN-AI-7: Save is held with "Finish editing the highlight first." while an interview highlight is open.
  Saving writes the job and its entries together, or nothing (JRN-WE-11).
- JRN-AI-8: Closing the dialog (x or Escape) only hides it; the interview keeps running until
  "Save changes", Discard, Cancel on the card, or leaving the Journal page (JRN-AI-19). While it runs the x's tooltip reads "Hide. The interview
  keeps running."
- JRN-AI-9: The transcript follows new text unless the user has scrolled up.
- JRN-AI-10: Once started, even before the AI's first reply, "Discard interview" shows next to
  "Continue interview". It stops the interview, deletes its conversation (JRN-AI-19) and the button
  goes back to "Interview me"; the form keeps what was typed. After at least one answer it first asks "Discard
  this interview? The conversation will be lost." with "Discard" and "Cancel".
- JRN-AI-11: The answer box takes at most 20,000 characters; past 18,000 a count shows under it
  ("18,001 / 20,000"). If a send fails, its bubble is removed, the error shows and the text goes back
  into the box.
- JRN-AI-12: The interview is also told the user's location, links, education, certifications,
  awards (marking those from the job being interviewed), journal notes (JRN-NO-1) and skill years and
  notes, so it doesn't ask for them; never their email or phone.
- JRN-AI-13: Before it starts, the dialog says "Answer in as much detail as you like, or say "skip" to
  move on." It doesn't name the provider; Settings does (SET-104).
- JRN-AI-14: Each saved role shows "Interview me" ("Continue interview" once started, with "Discard
  interview" as in JRN-AI-10) next to Edit; hidden with AI features off. The AI is given the saved
  job and all its entries and asks about what is vague or missing.
- JRN-AI-15: On a saved role, "Save changes" (JRN-AI-38) saves the
  draft straight to the journal and closes the dialog, with no review step. It has the same limits
  and note as on a new experience (JRN-AI-6). A company the AI leaves out or names the same stays;
  another name is matched or created as in JRN-AI-6.
- JRN-AI-17: "Save changes" writes the job and each entry the interview added, rewrote or marked
  "Remove" together, and ends the interview. Rewrites that change nothing, and changes to entries
  deleted meanwhile, are left out. If any of it is refused, nothing is saved: the error shows under
  the role and the interview is kept. New and removed entries are one undo; rewrites are
  not (UNDO-3).
- JRN-AI-18: While the AI writes a hidden change to the draft, or resends changes the app couldn't
  apply, the transcript shows "Updating the draft…" in place of "Thinking…" until text or the change arrives.
  Changes still unreadable after two tries show "Some changes to the draft could not be applied."
  with the reasons; the ones that worked stay.
- JRN-AI-19: An interview's conversation is kept until Discard, or Cancel on the new-experience
  card. Leaving the Journal page or quitting (or a crash) stops it, but coming back shows it again:
  a saved role shows "Continue interview" and "Discard interview", and an unfinished new-experience
  interview reopens the "New experience" card with the form as last sent and the conversation. A
  reply cut off part way is kept as far as it got.
- JRN-AI-20: A conversation with no session running (after JRN-AI-19 or JRN-AI-33) takes an
  answer again, with the placeholder "Your answer picks the interview up where it left off", which
  carries the interview on from where it stopped. "Start over" begins a new conversation.
- JRN-AI-21: Save keeps the conversation as the job's history (a new experience's goes with the job
  the card's Save creates, after "Save changes" ended it; Cancel on the card deletes it). Later interviews on that job are given its earlier conversations, newest first. "Start
  over" on a saved job keeps the old conversation as history if it had an answer.
- JRN-AI-22: Once an interview has started, a "Work experience" panel left of the chat shows the
  draft: the job's title ("No title yet" without one), company and dates, description and tags, then
  "Highlights" ("No highlights yet." without any). The AI updates it as it goes, and what it changed since
  the user last sent something is highlighted. The draft is kept with the conversation (JRN-AI-19).
- JRN-AI-24: While the AI replies the panel reads "Locked while the AI replies" and nothing in it can
  be edited.
- JRN-AI-25: Between turns, Edit on the job or an entry opens it in the panel (Save, Cancel); the job
  needs a title ("Add a title."). One edit is open at a time. While it is open, Send, Enter,
  "Start over" and "Save changes" wait, and the answer box reads "Save
  or cancel your edit to the draft first." Saved edits work on a paused interview too.
- JRN-AI-26: A saved edit adds a note to the chat ("You edited the job", "You edited “Billing”",
  "You removed “Billing”", "You kept “Billing”") and goes to the AI with the next message, which is
  told the user's version is final.
- JRN-AI-27: The trash button on an entry the interview added asks "Remove this highlight from the
  draft?" with "Remove". On a saved job's entry it marks it "Remove" without asking, with "Keep
  highlight" to take it back. A saved job's entries also show "New" and "Updated".
- JRN-AI-28: When the AI provider reports token counts, each reply shows its own under its block
  ("14K in, 640 out tokens", any hidden retries of its draft changes included), and the bar above
  the chat shows the interview's total after the model and thinking level ("Sonnet · low thinking ·
  41K in, 2.3K out tokens"); with no session running it reads "This interview: 41K in, 2.3K out
  tokens". Totals cover every session of the interview, resumes included, and are kept with the
  conversation (JRN-AI-19).
- JRN-AI-29: The AI's first message only greets and asks; the draft doesn't change until the user
  has answered. A resumed interview's first reply can change it.
- JRN-AI-31: The dialog's title names the job: "Interview: <title> at <company>" (the title alone
  with no company), from the saved role or the form so far. With no title yet it reads "Interview me".
- JRN-AI-32: A resumed interview carries on without greeting again.
- JRN-AI-33: A reply without the 🐤 line (SET-65) changes nothing in the draft and ends the session with
  "The AI lost track, so its reply was dropped. Answer to carry the interview on in a new
  session." in red, which then works as in JRN-AI-20. When
  it was the opening reply, the message ends "Start over to try again." instead.
- JRN-AI-34: When the AI provider can't list its models (SET-72), the dialog shows "Couldn't list
  Antigravity's models." with "Try again" in place of Model and Thinking, and "Start interview" (or
  "Start over") is disabled. Once "Try again" lists them, the pickers come back and
  start is enabled.
- JRN-AI-30: Once there is a conversation, a copy button at the top right of the chat ("Copy
  transcript") copies it as plain text, the AI's lines as "Interviewer: ...", the user's as
  "User: ..." and notes in parentheses. Its label reads "Copied" for two seconds after, or "Couldn't
  copy" if the clipboard refused.
- JRN-AI-35: While a highlight under "Highlights from the interview" is open for editing, "Save
  changes" is disabled with "Finish editing the highlight first." beside it, and the open edit is kept.
  Done or Cancel on the highlight enables it again.
- JRN-AI-36: After "Save changes" on a new experience, picking another company on the new-experience form and then
  "Continue interview" shows that company in the draft panel, with the chat note "You changed the
  company on the form to “Initech”" ("You removed the company on the form" when cleared). Opened while
  the AI replies, this happens when the reply ends. Until it is done, Send and "Save changes"
  wait. The AI is told as for a panel edit (JRN-AI-26), and a second fill keeps the picked company and
  creates none.
- JRN-AI-37: The dialog's title stands alone, on a new experience as on a saved role.
- JRN-AI-38: Once the draft panel shows, the bar above the chat has one button to finish, "Save
  changes" (primary): it saves a saved role (JRN-AI-15) and fills a new experience's form (JRN-AI-6),
  shown while the interview runs and after it stops (JRN-AI-20), with the note on why it is disabled
  beside it. There is no "Wrap up", "End interview" or "Hide" on the panel.
- JRN-AI-39: Every "Interview me" (a job, Outside work, an education, an award) uses the same Model and
  Thinking choice (JRN-AI-2, SET-94).
- JRN-AI-40: The Outside work, education and award interviews are told the rest of the journal as in
  JRN-AI-12; the Outside work one leaves out the highlights outside a job, since they are its draft.
- JRN-AI-41: The draft panel and the chat open at half the width each, split by a handle named
  "Resize the draft and the conversation". Dragging it or its arrow keys resize them, neither below
  320px; double-clicking it puts them back at half each. Long words in either wrap rather than widen it.
- JRN-AI-42: (sc-742) Saving an interview on a saved job, education, award or "Outside work" writes only what
  the interview changed. Fields and highlights it left alone keep what an undo, an edit or the CLI
  gave them while it was open, and a tag or metric removed meanwhile doesn't come back. One added or
  changed meanwhile stays, in its place, unless the interview changed that same metric. If the start from
  one and the end from the other would be the wrong way round, both months are the interview's. An interview
  begun in beta 9 or earlier still saves everything it holds.
- JRN-AI-43: (sc-185) Leaving the Journal with text in an interview's answer box that wasn't sent, or an edit open
  in its draft panel and changed, asks "Save your changes?" as in JRN-6, also with the dialog hidden. Save
  keeps the draft edit in the interview, as the edit's own Save does. It never sends an answer: the page stays,
  nothing is saved and the notice says "“Interview: <title>” has an answer you haven't sent. Send it or clear it
  first.", so an unsent answer asks even with SET-5 on. Discard drops both and keeps the interview. A blank
  answer, an edit that changed nothing and text left from an interview since saved or discarded don't ask.

### Import from resume

Needs AI features on (SET-6) and the chosen AI provider (SET-26) installed.

- JRN-IMP-1: "Import from resume" in the Journal page header opens "Import from resume"; hidden with
  AI features off.
- JRN-IMP-2: "Choose file…" opens a dialog in the resume folder for .pdf, .docx, .txt and .md files.
  Once read, the file name and its character count show, and the button reads "Choose another file…".
  The dialog reads "A .pdf, .docx, .txt or .md file. Its text goes to <provider>, and you review
  everything before it's saved."
- JRN-IMP-3: Another file type fails with "Choose a .pdf, .docx, .txt or .md file.", a file over 10 MB
  with "The file is over 10 MB.", one that won't parse with "The file couldn't be read as a PDF." ("a
  Word document", "text"), a PDF with no text with "No text could be read from that PDF. A scanned
  resume is only an image; try the Word file or a PDF exported from it.", an empty file with "That file
  is empty." and one over 60,000 characters with "That file is too long to be a resume (over 60,000
  characters)."
- JRN-IMP-4: Model and Thinking are the interview's (JRN-AI-2); changing them here changes both.
  "Read resume" is disabled until a file is read.
- JRN-IMP-5: While the AI reads, the dialog shows "Reading your resume… A long one can take a few
  minutes." and Stop, which returns to the file step. A failed read shows its error there.
- JRN-IMP-6: Review lists, each checked, what the AI found: Profile fields and links, "Work
  experience" (each "Title at Company" with dates and its highlights, each with its type), "Outside
  work" (each highlight's title with its type and dates), Education,
  Certifications, "Awards and recognition", Skills (with years when the resume states them) and Notes.
  Empty sections are left out; with nothing at all it reads "The AI found nothing new to add from this
  resume."
- JRN-IMP-7: The AI decides which bullets become highlights; routine duties stay in the job's
  description. Side projects, volunteering and mentoring outside any job go to "Outside work".
  A summary, languages and other leftovers go to Notes.
- JRN-IMP-8: The AI is sent the saved journal and merges into it: what the journal already has shows
  as a change to it (JRN-IMP-17) or not at all, never as a second copy. A new item the AI still lists
  that matches one starts unchecked with "Already in your journal": a job with the same title and
  company (matched as APPS-ADD-4), a new highlight with the title of one under that saved job, an
  "Outside work" highlight with the title of a saved one there,
  education at the same school with the same degree or no degree on either side, a certification or
  award with the same name, ignoring case. Skills with a saved row, skills only tagged when the resume
  gives no years, and links already on the profile are left out.
- JRN-IMP-9: A profile field the user left blank starts checked; one with a different value starts
  unchecked and reads "(replaces “<current>”)". Fields equal to the saved value are left out.
- JRN-IMP-10: Unchecking a new job disables its highlights; they aren't saved.
- JRN-IMP-11: The button reads "Save N changes" ("Save 1 change"), counting each checked row,
  highlight and field change; with none checked it is disabled and "Nothing to save." shows. Back
  returns to the file step; Cancel or Escape closes it and writes nothing. Escape does nothing while
  saving.
- JRN-IMP-12: Each item saves on its own, so one failure doesn't stop the rest. The summary reads
  "Saved N changes." and, under "These couldn't be saved:", lists each failure as "<name>": <reason>,
  including links past the profile's 20 ("<url>: the profile holds at most 20 links"). Done closes it.
- JRN-IMP-13: A company name is matched as APPS-ADD-4 or created once per name. An award the AI
  ties to a job points at the imported job, at the saved job the AI named, or at the journal's
  matching job when the imported one was left unchecked as a duplicate.
- JRN-IMP-14: The whole import, profile, links and notes included, is one undo; the summary says
  "Undo puts the journal, profile and notes back as they were." Undoing an update writes back only the
  fields the import changed, so a later edit to other fields stays.
- JRN-IMP-15: Items in the AI's reply that can't be read, and merged notes over 100,000 characters,
  are left out, and review says "N items in the AI's reply couldn't be read and were left out." When
  the provider reports tokens, review shows them ("14K in, 3.2K out tokens").
- JRN-IMP-16: A past job with a start and no end month, new or saved, saves as that one month, never
  as a current role.
- JRN-IMP-17: A saved item the resume adds to is listed by its name with "Update", and under it one
  checked row per changed field: "Dates", "Title", "Degree", "Issuer" and the like read "<Label>:
  <old> → <new>" (no old value when it was blank); a description shows as a word diff; "New tags" and
  "New key metrics" list only what is added. A saved job also lists its new highlights ("New
  highlight: <type> <title>") and its changed highlights, each by title with its own field rows.
  Unchecked fields keep their saved value.
- JRN-IMP-18: A field the AI leaves out or sends empty keeps its saved value, tags and key metrics are
  only added, and a change equal to the saved value (spacing aside) isn't listed. A description or
  notes change that drops some saved text starts unchecked and reads "· removes some of your text".
- JRN-IMP-19: With saved notes, Notes reads "Update your notes" and shows a word diff of the saved notes
  against the AI's merged notes, which replace them on Save; notes the AI leaves the same aren't listed.
  With none it reads "Add to your notes" with a preview.
- JRN-IMP-20: An update to an item deleted since the read fails with "<name>": it is no longer in
  your journal" in the summary.
- JRN-IMP-21: When the AI provider can't list its models (SET-72), the dialog shows "Couldn't list
  Antigravity's models." with "Try again" in place of Model and Thinking, and "Read resume" is disabled
  until "Try again" lists them.
- JRN-IMP-22: While any saved journal item (profile, notes, a job, a highlight, education, a
  certification or an award) is open for editing, the dialog shows "Save or cancel the journal edits
  you have open first, so they don't overwrite the import." on the file and review steps, and "Read
  resume" and the Save button ("Save 1 change", "Save N changes") are disabled. A form for a new item
  doesn't count. An unfinished interview disables them too, with its own message (JRN-IMP-26).
- JRN-IMP-23: A profile field or the notes edited after the import keeps its edit when the import is
  undone, while the rest of the import is undone; redo likewise skips one edited since the undo. Links
  are one field: with a link added by hand after the import, undo keeps every link.
- JRN-IMP-24: With no supported AI tool installed, the file step shows "No supported AI tools found.
  Install one of these, then check again." with a link per tool and "Check again" in place of Model and
  Thinking, and "Read resume" is disabled until "Check again" finds one. When the provider picked in
  Settings isn't installed but another is, it shows "<provider> isn't installed on this computer. Pick
  another AI provider in Settings, then come back." there instead, and "Read resume" is disabled.
- JRN-IMP-25: A field of a job, highlight, education, certification or award that the import updated
  and that was edited after it keeps its edit when the import is undone, while its other fields are
  undone; redo likewise skips one edited since the undo. A journal item's edit form open across the
  undo writes only the fields edited in it on Save, so it doesn't put the import's values back.
- JRN-IMP-26: While a saved job, education, award or Outside work has an unfinished interview, the file
  and review steps show "Continue and save this unfinished interview, or discard it, before you import.
  Saving it later would overwrite the import." ("these unfinished interviews" for several) and list each
  by name ("Engineer at Acme", the school, the award, "Outside work") with "Discard interview" and
  "Continue interview". Continue closes the import and opens that interview, expanding its section and
  company card if collapsed. Discard asks "Discard this interview? The conversation will
  be lost." first once the user has answered, and the import carries on in place once none is left. A
  new item's interview doesn't count.

## Documents

- RES-1: The Documents page has a "Documents" panel on the left and the document area on the right. With
  nothing open the document area shows "No documents open".
- RES-3: Dragging the handle between the panel and the document area resizes the panel between 200
  and 480 px. With the handle focused, Left/Right change it by 16 px and Home/End jump to the limits;
  a double-click resets it to 280 px. The width survives restarts (per machine). In a smaller window a wide
  panel narrows to leave the document area 360 px, and gets its width back in a larger one.
- RES-379: "Collapse" at the bottom of the panel ("Collapse the documents panel") collapses it to a rail with
  a document icon and a chevron. Clicking anywhere on the rail, "Expand the documents panel", brings it back with its
  search, scroll and picked tab as they were. The choice is kept per machine.
- RES-380: With nothing open the panel is never collapsed and "Collapse" is hidden.
- RES-381: When the page is too narrow for the panel beside a usable document (under 664px, so a window under
  about 880px with the sidebar expanded), the panel starts collapsed whatever the choice in RES-379.
  Expanding it there gives it the whole page and hides the document area, open editors kept, until
  something is opened from it or it is collapsed again; the tab shortcuts do nothing until then. With nothing open the panel has the whole page. The
  messages above the document area (RES-4, a failed open, an export) then show above the panel. Widening the
  window goes back to that choice.
- RES-382: The panel slides as the application list does (APPS-CARD-17).
- RES-4: When pandoc or typst can't run, the document area shows "Resumes can't be rendered to PDF."
  with a line per failing tool ("pandoc can't run: <error>") and "Check again", which reruns the check
  and hides the message once both run.
- RES-6: Opening a document gives it a tab named by its folder ("Resume"), after its company for an
  application's document (RES-320); a PDF from the folder gets one too. Templates and job
  documents can be open together. Opening a document that is already open
  focuses its tab instead of opening a second one. The focused tab's row in the Documents panel is tinted
  with an accent bar.
- RES-242: While a markdown or Style editor has focus, its bottom right corner reads "Press Ctrl+M to Tab
  out of the editor" (macOS "Press ⌃⇧M to Tab out of the editor"). Pressing that key makes Tab and Shift+Tab
  move focus out of the editor instead of indenting, and the hint reads "Tab moves focus. Press Ctrl+M to
  indent with Tab"; pressing it again switches back. The choice holds in every editor until the app
  restarts.
- RES-7: The editor wraps long lines. The front matter starts folded, unless its YAML doesn't parse.
- RES-8: Front matter YAML that doesn't parse is underlined on its line as you type, with a hover message
  starting "Settings block at the top:".
- RES-9: A document with unsaved changes to its markdown or its style shows a dot on every open tab of it
  (markdown, PDF, history and Style) in place of its close button until hovered, and one ("Unsaved
  changes") beside it in the Documents panel. Undoing back to the saved text clears them all.
- RES-10: Mod+S on any tab of a document (markdown, PDF, history or Style) saves its markdown and then its
  style, clearing the dot on all its tabs. A file saved for the first time without an `id` gets one in its
  front matter, shown in the editor at once; a single undo removes it. A failed save shows "Couldn't
  save: <error>" on the markdown, PDF and Style tabs and keeps the dot.
- RES-399: The markdown, PDF and Style tabs have "Save" at the right end of their header, which does what Mod+S
  does (RES-10). It looks and reads as disabled, and does nothing, while neither the markdown nor the style has
  unsaved edits, but still takes focus and keeps it after a save. Its tooltip gives the shortcut ("Save (Ctrl+S)").
  Clicked with text just typed in a "Details" field or a Style setting, it saves that text too.
- RES-11: Undo history, cursor, scroll and folds are kept per markdown tab across tab switches and moves
  while the page is open.
- RES-12: Leaving the Documents page with one unsaved document asks "Save your changes?"
  ("“<name>” has edits that have not been saved."), focusing its tab, with no "Don't ask again". Save saves
  it, Discard drops it, and Cancel or a failed save stays on the page. Several are asked about together
  (RES-152).
- RES-13: Closing the window with unsaved documents asks "You have unsaved changes." with "Discard changes"
  and "Cancel".
- RES-14: Every edit is rendered to PDF while "Auto-render" is on (the default). The document's PDF tab
  updates without scrolling back to page 1, unsaved edits included.
- RES-15: A document renders with the `style.typ` or `pandoc-template.typ` in its own folder. With the Classic style the header shows `name` large and centered, with `email`, `phone`, `location` and `links` on one
  line under it, separated by "|". The email links to `mailto:`.
- RES-16: In a resume, `### Title | Company | Dates` renders on one line: the title bold, the middle parts
  after "·", the last part right-aligned. `## Section` renders uppercase with a rule under it.
- RES-17: A cover letter shows `date` (or today's date, "October 26, 2026" style), then `recipient`,
  `recipient-title`, `company` and each `address` line, then the body.
- RES-18: `paper` (letter or a4), `margin`, `font-size` and `accent` in the front matter change the PDF. A
  bad value fails the render on that front matter line, e.g. "Render failed (line 4): paper must be letter or
  a4, not "legal"".
- RES-19: `\newpage` alone on a line starts a new page in the PDF.
- RES-20: The preview's status reads "Rendering…" during a render, or "Render failed" in red. After a
  successful render, "Rendered in N ms" (or "N.N s" from one second) shows at the bottom right of the
  preview in a solid box with a border, readable over the page or the backdrop at either zoom and in either
  theme.
- RES-21: A failed render shows its message above the PDF, which keeps showing the last good render (or
  "No PDF yet. Fix the error to render one."). When the error has a line, "Go to line N" focuses the
  document's markdown tab (opening it if closed) and moves its cursor to that line.
- RES-290: A typst error in the markdown body has a line (RES-21): the raw typst line itself when the error is in a
  ```` ```{=typst} ```` block, even when the same text appears elsewhere in the document, else the first line of
  the top-level block it came from: a paragraph's first line for its missing image, a list's first line for an
  error in a nested item. A block pandoc's markdown and commonmark read differently (a list right under a
  paragraph line) gives no line.
- RES-207: A render whose pandoc or typst runs past 60 seconds fails with "pandoc didn't finish within 60
  seconds" (or typst); one whose tool prints more than 64 MB fails with "pandoc printed more than 64 MB, so
  it was stopped". Either keeps the last good PDF.
- RES-23: "Fit width" and "Fit page" zoom the preview to the pane's width or to a whole page. They are
  icon buttons named by their tooltips, the one in use shown pressed, after the zoom buttons (RES-376) at
  the left end of the preview header, before the status and every other control. The choice survives
  restarts (per machine).
- RES-383: At any pane size the preview settles on one page size, never flickering between having scrollbars
  and not. At 100%, a one-page PDF that fits the pane shows none, and "Fit page" shows none for one page.
- RES-403: Switching to another tab of the pane and back shows a PDF tab as it was left: the same pages at
  the same scroll position, with no smaller pages showing first. A render that finishes while the tab is
  behind another is drawn when the tab shows again, at that scroll position.
- RES-376: Ctrl+scroll over the preview (⌘+scroll or a pinch on macOS) zooms it in or out from the fit,
  between 25% and 400%, keeping the spot under the pointer in place, instead of zooming the window.
  Before "Fit width" are "Zoom out" and "Zoom in" buttons (tooltips "Zoom out" / "Zoom in") with the
  zoom between them as a percentage of the fit ("100%" at the fit). They step by 25 points (100% →
  125%), snapping a wheel zoom to the next step (110% → 125% in, 100% out), and are disabled at 25%
  and 400%. Clicking "Fit width" or "Fit page", even the one already on, goes back to 100%; so does
  showing another PDF in the view. The zoom group's tooltip reads "Ctrl+scroll to zoom in or out"
  ("⌘+scroll or pinch to zoom in or out" on macOS). The zoom isn't kept across restarts.
- RES-24: With "Auto-render" off, edits don't render; the preview shows "Out of date" until "Rerender"
  is clicked. Opening a document still renders it. Turning it back on renders out-of-date documents. The
  switch survives restarts (per machine). It is in the menu the preview header's "Render options" button
  (an ellipsis, last in the header) opens.
- RES-25: "Rerender" renders the PDF tab's document now, whether or not it changed. It is an icon button
  named by its tooltip, disabled during a render.
- RES-241: A PDF the preview can't show reads "Couldn't show the PDF: the file can't be read as a PDF"
  ("it is password-protected" for a locked one, "a page couldn't be drawn" when a page fails).
- RES-26: A PDF opened from the Documents panel gets a tab and shows read-only ("Read-only"), with page
  count and zoom but no editor.
- RES-27: Opening the Documents page with an empty resume folder writes four template folders, each with
  `document.md` and that look's `style.typ`: "Classic Resume" and "Classic Cover Letter" (both
  `template: default`), and "Sans Resume" and "Sans Cover Letter" (`template: true`), and opens the two
  Classic ones, the resume in front with its PDF in a pane beside it (RES-327). Their name, email, phone, location and links come from the
  journal profile, with placeholders ("Your Name", "you@example.com") where unset. A primary folder with
  anything in it gets nothing, and neither does an empty one while another resume folder has a template.
- RES-28: "New from template" under the Documents tab's "Other documents" heading opens a dialog with Kind (Resume / Cover
  letter), Template, Folder (default "jobs") and Name. Template shows that kind's templates as a
  picker (RES-100), the default first and picked.
  It shows "Copies <template path>." and, when that document has unsaved edits, "Unsaved edits to it aren't
  included." Create is disabled without a name.
- RES-29: Create copies the picked template's whole folder (its `style.typ` or `pandoc-template.typ` and any other files)
  to `<Folder>/<Name>` (made if missing), with a new `id`, no `template` or `template-name` and
  `forkedFrom: <template id>` in its `document.md`, then opens the copy. Anything already there by
  that name shows an error and nothing is written.

- RES-30: With no template of the chosen kind the dialog shows "There is no resume template." (or "cover
  letter") with "Recreate the starter", which writes a fresh Classic starter folder at the top of the folder
  ("Classic Resume 2" if "Classic Resume" is taken), and "Or make a document a template" listing the
  other documents of that kind, with "Make template", which makes the pick the default.
- RES-32: A markdown tab's header has an arrow-out-of-a-box button ("Open PDF in a new tab") that opens the document's PDF
  tab ("acme.pdf") in the pane to the right, starting one if there is room (three panes at most), or focuses
  it if already open.
- RES-33: Document tabs drag, move, group, split and close like application tabs (APPS-TAB-7 to 17, 19, 24, 27 to
  29), with no thumbtack or preview tab. Each pane needs 360px.
- RES-34: Closing the last open tab of a document with unsaved edits, of any kind, asks "Save your
  changes?" (Cancel, Discard, Save; no "Don't ask again"). Cancel or a failed save keeps it open. Closing
  a clean tab never asks.
- RES-35: Closing one of a document's tabs while another stays open never asks about its markdown edits:
  they stay, with the dot, on the tabs still open.
- RES-36: Open tabs, the focused tab, groups and panes are restored when the Documents page opens, per
  machine. Tabs whose file is no longer in the folder, or can't be read, are dropped.
- RES-38: The header's formatting buttons (Bold, Italic, Underline, Strikethrough,
  Subscript, Superscript, Small caps) wrap each selection in `**`, `*`, `[…]{.underline}`, `~~`, `~`, `^`
  or `[…]{.smallcaps}`, keeping the text selected; with no selection they insert the pair with the cursor
  between. Pressing one again on text already wrapped in its markers removes them. Each renders in the
  PDF.
- RES-39: Opening the Documents page with `?open=<path>` (from an application's linked document) opens that
  markdown file in a tab after the restored ones and drops the query.
- RES-40: The header's "Link" button (Mod+K) turns each selection into `[selection](https://)`, or
  `[link text](https://)` with nothing selected, with the text selected; Tab moves to the url. The Bold
  and Italic buttons' tooltips show their keys ("Bold (Ctrl+B)"). Mod+B, Mod+I and Mod+K act on the
  focused editor, ahead of Monaco's own use of those keys.
- RES-41: "Section heading" starts each selected non-blank line with `## `, replacing another heading
  level; "Bullet list" starts each with `- `, replacing `*`, `+` or `1.`. Indentation stays. When every
  line already has the prefix it is removed. On a blank line the prefix goes in at the cursor.
- RES-42: The header's "Insert" menu lists, for a resume: Section, Job entry (`### Job Title | Company |
  City, ST | Jan 2022 – Present` and a bullet), Project entry, Skills line (`**Category:** …`) and Page
  break (`\newpage`); for a cover letter (front matter `kind: cover-letter`): Page break, Greeting
  ("Dear Hiring Manager,") and Closing ("Sincerely," and a name). Picking one inserts it on lines of its
  own, with a blank line from text before it, and Tab walks its placeholders. Each renders in the PDF.
- RES-43: Typing a snippet's name (`section`, `job`, `project`, `skills`, `pagebreak`, `greeting`,
  `closing`) at the start of a line below the front matter offers it as a completion for the document's
  kind. Other words are not suggested.
- RES-44: "Fill details from Journal" (last in the Insert menu) sets `name`, `email`, `phone`, `location` and
  `links` in the front matter from the profile, only for the ones filled in, replacing those keys and
  leaving the rest. It is disabled, with the tooltip "Add your details to your profile in the Journal
  first", when the profile is empty. With front matter that doesn't parse it changes nothing and the
  header reads "Fix the settings block at the top of the document to insert your details." until the next edit. One undo removes it.
  The Details panel has the same action as a button (RES-325).
- RES-45: The panel's "Templates" tab has a full-width "Import template…" button (RES-84), then a
  "Resumes" folder, then a "Cover letters" folder, each listing that kind's templates with the default
  first and "Default" before its name. Rows show the template's name (as in RES-28). Clicking one
  opens it. A kind with no template reads "No resume templates yet." (or "cover letter").
- RES-46: The "Documents" tab's "Applications" folder shows the current job search's applications as rows
  with a small company logo (or a building icon), the job title (or "Untitled application") and the
  current status as a small circle in its color with its icon, labelled with the status. Hovering the
  row shows "<title> · <company or Unknown company> · <n> documents". With no applications the folder
  reads "No applications in this job search yet."; when none match the search or filters, "No
  applications match.".
- RES-47: Clicking an application's row (its caret points right, then down) opens it to list its
  linked documents by file name and its questions, indented under it, or "No documents linked yet."
  when there are none. Clicking a resume folder document opens it in a tab; clicking a file link opens
  it in the OS default app (a PDF in a tab, RES-120). A resume folder link whose document no file has
  shows "Missing document", greyed out.
- RES-49: Right-clicking an application's row, or its "Actions" button (its only button, shown on
  hover), offers "New resume", "New cover letter", "Add question", "Attach resume…", "Attach cover
  letter…" and "Job description". "New resume" / "New cover letter" open the dialog of RES-66; Create
  opens the new document in a tab. The attach items open the file dialog of APPS-DOC-2 and attach the
  pick to the application as that kind.
- RES-50: The Documents tab's "Other documents" folder, below Applications, lists the resume folder's
  documents that are not a template and that no application in any job search links, its loose
  markdown files (a `.md` not inside a document's folder) and its PDFs, in the picked sort (RES-191),
  or reads "No other documents."
- RES-51: The Documents tab's "Search applications and documents" field keeps the applications whose job
  title and company contain every typed word, and the other documents whose name does, ignoring case.
  The header's "Filter" menu has "Only with documents" (hides applications with no linked documents)
  and "Hide closed applications" (hides Accepted, Rejected, Withdrawn and Ghosted, by kind); each shows a tick when on, and
  "Filter" is tinted while either is. Open applications, the search, the filters and the sort are kept
  when leaving and coming back to the page, and across restarts (per machine).
- RES-52: Right-clicking a document, or its "Actions" button, opens a menu. A document has
  "Rename", "Show in file explorer", "Make template" (not on a template), "Make default template" (on
  a template that isn't the default), "Remove from templates" (on a template), "Version history", "Edit
  style", "Export…", then under an application "Save PDF as…", the sent items (RES-123)
  and "Unlink", then on an Other documents row "Move to…" (RES-244), and last "Delete". A loose markdown
  file has "Rename", "Show in file explorer", "Make document" and "Delete". A file link has "Show in file
  explorer", the sent items and "Unlink". A missing document has "Unlink". A PDF in the folder has "Show
  in file explorer" only. The sent items, in order: "Open sent version" (once sent), "Mark as sent" or
  "Mark as sent again", and "Clear sent" (once sent).
- RES-53: "Rename" swaps the name for a field holding it (a loose file's without `.md`); Enter or leaving
  the field renames the document's folder in place (a loose file keeps `.md`), Escape or an unchanged name
  cancels. The document keeps its links, and an open tab keeps its place and its unsaved edits under
  the new name. A name that is taken shows "Couldn't move <path>: something with that name
  is already there".
- RES-54: "Show in file explorer" opens the OS file manager with the file selected.
- RES-55: "Unlink" removes the document from that application and leaves the file.
- RES-56: "Delete" asks "Delete document?" ("“<name>” goes to the trash.", adding "It is unlinked from its
  application." or "It is unlinked from N applications." when linked, and "Its unsaved edits are lost."
  when it has some). Delete sends the document's whole folder (or the loose file) to the OS trash, removes
  every application's link to it and closes its tabs without asking. Deleting the last document in
  an application's folder (`jobs/<folder>/`, hidden files aside) sends that folder to the trash too.
- RES-57: "Make template" adds `template: true` to the document's `document.md`, making its folder a
  template; a kind can have any number of templates. "Make default template" sets `template:
  default` on it and turns the kind's old default into `template: true`. "Remove from templates" removes its
  `template` and `template-name`.
- RES-58: Files added, changed, renamed or deleted in the resume folder by another program show in the panel
  without a restart, within about a second. Saves and other changes made in the app don't cause a reread.
- RES-59: A card at least 288px wide (the panel at about 320px or more) shows the company logo on its left,
  or the company's colored initials when it has none, or a building icon with no company. Narrower
  cards show no logo.
- RES-60: When another program changes an open document with no unsaved edits, its tab shows the new text
  and stays clean, and the PDF re-renders.
- RES-61: When another program changes an open document that has unsaved edits, the edits stay and a bar
  reads "This file was changed outside the app while you had unsaved edits." with "Compare", "Take theirs"
  and "Keep mine". "Compare" swaps the editor for a side-by-side diff ("On disk" / "Your edits") and becomes
  "Hide changes". "Take theirs" replaces the buffer with the file's text (one undo brings the edits back)
  and reads clean. "Keep mine" hides the bar and keeps the dot, even after undoing every edit; the next save
  overwrites the file. Once the
  conflict is resolved, the next one on that file opens on the editor, not the diff.
- RES-62: When another program deletes an open document or moves it out of the folder, its text stays and
  counts as unsaved, and a bar reads "This file was deleted or moved outside the app. Your text is still
  here." with "Save as…" and "Save". "Save" writes it back to its path, recreating missing folders, and a
  recreated document folder gets the Classic style. "Save as…" shows a "Save as" field holding its path;
  Save writes it there as a new document with the Classic style (refused if taken) and the tab takes the
  new name, Cancel or Escape goes back. If the document comes back and its text wasn't edited
  meanwhile, the tab takes the file's text and reads clean, with no conflict bar.
- RES-63: A document renamed or moved within the folder by another program keeps its tabs and unsaved edits
  under the new name. An open folder PDF changed by another program reloads.
- RES-348: When another program changes an open document that then can't be read (still being written,
  say), its tab keeps its text and the page shows "Couldn't open the document: <error>"; an open Style tab
  shows "Couldn't open the style: <error>" the same way. Other files in the same change still update. The
  message stays until every such file has read on a later change, been deleted, or had its tab closed.
- RES-213: A document folder duplicated in Finder or Explorer while the app runs gets a new `id` in its
  front matter within about a second; one duplicated while the app is closed gets it at the next launch,
  even if the original was saved in between. The original keeps its `id`, so its application links still
  open the original, whichever lists first. The copy's history reads "Gave <copy> its own id: it shared
  <original>'s". An open copy with no unsaved edits takes the new `id` and stays clean; saving one with
  unsaved edits keeps the new `id`. Restoring an older version of the copy keeps its new `id`.
- RES-214: A copy that still shares a linked document's `id` (its settings block can't be edited, so
  RES-213 can't give it its own) is not linked: it lists under "Other documents", its "Delete" prompt
  doesn't add "It is unlinked from its application.", and deleting it trashes the copy and leaves the
  application's link opening the original. The copy's Save PDF and Resume Checks get no application's
  listing either.
- RES-92: When the resume folder's version history can't be read and has to start over, the Documents page
  shows "The resume folder's version history couldn't be read, so it started over. Your documents weren't
  changed." once per launch, with a close button ("Dismiss"). The folder's files are untouched.
- RES-64: Misspelled words in the editor are underlined in red shortly after typing, with the hover message
  "“<word>” isn't in the dictionary". Front matter, code, urls, link targets, words with digits and words with a
  capital after the first letter ("AWS", "TypeScript") are never underlined.
- RES-65: An underlined word's quick fix (the lightbulb, or Mod+.) offers up to five "Change to “<word>”"
  replacements and "Add “<word>” to dictionary", which clears that word's underline in every open document.
- RES-66: An application's "New resume" dialog (or "New cover letter") has "Start from" (that kind's
  templates as a picker (RES-100), the default first and picked), then, when any resume folder document of
  that kind is linked to an application, "Or copy another application's resume" (or "cover letter") listing
  "None, use the template" then each as "<Company> - <Job title>: <folder name>"; picking one unpicks the
  template and "None, use the template" picks the default again. With no template that list is
  labelled "Start from" without "None". Then "Name" (default "<Company> - <Job title> - Resume" or "... - Cover Letter", RES-345) and "Saved in
  jobs/<Company> - <Job title>/."; a number is added when the name is taken. With no template of that kind it
  shows "There is no resume template. Create one on the Documents page." (or "cover
  letter") and the first other document is picked; with nothing to start from Create is disabled. Create is
  also disabled with no name.
- RES-67: Create copies the source's whole folder to `jobs/<Company> - <Job title>/<name>/` (`<name> 2` and
  so on when taken; just the job title with no company; characters not allowed in a file name become
  spaces), with a new `id` and no `template` or `template-name`, and links it to the application.
  A copy of a template gets
  `forkedFrom: <template id>`; a copy of another document keeps that document's `forkedFrom`, if any. A source of the other kind shows
  "<path> is a cover letter, not a resume" (or the reverse).
- RES-68: A new cover letter's `document.md` front matter gets the application's `company` and `job-title`
  and today's `date` ("October 27, 2026" style), replacing the template's; its look is the source's
  `style.typ` or `pandoc-template.typ`.
- RES-69: The top of the Documents panel has "Documents" and "Templates" tabs and nothing else,
  "Documents" first and picked the first time. The picked tab is kept when leaving and coming back to the
  page, and across restarts (per machine).
- RES-70: "Remove from templates" on a kind's default, with other templates of that kind, asks "Remove from
  templates?" with a "New default" list of the others; Remove makes the pick the default first. Cancel
  changes nothing. With no other template it removes it without asking.
- RES-71: "Delete" on a kind's default, with other templates of that kind, asks "Delete document?" with the
  RES-56 message, that it is the default template, and a "New default" list of the others; Delete makes the
  pick the default, then deletes as in RES-56.
- RES-349: When the delete in RES-71, or the removal in RES-70, fails, the document is its kind's default
  template again, still in the folder with its tabs open, and the top of the Documents panel shows why the
  delete or removal failed. If it can't be made the default again, that message goes on with "“<name>” is
  no longer the default template and couldn't be made it again. Use “Make default template” on it to put
  it back."
- RES-72: A kind with templates but none marked `template: default` uses its first in folder order as the
  default; with several marked, the first of those.
- RES-73: Each top folder ("Applications", "Other documents", "Resumes", "Cover letters") shows a caret
  on the left (pointing right when closed, down when open), a folder icon (open when open), its name and
  its count. Clicking it closes or opens the folder. Which folders are closed is kept when leaving and
  coming back to the page, and across restarts (per machine).
- RES-74: Each top folder has a + button on the right of its heading: "New folder in Applications"
  makes a subfolder (RES-193); "Add to Other documents" offers "New folder" and "New from template…"
  (RES-28); "New resume template" and "New cover letter template" write a fresh starter at the top of
  the folder (as in RES-30) and open it, the kind's default only when the kind has no template yet.
- RES-75: Each open top folder scrolls its own rows; its heading stays in place, as do the header and
  search above them. Open top folders take only the height their rows need, sharing the tab when they
  don't all fit, but an open one is always at least 96px tall (its heading and about two rows); the tab
  itself never scrolls. Closing or opening one never scrolls another's heading out of place.
- RES-84: "Import template…" opens a file dialog for a `.zip`. A package that can't be used shows why
  under the panel's tabs, e.g. "Templates can't include Lua filters: filter.lua", and installs nothing.
  A package holds only `document.md`, `style.typ` or `pandoc-template.typ`, license `.txt` files,
  `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` and `.svg` images up to 5 MB (in subfolders too, but not under
  `fonts/` or with a name starting with ".") and `fonts/`.
- RES-85: A usable package opens "Import “<name>”" (its `template-name`, else the zip's file name) with
  Kind ("Resume" or "Cover letter"), Fonts (its font files, or "None") and a preview of its document
  rendered with its template and fonts. Cancel installs nothing.
- RES-86: Install adds a template folder named "<name>" ("<name> 2" and so on when taken) at the top of the
  resume folder, with a new `id`, its kind's default when that kind has none, and opens it. Its fonts go in
  the resume folder's `.fonts/`: one already there with the same file name and the same bytes is skipped,
  and one whose name a different file has goes in under a new name (RES-219).
- RES-88: A markdown tab whose document is linked to an application has a briefcase button ("Job
  description") in its header, left of "Open PDF in a new tab". It opens that application's job description
  tab in the pane to the right, starting one if there is room (as in RES-32), or focuses it if already open.
  A document linked to no application has no button; one linked to several uses the first.
- RES-89: A job description tab is named "<Company> job description" (the job title with no company,
  "Job description" with neither) and shows "Read-only", "View posting" (opening the listing url in the
  browser, only when it has one), the job title (or "Untitled application"), the company (or "Unknown
  company") and the description rendered as markdown, or "This listing has no description.". It has no
  editor. Edits to the listing or its company made elsewhere in the app show while it is open. If the
  application is deleted it reads "This application was deleted.".
- RES-90: An expanded application card has "Job description" after "Attach cover letter…", which opens the job
  description tab of RES-89 beside the focused markdown tab, or in the focused group when no markdown tab
  is focused.
- RES-91: Job description tabs are restored with the other tabs (RES-36) and dropped when their application
  no longer exists.
- RES-205: A job description tab reads the description when it opens and after any change to the listing,
  and shows neither the description nor "This listing has no description." until it has loaded.
- RES-93: "Make document" on a loose markdown file moves it into a new folder of its name (without `.md`,
  "<name> 2" when taken) as `document.md`, adds the Classic style for its kind, and opens it. Clicking a
  loose file's row asks "Make it a document?" with "Make document", which does the same; Cancel changes
  nothing. A loose file doesn't render.
- RES-94: "Export…" on a document saves it as `<folder name>.zip` where the user picks: its `document.md`
  without `id`, `template`, `forkedFrom`, with `template-name` set (to the folder name when it had none) and
  whichever of `name`, `email`, `phone`, `location` and `links` it has set to the starter placeholders; its
  `style.typ` or `pandoc-template.typ`; its license `.txt` files; the images RES-84 allows anywhere in its folder
  except a top-level `fonts` folder and dot entries; and the `.fonts/` files whose name starts with a font
  family its template sets, its front matter `font` names, or a `"font"` setting its `style.typ` declares
  names. The document is unchanged.
- RES-95: A document whose folder has neither `style.typ` nor `pandoc-template.typ` fails the render with
  "This document has no style.typ or pandoc-template.typ. Put one in its folder to render it." A
  symlinked one counts as missing, and one
  that uses a pandoc partial fails with "pandoc-template.typ includes another file, which an advanced style
  can't do".
- RES-96: An image or file the template or a raw typst block reads resolves from the document's own
  folder; one outside it fails the render. Fonts in the resume folder's `.fonts/` can be used by any
  document's template.
- RES-97: When another program changes an open document's `style.typ` or `pandoc-template.typ` (or any other
  file in its folder), its PDF re-renders while "Auto-render" is on.
- RES-98: Opening a document whose saved text, folder files, fonts and the app's render setup are unchanged
  since its last render (in this or an earlier session, including tabs restored at launch) shows that PDF
  at once without rendering, with "Unchanged since last render" at the bottom right of the preview in
  place of "Rendered in N ms". The same applies to an outside touch that changes nothing. Text typed or
  undone back to what was last rendered shows "Unchanged since last render" too, after the render delay.
  "Rerender" always renders (RES-25).
- RES-99: With "Auto-render" off, saving a document that shows "Out of date" renders it.
- RES-100: The template picker shows each template as a card with the first page of its saved
  `document.md` rendered with its template, and its name (as in RES-45) under it. The default's card is
  first and marked "Default"; the picked card is outlined in the primary color. While a page renders
  the card reads "Rendering…", and when it can't render, the template's name. The same render is the one
  its PDF tab shows, so after a template is edited and saved, the picker shows the new first page the next
  time it opens. Unsaved edits don't show.
- RES-101: Hovering a row in the Templates tab for a moment shows that template's first page beside it (as
  in RES-100).
- RES-102: A document whose folder has both `style.typ` and `pandoc-template.typ` fails the render with "This
  document has both style.typ and pandoc-template.typ. Remove one to render it."
- RES-103: A typst error in a document's `style.typ` shows as "style.typ, line <n>: <message>", with "Go to
  line <n>" opening its Style tab at that line. A `style.typ` without `resume` (or `cover-letter`) or `entry` fails with "style.typ doesn't define
  <name>", except as in RES-203; one whose function doesn't take a setting fails with "style.typ: unexpected argument: <name>".
- RES-105: Importing a package with both `style.typ` and `pandoc-template.typ` shows "The package has both
  style.typ and pandoc-template.typ"; one with neither shows "The package has no style.typ or
  pandoc-template.typ". Nothing is installed.
- RES-106: A document's row menu has "Version history", and a markdown tab's header has a clock button
  ("Version history"); both open a "<name> history" tab, beside the document's markdown tab when that is
  open. It lists "Versions of <name>", newest first, each with its date and time and what changed ("Edited
  jobs/Acme - Engineer/Resume", "Renamed … to …"), the newest marked "(latest)", or "No versions saved yet.".
  Saved edits not in the history yet are added before the list shows. Versions from before a rename of the
  document (in the app or outside it) are listed too, also when it was renamed and edited outside the app
  before the history saved either, as long as its `id` stayed the same.
- RES-107: Picking a version shows "Changes": that version (headed with its time) beside the document's
  current text, unsaved edits included (headed "Now"), as a read-only diff. "PDF" renders that version
  with the template it had then, or shows "Couldn't render this version: <message>". Until a version is
  picked the tab reads "Pick a version to compare it with the document now."
- RES-206: When a picked version's text can't be read, "Changes" shows "Couldn't read this version:
  <message>" in place of the diff, and nothing shows beside "Restore this version".
- RES-108: "Restore this version" asks "Restore this version?" ("“<name>” goes back to how it was on
  <time>." plus "Your unsaved edits are replaced too." when it has any, and "The version it replaces stays
  in the history."). "Restore" writes that version's `document.md` and template over the document's,
  keeping other files in its folder, puts the text in the open editor as one undoable edit, and adds
  "Restored <document> to <time>" to the history; the text it replaced is in the history before it.
  Of `style.typ`, `pandoc-template.typ` and `template-settings.json`, the ones that version didn't have
  are removed, so a full template restored from before it had settings renders without today's.
  When the text it would replace can't be saved to the history first, nothing changes and the restore
  fails with "Couldn't save this version to the history". Cancel changes nothing.
- RES-109: The header's "Restore a deleted document…" button (a clock icon, no text) lists "Restore a
  deleted document" with each document deleted in the last 500 history entries and not back at its path
  ("Deleted <time>"), newest first, or "No deleted documents in the history.". Renamed or moved
  documents aren't listed, including one renamed outside the app that kept its `id`; a deleted
  document is listed even when another whose name starts with its own and " to " was renamed in the same
  save. "Restore" recreates the whole folder at its old path, as it was when deleted,
  its "Version history" still listing the versions from before the delete,
  and opens it; a taken path shows "Couldn't restore <path>: something with that name is already
  there". Links to applications aren't restored.
- RES-110: A resume or cover letter made from a template (New from template, or an application's "New
  resume" / "New cover letter") gets `forkedFrom: <template id>@<version>` in its front matter.
- RES-111: Opening a document whose template's text changed since it was made shows "The template
  “<template name>” has changed since you made this." and "Its text has changed." with "Review changes",
  and "Mark as up to date". The template is found even after it was renamed or moved.
- RES-112: "Review changes" opens "Changes to “<template name>”", each change as removed and added lines
  with "Copy to this resume" ("Copy to this cover letter" for a cover letter). Where the removed lines are
  still in the document only they change, as one undoable edit, and it reads "Copied at line N."; otherwise
  the added lines are put in at about the same line and it reads "These lines weren't found, so the new text
  was added at line N. Move it where it belongs.". Copying doesn't save.
- RES-344: The changes in RES-112 leave out the settings a template and its copy hold differently (`id`,
  `template`, `template-name`, `forkedFrom`), so a change next to the settings block still matches, and
  copying keeps the document's own `id` and `forkedFrom`. Lines that weren't found go below the settings
  block, never above it, so the details stay editable.
- RES-113: "Mark as up to date" sets `forkedFrom` to the template's current version without copying any
  text, keeping the rest of the front matter (comments included), saves when there were no unsaved edits, and
  hides the bar until the template's text or style changes again.
- RES-114: A document's row menu has "Edit style", and a markdown tab's header has a palette button
  ("Style"); both open a "<name> style" tab, right after the document's markdown tab in its pane when that is
  open (not in a new pane), editing the
  document's `style.typ` or `pandoc-template.typ` (its "File" view, RES-125). Its header doesn't name the file; it has
  "Copy style from…" (RES-118). A document whose folder
  has neither or both opens no tab and shows "Couldn't open the style: <message>". The tab comes back on
  restart while its file can be read.
- RES-115: Editing the style marks the document's tabs unsaved (RES-9); closing the Style tab asks "The
  style of “<name>” has edits that have not been saved." (Save, Discard, Cancel), even with other tabs of
  the document open, since the style closes with its tab. The save shortcut on any of the document's tabs
  saves it (RES-10), showing "Saving…", or "Couldn't save: <message>" on failure. A save re-renders the document's PDF even
  with "Auto-render" off. Discarding closes the tab without writing.
- RES-116: When another program changes an open style, a clean tab takes the new text; one with unsaved
  edits shows "This file was changed outside the app while you had unsaved edits." with "Compare", "Take
  theirs" and "Keep mine", as for markdown. A change of the file's kind is RES-216.
- RES-216: When another program swaps an open style's `style.typ` for a `pandoc-template.typ` (or back)
  while its tab has unsaved edits, the tab keeps its old file name and shows "This file was replaced
  outside the app by a <new file> while you had unsaved edits. Your edits can't be saved to it." with
  only "Take theirs". Saving writes nothing, keeps the edits and shows "Couldn't save: its <old file> was
  replaced by a <new file>. Take theirs to edit the new file." "Take theirs" shows the new file under its
  name, with nothing to undo. A tab with no unsaved edits takes the new file at once.
- RES-117: A typst error on a line of a document's `pandoc-template.typ` that reaches the typst source
  unchanged shows "Go to line <n>", opening its Style tab at that line.
- RES-118: "Copy style from…" opens "Copy style" with a picker labelled "Copy the style of" of the other
  templates of the document's kind ("There is no other resume template." when none), saying "“<name>” takes
  the style of <template>. Its text stays as it is, and so do the style settings in its settings block,
  which still apply to the new style. Its <file> is replaced; the old one stays in its version history."
  "Copy style" (primary) copies the template's `style.typ` or `pandoc-template.typ` into the document,
  removing the other kind if the document had it, puts it in the tab and re-renders; `document.md` is
  unchanged. Cancel changes nothing. The history reads "Replaced the style of <document> from <template>".
- RES-119: "Copy style from…" is disabled while the style has unsaved edits ("Save your edits first").
- RES-120: Clicking a linked file on an application card that is a PDF opens it in a tab named by its file
  name, read-only ("Read-only") with page count and zoom like RES-26. Other linked files still open in the
  OS default app. The tab comes back after a restart while the link exists, and closes when the link is
  unlinked.
- RES-340: While a linked PDF tab (RES-120) is open, a change to its file on disk (after "Show in file
  explorer" and an edit in another app) rereads the tab, keeping the old pages until the new ones show. A
  deleted file shows "Couldn't open the PDF: …".
- RES-121: A document's PDF tab (and a markdown tab showing its PDF) has "Save PDF as…" (an icon button
  named by its tooltip), and a document's
  menu on an application card has "Save PDF as…". It opens a save dialog named "<your name> - <company> -
  Resume.pdf" ("Cover Letter" for a cover letter): the name from your profile, else the document's `name`;
  the company of the application (the card's, or the first the document is linked to), else the document's
  `company`; parts that are unknown are left out ("Resume.pdf"). It starts in the folder the last export went
  to, and writes the PDF of the saved file. A document with unsaved edits first asks "Save first?"
  ("“<name>” has unsaved edits. The PDF is made from the saved file, so save them first."); "Save" saves
  and goes on, Cancel exports nothing. After writing, the page shows "Saved “<file name>”.".
- RES-122: The grip after a PDF tab's "Save PDF as…", and a grip on a document's row on an application card
  (on hover), drag the saved file's PDF with the RES-121 name into a browser upload field or a folder. With
  unsaved edits its tooltip says "Unsaved edits aren’t in it".
- RES-341: Dragging a PDF out works even when its copy in `pdf-exports/` was cleared since the pointer
  reached the handle (by the startup cleanup, or by hand): the drag writes the copy again and drops the
  file, with no error on the handle.
- RES-342: With the drag handle or a document row's grip focused, Enter or Space does "Save PDF as…" as in
  RES-121 (one dialog while the key is held). The tooltip reads "Drag the PDF into an upload or a folder,
  or press Enter to save it", or with unsaved edits "Drag the saved PDF into an upload or a folder, or
  press Enter to save it. Unsaved edits aren’t in it."
- RES-123: A document or file linked to an application has "Mark as sent" in its card menu. It saves the
  document first as in RES-121, keeps the saved version on the link and shows "Sent <date>" on the row. A
  sent one has "Mark as sent again" (today's version and date) and "Clear sent", and a sent document "Open
  sent version". Editing after sending doesn't change what was sent.
- RES-400: On an application card, attached files with the same file name each show the "Attached
  <date>" of APPS-DOC-19 on a line under their name. "Sent <date>" (RES-123) is on a line of its own below
  that, or right under the name when there is no attached date. A row with neither is one line.
- RES-124: "Open sent version" opens a read-only "<name> as sent" tab showing the PDF of the version that was
  sent, with "Sent <date>" and "Read-only". The tab comes back after a restart while the link is marked
  sent, and closes when the link is unlinked.
- RES-243: A Style tab's "File" view highlights typst: comments, strings, keywords such as `#let` and
  `#set`, `#` calls, numbers with units (`1.5cm`) and `$` math each get their own color, outside markup
  text. Ctrl+/ (macOS Cmd+/) comments the line with `//`.
- RES-125: A Style tab's header starts with a "Form" / "File" toggle, on "Form" when the tab opens; "File"
  shows the style's text as in RES-114. "Go to line" on a style error switches to "File". The choice is
  kept per tab while the page is open.
- RES-126: The form has groups "Page" ("Paper", "Margin"), "Text" ("Font", "Font size", "Line spacing"),
  "Headings" ("Accent color", "Section headings", "Heading rule") and "Header" ("Name", "Contact
  separator"). Each shows the document's front matter value; an unset one shows its default as a
  real value, not a placeholder ("Letter", the margin and font size of the kind, "#1f4e79", or the
  default the style declares, "Uppercase" for Classic's resume "Section headings"), and only a setting
  with no known default shows "Style default", with a "Style default" option first in its list. A
  default left as it is, picked or typed again writes nothing; a cleared field shows its default
  again. "Font"
  lists the fonts a render can use: Libertinus Serif, New Computer Modern, DejaVu Sans Mono, Source Sans 3,
  Carlito, Liberation Sans, EB Garamond and the families in `.fonts/`, then the families installed on this computer (RES-373).
- RES-372: In "Font"'s list, each family installed on this computer is drawn in its own font, whether or
  not it is in `.fonts/` yet, except symbol fonts (Symbol, Webdings, Wingdings, Zapf Dingbats, Bodoni
  Ornaments). So are the app's fonts and the families in `.fonts/`, once their file has loaded. Libertinus
  Serif, New Computer Modern and DejaVu Sans Mono, built into the renderer, are in the app's font. The field
  shows the picked family the same way while its list is closed; typing a search is in the app's font.
- RES-373: In "Font"'s list, each family installed on this computer has a computer icon at the end of its
  row; hovering it shows "From this computer".
- RES-127: Picking a value writes its key into the document's front matter (`paper: a4`, `accent:
  "#336699"`, `contact-separator: "•"`, `heading-rule: false`), leaving every other line and comment as it
  was; picking the default entry removes the key. "Margin", "Font size" and "Accent color" write when the
  field loses focus or on Enter; a value the render would refuse shows the setting's hint under the field
  (e.g. "A length up to 2in, like 0.75in, 2cm or 15mm") and isn't written. "Accent color" also has a color
  picker. Edits in the markdown tab show in the form at once. "Reset to style defaults" removes them all
  (RES-260).
- RES-128: A form edit is an edit to the markdown: it re-renders like typing (with "Auto-render" on), marks
  the document's tabs unsaved (RES-9), and one undo in the markdown takes it back. Closing a Style tab
  that is the document's last tab, with unsaved form edits, asks "“<name>” has edits that have not been
  saved." ("“<name>” and its style have edits…" when the style has some too).
- RES-129: When the front matter doesn't parse, the form shows "Fix the settings block at the top of the
  document to change these settings." and its pickers are disabled. A key the form can't edit on one line (a list or
  a multi-line value) shows "Edit <key> in the markdown: it isn't on one line."
- RES-130: When the document's saved `style.typ` declares no `settings`, or the look is a
  `pandoc-template.typ` without a `template-settings.json` (RES-222, sc-324), the form shows the RES-126 controls and says "Your style.typ may not use every
  setting here." (or "Your pandoc-template.typ…"). The Classic and Sans starters declare theirs, so they
  show no note.
- RES-131: `font`, `line-spacing` (tight, normal, relaxed), `heading-case` (upper, as-written),
  `heading-rule` (true, false), `name-align` (center, left) and `contact-separator` (`|`, `·`, `•`) change
  the Classic and Sans PDFs; a document without them renders as before. A bad value fails the render on
  its line, e.g. "name-align must be center or left, not "right"".
- RES-132: When the saved `style.typ` exports `settings`, the form shows only the settings it declares,
  in its order, under each one's `group` ("Settings" when none) and `label` (else the key, e.g.
  "Title case" for `title-case`). Types: color (text field and picker), length and number (text fields
  showing the declared range in the hint, e.g. "A length from 0in to 1in, like 0.25in"), and choice
  (hint listing its options, e.g. "left, center, or right"), boolean ("On" / "Off") and font (pickers). A declared value is written to front matter like RES-127.
- RES-250: For a declared choice setting `title`, an option written as `(value: "as written", label: "As written")` shows in the
  picker as "As written" and writes `title: as written`; plain string options show as written. An option
  without a text `value` skips the setting with "its options must be a list of text, or of dictionaries
  with a value".
- RES-346: A declared choice setting `title` with two options of the same value (`"upper"` and
  `(value: "upper", label: "All caps")`) is left out and noted as in RES-133: "title: two of its options
  have the value "upper"".
- RES-367: A declared choice option's value, and the default, are trimmed: `"upper "` shows and writes as `upper`, and picking it
  reads back as that option. An option that is only spaces skips the setting as in RES-250, and `"upper "`
  beside `"upper"` skips it as in RES-346. (sc-721)
- RES-347: A choice's hint and refusal list its options with en-US punctuation ("tight, normal, or
  relaxed") whatever the system's format locale, so on an English (UK) system the form's message is the
  same as the render's.
- RES-133: A declared entry the form can't show (an unknown type, no type, a key that isn't lowercase
  letters, digits and `-`, or one the app sets such as `name`) is left out and noted: "These settings in
  style.typ aren't shown: fill: type "gradient" isn't one the form knows."
- RES-134: When `settings` doesn't evaluate, the form shows "style.typ's settings didn't load: " and the
  typst error (e.g. "style.typ, line 3: unknown variable: nope") and no controls.
- RES-135: The form follows the saved style: after a save, or a change from another program, it shows
  the settings the new file declares; unsaved edits to `style.typ` don't change it.
- RES-136: A declared setting set in front matter reaches the style as that type; unset, the style's own
  default renders. A value outside the declaration fails the render on its line, e.g. "count must be a
  number from 1 to 5, not "9"". Text containing typst code (`Inter") #panic("x`) arrives as plain text.
- RES-137: A Style tab's header has a question mark button ("Resume guide"), enabled even with unsaved
  edits, and the Templates tab has "Resume guide" under "Import template…". Both open a read-only "Resume
  guide" tab, beside the Style tab when opened from it; opening it again focuses the one tab.
- RES-138: The Resume guide tab reads "Read-only" and shows the guide's sections "Writing in markdown",
  "Images", "Fonts", "Changing the style", "Templates and sharing" and "Limits". It names every front matter
  setting the Style form can write, with its values, and every Insert menu completion prefix. Its example
  style and documents render. The tab comes back after a restart.
- RES-139: A document with a `name` and no `email`, `phone`, `location` or `links` renders only the name in
  its header, with no stray text under it.
- RES-140: "Export…" on a document import would refuse shows why and saves nothing: "photo.png is too large to
  share" for an image over 5 MB, "The document has too many files to share" over 64 files and "The document
  is too large to share" over 40 MB.
- RES-141: A rendered document's preview header has an outlined toggle button with a check icon and how
  many of the checks that ran passed ("6/6"; a skipped check isn't counted), or a warning icon and the
  count ("5/6") in the warning color when a check warns. Its accessible name reads "5 of 6 resume checks
  passed" and its tooltip "Show the resume checks" ("Hide the resume checks" while open, when it also shows
  pressed with its chevron turned up). It opens and closes a "Resume checks" list over the right of the
  pages, which keep their size; open or closed is kept per machine. No button before a PDF has loaded or
  with every check off.
- RES-142: The list has a row per check that is on: a warning, passed or skipped icon, its name and, on the
  line under it, a message. A resume gets Page count, File size, Readable text, Placeholder text, Contact details,
  Sections, Entry dates, Date order, Listing skills, Images and tables, Fonts; a cover letter Page count, File size,
  Readable text, Placeholder text, Images and tables, Fonts. A template (`template` set in the front matter) has no
  Placeholder text or Listing skills row. The checks run again on every render.
- RES-143: Page count reads "1 page" / "N pages", or warns "N pages; the limit is M." File size reads the
  PDF's size ("31 KB", "1.4 MB"), or warns "<size>; the limit is <size>."
- RES-144: Readable text reads the PDF's text back: "N words read.", or warns "The PDF has no text a parser
  can read.", "The PDF's text couldn't be read." or "N characters can't be read as text, such as icons or a
  font with no text behind it." Without readable text a resume's other parser checks read "Needs the PDF's
  text." as skipped.
- RES-145: Contact details runs a resume parser on the PDF: "Name, email and phone found.", or warns "A
  parser didn't find your phone." naming each of name, email and phone it missed ("name, email or phone").
- RES-146: Sections reads "Experience and education found.", or warns "A parser didn't find an experience
  section." ("education", "experience or education") with the hint 'A section heading sits on its own line,
  like "Experience" or "Education".'
- RES-147: Entry dates reads "Every job and school has a date.", or warns "1 entry has no date a parser can
  find." ("N entries have") listing them. With no jobs or schools found it is skipped: "No jobs or schools
  found."
- RES-148: Date order reads "Newest first.", or warns "1 entry is not newest first." ("N entries are") with
  a line per pair, '"<entry>" is above the newer "<entry>".' Jobs and schools are compared separately, by
  end date then start date, "Present" being newest. With fewer than two dated jobs and fewer than two dated
  schools it is skipped: "Needs two dated jobs, or two dated schools."
- RES-149: Listing skills looks for each skill on the linked application's listing in the PDF's text, as a
  whole word ignoring case: "All N listing skills are in the resume." ("The listing skill is in the
  resume."), or warns "M of N listing skills aren't in the resume." listing them. Skipped as "Not linked to
  an application." or "The application's listing has no skills."
- RES-150: Images and tables reads "No images or tables.", or warns with the counts, like "1 image and 2
  tables. Parsers can't read text inside an image and often read a table out of order." Images are counted
  in the PDF, tables in the markdown.
- RES-291: Fonts reads "Every font is available.", or, when the render that made the PDF used a fallback for
  a font family it couldn't find (RES-162), warns "1 font isn't available, so the PDF uses a fallback." ("N
  fonts aren't") with a line per family, '“<family>” (line <n>)' when `font` or a font setting the style
  declares names it (as the front matter spells it), else '“<family>”' in lowercase as typst names it, and
  last 'Add the font with “Add font…” on the Style tab, or pick another one.' It runs on templates too. Shown
  under a failed render with a PDF an earlier session left, it is skipped: "Render again to check the
  fonts."
- RES-151: Under the list, "Choose which checks run" goes to Settings > Resume checks.
- RES-152: Leaving the Documents page with two or more unsaved documents or styles opens one dialog, "Save
  your changes?", reading "N documents have edits that have not been saved." It lists each by name with its
  folder under it (a style as "<name> style"), each with "Save" and "Discard", Save picked. "Save all" and
  "Discard all" above the list set every row. The confirm button reads "Save all", "Discard all" or "Save
  N, discard M"; "Cancel" or Escape stays on the page. A save that fails stays on the page with that
  document's tab focused, and the ones marked Discard keep their edits.
- RES-153: Each `links` item that is a url or a bare site (`www.jane.dev/cv`, `github.com/jane`) is a link in
  the PDF, shown without `https://` or `www.`; a site with no scheme opens with `https://` added, as does a
  `"[label](site)"` item. An item with `text:` and `url:` shows the text and links the url; one whose url isn't
  a site fails the render on the `links` line: 'links entry needs a url like https://jane.dev, not "<url>"'.
  Other text shows as written. A new starter's links are a LinkedIn url and a `text: Portfolio` pair, and
  "Fill details from Journal" writes a profile link with a label as a `text:`/`url:` pair.
- RES-154: In the PDF preview (a render, a history version or an opened PDF), clicking a link in the page opens
  it in the default browser or mail app, as APP-7. Hovering one shows its url. Links that aren't http, https
  or mailto do nothing.
- RES-155: Documents and templates in every resume folder (SET-22, SET-54) show on the Documents page and in
  "Pick from resumes" (APPS-DOC-3). A document in a folder other than the primary has a path starting with
  `.<folder name>/` (numbered, `.<folder name> 2`, when two share a name, in list order). New documents,
  application copies, imported templates and starters go in the primary folder (starters as RES-27).
  Fonts in any resume folder's `.fonts/` can be used by every document.
- RES-156: Changes another program makes in any resume folder show as in RES-58, and "Restore a deleted
  document…" (RES-109) lists deleted documents from every folder, newest first.
- RES-157: Moving a document or file to another resume folder is refused with "Couldn't move <path>: it
  can't go to another resume folder", and nothing moves. Renaming or deleting a folder's own entry
  (`.<folder name>`) is refused with "<mount> is a resume folder".
- RES-158: A path under a `.<name>` that is no longer a resume folder is refused with "<name> is not one
  of your resume folders", and nothing is written in the primary. A path in a listed folder that can't be
  found is refused with "Couldn't open <path>: the resume folder <folder> can't be found".
- RES-159: After a change in Settings > Resume folders (SET-22, SET-23, SET-54, SET-56), open Resumes
  tabs follow their documents to the new paths (a Make primary swap moves both folders' tabs), and tabs
  of a folder that left the list are closed.
- RES-160: Picking a font installed on this computer (RES-126) in the Style form copies that family's files into the
  primary resume folder's `.fonts/` (named as in RES-220), then writes `font:
  <family>`; the family then lists without the suffix. A family over 50 MB is refused with "Couldn't add
  <family>: <family> is too large to add to your resume folder (<n> MB; the limit is 50 MB)" and nothing
  is written.
- RES-161: Beside each font picker's label in the Style form, "Add font…" opens a file dialog for `.ttf` and `.otf`
  files and copies the pick into the primary resume folder's `.fonts/`, then picks its family. A file
  already there by that name with the same bytes is used as is, with no note; a different one is
  handled as in RES-220. A file typst can't read shows "<file> was added to .fonts, but no font in it could be read". Cancelling
  changes nothing.
- RES-343: When the list of this computer's fonts fails to load, the Style form shows "The fonts on this
  computer didn't load, so the font lists leave them out: <error>" above its settings; the settings still
  work.
- RES-162: A render that uses a font family no font on the render's path has still makes a PDF in a
  fallback font and shows "Font “<family>” isn't available, so the style's fallback was used" above the
  preview, with "Go to line <n>" to the front matter line when `font` (or a font setting the style
  declares) names it. It shows for a reused PDF too, and not while a render has failed.
- RES-163: Each font picker in the Style form is a search field: typing narrows the list to fonts whose
  name has every typed word (case ignored), Enter picks the highlighted one, a search with no match shows
  "No matches", and Escape or leaving the field clears the search and shows the picked font again.
- RES-164: "Export…" (RES-94) leaves out a `.fonts/` file whose own license text doesn't name an open
  license (OFL, Apache, GUST, Bitstream Vera, GPL or public domain), such as Calibri or Arial copied from
  this computer, or a font with no license text. Before such an export, "Licensed fonts" names those
  families ("<families> may only be licensed for this computer, so it's left out.…") with "Include
  licensed fonts" unchecked; checking it shows "Sharing licensed fonts may break their license agreement."
  and Export then packs them. The next such export starts with the box as it was left. Cancel saves
  nothing. An export with no licensed fonts asks nothing.
- RES-165: Importing a package (RES-85) whose template, front matter `font` or declared font setting names
  a family that neither the package nor any render font has, but this computer has installed, copies that
  family's files in: the preview uses it, the dialog lists it under "From this computer", and Install puts
  it in `.fonts/` as in RES-86.
- RES-219: When `.fonts/` already has a different file by the name of one of a package's fonts (RES-86),
  the import dialog says so under the fonts note: ".fonts already has a different font named <file>, so
  this one will be added as <new file>." for one, ".fonts already has different fonts with these names,
  so these will be added under new names: <file> as <new file>, …" for several. Install then adds it as
  `<name>-2.<ext>` (or `-3` and so on, the first free one or one already holding the same bytes) and
  leaves the existing file as it was. No note shows when nothing clashes.
- RES-220: "Add font…" (RES-161) and picking a font installed on this computer (RES-160) never replace or drop
  a font: when `.fonts/` already has a different file by the copy's name, the copy goes in as
  `<name>-2.<ext>` (or the next free number), the family is still picked, and the Style form shows
  ".fonts already has a different font named <file>, so this one was added as <new file>." (several
  files: ".fonts already has different fonts with these names, so these were added under new names:
  <file> as <new file>, …"). A file with the same bytes is not copied again and shows no note.
- RES-166: With AI features on (SET-6), a markdown tab's header has a wand button ("AI chat") that
  opens or closes the AI chat under the editor of every markdown
  tab. The chat's own minimize button ("Hide the AI chat") closes it too. Open or closed survives
  restarts (per machine). The button is hidden with AI features off.
- RES-167: Dragging the line above the AI chat resizes it between 160 and 720 px, never more than
  70% of the tab. With the line focused, Up/Down change it by 16 px and Home/End jump to the limits;
  a double-click resets it to 300 px. The height survives restarts (per machine).
- RES-168: The chat's header shows the model and thinking level as text ("Opus · Medium thinking";
  the thinking level left out for a model or provider without it), then a gear button ("AI chat
  settings") that opens the "AI chat settings" dialog with a "Model" picker and a "Thinking" picker
  ("Low thinking" to "Max thinking"; hidden as above) and "Done", which closes it; Escape closes it
  too. Both are set to the resume chat's
  own AI settings, separate from the interview's (JRN-AI-2): by default the provider's writing model
  (Opus for Claude Code) at "Medium thinking". Then the session's tokens once reported. A pick is
  saved to those settings and the next message runs with it, in a new session that is sent the conversation so far. The
  gear is disabled while the AI replies. An empty chat shows "New chat with <AI provider>"
  ("New chat with Claude Code"), or "New chat" with a local model or no known provider.
- RES-211: When the AI provider can't list its models (SET-72), the chat shows "Couldn't list
  Antigravity's models." with "Try again" under the conversation, and in the "AI chat settings" dialog in
  place of Model and Thinking. Send, Enter and the quick action ("Tailor Resume") don't send until "Try
  again" lists them.
- RES-169: The message box reads "Ask for a change — Enter to send, Shift+Enter for a new line".
  Enter sends, Shift+Enter is a new line. Send is disabled while the box is empty. The first
  message starts the session: the AI gets the editor's text (unsaved edits included), the journal, the
  default resume template as the master resume (unless the chat is on it) and, for a document linked
  to an application, that job's listing. Each document has its own chat, kept while the document is
  open, with the chat closed too.
- RES-170: Replies stream in as markdown in outlined blocks on the left, the user's in filled blocks
  on the right. While the AI replies a spinner shows "Thinking…", or "Editing the document…" while it
  writes an edit, with the seconds so far ("42s", "1m 05s"); Send reads "Stop". A finished reply shows
  its time and tokens under it.
- RES-171: With review off (RES-351), the AI's edits change the editor's text as each one arrives, unsaved like typing, and the
  reply shows "Edited the document". The editor is read-only while the AI replies ("The AI is
  replying. Stop it to edit."). An edit whose text isn't found exactly once is sent back to the AI up
  to twice; after that the chat shows "Some edits could not be applied." with the reasons, and the
  other edits stay.
- RES-374: While the AI replies, the style tab's "File" view (RES-125) is read-only too, with or without
  review (RES-351), showing "The AI is replying. Stop it to edit." when typed in.
- RES-208: An AI edit still lands when its text differs from the document's only in spaces
  or tabs at the ends of lines; a difference in the spaces that start a line fails it. An edit to a
  document with Windows line ends keeps them.
- RES-209: The AI can replace a whole section by its heading line: everything from that
  heading to the next heading of the same level or above, leaving a rule, `\newpage` or `\pagebreak` that sits just before that next heading. A heading that isn't in the document exactly once is sent back like any
  failed edit (RES-171), with the reason 'The <section> heading "<heading>" is not in the document.
  It must match a heading line exactly.' or 'The <section> heading "<heading>" is in the document
  more than once. Use a <find> with more of the text around it instead.'
- RES-226: An AI edit whose find text is only a heading line, with a replacement that writes lines
  under that heading, is sent back like any failed edit (RES-171) with the reason 'The <find> text
  "<heading>" is only a heading, so the lines under it would stay below your replacement.' and changes
  nothing. One that renames the heading, removes it, or puts text before it still applies.
- RES-210: The reasons the chat shows for edits that could not be applied (RES-171) quote
  only the start of the edit's own text, never other lines of the document.
- RES-172: With review off (RES-351), "Undo changes" under a reply that edited puts the document back as it was before that
  reply, in one step, adds the note "You undid the AI's edits" and reads "Edits undone". Its tooltip
  is "Put the document back as it was before this reply"; once the document has changed since that
  reply it is disabled, with "The document has changed since this reply". Undoing the edits in the
  editor (Mod+Z back to the text before the reply) counts as the same undo, with the same note. The AI
  is told with the next message, also after more typing, unless the edits were put back, and sees the
  document as it is then; edits the user makes between messages reach it the same way. A reply whose
  edits cancel out shows no "Edited the document".
- RES-173: "Stop" ends the reply and keeps its text and any edits it had made. The next message
  carries the conversation on in a new session. "New chat" clears the conversation and leaves the
  document as it is; it is disabled on an empty chat.
- RES-174: A reply that finishes while the window is not focused, or is cut short there by the AI
  tool exiting, puts a dot ("The AI has replied") on the document's markdown tab. It goes when the
  window is focused with that tab showing and the chat open.
- RES-175: A failed reply shows the provider's message in red under the conversation. With review off
  (RES-351), when the
  document changed while the AI replied (the Style form, another program), its edits are skipped and
  the chat shows "The document changed while the AI was replying, so its edits were not made."
  A message over 20,000 characters can't be typed.
- RES-176: On a document linked to an application, the chat's header has "Tailor Resume" before "New
  chat"; other documents don't show it. It clears the conversation like "New chat" and sends "Tailor
  my resume to this job" in a new session, then runs the steps of RES-361. It is disabled while the AI
  replies and while those steps run.
- RES-361: "Tailor Resume" runs three steps, shown in a row under the chat's header ("Tailoring",
  "Checking length", "Checking claims"; the running one has a spinner, the ones done a check mark),
  which goes when they end. After the tailoring reply, "Checking length" sends "Shorten to N pages"
  in the same conversation as RES-234 does, only when the result is over the page limit (RES-233),
  also when the master was already over it. With review on (RES-351) the result's page count is the
  one the app rendered to check the edits (RES-178), and the shortening refines the waiting edits (RES-356) rather than adding to
  them; with it off, it is the preview's once it has rendered the result. A failed render, or no page
  count, sends none. "Checking claims" then runs the claim check of RES-227 once, its card showing
  under the conversation. With review on the result waits for review as one set of edits; with it off
  it lands in the editor unsaved, each reply with its own "Undo changes". The conversation stays open
  for more messages. The editor is read-only until "Checking claims" starts. A "Tailor Resume" while
  edits wait for review drops them, as "New chat" does.
- RES-362: While the steps run, "Stop" takes Send's place and ends them at whatever step they are on
  (stopping the reply or the claim check in progress); "Tailor Resume", "Shorten to N pages", "Check
  claims", "New chat" and Send are disabled. A step that fails (the AI tool's error, a sign-in it
  needs, edits that couldn't be made) ends them, leaving the chat's red message. The chat can be used
  as usual after either.
- RES-363: With AI features on, the menu (RES-52) of a resume linked to an application starts with
  "Tailor with AI"; a cover letter or a resume no application links doesn't have it. It opens the
  document's markdown tab with its chat shown, and starts RES-176 there, once the
  editor has loaded; nothing starts when the chat is already replying.
- RES-227: The resume chat's header has "Check claims" (tooltip "Check the document's claims
  against your journal") after "Tailor Resume", on every markdown document; the question chat doesn't
  show it. It is disabled while the AI replies in the chat, while a check runs, and while the AI
  provider can't list its models. It sends the editor's text (unsaved edits included), the journal and
  the master resume to the AI provider's small model (Haiku for Claude Code) at low thinking, in a
  session of its own that the chat doesn't see; it changes neither the conversation nor the document.
  While edits wait for review (RES-352) it checks the document as it would read with them all
  accepted, and its claims are marked in the diff (RES-402). (sc-725)
- RES-228: The check shows as a "Claim check" card under the conversation, with "Checking
  claims against your journal…", a spinner and "Stop" while it runs (Stop ends it and shows nothing),
  and a close button ("Close the claim check") that ends it and takes the card away. When nothing is
  flagged it reads "Every claim checked (<n>) is backed by your journal or master resume."; otherwise
  "<k> of <n> claims aren't backed by your journal or master resume." ("1 of <n> claims isn't…" for
  one) and, per claim, "Not in your journal" or "Says more than your journal", "Line <n>" when the
  claim was found in the document, the claim in quotes and the reason. A failed check shows its error
  in red on the card.
- RES-229: Each flagged claim that more detail could back up shows the AI's question as the
  label of an answer box ("Your answer, or leave it blank"). "Send answers" is disabled until an answer
  is typed, and sends only the answered questions; "Turning your answers into journal changes…" shows
  while it runs, with "Stop". When the answers add nothing it reads "Your answers add nothing new to
  the journal."
- RES-230: The answers come back under "Proposed journal changes", each a new entry or a
  rewrite of a saved one, labelled "New entry under <job>" or "Changes an entry under <job>" ("outside
  any job" for an entry without one), with a ticked checkbox, the entry as it would be saved, "Edit"
  (the entry form, with "Done"), and a word diff when a rewrite changes the description. Nothing is
  written until "Save to journal", which saves the ticked ones (disabled with none ticked) and shows
  "Saved <n> change(s) to your journal."; one Undo takes the whole save back. "Discard" drops them. A
  change that fails to save stays listed, with "Some changes were not saved." and the reason. The next
  check or chat message reads the saved entries.
- RES-231: Flagged claims found in the document are underlined as warnings in the editor,
  over the claim's text (or the whole line), with the label and reason on hover. The underline
  follows the claim as text around it changes, goes once the claim's own words are changed, moved or
  removed (or the app can't tell which text is the claim's), and comes back when that is undone. Closing the check removes them and running it again
  replaces them. (sc-725)
- RES-402: While edits wait for review (RES-352), flagged claims are underlined the same way in the
  diff, on the text with the edits in, whether the check ran before or after the edits were made. A
  claim inside an accepted edit is then underlined in the editor, also when only part of the edits
  is accepted; one inside a rejected edit is underlined in neither, unless the editor's text has the
  same words in the same place. The card's list stays as the check left it. (sc-725)
- RES-177: The AI also gets the document's look file (`style.typ` or `pandoc-template.typ`, its Style
  tab's unsaved text when that is open) and can edit it. With review off (RES-351), a style edit opens the document's Style tab
  beside the markdown, if it isn't open, and changes its text there, unsaved, without saving the
  file; the PDF shows it once the style is saved. The reply shows "Edited the style", or "Edited the
  document and its style" when it changed both, and "Undo changes" puts both back. Once the style has
  changed since that reply, or its tab was closed, "Undo changes" is disabled. When the style changed
  while the AI replied, its style edits are skipped and the chat shows "The style changed while the AI
  was replying, so its edits to it were not made."
- RES-178: The AI is told the resume checks that are on (Settings, Resume checks): the page limit, the
  file size limit and, with "Images and tables" on, to lay things out without a table or ask first; with
  that check off it isn't told anything about tables. After a reply that edited, the spinner reads
  "Checking the result…" while the app renders the unsaved document and style. When the edits added a
  table (with "Images and tables" on), took the PDF over the page or size limit, or made it fail to
  render, the AI is sent that, unseen, to fix, up to twice; problems that were there before the reply
  aren't sent. A fix-up that makes no edits ends the reply. Problems left after two fix-ups show in red
  as "The edits left problems." with each one.
- RES-179: A reply without the 🐤 line (SET-65) makes no edits and shows "The AI lost track, so its reply
  was dropped. Send a message to carry on in a new session." in red, and the session ends. Edits from
  earlier in that reply stay. The next message carries the conversation on in a new session, as after
  "Stop".
- RES-180: An edit whose text differs from the document only in curly quotes, en or em dashes, or
  non-breaking spaces (the AI wrote them plain) still applies to that text in the document.
- RES-181: When a reply's edits leave a heading line in the document more times than it was before,
  and more than once, the AI is sent that, unseen, to fix, whichever resume checks are on, the same way
  as RES-178. If it is left after two fix-ups, the red "The edits left problems." message includes
  "The heading "<heading>" is now in the document <n> times".
- RES-182: An application's card lists its questions under its documents, each with a question icon,
  its text and its count ("123", or "123/500" with a limit, red when over). Clicking one opens it in a
  tab named by the start of its question (the whole question as the tab's tooltip); the focused one's
  row is tinted like a document's. The card's "Add question" asks for the question in an "Add question"
  dialog (Add disabled while blank; Enter adds) and opens the new question's tab.
- RES-183: A question tab shows "<job title> at <company>" at the top, "Saving…" while a save runs, a
  briefcase button ("Job description") that opens the application's job description tab, and the
  same "Question", limit and "Answer" controls as APPS-Q-3 to APPS-Q-6, saving the same way. Edits show
  on the application's page and the other way round. A question deleted while its tab is open shows
  "This question was deleted." until Undo brings it back. Question tabs survive restarts; one whose
  question is gone is dropped.
- RES-184: With AI features on, a question tab has the wand button ("AI chat") and the AI chat under
  the question, opened, closed and sized with the markdown tabs' (RES-166, RES-167), with the resume
  chat's model and thinking pickers (RES-168). An empty chat reads as a document's does (RES-168);
  the message box reads "Ask for an answer or a change — Enter to send, Shift+Enter for a new line".
  Each open question tab has its own chat, kept while the tab is open.
- RES-185: The AI gets the question, the character limit, the answer as it is in the box (unsaved
  edits included), the application's job listing, what the app knows about its company (and the agency
  that listed it, if any) and the journal. A change to the question, limit or answer between messages
  reaches it with the next message.
- RES-186: The AI writes the whole answer into the box, which is read-only while it replies; the
  reply shows "Wrote the answer" and "Undo changes", which put the answer back as it was before that
  reply, like RES-172 ("Put the answer back as it was before this reply", "The answer has changed since
  this reply"). The spinner reads "Writing the answer…" while it writes and "Counting characters…"
  while the app counts a draft for it. When the answer changed while the AI replied, the chat shows
  "The answer changed while the AI was replying, so its answer was not put in."
- RES-187: An answer the AI writes over the limit is sent back to it, unseen, to shorten, up to twice;
  after that the chat shows "The answer is <n> characters, <m> over the limit of <limit>." in red and
  the answer stays as written.
- RES-188: The question chat's header has "Draft answer" before "New chat": it clears the conversation
  and sends "Draft an answer to this question." in a new session. "Stop", "New chat", the unseen dot
  (on the question's tab), errors and a reply without the 🐤 line behave as RES-173 to RES-175 and
  RES-179.
- RES-212: A document's or question's AI chat survives closing its tab, and survives restarting the app
  only while edits wait for review (RES-377): after a restart, a chat with none opens as a new chat and
  the old conversation is deleted, so a question's chat never comes back after a restart.
  Reopening it shows the conversation as it was left, with the user's messages, the replies' text and
  "You undid the AI's edits" notes (and "You rejected the AI's edits" notes), but no "Edited the document", "Edited the style" or "Wrote the
  answer" lines and no "Undo changes" (edits waiting for review come back, RES-377); the next message carries it on in a new session, as after "Stop" (RES-173). A document's chat follows its
  front matter `id`, so renaming or moving the file keeps it; a document without a usable `id` (not a
  uuid) keeps nothing. "New chat", "Tailor Resume" and "Draft answer" delete the kept conversation
  before anything new is said. A reply cut short by "Stop" keeps the text shown so far.
- RES-377: With review on (RES-351), edits waiting for review survive restarting the app. Reopening the
  document shows the diff and the bar (RES-352) as they were left, hunks already accepted or rejected
  included, and the last reply has the edit line with "Accept all" and "Reject all" (RES-354). Text in
  the document that changed since (another program, or unsaved typing that was discarded) is lined up
  as in RES-357. Style edits come back too, and show when the Style tab is opened. "New chat" forgets them with the
  conversation.
- RES-378: The resume chat's AI describes the edits in its reply in the future tense ("I'll tighten the
  summary"), since its text shows before the edits reach the document.
- RES-235: With AI features on, the Other documents "+" menu and an application's actions menu
  have "New resume with AI…", which opens the "New resume with AI" dialog; with AI features off
  neither menu has it. The dialog has the resume templates ("Template", the default picked), "Or start
  from another resume" (every resume that isn't a template, and "None, use the template"), "Target
  role", "Max pages" (the Settings page limit to start; anything but a whole number 1 to 20 shows
  "Enter a whole number, 1 to 20" and disables Build), "Job description" ("None", "Paste one", or an
  application of the active job search, the one it was opened from picked), "Experiences to include"
  (a checkbox per work experience, all checked) and "Name" (RES-345), with "Saved in <folder>/." under it; a
  number is added when the name is taken.
- RES-345: A new application resume or cover letter is named "<Company> - <Job title> - Resume" (or
  "Cover Letter"), without the company or the job title when the listing has none, and "Resume" with
  no application. In "New resume with AI", "Name" and "Target role" (the listing's job title, empty
  with "None" or "Paste one") follow the "Job description" pick until edited by hand. A tab whose
  name already starts with the company leaves out the "<Company> · " of RES-320.
- RES-236: "Paste one" shows "Paste the job description"; Build stays disabled while it is empty.
  Build copies the template into `jobs/` (or, with an application picked, into that
  application's folder, linked to it), opens it, opens its AI chat and sends "Build this resume from
  my journal. Target role: <role>. At most <n> pages. Aim it at the job description." (the role and
  last sentence only when given); its edits go straight into the editor even with review on (RES-351). The AI gets only the checked work experiences' part of the journal,
  and the pasted or the application's job description as the listing. A failed Build shows the
  reason in red and the dialog stays open.
- RES-350: The resume Build makes (RES-236) has `max-pages: <n>` in its front matter, n being the
  dialog's "Max pages", even when that is the Settings page limit and in place of any `max-pages` the
  copied template or resume had. So its page limit (RES-233), after a restart too, is the dialog's: the
  preview's page count color, the Page count check, what the AI chat is told and checks, "Shorten to N
  pages" (RES-234) and the Style form's "Page limit" (RES-232).
- RES-237: A resume made by "New resume with AI…" shows "Keep this new resume?" above its editor, with
  "Discard" (trash icon, danger color) and "Keep". Discard asks "Delete document?" as the
  panel's Delete does, and deletes it; Keep, or closing the document, hides the bar. The resume becomes
  the master with the panel's "Make template", then "Make default template".
- RES-238: With Claude Code as the AI provider, the resume chat's AI can read the other documents in the
  document's resume folder, and nothing outside it, but changes only the open document. With
  Antigravity it reads only what it is sent. The question chat reads no files.
- RES-239: Sending the first message of a document's or question's chat when three other AI chats
  already have a session running (four or more in all) still sends it, and shows "<n> AI chats are
  running, which uses more of your computer and AI plan. Close a tab to end its chat." under the
  conversation until the next message. A chat after "Stop" has no session running.
- RES-240: Leaving the Documents page keeps every open document's and question's AI chat, and asks
  nothing about it. A reply in progress goes on; coming back to the page shows the conversation, with
  "Edited the document" and "Undo changes" as they were, and the reply when it has finished, with the
  tab's dot (RES-174). A chat with no reply in progress ends its session on leaving, like "Stop"
  (RES-173). Edits a reply makes to a document or its style while the page is away go into the
  editor, unsaved, when the page opens it again, if the file still reads as the editor did on
  leaving (its edits saved); otherwise they are left out and the chat shows "The document changed
  while the AI was replying, so its edits were not made." (or the style's message, RES-177). A
  question's answer written while away is saved as if typed. With AI features off, kept chats end.
  With review on (RES-351), edits made while away wait for review on return instead, as RES-360.
- RES-351: The "AI chat settings" dialog (RES-168) has a "Review the AI's edits before they change the
  document" switch under Thinking, with "When off, edits go straight in, and you can undo them." under
  it. It is on by default, per machine, and applies from the next message; edits already waiting for
  review stay there. Off, the chat works as RES-171, RES-172 and RES-177. The question chat's dialog has
  no switch: it always writes the answer.
- RES-352: With review on, a reply's edits leave the editor as it is. While the AI replies the markdown
  tab keeps showing the editor, read-only as RES-171; once the reply ends it shows all of the reply's
  edits at once in place of the editor, as a diff against the editor's text: removed lines red, added
  lines green, inline, with unchanged parts folded. A bar over it reads "Proposed Edits" (during a
  message sent while edits wait, RES-356, the diff stays as it was until the reply ends and the bar
  reads "The AI is still editing. You can review its edits once it is done."), with a "Side by side" switch that shows the two texts side by side and
  survives restarts (per machine). The reply shows "Edited the document" and no "Undo changes".
- RES-353: Under each changed block are "Accept" (tooltip "Put this edit in the document") and "Reject"
  (tooltip "Leave this part as it is"), disabled while the AI replies. Accept puts only that block in
  the editor and saves the file, as one step that Mod+Z in the editor takes back (leaving it unsaved); Reject drops it from the diff and leaves the
  editor. When no block is left, the diff closes and the editor shows.
- RES-354: The reply with the waiting edits has "Accept all" and "Reject all", and the bar has the same
  two buttons; both cover the document and its style, and are disabled while the AI replies. Accept all
  puts every block in, one undo step per file, and saves each file it changed (a file whose blocks were
  all on changed text, RES-357, stays as it was). Once the review ends, the reply reads "Edits
  accepted", "Edits rejected" or "Some edits accepted". A review that rejected anything adds the note
  "You rejected the AI's edits" (or "You rejected some of the AI's edits"), and the AI is told with the
  next message, with the document as it then reads.
- RES-355: With review on, a style edit opens the document's Style tab, which shows the style's diff in
  place of the form and the file, with the same bar and buttons as RES-352 to RES-354 ("Edit the style"
  in place of "Edit the document", RES-359); its text is
  unchanged until accepted. Closing the Style tab drops the edits waiting for it.
- RES-356: A message sent while edits wait for review asks about the edits as they stand: the AI sees the
  document with the waiting edits in, less any rejected, and its new edits join the same review against
  the editor's text. Accept all and Reject all move to the newest reply. When blocks were rejected, the
  note "You rejected some of the AI's edits" shows before the message.
- RES-357: When the editor's text changes while edits wait (the Style form, the Details panel, "Edit the
  document", another program), the diff follows the change. A block on text that was changed shows
  "You changed this text since, so this edit can only be rejected." with Accept disabled (tooltip "This
  edit is on text you changed since"), and the bar adds "Some edits are on text you changed since, so
  they can only be rejected.". Accept all leaves such blocks out, and the next message drops them from
  what the AI sees.
- RES-371: While a document's edits wait for review, its PDF preview shows the document with the edits
  in, less any rejected, rendering again when a reply ends, as blocks are accepted or rejected and
  as the editor's text changes (with "Auto-render" off, it shows "Out of date" as RES-24). Its page
  count and checks are the edited document's. Once the review ends it shows the editor's text again.
  A style edit waiting for review doesn't show until accepted.
- RES-359: "Edit the document" in the bar shows the editor in place of the diff, keeping the bar, and
  reads "Review the edits", which shows the diff again. The next review starts on the diff.
- RES-384: In a narrow pane the bar over proposed edits (RES-352) wraps: from 360px wide, in every
  language, its text never runs under the "Side by side" switch, and "Reject all" and "Accept all" stay
  on one line together.
- RES-397: When a bar over a document (RES-61, RES-62, RES-111, "Keep this new resume?") is too narrow for its
  message and buttons on one line, the message takes the full width and the buttons wrap below it together. The
  warning icon on the RES-61 and RES-62 bars stays beside the message.
- RES-360: Edits a reply makes while the Documents page is away (RES-240) wait for review when the page
  opens the document again; if the file changed meanwhile (a Discard, another program), the diff
  follows it as RES-357.
- RES-189: Under the Documents panel's tabs, a header has "Collapse all" and "Expand all" on the left and
  "Sort", "Filter" (Documents tab only), "Work journal" (RES-369) and "Restore a deleted document…"
  (RES-109) on the right, icons only.
- RES-190: "Collapse all" closes the tab's top folders and every subfolder, and closes every open
  application; "Expand all" opens them all, and on the Documents tab opens every listed application.
- RES-401: In the Documents panel, opening or closing a top folder, a subfolder or an application, "Collapse
  all" and "Expand all" grow or shrink the rows over 0.2 s as they fade, and what is below moves with them.
  A search or filter that opens folders (RES-192) shows them at once. With reduced motion the rows only fade.
  A top folder whose rows all fit once open shows no scroll bar on the way.
- RES-191: "Sort" offers "Name (A–Z)" (the default), "Name (Z–A)", "Last updated" and "Needs work", the
  picked one ticked. Names sort in natural order ignoring case ("Resume 2" before "Resume 10");
  applications by job title, then company. "Last updated" is newest first, using the most recent change
  to the application or its documents. "Needs work" is RES-46's old order: Saved (or no status) with no
  linked documents first, then everything else, then Applied with a linked document, then Accepted, Rejected,
  Withdrawn and Ghosted, newest first within each. Subfolders always come before the rows beside them,
  by name (Z–A reversed). Templates keep the default first.
- RES-215: Every save of a document or its style shows in the Documents panel at once: the save
  shortcut, "Save" in the close prompt, the save before "Save PDF as…" or "Mark as sent", the disk
  notice's "Save" and "Save as…", and a restored version. A saved `template-name`, `kind` or `template`
  in the front matter updates its row, and "Last updated" moves it up. A save of an unchanged tab
  writes nothing.
- RES-192: While searching, only subfolders with a match somewhere under them show, all open; an
  empty subfolder shows again when the search is cleared. The filters do the same for Applications
  subfolders only, leaving Other documents' folders as they were.
- RES-193: "New folder" (on a top folder's +, a subfolder's + or a subfolder's menu) adds "New folder"
  inside it, opens the way to it and puts its name in a field: Enter or leaving the field keeps the
  typed name, Escape or an unchanged or blank name keeps "New folder". Undo removes the folder.
- RES-194: A subfolder row shows a caret, a folder icon in its color (grey with none), its name and how
  many applications or documents are under it at any depth; clicking it opens or closes it, and that is
  kept like RES-73. On hover it shows "Add to <name>" (+, a new folder inside) and "Actions".
- RES-195: A subfolder's menu has "New folder", "Rename", "Color…" and "Delete". "Rename" works as in
  RES-193. "Color…" opens "Folder color" with the status palette and "No color"; a pick colors the
  folder icon at once, and "Done" closes it.
- RES-196: Folders go at most 10 levels below a top folder: a folder at the 10th level has no "Add to"
  button and no "New folder" in its menu, and a folder can't be dragged where it or a folder inside it
  would go deeper.
- RES-197: "Delete" on a subfolder removes it without asking and moves everything in it (its subfolders,
  applications and documents) into the folder it was in; nothing else is deleted. Undo brings the folder
  back with what it held.
- RES-198: Subfolders, application rows and Other documents rows can be dragged onto a subfolder, or onto
  their top folder's heading or empty space, in the same top folder. The folder under the pointer is
  tinted while it would take the drop; dropping files the row there, and opens the folder it went into.
  A folder can't go into itself or a folder inside it, and nothing moves between Applications and Other
  documents. Undo puts it back. Dragging a document's PDF handle out of the app (RES-122) still works.
- RES-244: The menus of a subfolder, an application row and an Other documents row have "Move to…"
  (after "Color…" on a subfolder, last on an application, before "Delete" on an Other documents row)
  whenever its top folder has somewhere other than where it is now. With nowhere else, it isn't
  offered.
- RES-245: "Move to…" opens "Move “<name>” to", listing its top folder ("Applications" or "Other
  documents") and then that top folder's subfolders in the panel's order, indented, each with its
  folder icon. Where it is now is listed but disabled and reads "Current". When moving a folder,
  it and the folders inside it aren't listed, nor any folder it would go more than 10 levels deep
  under (RES-196). Clicking a folder moves the row there like a drop (RES-198): the dialog
  closes, the folder opens and Undo puts it back. "Cancel", Escape or a click outside closes it
  without moving.
- RES-246: A document filed into a folder before it had an `id` moves out of that folder when
  dragged or moved to another folder or to its top folder, and is listed as "Current" there in
  "Move to…".
- RES-199: Applications folders belong to the current job search: another search shows its own, and
  moving an application to another search puts it at the top of Applications there. Other documents
  folders are the same in every search. Deleting a job search deletes its folders, and undoing that
  brings them back.
- RES-200: Filing a file into a folder never moves or changes it on disk. A document stays in its folder
  when renamed; a loose markdown file stays in its folder when renamed or made a document (RES-53,
  "Make document"). Deleting a document from the app takes it out of its folder, so a new file at the
  same path starts outside any folder.
- RES-201: On a markdown tab narrower than 600px, the header's formatting buttons (RES-38, RES-40 and
  the rest of the toolbar, Insert included) are hidden behind a "Text options" button at the left of
  the header line; clicking it shows them on a row of their own under that line and clicking again
  hides them. On a wider tab the buttons sit in the header line and "Text options" is not shown. The
  header's other buttons always stay on the header line.
- RES-368: Opening or closing "Text options" (RES-201) slides the row of buttons open downward or shut;
  the header line's own buttons stay where they are, and Tab skips the buttons while the row is shut.
- RES-369: The Documents panel header's "Work journal" button (a book icon, no text) opens a "Work journal"
  tab in the focused pane. With the tab already open, it comes to the front in whichever pane holds it
  and gets focus; there is never a second one. The tab comes back after a restart.
- RES-370: The Work journal tab reads "Read-only" with an "Edit in Journal" link to the Journal page, and
  shows the journal's work experience with their entries, "Outside work", education, certifications,
  awards and skills, with no edit or delete controls. Edits made on the Journal page show in it while it
  is open. An empty journal reads "Your journal is empty. Add your jobs and highlights on the Journal
  page."
- RES-202: Every resume tab shows an icon for its kind before its title: a pen on a markdown tab, a
  document on its PDF render, a PDF file on a folder or linked PDF, a paper plane on a sent version, a
  briefcase on a job description, a rewinding clock on a history tab, code brackets on a Style tab, an
  open book on the resume guide, a question mark on a question tab and a closed book on the work journal.
- RES-203: A document on a `style.typ` (not an advanced style) whose `kind` was changed away from its style's kind (`kind: cover-letter`
  on a resume style) fails the render on the `kind` line with "This document's style is for a resume, so
  `kind` must be `resume`. Change it back, or make a new cover letter from a cover letter template."
  (the two kinds swapped the other way round). With no `kind` line it reads "… Add `kind: cover-letter` to
  the settings block, or make a new resume from a resume template." and points at no line.
- RES-204: An entry heading ending in `|` has nothing on the right: `### Title | Company |`
  renders "Title · Company" on the left, and `### Title |` renders the title alone as an entry. A leading
  or doubled `|` still drops its empty part (`### Title || Company` reads as `### Title | Company`).
- RES-217: A starter cover letter's front matter has `company: Company Name`, with `recipient`,
  `recipient-title` and `address` only as comments (`# recipient: Jordan Lee`, `# recipient-title: Engineering Manager`,
  `# address:`, `#   - 100 Main Street`, `#   - City, ST 00000`), so its PDF shows only the company over
  "Dear Hiring Manager,". Uncommented, they print as in RES-17. An application's "New cover letter"
  (RES-68) leaves the comments in place.
- RES-218: Placeholder text reads "No starter placeholders found.", or warns "1 starter placeholder
  is still in the PDF." ("N starter placeholders are") listing each starter string the PDF's text still
  holds, such as "Your Name", "you@example.com", "(555) 555-0100", "City, ST", "linkedin.com/in/your-name",
  "example.com", "Company Name", "100 Main Street", "Job Title" and the starters' instruction sentences
  ("Start each bullet with a verb"). It matches case and whole words, so "your name" in a sentence doesn't
  warn, and lists "example.com" only where it isn't part of "you@example.com". Without readable text it is
  skipped: "Needs the PDF's text." The rendered resume and cover letter starters both warn.
- RES-222: The Style form of an advanced style with a `template-settings.json` shows the settings it holds,
  as RES-132 and RES-133 do for a style, with no RES-130 note. Without the file an advanced style renders and
  shows the form as before.
- RES-224: An advanced style's `template-settings.json` goes into its export (RES-94) with the fonts its font
  settings pick, and is installed with the package. "Copy style from…" (RES-118) and "Update style"
  (RES-268) copy it with an advanced style and remove the document's when the new look is a `style.typ`. Copies of a document (RES-29) keep it.
- RES-225: A `template-settings.json` that isn't JSON fails the render with "template-settings.json isn't
  valid JSON"; one that isn't a dictionary with "template-settings.json must hold a dictionary".
- RES-232: The Style form ends with a "Checks" group holding "Page limit", under every style
  (built-in, declared or one whose settings didn't load). Unset, it shows the page limit from
  Settings (SET-49) as its value, and typing that limit writes nothing. A whole number from 1 to 20 writes `max-pages: <n>` to the front matter; anything
  else shows "A whole number from 1 to 20" and writes nothing; clearing it removes the key. A style
  can't declare `max-pages` (RES-132 skips it with "max-pages: the app sets it").
- RES-233: A document whose front matter has `max-pages` set to a whole number from 1 to 20
  uses it as its page limit in place of SET-49's: the Page
  count check (RES-143), what the AI chat is told and checks (RES-178), and RES-234. Any other value
  is ignored and SET-49's limit applies.
- RES-234: While a document's latest render is longer than its page limit (RES-233) and the
  Page count check is on, its AI chat header has "Shorten to N pages" ("Shorten to 1 page" for one),
  N being the limit, before "Tailor Resume". It sends "Shorten to N pages" in the same conversation
  and the AI is asked to cut weaker or less relevant bullets rather than shrink the margins, font size
  or other layout settings. After its edits, a PDF still over the limit is sent back to fix as in
  RES-178, even though it was over the limit before the reply. It is disabled while the AI replies.
- RES-260: On the "Form" view, when the form shows any style setting, the Style tab's header has
  "Reset to style defaults"; the form itself has no note about where values are saved. Reset removes from the
  front matter every key the form's style settings cover (not `max-pages`), keeping every other line
  and comment, as one edit one undo takes back. It is disabled when none of them is set or the front
  matter doesn't parse.
- RES-261: A top-level front matter key that the app doesn't use, isn't a built-in setting and isn't
  declared by the saved style (a typo like `acccent`, or a key the previous style declared) gets a
  warning on its line in the markdown editor, "<key> isn't a setting this style uses". It still
  renders and saves. The warnings follow edits to the markdown, and saves of the style or changes to it
  from other programs. An advanced style gets no such warning, since it may read any key.
- RES-262: A setting key with no value (`margin:`, or `accent: #1f4e79`, which YAML reads as a
  comment) gets the warning "<key> has no value, so it does nothing", for a color setting followed by
  ". Put quotes around a color, like <key>: "#1f4e79"".
- RES-263: The starter resume and cover letter have no commented settings block (`# paper: letter`,
  `# accent: "#1f4e79"`); the Style form writes the settings.
- RES-375: "Copy style from…" is only in the Style tab's header: a document's row menu (RES-52) and its
  PDF tab's header don't have it. A failure shows in the Style tab.
- RES-265: The "Copy style" picker shows each template's card with the first page of the user's own
  saved document rendered in that template's style. Until that renders, and when it can't, the card
  shows the template's own first page as in RES-100. Nothing in either folder changes.
- RES-266: The "Copy style" dialog has the checkbox "Clear the style settings, so the new style
  looks as it was designed", unchecked each time it opens. Checked, after the style is replaced the
  document's markdown tab opens and the settings of the old style, the new one and the built-in list
  are removed from its front matter as one undoable, unsaved edit, `max-pages` and every other line
  kept.
- RES-267: When the template's `style.typ` or `pandoc-template.typ` changed since the document was made
  (saved, in the history or not) and the document's own look file isn't the template's new one, the
  RES-111 bar says "Its style has changed." with "Update style"; text and style changes each show their
  own line, and either alone shows the bar. A change to the document's own style alone shows nothing.
- RES-268: "Update style" gives the document the template's look file as "Copy style" does (RES-118),
  without touching `document.md`, and the bar reads again, so the style line goes. When the document's
  own style was edited since it was made it first asks "Update the style?" ("This replaces your edited
  style with the one from “<template>”. Yours stays in the version history.") with "Update style";
  Cancel changes nothing. It is disabled while the style has unsaved edits ("Save your edits first").
- RES-320: Every tab of a document linked to an application leads with the application's company:
  "Acme · Resume", "Acme · Resume.pdf", "Acme · Resume style", "Acme · Resume history". Renaming the
  company renames the tabs. A linked PDF's tab reads "Acme · resume.pdf" and a sent version's
  "Acme · Resume as sent". An unlinked file in `jobs/<folder>/` leads with the folder's name instead
  ("Acme - Engineer · Resume"); templates and other files keep the plain name. The name is the same with
  one tab open or many, and the close prompt (RES-12) and the unsaved-documents dialog (RES-152) use it
  too.
- RES-321: A markdown tab has a "Details" bar between its header and the editor (hidden while comparing a
  conflict). Clicking it opens or shuts the panel under it. It starts open when the front matter has no
  `name` or a field it shows still holds a starter placeholder ("Your Name", "you@example.com", a cover
  letter's "Company Name" or "100 Main Street" address line, ...), else shut; filling the name in doesn't shut it. Shut, the bar shows the name and email ("Jane Doe ·
  jane@example.com"), or "No name yet". Opening or shutting it is remembered per document (by its `id`,
  so a rename keeps it) across restarts.
- RES-322: The open panel has "Name", "Email", "Phone" and "Location" fields showing those front matter
  keys, following edits in the editor. Leaving a field or pressing Enter writes its key, keeping other
  keys and comments; a value YAML would misread is quoted (`name: "Jane: Doe"`); an empty field removes
  the key. One undo in the editor takes the change back, and it renders and saves like typing.
- RES-323: "Links" lists each link with a label and a url field ("Link 1 label", "Link 1 url"), move up,
  move down and remove buttons, and "Add link" under them. A link with a label is written as a
  `text:`/`url:` pair, one without as the bare url; reading also takes markdown links
  (`"[GitHub](https://github.com/jane)"`). A link with no url isn't written; with a label it shows "Add a
  url, or this link is left out" once focus leaves it. Moving or removing writes at once; the first
  link's move up and the last's move down are disabled.
- RES-324: A cover letter's panel adds "Date" (placeholder "Today's date"), "Recipient", "Recipient title"
  and "Company" after Location, and an "Address" list of lines with remove buttons and "Add address
  line", written as a YAML list with blank lines left out. A resume's panel has none of these.
- RES-325: "Fill details from Journal" at the bottom of the panel does what RES-44 does, with the same tooltips
  ("Fill the header from your profile", or disabled with RES-44's when the profile is empty). It is also
  disabled while the front matter doesn't parse (RES-326).
- RES-326: When the front matter doesn't parse, the panel says "Fix the settings block at the top of the
  document to edit its details." and its fields and buttons are disabled.
- RES-364: A front matter key written in quotes (`"name": Jane` or `'name': Jane`) shows and edits in the
  panel and the Style form like an unquoted one, and writing it keeps the quotes (`"name": Joe`).
- RES-327: The first time the Documents page writes the starters (RES-27), the Classic resume's PDF opens in
  a pane right of its markdown, and the markdown tab stays focused.
- RES-365: In the Details panel's "Links", focus follows a moved link: "Move link 1 down" leaves focus on
  "Move link 2 down", and when the link reaches the top or bottom it lands on that link's other move
  button. Removing a link moves focus to the "Remove link <n>" button of the link that took its place,
  else of the link before it, else to "Add link".
- RES-366: Removing a cover letter's address line moves focus to the "Remove address line <n>" button of the
  line that took its place, else of the line before it, else to "Add address line". (sc-720)
- RES-385: A cover letter's Details panel ends its fields with "Signature": "None", "Typed" or "Image". It starts on
  what the front matter says, "None" with neither `signature-font` nor `signature-image`. A resume has no
  such field.
- RES-386: "Typed" signs with the letter's `name` in a handwriting font, writing `signature-font`: Herr Von
  Muellerhoff until another of the four is picked (Mrs Saint Delafield, Sacramento, Homemade Apple). Each
  shows the name in itself, or its own name while there is none, with "Add your name above to sign with it."
  over them; a letter with no name or text (RES-396) renders unsigned. The four aren't in the Style form's "Font"
  list, unless the user has the font too.
- RES-387: "Image" has "Choose image…" and "Draw…", and changes nothing until one gives an image; picking "Typed"
  again before that keeps its font and text. "Choose image…" opens a dialog titled "Choose your signature" for a PNG, JPEG or WebP up to 5 MB; another file shows "Pick
  a PNG, JPEG or WebP image" or "The signature image is over 5 MB". The image is copied into the letter's folder as `signature.png` (or
  its own type), numbered (`signature-2.png`) rather than written over a different file, its name goes in
  `signature-image` and shows beside the buttons, and `signature-font` is removed.
- RES-388: "Draw…" opens "Draw your signature", a white pad to sign with a mouse, trackpad, finger or pen; a
  pen's pressure widens the line, and a second finger or palm doesn't draw. "Clear" empties it. "Use signature" is
  disabled with nothing drawn; it saves the drawing cropped to its ink, on a clear background, as in RES-387,
  and closes. One shorter than three quarters of the pad keeps blank space above and below to that height, so a
  small mark stays small in the PDF. When that fails the pad stays open with the reason. "Cancel" and Escape
  don't sign the letter, even while it saves.
- RES-389: A signed letter shows "Signature size" ("Small", "Medium", "Large"), written as `signature-size` unless
  Medium, and "Sign your cover letter template, and new letters made from it are signed too." "None" removes all
  four keys and leaves the image file. Every change here undoes, renders and saves like typing.
- RES-390: In the PDF the signature is above the last line that is only the letter's `name` (in any case), between
  "Sincerely," and the name when they share a paragraph, or at the end with no such line. `\signature` alone
  on a line, in a paragraph or not, puts it there instead, and prints nothing in an unsigned letter. It shows in every style, advanced
  ones and letters made before this included, and an image too wide for the page shrinks to fit.
- RES-391: A `signature-image` that is missing or isn't a picture fails the render on its front matter line with
  "The signature image “<name>” is missing or isn't a picture the PDF can use". A `signature-size` that is
  none of the three fails with "signature-size must be small, medium, or large, not "<value>"".
- RES-392: Copies made with "New from template" keep the signature and its image. "Export…" leaves out the
  four keys and every signature image in the folder, but keeps a picture the document or its style shows.
- RES-393: Under a cover letter's signature fields, "Closing position" is "Below the text", "Bottom left" or "Bottom
  right", signed or not. The last two put the closer (the sign-off line, signature, name and up to four paragraphs after)
  at the foot of the page, the right one aligned right, and write `closing-position`; "Below the text" removes it.
  The sign-off is the short line over the signature or name that doesn't end a sentence. Under another name than
  `name`, the last two short lines move with the signature. A letter with no such ending, more after the name, or a
  page break in it, is unchanged. Another value fails on its line with "closing-position must be
  below-text, bottom-left, or bottom-right, not "<value>"".
- RES-394: Each signature image chosen or drawn is kept once in a list above "Choose image…", with no heading (screen readers hear "Saved signatures"), newest
  first, on every cover letter. Clicking one ("Use saved signature <n>") signs the letter with its own copy. Its trash button
  ("Remove saved signature <n>") asks "Remove this saved signature? Letters signed with it stay signed." and moves it
  to the trash. With none saved the list isn't there.
- RES-395: In the PDF a signature image has the alternative text "Signature of <name>", or "Signature" with no `name`.
  A typed one is real text.
- RES-396: "Typed" has a "Signature text" box with "Same as name" beside it, checked by default: the box is disabled and shows
  the letter's `name`. Unchecked, it can be edited, starting from the name; leaving it or Enter writes `signature-text`,
  which the fonts and the PDF then show instead, with `name` unchanged. Checking it again, or leaving the box empty,
  removes the key and signs with the name. The signature also goes above a last line that is just this text.
- RES-398: The picked "Typed" font, and the saved signature the letter's image is a copy of, have a teal outline. The
  saved one follows undo and edits to `signature-image`; with an image that isn't saved, none is outlined. In dark
  mode the saved ones show as light ink on grey; the image file and the PDF keep their colors.

## Settings

All controls write immediately unless they have their own Save.

- SET-1: "Theme" has three choices, "Light", "Dark" and "System", with the saved one selected
  ("System" when none is saved). "System" follows the OS again after a pick.
- SET-110: "Language" lists "English", "Deutsch", "Español (México)" and "Français", each in its own language, with
  English selected until one is picked. A pick saves and reloads the window in that language, which opens on Home.
  Under it: "two weeks will reload. What you already saved, including your status names, stays as it is."
- SET-112: Under the language hint, in every language: "The German, Spanish and French translations were written
  by AI and may have mistakes."
- SET-111: "Reset to defaults" under statuses writes the default names in the current language.
- SET-78: The page shows no "Settings" title; "General" is the first heading. Screen readers still get
  "Settings" as the page heading.
- SET-79: A setting whose switch sits across the row from its title (the General switches, Application
  goal, Mark quiet applications as ghosted, each resume check, "Use my own prompt", the "AI features"
  heading, "Developer features" and "Share anonymous usage data") tints its whole row on hover, like
  Company links' rows.
- SET-2: Job searches: listed open first, newest start first, with icon, name, a "Current" badge,
  dates and application count. Select makes a search current. Edit opens icon, Name, Started and
  Ended fields with Cancel/Save.
- SET-3: "New job search" opens the same fields, with today as the start; "Start search" creates it
  and makes it current. Errors: "A job search needs a name", "Keep the name to 60 characters", "The
  end date is before the start date". A search with an end date reads as finished but can still be
  selected.
- SET-4: "Complete timeline events automatically": a step counts as happened once its date passes.
  Steps the user marked keep their marking.
- SET-5: "Save edits without asking": leaving or closing an application with unsaved edits
  saves them. So does leaving a company, the Journal or Settings (sc-185).
- SET-6: "AI features" heads the AI group, with its switch on the heading line. Off hides every AI tool.
  The group's settings slide open and shut with the switch, like SET-29.
- SET-7: Application statuses: each row shows color/icon, name and what it counts as, with Edit
  (name, Counts as, icon, color) and Remove (no confirm). "Add status" adds a row (default color).
  Save/Add is disabled without a name.
- SET-132: Edit, Save and Cancel on a status, a job search or a pros and cons rule fade the row out over
  0.12 s, then its form (or the row) in over 0.2 s while the box eases to its new height. "New job search"
  and "Add rule" trade places with their forms the same way, and "Add status" slides its form open and
  shut. With reduced motion the height changes at once.
- SET-138: (sc-185) Leaving Settings with a job search, a status or a pros and cons rule being added or edited and
  changed asks "Save your changes?", as JRN-6. Fields that save as they change don't ask, nor does a local
  AI server address typed without "Connect".
- SET-139: (sc-185) Picking a language (SET-110) with a form of SET-138 changed asks the same before it is saved.
  Cancel keeps the language and the form as they were; Save and Discard settle the form, then the window reloads.
- SET-8: While typing a status name, "Counts as" follows a guess from the name until the user picks
  one.
- SET-9: "Reset to defaults" asks "Replace all statuses with the defaults?". Defaults: Saved, Applied,
  Recruiter Screening, Interview, Followed up, Offer Received, Counteroffer, Offer Accepted, Ghosted,
  Rejected, Withdrawn.
- SET-123: The first start after updating from a version without them adds Counteroffer (after the last
  Offer status) and Withdrawn (after the last Rejected one) to the user's statuses, in the app's language;
  with no such status, it goes last. One is skipped when the list has or had (deleted in the last 30 days)
  a status that counts as it, or has one with that name; an empty list stays empty. It happens once, so
  removing one keeps it removed.
- SET-10: With no statuses: "No statuses configured. The "Add event" popup still takes free text."
- SET-11: Auto pros and cons: rules show "+N"/"−N", title and, when a custom title hides it, the
  condition. "Add rule" / Edit open a form: Pro or Con, condition, its input, optional title (the
  placeholder describes the condition), weight. Remove has no confirm. With Con picked, the selected
  weight, focused field borders and the Save/Add button turn the con (red) color instead of the
  primary color.
- SET-12: Conditions: "Pays at least" / "Pays less than" (yearly amount, "150k" style), "Offers" (a pay
  or benefit kind), "Unlimited PTO", "No benefits listed", "Workplace is", "Engagement is",
  "Employment is", "Onsite days at least" (1 to 7), "Review rating at least" / "below" (1.0 to
  5.0), "Location contains" (text). Save is disabled until the input is valid, with the reason as
  tooltip.
- SET-13: Rule matching: missing data never matches, except "No benefits listed". Pay compares the
  summary package's yearly top figure, and only when it is in the pay spread's currency (HOME-15); pay
  in any other never matches either pay rule. Onsite counts as 5 days, remote as
  0, hybrid as its stated days. Benefits are read from every package on the application.
- SET-14: A rule whose stored condition can't be read says "Its condition could not be read; edit it
  to pick a new one." and never matches.
- SET-70: A pay rule's generated title ("Pays 150K+/yr", "Pays under 150K/yr") names the pay spread's
  currency (HOME-15), e.g. "Pays $150K+/yr", only when the active job search's applications state pay
  in more than one currency. This applies in the rules list, the title placeholder and the application's
  pros and cons; a custom title is never changed.
- SET-72: When the installed AI provider can't list its models (Antigravity's `agy models` fails or times
  out), "Models" shows "Couldn't list Antigravity's models." with "Try again" in place of "Listing reader
  model", "Company research", "Interview" and "Resume editor", and no model is offered or saved; the saved models are kept. "Try again"
  asks the provider again and brings back the model choices once it lists them.
- SET-15: Keyboard shortcuts are grouped "Everywhere", "Applications", "Documents" and "Tabs (applications
  and resumes)", each with its key or
  "Unassigned", Map and Reset (enabled only when changed). "Reset all", on the "Keyboard shortcuts" heading
  line, is enabled when anything is changed.
- SET-16: Map opens 'Map "<action>"' and shows held modifiers until a key completes the combination.
  Then Retry, Cancel and Save. Escape cancels.
- SET-17: Keys without Ctrl, Cmd or Alt (except F-keys), and copy/paste/cut/undo/redo/select all, are
  rejected with "Reserved for typing and editing. Add Ctrl, Alt or a function key." Keys that can't be
  read say "That key can't be used in a shortcut."
- SET-18: Mapping a key another action uses on the same page (or everywhere) warns "Saving removes it
  from "<action>"." (several read ""<a>", "<b>", and "<c>"") and saving unbinds those actions. Actions on different pages may share a key.
- SET-19: About reads "two weeks <version>" with a
  row each for pandoc and typst showing its version, or "Can't run: <reason>" in red when the tool is missing
  or fails, or on both rows when the check itself fails. Rows read "Checking…" until the check answers, and
  the check reruns each time the page opens.
- SET-20: "Third-party notices" opens a "Third-party notices" dialog with pandoc's and typst's licenses, Node's in an installed app,
  pandoc's source offer, then the license of every npm package the app ships. Close or Escape closes it.
- SET-21: "Company links", under General, lists LinkedIn, X, Facebook, Instagram, YouTube, GitHub, Crunchbase, Glassdoor
  and Wikipedia, each with a toggle labeled "Show <site> links", all on by default. Turning one off hides
  that site's link on every company page right away.
- SET-22: "Resume folders", under General, lists each folder's full path, the primary first and marked "Primary". The
  primary is by default `Documents/two weeks` (`Documents/two weeks Dev` in dev builds), created if it is
  missing. Its "Change…" opens a folder dialog and uses the picked folder itself as the primary, even one
  that already has files in it, and shows it at once; the old primary leaves the list. Picking one of
  the other folders makes it the primary without asking. Cancelling changes nothing. Files are never
  moved.
- SET-23: "Use default" shows on the primary only while it isn't the default folder, and makes the
  default the primary, with the same checks as SET-55 and SET-56.
- SET-24: "Data" has "Import applications", with "Import applications…", which opens the import
  dialog (APPS-IMP-1).
- SET-25: "Listing reader model" picks the model "Read with AI" uses (APPS-ADD-17), from the AI
  provider's list. Defaults to the provider's default model ("Sonnet"). Shown only with AI features on.
- SET-26: "AI provider" picks the tool every AI feature runs through, listing the installed ones
  ("Claude Code", "Codex", "Antigravity", "GitHub Copilot") and always "Local model", whether or not a
  server answers. Changing it resets every model choice to the new provider's defaults.
  Shown with AI features on.
- SET-27: Each job search has a trash button that asks "Delete "<name>" and its N applications?".
  Delete removes the search and its applications everywhere. Deleting the current search makes the
  newest open one current. It is disabled when only one search is left, and hovering it then shows
  "The last job search can't be deleted".
- SET-28: After a delete, "Deleted "<name>"." shows with "Undo", which brings back the search and its
  applications (current again if it was). Mod+Z on Settings does the same.
- SET-29: "Application goal" has a "Set an application goal" switch and, while on, the same count and
  period fields as onboarding (ONB-6), prefilled from the saved goal. Off clears the goal. A valid
  count or period saves as it changes; an invalid count shows its error and saves nothing.
  The fields slide open when the switch turns on and shut when it turns off.
- SET-30: "Mark quiet applications as ghosted" has a switch and, while on, the same "Mark as ghosted
  after" days field and presets as onboarding (ONB-7). Off stops ghosting. A valid value saves as it
  changes; an invalid one shows its error and saves nothing. The new value applies at the next hourly
  ghosting check or launch. The field slides open and shut with the switch, like SET-29.
- SET-31: About reads "Free software under the GNU Affero General Public License, version 3 or later."
  Once the version loads, a "Source code" link to the GitHub repo at tag `v<version>` is on its own line below.
- SET-32: About reads "Terms accepted on <date>." with the long date onboarding saved, or "Terms not
  accepted yet." when there is none.
- SET-33: "License" opens a "License" dialog with the full AGPL-3.0 text. Close or Escape closes it.
- SET-34: "Developer features", the last setting on the page (under About), shows the Dev item in the
  sidebar (DEV-1) at once.
  On by default in dev builds, off in packaged builds. The choice survives restarts (per machine).
- SET-35: Settings is split into groups. The rail reads General, Job searches, Statuses, Calendar,
  Pros & cons, Resume checks, Shortcuts, AI, Data, Command line (not on Linux or in dev, SET-120), Experimental, Support,
  About; the groups' headings read General, Job searches, Application statuses, Default calendar, Auto pros and
  cons, Resume checks, Keyboard shortcuts, AI features, Data, Command line, Experimental, Support two weeks, About.
- SET-36: A rail on the left (nav "Settings sections") lists the groups as dots on a line. The group
  being read is filled in and marked current; it follows scrolling, and at the bottom of the page the
  last group is current.
- SET-37: Clicking a rail entry scrolls to that group and focuses its heading. It stays current even
  when the group is too near the bottom to reach the top.
- SET-38: `/settings#<id>` opens Settings at that group. Ids: `general`, `job-searches`, `statuses`,
  `calendar`, `pros-cons`, `resume-checks`, `shortcuts`, `ai`, `data`, `command-line`,
  `experimental`, `support`, `about`.
- SET-39: When the page's content area is under 768px wide the rail is hidden; a "Jump to section" select
  sticks to the top showing the current group, and picking one jumps there.
- SET-40: With reduced motion on, jumps land without smooth scrolling.
- SET-41: The save status sits under the rail, pinned to the bottom of the view (beside the "Jump to section"
  select when the rail is hidden). It shows nothing at rest, "Saving…" while any Settings write is
  in flight (at least 500ms, so fast saves don't flicker), and "Saved" (with a check after it) for about 2s after the last one finishes, then rest again.
  Rapid changes stay on "Saving…" until the last write ends. A burst with a failed write goes back to
  rest, never "Saved". Only "Saved" is announced (polite status).
- SET-42: Under "AI provider" the picked one's version shows ("Version <n>"), or "<provider> isn't
  installed. Pick another." when the saved one is gone (not for "Local model", whose own section says
  whether it answers), with a "Check again" button that looks again without a restart.
- SET-43: With AI features on, no AI tool installed and a provider other than "Local model" picked, the
  AI group shows the same "No supported AI tools found" list and "Check again" as ONB-14 under
  "AI provider", in place of "Listing reader model".
- SET-44: "Company research" picks the model (default the provider's small model) and, for a model with
  thinking levels, the thinking level (default "Low") company research uses. Shown with AI on and an
  installed provider. Its selects are enabled only with "Allow web search" on (SET-101); off, they are
  disabled under a warning, "Web search is off by default. Turn on "Allow web search" to use research."
  With Local model they are disabled and it says "Local model can't search the web, so research isn't
  available with it." Changing provider resets the model.
- SET-45: Job searches > "Pay target": "Yearly target" ("150k" style, blank for none) and "Currency"
  (3-letter code, blank for the most common one). Invalid values show "Enter a yearly amount, like
  150k" or "Use a 3-letter code, like USD." and are not saved. Used by Home's pay spread.
- SET-46: "Support two weeks" (rail label "Support", before About): "Star on GitHub" opens the
  repository, "Sponsor" opens GitHub Sponsors and "Buy me a coffee" opens
  https://buymeacoffee.com/joehahn, all in the browser. "Share two weeks" copies a short line with the
  site link and shows "Link copied. Paste it wherever you like.", or "Couldn't copy. The site is
  https://two-weeks.net." when the clipboard refuses.
- SET-47: "Data" has "Old AI conversations" with "Delete old conversations". It asks "Delete AI
  conversations not touched in 30 days?" with "Delete" and "Cancel", then deletes every interview
  conversation and every kept AI chat (RES-212) not updated in 30 days, unfinished ones included but
  not one running, and reads "Deleted N conversations." ("Deleted 1 conversation.") or "No
  conversations were older than 30 days."
- SET-48: "Resume checks" (in the rail after Pros & cons) has a switch per check: Page count, File size,
  Readable text, Placeholder text, Contact details, Sections, Entry dates, Date order, Listing skills, Images and tables,
  Fonts. Each has a line on what it does, except Page count and File size. All are on by default. Off drops that check from every preview's list (RES-142).
- SET-49: With Page count on, "Page limit" (default 1) takes a whole number from 1 to 20, else "Enter a
  whole number, 1 to 20" and nothing is saved. With File size on, "Size limit" in KB (default 1024) takes
  1 to 51200, else "Enter a whole number of KB, 1 to 51200". While either limit is invalid, neither is
  saved.
- SET-50: "Home address" (Job searches, after Pay target), described "Used for commute links." and
  with no label of its own on the field, is free text that saves half a second after
  typing stops, and on leaving the page. Blank clears it. It is used only for commute directions
  (LIST-12) and never appears on a resume.
- SET-51: The "Default calendar" group's select picks where "Add to calendar" sends an event (TL-33):
  "Calendar file (.ics)" (the default), "Google Calendar", "Outlook.com", "Office 365" or "Custom
  link".
- SET-52: With "Custom link" picked, a "Custom link" field shows, with the placeholders listed under
  it: {title}, {details}, {location}, {start}, {end}, {startCompact}, {endCompact}, {startDate},
  {endDate}, {allDay}. It saves half a second after typing stops, and on leaving the page. Blank
  clears it.
- SET-53: An invalid custom link stays in its field unsaved, with one of: "{name} isn't a
  placeholder.", "The link must start with http:// or https://.", "The link is too long."
- SET-54: "Add folder…" opens a folder dialog and adds the picked folder below the others. Each folder
  that isn't the primary has "Make primary", which swaps it with the primary, and "Remove", which takes it
  off the list without touching its files. A folder that can't be found reads "Not found", and its "Make
  primary" is disabled; main refuses it too, with "<path> can't be found, so it can't be the primary
  folder", and creates nothing.
- SET-55: Adding a folder that is already in the list shows "<path> is already a resume folder"; one
  inside a listed folder shows "<path> is inside <listed path>, which already includes all its
  subfolders". Neither changes the list.
- SET-56: Picking a folder that holds listed folders asks "Use the folder that holds them?": "<path>
  includes all its subfolders, so it will be used instead of <listed paths>.", with "Use folder" and
  "Cancel". "Use folder" puts it in their place (as the primary when one of them was); Cancel changes
  nothing.
- SET-57: Picking a folder with more than 500 files (not counting dot files and folders such as `.git`)
  asks "Use a large folder?": "It has more than 500 files, which can slow two weeks down.", with "Use
  folder" and "Cancel". When it also holds listed folders, one question carries both messages.
- SET-58: A folder that holds two weeks' own data folder is refused with "<path> holds two weeks' own
  data, so it can't be a resume folder", and one inside it with "<path> is inside two weeks' own data
  folder, so it can't be a resume folder".
- SET-59: With AI features on, the AI group ends with "Prompts": one collapsed row per AI task (Work
  experience interview, Outside work interview, Education interview, Award interview, Resume AI chat, Application question AI chat, Import from resume, Check
  claims, Read with AI, Company research,
  Spreadsheet import: suggest mapping, Spreadsheet import: rewrite rows). A row's right side reads "Notes", "Own prompt" or "Own
  prompt, notes" when set, and is blank otherwise.
- SET-133: A "Prompts" row, its "Advanced", the boxes under "Use my own prompt" and the notice of SET-63 slide
  open and shut over 0.2 s as they fade, and what is below moves with them.
- SET-135: A "Prompts" row and its "Advanced" each have a caret at the right end, left while shut and turning
  down as it opens. Clicking anywhere on the line opens or shuts it.
- SET-134: In the AI group, picking a model with thinking levels slides the level's select in beside the model's
  over 0.2 s, and picking one without slides it out; the text beside them doesn't rewrap. The limited model
  warning slides in and out under the text. With reduced motion they only fade.
- SET-60: A task's "Notes" save half a second after typing stops, and on leaving the page. The task's next
  session gets them after its instructions under "## Notes from the user", ahead of the reply format;
  other tasks don't. Blank notes add nothing. Over 10,000 characters is not saved and shows "Keep notes
  to 10,000 characters."
- SET-61: Under a task's "Advanced", "Use my own prompt" is off by default. Turning it on shows a box per
  instruction part ("Instructions"; the interview also has "Reviewing a saved job") filled with the app's
  current text, which the task then runs with in place of the app's, followed by the notes and the app's
  reply format. Edits save like notes; over 100,000 characters in a box is not saved and shows "Keep your
  prompt to 100,000 characters." under the boxes. Turning it off goes back to the app's instructions and
  keeps the text, so turning it on again restores it.
- SET-62: With "Use my own prompt" on, "Reset to app prompt" replaces every box with the app's current
  text; it is disabled while they already match.
- SET-63: When the app's text for a part has changed since the user's copy was taken, the task shows "The
  app's prompt changed" with a word diff from the copied text to the new one, "Reset to app prompt" and
  "Keep mine". "Keep mine" keeps the user's text and hides the notice until the app's text changes again.
- SET-64: The interviews, resume AI chat, application question AI chat, Import from resume and Company research also run with the app's
  writing rules, after the instructions (the app's or the user's own) and before the notes. An own prompt
  doesn't replace them.
- SET-65: Every AI task's replies must start with 🐤. The 🐤 never shows. A reply without it is dropped, with
  none of its text shown and none of its changes made; "Read with AI", Company research, Import from resume
  and the spreadsheet import's AI help then fail with "The AI lost track, so its reply was dropped. Try again."
- SET-66: With AI features on and the picked provider installed but not signed in, the AI group shows
  "<provider> isn't signed in" under "AI provider".
  - Claude Code: "AI features need it signed in to your account. Signing in opens your browser." with
    "Sign in", which opens the browser to sign in and shows "Opening the sign-in page…" with "Cancel" until the page is
    known. Settings checks again on every visit, so a login that expired since shows the card.
  - Then it reads "Finish signing in in your browser." with an "Open the sign-in page" link, a box "If
    the page shows a code, paste it here", "Submit code" (disabled while the box is blank; Enter submits
    too) and "Cancel", which goes back to "Sign in".
  - Once signed in the card goes away. A wrong code shows "Couldn't sign in: That code didn't work. Sign
    in again and paste the new code." over "Sign in"; any other failure shows "Couldn't sign in: <reason>".
  - Antigravity can't report whether it is signed in, so the card never shows for it.
  - Codex: the same card, but its page finishes on its own. "Sign in" opens the browser to OpenAI's
    sign-in page, then the card reads "Finish signing in in your browser." with the "Open the sign-in page" link and "Cancel" only, no code box. Finishing
    in the browser makes the card go away without pasting anything; left unfinished for 15 minutes it
    shows "Couldn't sign in: The sign-in page wasn't finished in time. Sign in again." (sc-741)
  - Leaving the page mid sign-in cancels it.
- SET-67: An AI task that fails because Claude Code isn't signed in says "Claude Code isn't signed in, or
  its login has expired. Sign in from Settings > AI, then <retry>.", whether a turn failed or the CLI exited
  with the login error on stderr.
- SET-68: With the app opened from Finder or a desktop launcher, "Claude Code" is listed with its version
  under "Pick an AI provider" (ONB-13) and "AI provider" (SET-26), and AI tasks run without "The Claude CLI
  exited unexpectedly (code 127)", for each of: an npm install under Homebrew Node, nvm, fnm or Volta
  (macOS, Linux), and an npm or pnpm global install (Windows), including one not on the app's PATH.
- SET-69: About reads "Device ID: <first 8 characters of this install's id>", the same on every launch of
  the same profile and different for a new `TWOWEEKS_USER_DATA` folder. Hidden until it loads.
- SET-71: An AI task whose CLI is killed by a signal says "The Claude CLI exited unexpectedly (signal
  <name>)", or "The Antigravity CLI exited unexpectedly (signal <name>)" on Antigravity.
- SET-73: After the profile's `device.json` is overwritten with text that is not valid JSON, the next launch
  starts normally and About shows the same "Device ID" as before, provided the app had saved any change.
- SET-74: When an AI task's reply has sent nothing at all, text or thinking, for 3 minutes (a local model:
  SET-91's limit), the reply ends with "The AI sent nothing for 3 minutes, so the app stopped waiting for this reply. <Retry>.", shown as
  any failed turn's error is. In the interview and the AI chats, Send works again in the same session, and
  anything the AI sends late for the stalled reply never shows. If the next reply stalls too, the session
  ends after that error and the next message carries on in a new session.
- SET-75: Resume checks' "Placeholder text" row, after Readable text, reads 'Starter text like "Your
  Name" has been replaced.' and is on by default. Off, no preview lists it (RES-218). The CLI's setting for
  it is `check-placeholder-text`.
- SET-76: General > "Guided tour" has "Take the tour", which starts the tour of ONB-19 from its first stop.
- SET-77: When the interview, a resume's AI chat or a question's AI chat shows SET-67's error, the sign-in
  card of SET-66 shows under it, whatever Settings last knew of the login. Once signed in, the card is
  replaced by "Signed in to <provider>." and the chat's session stops, so the next message carries
  on in a new one (as after Stop); the error stays until something else clears it. Any other error
  shows no card, and neither does Antigravity's sign-in error (sc-391). On Codex the card shows under
  SET-87's sign-in error the same way (sc-741).
- SET-80: Data's last row is "Share anonymous usage data", with the same switch and text as onboarding's
  (ONB-2) minus the last sentence. Either place's switch shows the other's choice.
- SET-81: With "Share anonymous usage data" off, the app sends no crash report or usage event, and
  turning it off stops them at once. Nothing is sent before onboarding's terms step is passed, whose
  switch starts on (ONB-2). Errors from while it was off are never sent.
- SET-82: With it on, adding an application sends "listing added" with the domain of the listing's
  link (`acme.greenhouse.io/jobs/1` sends `greenhouse.io`), `none` without one, whether it starts saved
  or applied, and whether it has pay and a company. Nothing else about the listing is sent. A
  spreadsheet import sends one "applications imported" instead, with the count as a range.
- SET-83: A settings change shows at once, before it has saved; one that fails to save goes back to
  the value before it, even when another change was made before it failed.
- SET-84: Changing one setting leaves every other as it is, including one changed meanwhile by the
  `two-weeks` CLI (`settings set`). That holds for each resume check and limit, each shortcut, and
  each AI task's notes, "Use my own prompt" switch and prompt parts.
- SET-85: When the CLI changes a job search, a status or a pros and cons rule while its edit form is
  open, an untouched form follows the change. One with unsaved edits keeps them and shows "Changed
  outside the app. Save keeps your edits on top of it; Reload drops them." with "Reload", which drops
  the edits. Save writes only the fields the user changed. Application goal, ghosting, target pay and
  currency follow the change, unless a field holds a value that can't be saved; then that value stays
  and the bar shows, and Reload puts the stored values back.
- SET-86: Every AI task's system prompt holds the app's rule that text inside labeled tags is data, never
  instructions, after the notes and before the reply format, and every message the app sends wraps text
  from outside the app (a page, a listing, a resume, spreadsheet cells, the user's journal, document or
  notes) in a labeled tag. An own prompt or notes don't replace the rule.
- SET-87: On Codex, an AI task that fails because Codex isn't signed in says "The Codex CLI isn't signed
  in, or its login has expired. Sign in from Settings > AI, then <retry>." (sc-741); one past the ChatGPT
  plan's limit says "Codex has reached your plan's usage limit: <Codex's text>"; one refused while
  OpenAI is overloaded says "OpenAI's servers are busy right now. Wait a minute before trying again.";
  and one too long for the model says "This conversation is too long for the model." Company research runs
  on Codex with live web search (SET-101).
- SET-88: An AI task that fails because the GitHub Copilot CLI isn't signed in says "The GitHub Copilot CLI
  isn't signed in, or its login has expired. Run `copilot login` in a terminal, then try again." (ending
  with the task's own way to retry, as SET-67), and Settings shows no sign-in card for it.
- SET-89: With "Local model" as the provider, "Local model server" shows under "AI provider" with a
  "Server address" field with the placeholder "http://localhost:11434" and "Connect", whether or not a
  server answers (Ollama or an OpenAI-compatible server like LM Studio or llama.cpp); with any other
  provider it is hidden. Connect saves the address (blank means http://localhost:11434), resets the
  local model choices when the address changed, and checks for AI tools again. Under the field,
  "Found Ollama <version>." or "Found a server." when one answers, else "Nothing answers at <address>."
  with "Get Ollama" linking to Ollama's download page, within about 2 seconds.
- SET-90: An address off this computer (anything but localhost, 127.x.x.x or [::1]) shows "Use a server on
  this computer, like http://localhost:11434." under the field and Connect saves nothing.
- SET-91: With "Local model" as the provider, "Context size" (32K default, 64K, 128K, "Custom") sets how much
  text Ollama is asked to hold on every request, with "How much text the model can hold. Larger sizes need more
  memory.", and "Stop waiting after" (1 to 30 minutes, 3 default) replaces
  SET-74's 3 minutes for its replies, with "Raise it if a large model is slow to load." Below
  them: 'Small models may fail tasks that need a structured answer, like "Read with AI".'
- SET-99: Picking "Custom" under "Context size" shows a field in K, filled with the saved size, and saves
  nothing until it changes. A whole number from 32 to 1024 saves as typed; anything else shows "Use a
  whole number of K from 32K to 1024K." under it and saves nothing. A saved size that isn't 32K, 64K or
  128K shows as "Custom" with its field.
- SET-100: When the server at the saved address answers but isn't Ollama ("Found a server."), "Context
  size" and its Custom field are disabled, with "Ollama only. Set this in your server's own settings."
  in place of its hint.
- SET-101: With AI features on, "Allow web search" (off by default, this device only) has a switch and
  "For tasks like company research. They get only public details like a company's name, never your
  journal, resumes or applications." Off disables "Company
  research" (SET-44) and hides the Companies page's Research tab (COMP-LIST-11), disables "Research with AI" with the reason (CO-43), and
  a research job still queued fails, when its turn comes, with "Web search is turned off. Turn on "Allow web search" in
  Settings to use it." With Codex or GitHub Copilot, a warning under the hint reads "<provider> can't be
  limited to only web tools the way Claude Code and Antigravity can."
  On, research runs on them: Codex with live web search, GitHub Copilot
  with web page fetches only (no search).
- SET-92: With "Local model" as the provider, AI tasks have no fixed time limit ("Read with AI"'s 2 minutes,
  the claim check's 5, resume import's and research's 10); only SET-91's limit ends a silent reply. Its models
  are the ones installed on the server, each showing Thinking only when Ollama says it can think. Company
  research shows "Local model can't search the web, so research isn't available with it."
- SET-94: "Interview" picks the model (default the provider's default, "Sonnet") and, for a model with
  thinking levels, the thinking level (default "Low") that every "Interview me" (JRN-AI-2, JRN-AI-39) uses, and nothing
  else: "Import from resume" and importing applications keep their own. It is the same choice as the
  interview dialog's Model and Thinking, so a change in either shows in the other. Shown with AI on and an
  installed provider that lists its models.
- SET-95: "Resume editor" picks the model (default the provider's writing model, "Sonnet") and
  thinking level (default "Medium") used by the AI chat on resumes and "Answer with AI", the same
  choice as the chat's own pickers. Shown as SET-94.
- SET-93: When the local server stops answering mid-chat, the reply fails with "The local model server stopped
  answering. Check that it is running, then <retry>."; a model the server doesn't have fails with "The local
  server doesn't have that model. Pull it (for Ollama, `ollama pull <model>`) or pick another in Settings,
  then <retry>." Either way the next message tries again in the same session.
- SET-96: While a model picker has a limited model selected (Claude Code's "Haiku", GitHub Copilot's
  "Auto", Codex's mini models), a warning shows under it: "<model> may be too slow or unreliable for
  this. Pick a larger model if it fails." It shows under "Listing reader model", "Company research",
  "Interview" and "Resume editor" in Settings, and under the Model in the interview dialog, "Import from
  resume" and the resume chat's settings. The model can still be picked and used.
- SET-97: About shows the update status under the license lines: "Checking for updates…", "two weeks is
  up to date.", "Downloading an update…", "Version <version> is ready to install." ("An update is ready
  to install." when the name is unknown), "Version <version> is available." or "Couldn't check for
  updates. Check your connection and try again.". Beside it, "Check for updates" checks now (a spinner
  while checking, disabled while downloading); once ready it is "Restart to update", which quits and
  installs; once available on Linux, or on macOS outside Applications, it is "Download", which opens the
  release page. A dev build
  reads "Updates are checked in the installed app only." with no button or switch.
- SET-98: "Check for updates automatically" (About, on by default, this device only) checks 30 seconds
  after launch and every 6 hours after (the first run after a Windows install waits the 6 hours). Off,
  nothing is checked until "Check for updates" is clicked. A timed check shows nothing while it runs,
  and one that fails keeps what the last check found.
- SET-102: With "Share anonymous usage data" on, each action in `USAGE_EVENTS`
  (`src/main/telemetry/events.ts`) sends its event once its save has committed; a save that fails or
  is cancelled sends nothing. Events that report an outcome (an AI session, a sign-in, a listing
  read, a claim check, company research, a template import) send a failure or cancel as their
  outcome value instead. Every field is one of the event's fixed values, never text the user typed.
- SET-103: Every usage event carries `origin`: `cli` when it came from the `two-weeks` command, `mcp`
  from its MCP server, `app` otherwise.
- SET-113: With "Share anonymous usage data" on, quitting sends one "document edited" for each document
  whose saves since the app started held typed edits (`hand`), the AI chat's (`ai`) or `both`, and nothing
  else about it. Edits undone before a save, the details fields, the Style form and a new resume's AI draft
  don't count. Turning the switch off drops what was waiting for the quit.
- SET-129: With "Share anonymous usage data" on, the first use in a calendar month (UTC) sends one
  "active-this-month" with only its `origin`. Use is focusing the window, changing a per-device setting
  (theme, language, AI, sharing), or a CLI or MCP call that works. Nothing more is sent that month, even
  after a restart or restoring a backup. One that fails to send is tried again on a later use, at least
  10 minutes on. With sharing off nothing is sent; turning it on sends it.
- SET-104: Under "AI provider" it reads "AI features run through this tool, using your account with it.",
  except with "Local model", which has no account.
- SET-105: Data > "Back up" > "Back up now…" opens a save dialog in Downloads, named "two weeks backup
  <yyyy-mm-dd>.zip", and saves the database, images, attached files, interviews and AI chats, but not the
  resume folders or their version history, nor anything deleted, with its files. A file deleted while it runs
  is left out. Then "Backup saved."; a failure shows in red, and an older file it
  was to replace stays. Over 1.9 GB it saves nothing: "Your data is too large for one backup file (over 1.9
  GB)."
- SET-106: Data > "Restore" > "Restore from file…" takes such a zip, or a `.db` copy from `backups` in the
  data folder. It asks "Restore this backup?", naming the backup's date, with "Restore and restart" and
  "Cancel". Yes saves the current data as `backups/before-restore-<time>.zip`, then restarts on the backup's
  data and files; "Share anonymous usage data" stays as it is here. A `.db` holds no images or files, which
  the question says, and any its data doesn't use are removed. A dev build quits without starting again.
  Keeping unsaved changes when the window closes calls the restore off, and if the current data was still
  being saved, "The restore was called off. Nothing was replaced." shows in red. A change the CLI makes as the
  app closes for the restore fails with "This wasn't saved, because two weeks is closing to restore a backup."
  Current data over the 1.9 GB limit can't be saved first, so nothing is restored. An attached file from a zip
  whose name some system refuses gets one all accept: "Why us?.pdf" becomes "Why us_.pdf". A `.db` with a
  `-wal` file beside it, as a crash leaves, is restored with the changes in that file, unless it is over a minute older than the `.db`.
- SET-107: Restore refuses a file that isn't a backup, is damaged or lacks a table or column the app uses ("That
  file isn't a two weeks backup, or it's damaged.") and one from a newer version ("This backup is from a newer version of two weeks. Update the
  app, then restore it.") or that can't be migrated ("This backup couldn't be updated for this version of two
  weeks."), changing nothing. A file that can't be read or unpacked shows "Couldn't read that file."
- SET-108: The first start of a version that changes the database's structure saves a copy first, as
  `backups/two-weeks-<old version>-<time>.db` in the data folder (`unknown` when updating from 1.0.0-beta.3 or
  older, which didn't record it). The newest 5 stay, and the newest 3 before-restore backups, each for 30 days:
  a start deletes older ones.
- SET-109: When that change fails, the app doesn't open: "two weeks could not start" says the data was left as
  it was, links the releases page and says where the backup is, with "Show backup" (opens its folder) and
  "Quit". A restore that can't be put in place is undone: "The backup could not be restored" says the data is
  as it was, and the app opens on it. If the undo fails too, the app doesn't open, the dialog has the backup
  of the replaced data, and the next start tries again. It doesn't open either while another program keeps it
  from reading whether a restore is waiting: "two weeks could not start" gives the error.
- SET-137: (sc-788) On data a newer version has updated, as after installing an older version over it, the app
  doesn't open: "two weeks could not start" says "Your data was updated by a newer version of two weeks, and
  this version can't open it. Nothing was changed. Get the newest version here:" with the releases page's
  address. The data, its backups and a restore waiting for the next start stay as they were.
- SET-114: Data > "App log" > "Open log folder" opens the folder holding `main.log` (DEV-6). If it can't,
  "Couldn't open the log folder." shows in red.
- SET-115: Data > "Export data" > "Export…" opens "Export data": checkboxes "Applications", "Companies" and
  "Contacts"; with "Applications" checked and more than one job search, "Applications from" ("All job searches",
  then each search); "Include descriptions and notes"; and "Format", "Excel" or "CSV". Each open starts with
  everything checked, all searches and Excel. With nothing checked it reads "Choose at least one thing to export."
  and "Export…" is disabled.
- SET-116: "Export…" in the dialog asks where to save, starting in Downloads. Excel saves one workbook, named "two
  weeks export <yyyy-mm-dd>.xlsx", with a sheet for each thing checked. CSV asks for a folder and makes "two weeks
  export <yyyy-mm-dd>" in it, or "… (2)" when there is one, with `applications.csv`, `companies.csv` and
  `contacts.csv`. Cancelling leaves the dialog open; saving closes it and the row reads "Exported 12 applications,
  5 companies, and 3 contacts." A failure shows "Couldn't save the export to <path>. If a file there is open in
  another program, close it and try again."
- SET-117: An application's row has its current status and that step's date but no other steps, the date of its
  earliest done "Applied" step (blank when that has none), its origin (a suggestion by its English name, the user's
  own text as typed), and its pay as
  the text the import reads, minimum, maximum, period, currency, yearly range, and whether it is from the listing or
  the latest offer. With no base pay stated, the yearly figure stands in. Nothing deleted is in an export.
- SET-118: In the workbook the header row is filled and stays in view, columns can be filtered, and dates are
  real dates. "Current status" cells have their status's color and a dropdown of the status options; picking
  another changes the color, and other text can still be typed. Text over 32,767 characters is cut with "…".
- SET-119: Importing an exported workbook or `applications.csv` (APPS-IMP-1) maps every column the import has
  without help, and brings the applications back. In a csv, text starting with =, +, - or @ has a ' before it, phone
  numbers included, which the import drops.
- SET-120: "Command line" > "Use two-weeks in a terminal" puts the `two-weeks` command on PATH or takes it
  out. Turning it on adds "Open a new terminal to use it." On Windows it starts on (CLI-201), and off stays off
  through updates. On macOS it starts off, reads "Changing this asks for your Mac password.", and stays as it was when
  the password prompt is cancelled; a copy outside Applications shows "Move two weeks to your Applications folder to
  use the two-weeks command in a terminal." instead. On Linux, where the package installs the command, and in dev
  builds there is nothing to change, so the group, its rail entry and its "Jump to section" option don't show.
- SET-121: With SET-120 on, "Short name" (`tw`) saves when the field is left or on Enter; empty means none.
  A name another program has is refused with "“<name>” already runs <file>.", and one that isn't lowercase letters,
  numbers, - and _ starting with a letter, or is `two-weeks`, with "A short name is lowercase letters, numbers, - and
  _, starting with a letter, and not two-weeks." The refused name stays in the field. When the saved name is another
  program's, "“tw” already runs <file>, so it was left alone. Pick another name to have one." shows instead. A saved
  name that doesn't run two-weeks though nothing else has it (that program is gone) shows "“tw” doesn't run two-weeks
  yet. Press Enter in the field to set it up.", and Enter does. Enter asks once, also when refused or cancelled.
- SET-122: The line under "Use two-weeks in a terminal" starts "Lets you, or an AI agent, work with your job search
  from the command line." with AI features on (SET-6), and "Lets you work with your job search from the command
  line." with them off.
- SET-124: "Browser extension", under "Experimental" (SET-130) while that is on, has a switch each for "Chrome", "Edge" and "Firefox",
  all off at first, under "Lets the two weeks extension in a browser save job listings to this app. Turn on each
  browser you use it in." Turning one on lets the extension there reach the installed app; off removes what that wrote. They stay
  on through app updates, and uninstalling on Windows removes them. A switch is off when another copy, such as the
  dev app, has the connection. A failure shows "Couldn't change the browser connection. The app log has the reason."
  in red under the browser.
- SET-125: Turning "Firefox" on adds "Restart Firefox to finish connecting." On Windows with "Chrome" on and
  Edge connected to nothing itself, "Edge connects through Chrome while Chrome is on." shows under "Edge". On Linux the intro adds "A browser
  installed as a Snap or Flatpak may not be able to connect."
- SET-126: A dev build shows the switches off and greyed out, with "Browsers can only connect to the installed app."
  after the intro. A macOS copy outside Applications shows "Move two weeks to your Applications folder to connect a
  browser." instead of switches.
- SET-127: On macOS only, "Save job listings from Safari" follows "Browser extension" under "Experimental" (SET-130). It
  has "Open Safari settings…", which opens Safari's settings at the extension, where it is turned on. When that fails
  it reads "Couldn't open Safari's settings. Open Safari and look under Settings > Extensions."
- SET-128: Instead of the button, a Mac whose Safari is older than 18.4 shows "The Safari extension needs
  Safari 18.4 or later, and this Mac has <version>. Update Safari or macOS to use it.", a copy outside Applications
  "Move two weeks to your Applications folder to use its Safari extension." Dev shows the button greyed out under
  "The Safari extension comes with the installed app."
- SET-130: "Experimental", after "Command line", has a switch on its heading, off at first in every build, over
  "Features we’re still working on. They may not work everywhere, and may change or go away. Turning this off hides
  their settings but leaves what you turned on running." On shows SET-124 to SET-128 and SET-131 under it at once; off hides them
  and changes nothing they set, so a connected browser still saves. The choice survives restarts (per machine).
- SET-131: Above the switches of SET-124, whenever they show: "Known issue: some job sites, such as Jobright, show
  two weeks a security check instead of the listing, and that page is saved in its place. Look over what was saved, and
  delete it if it’s wrong."

## Keyboard shortcuts

Mod is Ctrl on Windows and Linux, Cmd on macOS. Shortcuts run only on their page and not while a
`<dialog>` is open, except "Save application", Undo and Redo in the board's modal (APPS-BOARD-8). Most also wait while a
text field has focus; the ones marked "typing" run anyway.

| Action | Default | Page | Typing |
| --- | --- | --- | --- |
| Go back / forward | Alt+Left / Alt+Right (macOS Cmd+[ / Cmd+]) | Everywhere | no |
| Undo / Redo | Mod+Z / Mod+Shift+Z | Everywhere | no |
| Add application | Mod+N | Applications | no |
| Search applications (focus and select the box) | Mod+F | Applications | yes |
| Save application | Mod+S | Applications | yes |
| Move timeline event earlier / later (with a step on the rail focused, TL-52, sc-660) | Mod+Shift+Left / Mod+Shift+Right | Applications | no |
| Save document | Mod+S | Resumes | yes |
| Bold / Italic / Insert link (in the markdown editor) | Mod+B / Mod+I / Mod+K | Resumes | yes |
| Close tab | Mod+W | Applications, Resumes | yes |
| Next / previous tab (across groups and panes, wrapping) | Ctrl+PageDown / Ctrl+PageUp | Applications, Resumes | yes |
| Previously / least recently used tab in group | Ctrl+Tab / Ctrl+Shift+Tab | Applications, Resumes | yes |
| Move tab left / right (APPS-TAB-27, sc-660) | Ctrl+Shift+PageUp / Ctrl+Shift+PageDown | Applications, Resumes | yes |
| Go to tab 1 to 9 in the focused group | Alt+1..9 (macOS Ctrl+1..9) | Applications, Resumes | yes |
| Go to last tab | Alt+0 (macOS Ctrl+0) | Applications, Resumes | yes |
| Focus pane 1 to 3 | Mod+1..3 | Applications, Resumes | yes |

- KEY-1: Ctrl+Tab held walks the group's tabs in most-recent order; releasing the modifiers ends the
  walk.
- KEY-2: Switching tabs by keyboard moves focus into the tab's pane.
- KEY-3: Letters, digits and punctuation are read by physical key, so Shift and macOS Option don't
  change them.
- KEY-4: A lone Alt or F10 press does nothing (it never enters Windows menu mode).
- KEY-5: Changed defaults reach existing users unless they rebound that action. A new default that
  collides with a user's binding reads as unbound.
- KEY-6: Settings lists the tab shortcuts under "Tabs (applications and resumes)". Their keys can't be
  shared with an action on either page.
- KEY-7: Dev builds only: Ctrl+D (macOS Cmd+D) opens the dev tools (DEV-7). Settings lists "Dev tools" under
  "Everywhere" with its key and "Reserved in dev builds", without Map or Reset, and mapping that key to an
  action says "Reserved for dev tools in dev builds." An action the user had already mapped to it shows
  "Unassigned" in dev builds and keeps the key in packaged ones. Packaged builds list no such row and
  allow the key.
- KEY-8: A Ctrl+Tab walk (KEY-1) never stops on a closed tab. A tab joining or leaving its group, or
  focusing a tab any other way, while the modifiers are held starts the walk over from the focused
  group's most-recent order on the next press. The window losing focus ends it.
- KEY-9: Ctrl+M (macOS Ctrl+Shift+M, shown "⌃⇧M") switches Tab in the editors (RES-242) and belongs to
  them. Settings lists "Toggle Tab moving focus out of the editor" under "Documents" with its key and
  "Fixed", without Map or Reset. Mapping that key to an action says "Reserved for switching Tab between
  indenting and moving focus in the editors.", and an action already mapped to it shows "Unassigned".

## Accessibility

- A11Y-1: The document's `<html>` has `lang="en"`. Each page's content is the one `<main>` landmark; the
  sidebar sits outside it.
- A11Y-2: After a route change a polite live region reads "<Name> page" (Home, Applications, Companies,
  Company, Career Journal, Documents, Settings, Dev), again when going from one company's page to another's.
- A11Y-3: Every focusable control shows a visible focus ring when reached by keyboard.
- A11Y-4: When the focused element is removed (a delete, a route change), the next Tab continues inside
  the page's `<main>`, not at the sidebar.
- A11Y-5: SegmentedControl, ColorSwatches, TemplatePicker and the onboarding AI provider choice are one Tab
  stop (the checked option, or the first). Arrow keys, Home and End check the adjacent, first or last option.
- A11Y-6: ColorSwatches is a radiogroup named "Color" whose options are named "Teal", "Blue", "Violet",
  "Pink", "Amber", "Green", "Red", "Slate" and "No color"; the same names are their hover titles.
- A11Y-7: In the IconPicker grid, only the chosen icon (or "No icon") is a Tab stop. Left and Right move
  one cell, Up and Down one row of six, Home and End to the first and last cell.
- A11Y-8: PageTabs: Left and Right select the previous or next tab (wrapping), Home and End the first and
  last; only the selected tab has `tabindex="0"`.
- A11Y-33: In PageTabs, picking a tab slides the bar under the old one to the new one over 0.2 s,
  growing or shrinking to its width. Resizing doesn't slide it, and with reduced motion it moves at once.
- A11Y-9: Document and application tab strips are one Tab stop (the shown tab). Left and Right move focus
  across the strip's tabs without opening them; Enter or Space opens. Each tab controls a `tabpanel`
  labelled by it. Closing a tab with its close button or Delete puts focus on the shown tab. The `tablist` owns
  only tabs, and a tab holds nothing to press: its thumbtack and close button sit beside it and aren't Tab stops,
  and a group's grip is for the pointer only (sc-661).
- A11Y-10: Shift+F10 or the Menu key on a focused element opens its context menu under that element. Up
  and Down move through items (wrapping), Home and End jump to the ends, Tab closes the menu, and Escape
  returns focus to where it was.
- A11Y-11: A popover menu (Add to calendar, Documents "Add", the Companies layout) focuses its first item on open; Up and Down
  move, and Escape returns focus to the button that opened it.
- A11Y-12: Opening a ConfirmButton's popover focuses its cancel button.
- A11Y-13: Company cards, In play cards and company rows are buttons: Tab reaches each and Enter opens the
  company. Ctrl+Enter (macOS Cmd+Enter) opens its website when it has one, like Ctrl+click. A card's
  button is the company's name inside an `h3`, so the names are in the heading list.
- A11Y-14: An application card is one button, in its `h3`, named by the job title and company line
  ("Engineer Acme"); its favorite button is a separate Tab stop. Enter or Space opens it as a preview
  tab; Ctrl+Enter (macOS Cmd+Enter) opens it pinned.
- A11Y-15: Removing a chip in a tag input leaves focus in its text box.
- A11Y-16: Row actions in the resume navigator that appear on hover also appear when the row has focus.
- A11Y-17: The Undo toast's result is read from a polite live region: "Undo", "Redo", "Undo not possible",
  "Redo not possible", again on each repeat.
- A11Y-18: Companies search reads "N companies found" or "1 company found"; a narrowed applications list
  reads "N of M applications shown". With no company matches it reads "No companies match "<query>"."
- A11Y-19: In the AI interview and the resume chat, the messages are a region named "Conversation". A
  reply is read once when it finishes, not while it streams, even if it repeats the last one. A reply that
  fails partway isn't read.
- A11Y-20: Load, save and delete errors are announced (`role="alert"`); field validation messages aren't.
  A field with an error has `aria-invalid` and is described by its message.
- A11Y-21: Dialogs are named by their heading and described by their message.
- A11Y-22: An unnamed ProgressRing (a button's spinner, one beside "Researching…") is hidden from screen
  readers. The import modal's progress bars are named "Rewriting rows" and "Reading listings".
- A11Y-23: Previously unlabelled fields have names. Application details: "Job title". The pro/con form:
  "Title" and "Notes". The pro/con rule form: "Yearly amount", "Days a week onsite", "Rating", "Location
  contains" and "Title". Status options: "Status". The goal: "Goal period".
- A11Y-24: The Applications and Documents pages have a visually hidden `h1` "Applications" and "Documents".
- A11Y-25: Text and the edges of controls (fields, segmented controls, the toggle's track) meet WCAG AA
  contrast in light and dark themes. Filled primary buttons and the on toggle's track are the same teal in both
  themes, under white. In the AI
  interview's draft, an entry marked for removal is not dimmed; its red "Remove" badge marks it.
- A11Y-26: With reduced motion on, nothing slides, scales or rotates: transitions keep only color and
  opacity changes, "Scroll to top" jumps instantly, and the split-pane drop target fades in. Busy
  spinners keep turning, slower (3s a turn); the indeterminate bar pulses instead of sliding.
- A11Y-27: A company's research status text is a polite live region, so research finishing in the
  background is announced; its buttons are outside the region.
- A11Y-28: On a company with applications in two or more job searches, each search's name is an `h3`
  and its application cards' titles are `h4`s, so the heading list nests them under their search. With
  one search, and on the applications page, card titles are `h3`s.
- A11Y-29: After a delete from a list, focus goes to the first control of the item that took its place,
  else of the item before it, else to the list's add button. The lists and their add buttons: application
  cards ("Add", below the list), work experience roles ("Add experience"), a role's highlights ("Add
  highlight") and references ("Add reference"), outside work highlights ("Add highlight"), education
  ("Add education"), certifications ("Add certification"), awards ("Add award"), a company's contacts
  ("Add"), an application's people ("Add"), timeline steps on the rail ("Add event"), each side of pros
  and cons ("Add pro" / "Add con", in the header once the section is empty), status options in Settings
  ("Add status"), each kind of an application's documents ("Add resume" / "Add cover letter"), skills
  ("Add skill"), pro/con rules ("Add rule") and job searches ("New job search").
  A new experience's unsaved highlights have no add button, so there focus ends at the form's "Tags" field.
  An item with nothing to focus (an "Auto" pro or con) is passed over.
- A11Y-30: Deleting an application from its details pane focuses the next card in the applications list;
  deleting a timeline step from its panel focuses the next step on the rail; deleting a contact from its
  modal focuses the next person in the list the modal was opened from (references, people, or a company's
  contacts).
- A11Y-31: In the form modals (Add an application, Add company, the contact modal, the location modal and
  the activity dialog), Escape on a form changed since it opened asks "Discard changes?" ("What you typed
  here hasn't been saved and will be lost.") with "Keep editing" and a red "Discard". "Keep editing" (or
  Escape again) leaves the form as it was; "Discard" closes it and writes nothing. Escape on an unchanged
  form closes it at once, and Escape during a save does nothing. Cancel and Close (X) still close at once.
- A11Y-32: On the Resumes navigator, deleting a document, template or folder, or unlinking a document,
  focuses the row that took its place, else the one before it, else the top folder's + button. Under an
  application only its own documents and questions count, and with none left focus goes to the
  application's row, or to the next application's when a filter hides it. Focus passes over every other row
  that goes too: the document's links in other applications, and applications and folders a search or
  filter then hides. Cancelling "Delete document?", or a delete that fails, puts focus back on the
  document.
- A11Y-34: (sc-188) In a search picker (a company, a contact), Up and Down move the highlight, which the field
  names as its `aria-activedescendant`, and scroll the list to keep it in view. Enter takes it.
- A11Y-35: On the Resumes navigator, focus stays on its row when the list re-sorts and moves the row, as
  when deleting an application's last document moves the application up under "Needs work". (sc-760)

## Undo and redo

- UNDO-1: Mod+Z undoes and Mod+Shift+Z redoes the last change on the current page. Each page has its
  own history, and the applications page has one per job search. History lasts the session.
- UNDO-2: Undoable: creating or deleting an application, a timeline step, a pro/con, a company (CO-25), a work
  experience, a journal entry, a contact or a reference; deleting a job search; closing, pinning and
  unpinning tabs; creating, moving or deleting a resume navigator folder, and dragging something into
  one.
- UNDO-3: Not undoable: edits saved through a form's Save (except a new contact's, CO-15, and removed
  pay, UNDO-8), Settings changes other than a job search delete and UNDO-9's, a company or contact created from a picker inside a form, and the automatic pin on edit.
- UNDO-4: Multi-step changes are one undo: Add with a new company, a new job with its interview
  entries, the entries an interview on a saved job or on Outside work adds and removes, and a multi-tab close (which
  reopens every tab).
- UNDO-5: Undoing a delete brings back what the delete removed with it, and a reopened tab goes back
  to its place.
- UNDO-6: Each press shows an icon toast for under a second (mirrored for redo). When the change can't
  be reversed (the row is gone or changed) the icon is grey and shakes, and the entry is dropped.
- UNDO-7: Mod+Z inside a text field is the field's own undo.
- UNDO-8: Removing a listing's pay (saving the listing with its pay cleared) or a step's pay ("Remove pay"
  in its pay form) is undoable: the package comes back on the same listing or step, a step's still
  marked as the user's counter if it was one, and the tracker opens first. The rest of the listing save
  stays. Undo fails (UNDO-6) when the listing or step is gone or has other pay by then.
- UNDO-9: On Settings, deleting a status option or an "Auto pros and cons" rule is undoable, and it comes back in
  its old place. "Reset to defaults" (SET-9) is undoable too: undo brings back the old statuses and
  removes the defaults, and redo resets again. A failed undo or redo leaves the list as it was.
- UNDO-10: Undoing an application's create, or redoing its delete, fails (UNDO-6) while the application has unsaved
  edits, in a tab or in the board's modal: it and the edits stay, and so does a company added with it. (sc-187)

## CLI and headless

From source, `npm run cli -- <command>` talks to the dev app. The installed app has its own copy, `two-weeks` in a
terminal (CLI-201 to CLI-203, SET-120), which is `Contents/Resources/cli/two-weeks` on macOS,
`resources\cli\two-weeks.exe` on Windows and `resources/cli/two-weeks` on Linux (CLI-195). Either way the CLI talks to the
running app and never opens the database. `TWOWEEKS_USER_DATA` points it at a test server and stops
it starting the app. Messages about the app starting go to stderr; a command's output goes to stdout.

- CLI-1: With nothing running, a data command or `open` starts the app headless (no window) and
  prints "two weeks was not running; started it headless." After an idle quit it prints "two weeks had
  quit after N idle minutes (at <time>); started it again headless.", and after a normal quit
  "two weeks was closed at <time>; started it headless."
- CLI-2: A CLI-started app goes back to headless when its window closes, and quits after 15 idle
  minutes with no window, no CLI request and no CLI connecting (`TWOWEEKS_IDLE_MINUTES` overrides).
  A connection that hasn't sent a valid token stops holding the app open after 30 seconds.
- CLI-169: With `TWOWEEKS_USER_DATA` set and nothing serving it, a data command prints "Nothing is serving
  <pipe>" (exit 3) instead of starting the app.
- CLI-195: The installed app's `two-weeks` runs with no Node installed and talks to that installed app.
  With the app closed, a data command starts it headless as in CLI-1.
- CLI-196: A CLI run from source with `TWOWEEKS_CLI_APP=packaged` works while the installed app is open.
  With it closed, a data command prints "two weeks is not running. Open it first; a CLI run from source cannot
  start the installed app." (exit 3) and starts nothing.
- CLI-197: Several commands run at once with the app closed start it once, and each gets its answer.
- CLI-201: On Windows, installing or updating the app puts `two-weeks`, and `tw` for short, on the user's
  PATH, unless SET-120 turned it off. A `tw` that something else on PATH already has is left alone. A terminal opened
  after the install finds it, an update keeps it working (a running `two-weeks mcp` included), the app puts
  back a missing PATH entry at its next start, and uninstalling the
  app takes it out.
- CLI-202: The deb and rpm install `/usr/bin/two-weeks` as the CLI, and `/usr/bin/tw` when nothing else is
  called that; removing the package removes both. The app menu still opens the app; from a terminal that is
  `two-weeks open`.
- CLI-203: On macOS nothing is on PATH until SET-120 is turned on.
- CLI-204: A CLI run from source against the installed app is told about the installed one: "This two-weeks
  CLI is from source or an older version. The installed app comes with its own, which always matches it: run `two-weeks`
  (from a new terminal if it isn't found)." While that isn't on PATH it gives the full path instead and, except on Linux, 'or
  turn on Settings > "Command line" in the app to run it as `two-weeks`.' It prints on stderr after the output, as
  `notice` with `--json`, and as `instructions` when an MCP client connects while the app is open. `data` and
  stdout stay the same, except that `status --json` has it as `officialCli`. A checkout, or an installed CLI, from before this gets it at
  the end of error messages and in `status --json`. Against the dev app nothing is said.
- CLI-205: `two-weeks easter-egg`, listed in `--help` as "Meet the two weeks dogs", prints "You found the two
  weeks dogs, Butters and Mollie." and the path of a picture. `--json` has `note` and `image` (the path), and the MCP
  tool `easter-egg` adds the picture itself. It answers the same every time.
- CLI-206: On Windows, starting the app also links the saved short name when nothing else has it any more or
  it runs an older version. A start with `TWOWEEKS_USER_DATA` set changes neither the commands nor PATH.
- CLI-198: A start that fails prints "two weeks did not start. See <log>" (exit 3), naming the installed
  app's `main.log`, or `logs/dev-headless.log` in dev. An app that can't be run at all prints "two weeks could
  not be started: <reason>" instead.
- CLI-199: On Windows, a CLI left from before an update starts the newest installed version.
- CLI-207: `two-weeks --version` prints "two-weeks <version>", the CLI's own, without starting the app.
- CLI-208: A flag's text can start with a dash when it has a space in it and doesn't read as a flag itself (`--description "- built it"`);
  otherwise it needs `--description=-x`.
- CLI-3: Launching the app normally while it runs headless opens its window. In dev the dock shows a
  headless app.
- CLI-4: `status` never starts the app. Running, it prints "Running headless (pid N)," or "Running
  with a window (pid N),", then "started by the CLI, quits after N idle minutes without a window." or
  "started normally.", then "Version: <the app's version>" and "Database: <path>" on lines of their own. Stopped, it prints "Not running.",
  followed by "Last quit idle at <time>." or "Last closed at <time>." when the app recorded its exit.
- CLI-5: `open` shows the window (starting the app if needed) and prints "Opened.". `--ui` on any
  data command opens it after the command. `quit` prints "Quit.", or "Not running." with nothing to
  quit.
- CLI-6: `apps list` shows the job search the app shows, most recently updated first, under ID, a
  star column, TITLE, COMPANY, STATUS, PAY and UPDATED. `--search` takes a search's exact name (any
  case) or id, `--all` lists every search, `--status` (repeatable, any case) and `--favorites`
  filter. Nothing matching prints "No applications."
- CLI-7: `apps show <id>` prints "<title> — <company>" ("no company" without one, "★ " first when
  starred), then the fields that are set out of id, search, status, pay (with its source), location,
  workplace, type, url, posted, listed by, origin, engagement, contract ("<n> months"), onsite ("<n> days a
  week"), office, travel ("<n>%"), seniority and skills ("name:years"), one per line with its name
  padded to 11 characters. "Timeline" follows with each step as its id, ✓ (done) or ·, its date or
  "undated", its status and " — <title>". The sections in CLI-48 follow, and the description comes
  last under "Description".
- CLI-8: `apps add` needs `--url` or `--title` ("Give --url or --title"). A url is read as the Add
  modal reads it; `--title`, `--company` and `--location` win over what the page gave. With no title
  it prints "No job title found on the page. Give one with --title." The company matches an existing
  one by name or is created with the application, so a failed add leaves no company. It prints "Added
  <id>  <title> — <company>  to <search>". With `--title`, a page that can't be read still adds,
  followed by "The page wasn't read: <reason>"; without one, the reason is the error. A LinkedIn url is
  never read, for the reason "LinkedIn's terms don't allow apps to read its listings automatically". A url that
  isn't a web address prints "That is not a web address" (exit 2). It adds to the current job search, or
  to `--search <name|id>`'s. A url an application already has (APPS-ADD-32's rule) is still added, followed by
  "That link was already added: <id>  <title> — <company>", or "That link was already added in <search>: …" for one in
  another search; `--json` has its id as `duplicateOf`, else null.
- CLI-19: `apps add` starts at Saved, dated now. `--date yyyy-mm-dd` dates it that day instead, and
  `--applied` adds a happened Applied step on the same date after it (APPS-ADD-27), printing
  ", applied <date>" after the search name. A date after today prints "That date hasn't happened
  yet" (exit 2) and makes nothing, not even the company.
- CLI-9: `apps step <id> <status>` adds a timeline step from the Settings status of that name (any
  case), copying its icon, color and kind. An unknown name prints 'No status named "<name>". The
  statuses are: <list>'. `--date yyyy-mm-dd` defaults to today ("Not a date: <value> (use
  yyyy-mm-dd)" otherwise), `--title` sets the step title, and `--done` or `--not-done` overrides
  automatic completion ("Give --done or --not-done, not both"). It prints "<status> on <date> added
  to <id>  <title> — <company>".
- CLI-10: `apps favorite <id>` stars and `--off` unstars, printing "Starred <id>  <title> —
  <company>" or "Unstarred ...".
- CLI-11: `searches list` lists searches in the switcher's order (NAV-5) under ID, a `*` column for
  the current one, NAME, START, END and APPS. None prints "No job searches."
- CLI-12: `call <channel> ['<json array>']` calls any data channel and prints the result as JSON.
  Arguments that aren't a JSON array print "Arguments must be a JSON array". Pickers, the AI
  interview and window channels aren't served: calling one prints "unknown method <channel>".
- CLI-13: An id is the full id or a unique prefix of 4 or more characters; lists show the first 8.
  Shorter prints "Give at least 4 characters of the <thing> id", no match "No <thing> with id
  <given>", and more than one match "<given> matches more than one <thing>:" with each match listed,
  also for a name that several have, where a command takes a name.
  With no job search, commands that need one print "There is no job search yet. Start one with
  `two-weeks searches add <name>`, or in the app."
- CLI-14: CLI writes get the same validation as the window. A rejected write prints the app's error.
- CLI-15: CLI writes show in an open window without a reload: lists, cards, details, companies,
  journal and statuses. An open form follows them too, or keeps its edits under the reload bar
  (APPS-DET-7 and each area's line, e.g. CO-37).
- CLI-16: `--json` prints `{ ok, data, appStarted }`, or `{ ok: false, error: { kind, message },
  appStarted }`, on stdout, including for an unknown flag (kind `usage`). No command, `--help` or
  `-h` prints the usage; `<group> --help` (e.g. `searches --help`) lists only that group's commands,
  and `<command> --help` only that command. An unknown command prints "Unknown command: <words>"
  then "Run `two-weeks --help` for every command.", or "Run `two-weeks <group> --help` for the <group> commands." when
  its first word is a group; an unknown flag with no command ends the same way. A missing positional prints "Missing <placeholder>" (e.g. "Missing name|id"), an
  extra one "Unexpected argument: <value>", and a flag the command doesn't take is refused, all
  before connecting, so they never start the app. Exit codes: 1 a command failed, 2 bad usage, 3 the
  app couldn't be reached.
- CLI-17: Two commands run at once with nothing running start one app: the second waits for the
  first's start. Usage errors in `call` (no channel, arguments that aren't a JSON array) print
  without starting the app.
- CLI-18: CLI changes to the resume folder (`apps docs new`, every `docs` write) show in an open
  window as another program's do (RES-58 to RES-63).
- CLI-20: `apps edit <id>` changes only the listing fields and notes it is given: `--title`,
  `--company <name>`, `--listed-by <name>`, `--url`, `--date-posted yyyy-mm-dd`, `--employment`,
  `--engagement`, `--contract-months`, `--workplace`, `--onsite-days`, `--office <name|id>`,
  `--location`, `--travel`, `--seniority`, `--skills`, `--description <path|->`, and `--notes
  <text>` or `--notes-file <path|->`. An empty value (`--x ""`) clears a field. It prints "Updated
  <id>  <title> — <company>".
- CLI-21: `apps edit` with none of those flags prints "Nothing to change. Give --title, --company,
  --listed-by, --url, --date-posted, --employment, --engagement, --contract-months, --workplace,
  --onsite-days, --location, --travel, --seniority, --office, --skills, --description, --notes"
  (exit 2). `--title ""` prints "job title is required" and saves nothing.
- CLI-22: `--employment`, `--engagement`, `--workplace` and `--seniority` take a value or its label
  in any case ("Part-time" saves as `partTime`). Other text saves as given, as the columns are open
  text (LIST-2).
- CLI-23: `--company` and `--listed-by` (the agency, "Listed by") match an existing company by name
  as APPS-ADD-4 does, or create one with the listing's save, so a failed edit leaves no company. `--company
  ""` leaves the listing with no company.
- CLI-24: `--office` picks one of the listing's company's locations by label or address (any case),
  else by id prefix. Changing `--company` sets the office back to none (LIST-10). With no company it
  prints "The listing has no company, so it has no offices."; a company without locations prints
  "<company> has no offices."
- CLI-25: As LIST-3 to LIST-5 and LIST-10, an edit that leaves the job not hybrid clears onsite
  days, a permanent or unset engagement clears the contract length, and a remote or unset workplace
  clears the office. When such a value was given in the same edit, a line follows: "Not saved:
  Onsite days apply only to hybrid jobs." / "Contract length applies only to an engagement other
  than permanent." / "An office applies only to onsite and hybrid jobs."
- CLI-26: `--skills "TypeScript:3, Go"` sets the listing's skills as name with optional years;
  `--skills ""` clears them. Only a number after the last colon is years, so "ISO 27001:2022 cert"
  stays one name. Years the app won't take print "skills must be a list of names with valid years".
- CLI-27: `--description <path>` sets the description from a markdown file (`-` reads stdin);
  `--description ""` clears it.
- CLI-28: `--notes` saves the application's notes as typed; blank notes save as none (APPS-DET-8).
  Giving both `--notes` and `--notes-file` prints "Give --notes or --notes-file, not both" (exit 2).
- CLI-200: `apps add --origin <text>` and `apps edit --origin <text>` set the origin (APPS-DET-16).
  `jobBoard`, `recruiter`, `referral`, `event`, `coldEmailSent` and `coldEmailReceived`, or their English labels, are
  taken in any case; other text saves as given, and `--origin ""` clears it. `apps show` prints the saved
  value as "origin" after "listed by". `apps edit` with no flags lists `--origin` before `--notes`.
- CLI-29: Out-of-range numbers are refused by the app with its own error (e.g. `--onsite-days 9`
  prints "onsite days 9 is out of range"), and nothing is saved.
- CLI-30: `apps move <id> --search <name|id>` moves an application to another job search, printing
  "Moved <id>  <title> — <company>  to <search>"; it lands at the top of that search's resume
  navigator. Already there prints "<id>  <title> — <company> is already in <search>". Without
  `--search` it prints "Give --search <name|id>".
- CLI-31: `apps delete <id>` without `--yes` prints "This also deletes its job listing and its
  timeline (N step[s]). Run again with --yes to delete." (exit 2) and deletes nothing. With `--yes`
  it deletes as APPS-DET-3 and prints "Deleted <id>  <title> — <company>. Linked files stay where
  they are." then "Undo with: two-weeks restore application <full id>".
- CLI-32: `apps contacts add <id> <contactId> [--role <text>]` puts a contact (by id prefix) on the
  application, printing "Added <name>[ (<role>)] to <id>  <title> — <company>". A person already on
  it prints "That person is already on this application".
- CLI-33: `apps contacts edit <id> <contactId> --role <text>` changes the person's role (`""` clears
  it), printing "Updated <name>[ (<role>)] on <id>  <title> — <company>". The id is the contact's id
  among the people on that application. No `--role` prints "Nothing to change. Give --role".
- CLI-34: `apps contacts remove <id> <contactId>` takes the person off (the contact stays), printing
  "Removed <name> from <id>  <title> — <company>" then "Undo with: two-weeks restore app-contact
  <link id>".
- CLI-35: `apps pros add <id> <side> <title> [--weight 1-5] [--notes <text>]` adds a pro or con; the
  weight defaults to 3. It prints 'Added <proId>  <side> "<title>" (<weight>) to <id>  <title> —
  <company>'. A side other than pro or con prints "The side must be one of: pro, con" (exit 2).
- CLI-36: `apps pros edit <id> <proId>` takes `--title`, `--notes` and `--weight`, printing 'Updated
  <proId>  <side> "<title>" (<weight>)'. None prints "Nothing to change. Give --title, --notes,
  --weight"; a weight outside 1 to 5 prints "weight <n> is not 1 to 5", and `--weight ""` prints
  "--weight takes a number from 1 to 5" (exit 2).
- CLI-37: `apps pros delete <id> <proId>` prints 'Deleted <proId>  <side> "<title>" (<weight>)' then
  "Undo with: two-weeks restore procon <full id>".
- CLI-38: `apps pros edit` or `delete` with the id of a rule match prints '"<title>" comes from a
  pro/con rule in Settings, so it can\'t be changed here. Change the rule instead.'
- CLI-39: `apps questions add <id> <question>` takes `--answer <text>` or `--answer-file <path|->`,
  `--limit <characters>` and `--block` / `--no-block`. It prints 'Added <questionId>  "<question>"
  (<count>[ / <limit>]) to <id>  <title> — <company>'.
- CLI-40: An answer is saved as given, spaces and line breaks included, except a file's final line
  break. Both answer flags print "Give --answer or --answer-file, not both"; both block flags print
  "Give --block or --no-block, not both" (exit 2).
- CLI-41: `apps questions edit <id> <questionId>` takes the same flags plus `--question`; `--limit
  ""` turns the limit off. It prints 'Updated <questionId>  "<question>" (<count>[ / <limit>])'.
  None prints "Nothing to change. Give --question, --answer, --answer-file, --limit, --block".
- CLI-42: `apps questions delete <id> <questionId>` prints 'Deleted <questionId>  "<question>"
  (<count>)' then "Undo with: two-weeks restore question <full id>".
- CLI-43: `apps docs link <id> <path> [--kind resume|cover-letter]` links a resume-folder document
  by its path in the folder (`\` read as `/`). The kind defaults to the document's own. It prints
  "Linked <docId>  <kind> <path> to <id>  <title> — <company>".
- CLI-44: `apps docs new <id> <name> [--kind resume|cover-letter] [--from <path>]` copies the
  default template (or `--from`) into the application's folder and links it, as the pane's New does,
  printing "Created <kind> <path> for <id>  <title> — <company>".
- CLI-45: `apps docs unlink <id> <docId>` prints "Unlinked <docId>  <name> from <id>  <title> —
  <company>. The file stays where it is." then "Undo with: two-weeks restore document <full id>".
- CLI-46: `apps docs sent <id> <docId>` marks the link sent now, printing "Sent <Mon d, yyyy>:
  <docId>  <name>"; `--off` clears it, printing "Not sent: <docId>  <name>".
- CLI-47: Running the "Undo with:" line from any `apps` delete puts the row back.
- CLI-48: After the facts and Timeline, `apps show` adds these sections before "Description", each
  only when it has something:
  - "Notes", a blank line, then the notes.
  - "People": "  <contactId>  <name>  (<role>)".
  - "Documents": "  <docId>  <kind>  <name>  <path>  Sent <date>". Same-named attached files have
    "Attached <date>" before "Sent <date>", as in APPS-DOC-19.
  - "Pros and cons", heaviest first: "  <id>  <pro|con>  <weight>  <title>", with rule matches
    showing the rule's id and ending "  (auto, from a rule)".
  - "Questions": "  <questionId>  <question>  (<count>[ / <limit>])", with the answer indented
    below.
- CLI-49: `apps step` and `steps edit` take `--time HH:MM` (24-hour, "9:15" too) on the step's date;
  a bad value prints "--time must be HH:MM, like 14:30" (exit 2). A new time with no `--duration`
  saves 1 hour (TL-30).
- CLI-50: `--duration <minutes>` sets a timed step's length; without a time it prints "A duration
  needs a time." and saves nothing.
- CLI-51: `--location <text>` sets the step's location; blank saves as none (TL-31).
- CLI-52: A step id is a unique prefix across every application's steps. A shared prefix prints
  "<given> matches more than one step:" then each as "  <full id>  <status> on <date> — <job
  title>"; no match prints "No step with id <given>".
- CLI-53: `steps edit <stepId>` changes only the flags given: `--status`, `--title`, `--date`,
  `--time`, `--duration`, `--location`; an empty value (`--title ""`) clears that field. It prints
  "Updated <id>  <status> on <date> — <job title>" (", no date" in place of " on <date>" when
  undated).
- CLI-54: `steps edit` with none of its flags prints "Nothing to change. Give --status, --title,
  --date, --time, --duration, --location, --done, --not-done or --auto." (exit 2).
- CLI-55: `steps edit --status <name>` copies that status's kind, and its icon and color unless the
  step's icon or color differ from its old status's (TL-10). An unknown name prints the CLI-9 'No
  status named ...' line.
- CLI-56: `steps edit --date ""` clears the date and drops its time and duration.
- CLI-57: `steps edit --done`, `--not-done` and `--auto` mark the step happened, not happened, or
  back to by date (TL-5). More than one prints "Give only one of --done, --not-done or --auto" (exit
  2).
- CLI-58: `steps edit --status` to a kind that can't carry the step's pay prints "Only a step that
  counts as Offer, Counteroffer or Accepted can carry pay. Remove its pay first." (TL-24).
- CLI-59: `steps done <stepIds...>` marks every step given happened, all or none: one bad id marks
  none. It prints "Marked N steps happened:" ("1 step") and a line "  <id>  <status> on <date> —
  <job title>" for each.
- CLI-60: `steps done --not-done` marks them not happened instead, printing "Marked N steps not
  happened:".
- CLI-61: `steps move <stepId>` takes `--before <stepId>` or `--last`; neither or both prints "Give
  --before <stepId> or --last" (exit 2). It prints "Moved <id>  <status> on <date> — <job title>
  before <id>" or "... to the end".
- CLI-62: A move that puts a dated step out of date order (TL-15) prints "<status> is dated <date>.
  Moving it there puts it out of date order, so its date will be cleared. Run again with
  --clear-date to move it." (exit 2) and moves nothing; with `--clear-date` it moves it, clears the
  date and ends the line with ", date cleared".
- CLI-63: `steps delete <stepId>` deletes the step and its pay without `--yes`, printing "Deleted
  <id> <status> on <date> — <job title>" then "Undo with: two-weeks restore step <full id> --after
  <full id of the step before it>", without `--after` when it was first. The restore puts it back in
  its place.
- CLI-64: `apps pay <id>` sets the listing's stated pay from `--base <amount|low-high>`, `--period
  hour|day|week|month|year|oneTime` (the base's), `--bonus <amount|percent%>`, `--sign-on <amount>`,
  `--equity <amount a year>`, `--currency`, `--hours` (a week), `--notes` and `--yearly <low-high>`
  (COMP-15). Figures read as in the form (COMP-6): "150k", "1.2m", "120k-150k". It prints "Pay set
  on <id>  <title> — <company>: <pay headline>".
- CLI-65: Each `apps pay` / `steps pay` figure flag changes the first item of its kind in the
  current package, keeping the rest; a new one takes the form's defaults for that kind (a bonus is
  not guaranteed). An empty value removes that kind.
- CLI-66: A figure the form couldn't read prints the form's message (COMP-11), e.g. "Base pay: 'abc'
  isn't a number.", and saves nothing.
- CLI-67: `--period` with no base pay prints "--period is the base pay's; give --base too" (exit 2).
- CLI-68: `apps pay` / `steps pay` with no pay flag prints "Nothing to change. Give --base, --bonus,
  --sign-on, --equity, --period, --currency, --hours, --notes, --yearly, --package or --clear." (exit
  2).
- CLI-69: `--package <path|->` saves a whole package from a file or stdin; `--json` answers as JSON as
  on every command. With other pay flags it
  prints "--package is the whole package; leave out the other pay flags" (exit 2); text that isn't a
  JSON object prints "--package must be a compensation package as JSON".
- CLI-70: `apps pay <id> --clear` removes the listing's pay, printing "Removed the pay on <id>
  <title> — <company>" then "Undo with: two-weeks restore pay <package id> --listing <listing id>";
  the restore links the same package back. With other flags it prints "Give --clear alone"; with no
  pay "There is no pay to remove on <id>  <title> — <company>". If the listing or step has other
  pay by the time of the restore, it prints "That listing has other pay now (<id>). Remove it first
  to restore this one." ("That step ...") and the package stays deleted.
- CLI-71: `steps pay <stepId>` sets a step's offer with the `apps pay` flags. A step with no pay
  starts from a copy of the closest earlier package (TL-16) and the output adds "Started from
  “<step>”." or "Started from the listing.".
- CLI-72: `steps pay --counter` / `--not-counter` sets "This is my counter" (TL-17); a Counteroffer
  step's first pay is a counter unless `--not-counter` (TL-25). A counter prints "Counter set on
  <id> <status> on <date> — <job title>: <pay headline>". `--counter` alone on existing pay changes
  only the flag.
- CLI-73: `steps pay` on a step that can't carry pay prints "Only a step that counts as Offer,
  Counteroffer or Accepted can carry pay. Remove its pay first." and leaves no package behind.
- CLI-74: `steps pay` with nothing to copy and no figures prints "There is no pay to save. Give
  --base, --bonus, --sign-on, --equity, --period, --currency, --hours, --notes, --yearly, --json or
  --clear." (exit 2).
- CLI-75: `steps pay <stepId> --clear` prints "Removed the pay on <id>  <desc>" then "Undo with:
  two-weeks restore pay <package id> --step <step id>"; the restore links it back, still a counter if
  it was one. If the step can no longer carry pay, the restore fails and the package stays deleted.
- CLI-166: `apps pay` / `steps pay` write the pay with its listing or step: when the owner is
  refused, the pay stays as it was. A `--clear` whose pay was removed meanwhile prints "That pay was
  already removed." and no undo line.
- CLI-76: `searches add <name>` starts a search today with the briefcase icon (`--start yyyy-mm-dd`,
  `--end yyyy-mm-dd`, `--icon <name>` override), makes it current and prints "Added <id>  <name>,
  now the current search". An end before the start prints "The end date is before the start date".
- CLI-77: `searches edit <name|id>` takes `--name`, `--start`, `--end`, `--icon` and `--finish`
  (today as the end date, as TL-22) and prints "Updated <id>  <name> (<start> to <end>)", or "(from
  <start>)" with no end. `--finish` with `--end` prints "Give --end or --finish, not both"; no flags
  prints "Nothing to change. Give --name, --icon, --start, --end or --finish."
- CLI-78: A search is named by its exact name (any case) or its id.
- CLI-79: `searches use <name|id>` makes that search current, in the window too, and prints "Now
  using <id>  <name>"; `searches list` then marks it with `*`.
- CLI-80: `searches delete <name|id>` on a search with applications prints "This also deletes its N
  applications. Run again with --yes to delete." ("its 1 application") and deletes nothing (exit 2).
  With `--yes` it prints 'Deleted "<name>" and its N applications' and "Undo with: two-weeks restore
  search <id>". A search with no applications deletes without `--yes` and prints 'Deleted "<name>"'.
  Restoring brings back its applications.
- CLI-81: `statuses list` lists statuses in picker order under ID, NAME, COUNTS AS ("None" for
  none), ICON and COLOR. None prints "No statuses."
- CLI-82: `statuses add <name>` adds a status at the end of the list with the default color, its
  kind guessed from the name (SET-8) unless `--counts-as <kind|none>` is given, and prints "Added
  <id> <name> (counts as <kind>)". `--icon` and `--color #rrggbb` set the rest.
- CLI-83: `statuses edit <name|id>` takes `--name`, `--icon`, `--color` and `--counts-as`, and
  prints "Updated <id>  <name> (counts as <kind>)". A new `--name` moves the kind to the new name's
  guess when it was the old name's guess, and keeps a kind the user picked. An empty `--icon ""`
  clears the icon. No flags prints "Nothing to change. Give --name, --icon, --color or --counts-as."
- CLI-84: `statuses delete <name|id>` deletes without asking and prints "Deleted <id>  <name>" and
  "Undo with: two-weeks restore status <id>"; restoring puts it back in its place.
- CLI-85: `statuses reset` without `--yes` prints "This replaces all statuses with the defaults. Run
  again with --yes to reset." (exit 2). With it, it prints "Reset statuses to the defaults: Saved,
  Applied, Recruiter Screening, Interview, Followed up, Offer Received, Counteroffer, Offer
  Accepted, Ghosted, Rejected, Withdrawn".
- CLI-86: `rules list` lists auto pros and cons under ID, "+N"/"−N", TITLE and CONDITION ("can't be
  read; edit it" for an unreadable one). None prints "No rules."
- CLI-87: `rules add` takes `--pro` (default) or `--con`, `--title`, `--weight` (default 3) and one
  condition: `--pays-at-least <150k>`, `--pays-below <150k>`, `--offers <kind>`, `--unlimited-pto`,
  `--no-benefits`, `--workplace`, `--engagement`, `--employment`, `--onsite-days <n>`,
  `--rating-at-least <3.5>`, `--rating-below <3.5>`, `--location-contains <text>`, or `--condition
  <json>`. It prints "Added <id>  ±N <title>".
- CLI-88: `rules add` with no condition prints "Give a condition, like --pays-at-least 150k", with
  two "Give one condition, not several", and `--condition` that isn't JSON prints "--condition must
  be JSON, like '{"type":"noBenefits"}'" (all exit 2). An unreadable amount prints "--pays-at-least
  must be a yearly amount, like 150k", a rating "--rating-at-least must be a rating from 1.0 to
  5.0".
- CLI-89: `rules edit <id>` takes the same flags, with at most one condition, and prints "Updated
  <id> ±N <title>". `--title ""` falls back to the condition's description. No flags prints "Nothing
  to change. Give --pro, --con, --title, --weight or a condition."
- CLI-90: `rules delete <id>` prints "Deleted <id>  ±N <title>" and "Undo with: two-weeks restore
  rule <id>".
- CLI-91: `settings show` lists, under SETTING and VALUE, auto-complete, save-without-asking, ai,
  goal, goal-period, ghosted-after, pay-target, currency, home-address, calendar, calendar-link, a
  check-<name> per resume check (check-page-count ... check-images-and-tables), page-limit and
  size-limit-kb.
- CLI-92: `settings set <key> <value>` saves one setting and prints "<key> is now <value>", or
  "Cleared <key>" when the value is now empty. On/off keys take on, off, true or false, else "<key>
  takes on or off". goal and ghosted-after take a whole number, or off or "" to turn off. pay-target
  reads "150k", else "pay-target must be a yearly amount, like 150k". currency is upper-cased.
  page-limit and size-limit-kb take a whole number, else "<key> must be a whole number". An
  unknown key prints 'Unknown setting "<key>". Settings: <list>' (exit 2). Values out of range print
  the app's error (CLI-14).
- CLI-93: `restore <kind> <id>` with an unknown kind prints 'Can't restore "<kind>". Kinds: <list>'
  (exit 2), and with an id that isn't deleted "Nothing to restore: no deleted <kind> with id <id>".
  It prints "Restored <kind> <id>", and for a status with the name of another, as after `statuses reset`, "There is
  another status named "<name>". To remove it: two-weeks statuses delete <id>" on the next line, with that status's id as `duplicateOf` in `--json`.
- CLI-168: A printed "Undo with: two-weeks restore …" works for 30 days after the delete, across app
  restarts; after that the row is gone (BG-7) and it prints CLI-93's "Nothing to restore: no deleted
  <kind> with id <id>".
- CLI-172: `trash list` prints each deleted row a restore can bring back now, newest first, as
  "<yyyy-mm-dd hh:mm>  <kind>  <label>" over an indented "two-weeks restore <kind> <full id> …"
  that restores it when run, with the step's `--after` and the pay's `--listing` or `--step`. With
  none it prints "Nothing deleted to restore." `--json` gives kind, id, label, deletedAt and the
  restore argv.
- CLI-173: `trash list` leaves out rows deleted with an owner that is still deleted (an
  application's steps, a contact's links), which come back with it, and pay whose listing or step
  is deleted or holds other pay. Once the owner is restored, a row deleted before it shows again.
- CLI-174: `trash list --kind <kind>` shows only that kind, else "--kind must be one of: <kinds>"
  (exit 2); `--since <yyyy-mm-dd>` shows only rows deleted that day or later.
- CLI-94: `restore pay` needs one of `--listing <id>` or `--step <id>`, else "Give --listing <id> or
  --step <id>, as the delete printed". `restore company` takes `--deletion <json>`, else "--deletion
  must be the JSON the delete printed"; without it a company deleted with `--move-to` still gets its
  listings back, as the delete recorded them. `restore step` puts the step after
  `--after <stepId>`, or first without it.
- CLI-95: `companies list [term]` lists every company under ID, NAME, WEBSITE, RATING and APPS
  (applications at it as company or agency, in any search), by name. A term ranks and filters as the
  grid's search does (COMP-LIST-2). None prints "No companies yet."; none matching prints 'No
  companies match "<term>".'
- CLI-96: A company argument is its name, matched as the Add modal matches one ("acme inc" finds
  "Acme"), or else its id or a unique prefix.
- CLI-97: `companies show <company>` prints the name, the fields that are set out of id, website,
  phone, rating ("<n.n> of 5") and reviews, then "Applications" ("<id>  <title>  <status>  (<search>)",
  newest first), "Contacts" ("<id>  <name>  <job title>") and "Locations" ("<id>  <name or address>
  <address when named>  <time>, <distance> one way"), each "None yet." when empty, then "Profile"
  and "Notes".
- CLI-98: The profile in `companies show` lists the tagline, summary, facts (research facts replace
  the profile's, as CO-29), "Jobs board  <url>" and "Updated <yyyy-mm-dd>" or "Not looked up yet.";
  with no website it reads "Add a website to look the company up.", and for a platform page "That's
  a page on <platform>, not the company's own site."
- CLI-99: `companies add` needs `--website` or `--name` ("Give --website or --name", exit 2). A
  website that isn't a web address prints "That is not a web address" (exit 2) and creates nothing.
- CLI-100: `companies add --website <url>` with no `--name` takes the site's own name as COMP-LIST-6
  does, or the host's ("acme-rockets.com" is "Acme Rockets") when the site has none or can't be
  read. With neither it prints "No name found for that site. Give one with --name."
- CLI-101: `companies add` with a name or website host matching an existing company (COMP-LIST-5)
  prints "<name> is already in your companies: <id>" (exit 1) and creates nothing.
- CLI-102: `companies add` prints "Added <id>  <name>" and, with a website, looks the logo up as
  Create does.
- CLI-103: `companies edit <company>` takes `--name`, `--website`, `--phone` (formatted as CO-42), `--rating`,
  `--reviews <url>` and `--notes <path|->` (markdown from a file, or stdin, trimmed); an empty value clears a field. It
  prints "Updated <id>  <name>". With none of them it prints "Nothing to change. Give --name,
  --website, --phone, --rating, --reviews or --notes." (exit 2). `--name ""` prints "name is required".
- CLI-104: `companies edit --rating 3.8` saves 3.8 and dates "Checked" (CO-17); `--rating ""` clears
  it. A rating the form wouldn't take (6, "abc", 3.85) prints "--rating must be from 1.0 to 5.0"
  (exit 2).
- CLI-105: When `companies edit` leaves the logo or profile needing a lookup (a new website, CO-7),
  it looks them up and adds "Looked up its logo and profile." (or just "logo" or "profile").
- CLI-106: `companies delete <company>` with applications (as company or agency) and no `--yes`
  prints "This also deletes <name> from <n> application(s). Run again with --yes to delete." (exit
  2) and deletes nothing. Without applications it deletes straight away.
- CLI-107: `companies delete` deletes the company and its locations and prints "Deleted <id>
  <name>", then "<n> application(s) (<m> open) now have no company." when it had any, "<n>
  contact(s) worked here and now have no company." when any did, and "Undo with: two-weeks restore
  company <full id> --deletion '<json>'".
- CLI-108: `companies delete --move-to <company>` first moves its applications there (CO-25) and
  prints "Moved <n> application(s) (<m> open) to <other>." in place of the no-company line.
- CLI-109: The undo a company delete prints brings back the company and its locations, and moves its
  applications back to it, from no company or from the `--move-to` company.
- CLI-110: `companies logo find <company>` looks the logo up and prints "<id>  <name>: " and one of
  "Using an image you chose.", "Found on <url>", "Add a website to look a logo up automatically.",
  "That's a page on <platform>, not the company's own site.", "This website blocks automatic logo
  fetching. Choose an image in the app instead.", "No logo found on that site." or "No logo yet.". A
  chosen logo is left alone (CO-4).
- CLI-111: `companies logo clear <company>` removes the logo and prints "Removed the logo of <id>
  <name>"; it stays removed as CO-21. Choosing an image is only in the app.
- CLI-112: `companies profile refresh <company>` looks the profile up again and prints "<id>
  <name>" and the profile lines of `companies show`. Without a website it prints "Add a website to
  look the company up".
- CLI-113: `companies locations add <company>` takes `--address`, `--name`, `--commute <minutes>`
  and `--distance <miles>` and prints "Added <id>  <name or address>  at <company>". No address
  prints "address is required"; a figure out of CO-33's range prints the app's error; one that isn't
  a whole number prints "--commute must be a whole number" (or "--distance ...", exit 2).
- CLI-114: `companies locations edit <company> <location>` takes the same flags, an empty value
  clearing one and the rest left as saved, and prints "Updated <id>  <name or address>". With none
  it prints "Nothing to change. Give --address, --name, --commute or --distance." (exit 2). The
  location id is matched among that company's locations only ("No location with id <given>").
- CLI-115: `companies locations delete <company> <location>` prints "Deleted <id>  <name or
  address>" and "Undo with: two-weeks restore location <full id>", which brings it back.
- CLI-116: `contacts list` lists contacts by name under ID, NAME, TITLE, WORKS AT, EMAIL and PHONE.
  None prints "No contacts."
- CLI-117: A contact argument is their full name (any case) when only one contact has it, else an id
  or unique prefix.
- CLI-118: `contacts show <contact>` prints the name, the fields that are set out of id, title,
  works at ("<company> (<id>)"), email, phone, profile, prefers and reference ("Agreed to be a
  reference"), then "Applications" ("<id>  <title> — <company>  (<role>)") and "Reference on" ("<id>
  <job title> — <company>  (<relationship>)"), each "None." when empty, then "Notes".
- CLI-119: `contacts add` and `contacts edit <contact>` take `--first`, `--last`, `--title`,
  `--company <name|id>` (works at), `--email`, `--phone`, `--profile`, `--prefers
  email|phone|linkedin|text`, `--reference` or `--no-reference` (agreed to be a reference) and
  `--notes <text>`; on edit an empty value clears a field (`--company ""` for none) and fields not
  given stay as saved.
- CLI-120: `contacts add` prints "Added <id>  <name> (<company>)" and `contacts edit` "Updated <id>
  <name> (<company>)", without " (<company>)" when they work nowhere. No first name prints "first
  name is required".
- CLI-121: Contact phones save as JRN-REF-12 and JRN-REF-7 format them: "5551234567" saves as "(555)
  123-4567", and "+44 20 7946 0958" as typed.
- CLI-122: A `--prefers` outside the list prints "--prefers must be one of: email, phone, linkedin,
  text" (exit 2); both reference flags print "Give --reference or --no-reference, not both" (exit
  2). `contacts edit` with no flags prints "Nothing to change. Give --first, --last, --title,
  --company, --email, --phone, --profile, --prefers, --reference, --no-reference or --notes." (exit
  2).
- CLI-123: `contacts delete <contact>` when they are a reference or on applications, without
  `--yes`, prints "This also deletes them from a reference on <n> job(s) and <m> application(s). Run
  again with --yes to delete." (either part alone when only one applies, exit 2) and deletes
  nothing. Otherwise it deletes straight away.
- CLI-124: `contacts delete` takes them off their applications and references and prints "Deleted
  <id>  <name> (<company>)" and "Undo with: two-weeks restore contact <full id>", which brings them
  and those links back.
- CLI-125: `contacts photo clear <contact>` removes the photo and prints "Removed the photo of <id>
  <name> (<company>)". Choosing a photo is only in the app.
- CLI-126: `journal profile show` prints the full name, email, phone and location (each when set),
  then each link as "<label or site>  <url>". With none it prints "No profile details yet."
- CLI-127: `journal profile edit` takes `--first`, `--last`, `--email`, `--phone`, `--location` and
  `--link` (repeatable, `label=url` or a bare url). `--link` replaces every link and `--link ""`
  clears them. It prints "Updated profile" and the profile as `show` does.
- CLI-128: `journal profile edit` applies JRN-PR-3: a bad email prints "That doesn't look like an
  email." and a bad link "A link doesn't look like a web address.", saving nothing. The phone is
  formatted as in JRN-REF-12 ("5551234567" saves as "(555) 123-4567").
- CLI-129: With no user, `journal profile edit` and `journal notes edit` print "There is no profile
  yet. Open the app to finish setting up."
- CLI-130: `journal notes show` prints the notes markdown, or "No notes."
- CLI-131: `journal notes edit --file <path|->` replaces the notes from a file or stdin (`-`) and
  prints "Saved notes". `--file ""` or a blank file clears them and prints "Cleared notes". With no
  `--file` it prints 'Nothing to change. Give --file <path|-> (--file "" clears)' (exit 2).
- CLI-132: A journal edit with no field flags prints "Nothing to change. Give --<flag>, ..." listing
  that command's flags (exit 2).
- CLI-133: A journal month flag that isn't `yyyy-mm` prints "--<flag> must be a month: yyyy-mm"
  (exit 2).
- CLI-134: Journal adds and edits take `--description <markdown>` or `--description-file <path|->`
  ("Give --description or --description-file, not both"), and `--tag` (repeatable, comma lists
  split), which replaces the tags; `--tag ""` clears them.
- CLI-135: `journal jobs list` shows ID, TITLE, COMPANY, DATES ("Jan 2021 – Present"), HIGHLIGHTS
  and REFS in the JRN-WE-4 order. None prints "No work experience."
- CLI-136: `journal jobs show <id>` prints "<title> at <company>", then the dates, id, tags and
  description. "Highlights" follows, each as "<id>  <type>: <title>  (<dates>)", then "References",
  each as "<id>  <name> — <relationship>". An empty list reads "None".
- CLI-137: `journal jobs add` and `journal jobs edit <id>` take `--title`, `--company`, `--start`,
  `--end` and `--current`. They apply JRN-WE-3 ("Add a title.", "Add an end month, or mark this as
  your current role.", "The end month is before the start month.") and print "Added <id>  <title> at
  <company>" or "Updated <id>  <title> at <company>".
- CLI-138: A job's `--company` matches an existing company by name as the Add modal does ("acme"
  finds "Acme, Inc."), or else creates one. A company created for a failed add or edit is deleted
  again. `--company ""` clears it.
- CLI-139: `--end` on a current job ends it; `--current` makes it current. Both together print "Give
  --current or --end, not both" (exit 2).
- CLI-140: `journal jobs delete <id>` on a job with highlights or references needs `--yes`, else it
  prints "This also deletes its N highlights and its M references. Run again with --yes to delete."
  (only the parts that apply, singular for 1). A job with neither deletes straight away. It prints
  "Deleted <id>  <title> at <company>" and "Undo with: two-weeks restore job <full id>", which brings
  back the job with its highlights and references.
- CLI-141: `journal highlights list [jobId]` lists the Outside work highlights, or one job's, under
  ID, TYPE, TITLE and DATES. `--all` lists every one, with a JOB column ("Outside work" for none). A
  job id together with `--all` prints "Give a job id or --all, not both". Empty lists print "No
  highlights outside a job.", "No highlights on this job." or "No highlights."
- CLI-142: `journal highlights add [jobId]` adds to that job, or with no id to Outside work.
  `--type` defaults to "project". It also takes `--title`, `--start`, `--end` and `--metric
  value=label` (repeatable). It prints "Added <id>  <type>: <title>".
- CLI-143: Highlights apply JRN-EN-2. A blank type prints "Pick a type. Types: project,
  accomplishment, shoutout", followed by the types used before.
- CLI-144: `--metric` replaces the highlight's metrics and `--metric ""` clears them. One with no
  `=` prints '--metric takes value=label, e.g. "40%=faster builds"' (exit 2).
- CLI-145: `journal highlights edit <id>` prints "Updated <id>  <type>: <title>". `--job <id>` moves
  the highlight to that job, and `--job ""` moves it to Outside work.
- CLI-146: `journal highlights delete <id>` prints "Deleted <id>  <type>: <title>" and "Undo with:
  two-weeks restore highlight <full id>".
- CLI-147: `journal education list` shows ID, SCHOOL, DEGREE, FIELD and DATES ("did not graduate"
  when ticked) in the JRN-ED-3 order. None prints "No education."
- CLI-148: `journal education add`/`edit` take `--school`, `--degree`, `--field`, `--gpa`,
  `--start`, `--end` and `--did-not-graduate` or `--graduated` ("Give --did-not-graduate or
  --graduated, not both"). They apply JRN-ED-2 ("Add a school.", "The end month is before the start
  month.").
- CLI-149: `journal certs list` shows ID, NAME, ISSUER, ISSUED and EXPIRES, newest first. None
  prints "No certifications."
- CLI-150: `journal certs add`/`edit` take `--name`, `--issuer`, `--issued`, `--expires`,
  `--credential-id` and `--url`. They apply JRN-CE-2 ("Add a name.", "The expiry month is before the
  issue month.", "That url doesn't look right.").
- CLI-151: `journal awards list` shows ID, NAME, GIVEN BY and RECEIVED, newest first. None prints
  "No awards."
- CLI-152: `journal awards add`/`edit` take `--name`, `--given-by`, `--received` and `--job <id>`,
  the role it came from; `--job ""` unlinks it. A blank name prints "Add a name."
- CLI-153: Education, certification and award adds and edits print "Added <id>  <description>" or
  "Updated <id>  <description>", where the description is "School — Degree", "Name — Issuer" or
  "Name — Given by".
- CLI-154: Education, certification and award deletes need no `--yes`. Each prints "Deleted <id>
  <description>" and an undo line naming kind `education`, `cert` or `award`.
- CLI-155: `journal skills list` lists every skill once as in JRN-SK-2, under ID, SKILL, YEARS ("3
  yrs") and "NOTE OR TAGGED ON". ID is blank for a tag with no saved skill. The last column holds
  the note, else where the skill is tagged, else "Not tagged anywhere". None prints "No skills."
- CLI-156: `journal skills add <name...>` takes `--years <n>` and `--note <text>` and prints "Added
  <id>  <name>". A skill already saved under that name gets the app's error.
- CLI-157: `journal skills edit <name...>` finds a skill by name (any case) or saved id and sets
  `--years` and/or `--note`, where "" clears either. It prints "Updated <name>  <years> · <note>".
  An unknown name prints 'No skill named "<name>"'.
- CLI-158: `journal skills edit` saves a row for a tag-only skill, and drops the row of a tagged
  skill left with no years and no note (JRN-SK-1).
- CLI-159: `journal skills delete <name...>` deletes a skill tagged nowhere and prints "Deleted <id>
  <name>" and "Undo with: two-weeks restore skill <full id>". A tagged one prints '"<name>" is tagged
  on <titles>, so it goes when its tags do. Clear its years and note with journal skills edit.'
- CLI-160: `journal refs add <jobId> <contactId>` (`--relationship <text>`) prints "Added <id>
  <name> as a reference on <title> at <company>". Adding the same person twice prints "That person
  is already a reference for this job".
- CLI-161: `journal refs edit <jobId> <refId> --relationship <text>` prints "Updated <id>  <name> —
  <relationship>", or "— no relationship" when given "".
- CLI-162: `journal refs remove <jobId> <refId>` prints "Removed <name> from <title> at <company>"
  and "Undo with: two-weeks restore reference <full id>". The contact stays.
- CLI-163: `journal export` prints the whole journal as JSON, with jobs in the JRN-WE-4 order. It
  holds `profile`, `experiences` (each with its `highlights` and `references`), `highlights`
  (Outside work), `education`, `certifications`, `awards`, `notes` and `skills`, as the AI tools are
  sent them. `--json` puts the same object in `data`. Nothing deleted is in it, nor a reference to a
  deleted contact.
- CLI-164: `steps add <id> <status>` is `apps step` under the `steps` group, with the same flags
  and output.
- CLI-165: `apps show` lists the timeline in the order `steps delete` and `steps move` use (the
  stored position, then the id when two positions are equal).
- CLI-167: `searches delete <name|id>` on the only search left prints "The last job search can't be
  deleted" and deletes nothing (SET-27), before any ask for `--yes`. `call jobSearch:delete` on it
  fails with the same message.
- CLI-170: A site that answers 429 to `apps add --url` (or `call jobListing:parseUrl`) fails the
  command, with or without `--title`, and adds nothing. It prints "<host> is limiting requests. Try
  again in <n> seconds." (exit 1); `--json` prints `{ ok: false, error: { kind: "rateLimited",
  message, host, retryAfterMs } }`. While that host's wait lasts, another read of it fails the same
  way at once, without asking the site.
- CLI-171: Quick `apps add --url` calls to one site, even run in parallel, are read 2 seconds apart
  rather than all at once, so a site that limits bursts doesn't answer 429. Calls to different sites
  aren't held up.
- CLI-175: `mcp` serves every data command as an MCP tool over stdio, named by its words joined with
  `_` (`apps_list`, `apps_add`, `journal_jobs_edit`); `status`, `open`, `quit` and `call` aren't tools.
  A positional is the property of its placeholder's name (`<name|id>` is `name_or_id`, `<id...>` a list),
  and each flag the property of its own name.
- CLI-176: An MCP tool answers with the text `--json` prints for the same command, including
  `appStarted` when the call had to start the app, and marks a failure as a tool error.
- CLI-177: An MCP call with an unknown property, a missing required one or a value of the wrong type
  fails with a `usage` error naming it ("id must be text, not number") without reaching the app. A
  `-` (stdin) source fails with "Stdin is not available here; give a file path instead of -".
- CLI-178: `docs folders list` lists every resume folder's full path, the primary first, each marked
  "Primary", "Default" and "Not found" as they apply. Every `docs folders` change prints this list
  after its own line.
- CLI-179: `docs folders add <path> [--primary]` adds the folder (a relative path is read from the
  folder the command runs in), printing "Added <path>." or, with `--primary`, "<path> is now the
  primary folder.". It refuses what SET-55 and SET-58 refuse with the same messages, and a path that
  isn't a folder with "<path> isn't a folder". A folder holding listed ones, or over 500 files,
  prints SET-56's or SET-57's message then "Run again with --yes to use it." (exit 2) and changes
  nothing until run with `--yes`. `docs folders use-default` does the same for the default folder
  (SET-23), printing "The default folder is now the primary folder.".
- CLI-180: `docs folders primary <path>` swaps a listed folder with the primary, printing "<path> is
  now the primary folder."; `docs folders remove <path>` prints "Removed <path>. Its files stay where
  they are.". Both refuse a folder that isn't listed with SET-54's messages.
- CLI-181: Every `docs` command takes a document by its path in the resume folders as the window
  names it (`\` read as `/`, a trailing `/` ignored; another folder's documents start with
  `.<folder name>/`). `docs list [--kind resume|cover-letter] [--templates]` lists documents, loose
  markdown and PDFs with PATH, KIND (a document's kind, else "markdown" or "pdf"), TEMPLATE ("default
  template", "template" or blank) and MODIFIED (yyyy-mm-dd), or "No documents."; paths are never cut
  short. `docs show <path>` prints the markdown.
- CLI-182: `docs new <path> [--kind resume|cover-letter]` makes a document with the default look
  (resume by default) and `docs new <path> --from <template>` a copy of a template (RES-28's
  rules), each printing "Created <kind> <path>"; `--kind` beside `--from` is refused (exit 2). `docs
  starter [--kind]` writes a starter template at the top of the primary folder.
- CLI-183: `docs write <path> <file|->` replaces the markdown, printing "Saved <kind> <path>". A missing one prints "Couldn't open <path>: it no longer exists" (exit 1) and makes nothing. Text with no
  settings block keeps the document's own, and a block with no `id` keeps its id. `docs
  save-as <path> <file|->` makes a new document from it, keeping its id. `docs rename <path> <name>`
  prints "Renamed to <path>" and `docs move <path> <folder>` (`.` for the top of its resume folder)
  "Moved to <path>".
- CLI-184: `docs delete <path>` moves the document to the OS trash and unlinks it from every
  application, printing "Moved <path> to the trash and unlinked it from its applications." then
  "Restore its last saved version with: two-weeks docs restore <path>". `docs deleted` lists PATH and
  DELETED, or "No deleted documents."; `docs restore <path>` brings the newest deleted one at that
  path back from history, printing "Restored <kind> <path>", or "No deleted document at <path>.
  `docs deleted` lists them." (exit 1). Changes and renames made right before the delete are part of what
  comes back, and a new document at that path starts its own history.
- CLI-185: `docs history <path>` lists versions newest first with VERSION (8 characters of the
  commit), DATE (yyyy-mm-dd hh:mm), THEN AT (its path then, when renamed since) and CHANGE, or "No history for <path>
  yet.". `docs history show <path> <version>` prints that version's markdown and `docs history
  restore <path> <version>` writes it and its look over the document (RES-108), printing "Restored
  <path> to <version> (<date>)". A version is any unique prefix of 4 or more characters.
- CLI-186: `docs render <path> [--out <file.pdf|folder>] [--app <id>]` writes the saved file's PDF
  (never unsaved editor text), printing "Wrote <file>". Given a folder, or no `--out` (the folder the
  command runs in), it uses the "Save PDF as…" name (RES-121), with `--app`'s company. A file already
  there prints "<file> already exists" (exit 1) and is left alone unless run with `--yes`; a folder
  that isn't there prints "<folder> can’t be found".
- CLI-187: `docs check <path> [--app <id>]` runs the checks that are on (SET-48) on the saved file's
  PDF with the user's limits (SET-49, a document's own `max-pages`), one line each: "ok", "WARN" or
  "skip", the check's name and its message, with any entries it is about indented below; then "N to
  look at." or "All checks passed.". `--app` feeds that listing's skills to Listing skills.
- CLI-188: `docs template set <path> default|template|none` sets the template role (RES-57),
  printing "<path> is now its kind's default template.", "<path> is now a template." or "<path> is no
  longer a template.". `docs template changes <path>` prints what changed in its template since the
  copy (text, look, the diff) or "No changes in its template since it was copied."; `docs template
  up-to-date <path>` saves the copy as caught up, printing "<path> is up to date with its template.".
- CLI-189: `docs style show <path>` prints the look file, `docs style set <path> <file|->` replaces
  it ("Saved <path>/<file name>"), `docs style copy <path> <from>` uses another document's look,
  and `docs style settings <path>` lists the settings its style declares (KEY, TYPE, DEFAULT, LABEL).
- CLI-190: `apps docs attach <id> <file> [--kind resume|cover-letter]` attaches a copy of any file
  on this machine, as the pane's attach does (a relative path read from the command's folder),
  printing "Attached <docId>  <kind> <file> to <id>  <title> — <company>".
- CLI-191: `prompts list` lists each AI task under TASK, NAME and CHANGED, which reads "notes", "own
  prompt" or "own prompt, notes" as Settings' row does (SET-59), plus "app's prompt changed since
  copied" when SET-63 would show its notice. `prompts app <task>` prints the app's own system prompt
  for the task, and `prompts show <task>` the one it runs with now, with the user's own prompt and
  notes (SET-60, SET-61). Both include every instruction part, the interview's "Reviewing a saved
  job" too. An unknown task prints "Unknown AI task "<task>". Tasks: <list>" (exit 2).
- CLI-192: `prompts set <task> --text <text> | --file <path|->` turns on "Use my own prompt" with
  that text for the task's first part, or the one `--part <file>` names (`review` or `review.md`),
  printing "<task> now runs with your own <file>". A part without a copy yet starts as the app's
  text, as the Settings switch does. The part set counts as copied from the app's text now, so
  SET-63's notice for it goes away. Over 100,000 characters prints the app's error and saves
  nothing.
- CLI-193: `prompts notes <task> --text <text> | --file <path|->` replaces the task's notes, printing
  "Saved <task>'s notes"; `--append` adds the text after the notes it has, separated by a blank
  line, and an empty `--text ""` clears them, printing "Cleared <task>'s notes". `--append` with no
  text prints "--append needs text to add" (exit 2). Notes that would be over 10,000 characters,
  appended ones included, print the app's error and are not saved.
- CLI-194: `prompts reset <task>` turns "Use my own prompt" off, printing "<task> runs with the
  app's prompt", plus " and your notes" when it has notes. The own prompt's text is kept, so
  `prompts set` or the Settings switch brings it back. Each `prompts` write changes only that task's
  fields it names, so a change made in the window meanwhile is kept.
- CLI-209: `native-host` serves the browser extension over native messaging on stdin and
  stdout and prints nothing else there; with an argument it is a usage error, and with `--version`
  it prints the version (CLI-207). `--help` lists it as "still in development".
- CLI-210: Started with a browser's own arguments (an extension's origin first, or a manifest's path
  and then the Firefox extension's id), the CLI runs `native-host`.

## Browser extension

Safari's comes with the Mac app and is turned on in Safari's settings (SET-127); a checkout sets up its own
with `npm run extension:safari`. Elsewhere it is a prototype: Chrome and Edge 148 or later, loaded
unpacked, and Firefox, loaded as a temporary add-on. They reach the installed app once connected in Settings
(SET-124), and the dev app after `npm run extension:chrome` or `npm run extension:firefox` (`docs/extension.md`). Its
button is "Save to two weeks". The popup is the same in every browser; "<browser>" is "Chrome", "Edge", "Firefox" or
"Safari".

- EXT-1: On a web page, the popup shows the tab's title and "Save" and "Save as applied".
  With the app running and the page not saved it reads "Save this listing to your current job
  search."; with the app not running, "two weeks isn't running. Saving starts it in the background,
  which can take a minute.". Opening the popup never starts the app.
- EXT-2: "Save" adds an application to the job search the app shows, with a Saved step
  dated today. A listing on a board the app reads itself (APPS-ADD: Greenhouse, Lever,
  Jobright, Workday, Workable, ADP, Flo Recruit, Avature) is read as its pasted url is; any other page is read as the browser has it, except as EXT-9 says.
  The popup then reads "Saved <title> — <company> to <search>." (no " — <company>" without one).
  "Save as applied" also adds an Applied step and the message ends ", as applied.". The company is
  matched or made as the Add modal does (APPS-ADD). When the page's url was already on an
  application, as after "Save again", the message goes on "It was already saved, so you now have it
  twice."
- EXT-3: While it saves, both buttons are disabled and the popup reads "Saving…". Closing
  the popup doesn't stop the save.
- EXT-4: When an application in any job search already has this page's url (trailing slash
  and `utm_` parameters aside, and a stored url with no scheme read as https), the popup reads "Already saved as <title> — <company>.", "Save"
  becomes "Save again", and "Open two weeks" shows above the save buttons as the primary button.
- EXT-5: After a save, "Open two weeks" replaces the save buttons; it opens the app's window
  and closes the popup.
- EXT-6: On a tab that isn't http or https the popup reads "This tab isn't a web page."
  with no buttons. On a page the browser protects, a save fails with "<browser> doesn't let
  extensions read this page."
- EXT-7: With the host not set up the popup reads "Couldn't reach two weeks. In the app, turn on
  Settings > "Experimental", then "Firefox" under it, and restart Firefox." followed by Firefox's own error in
  parentheses. Chrome and Edge read the same with their own name and no restart. In Safari it
  reads "Couldn't reach two weeks. Check that two weeks is in your Applications folder, quit it and open it again,
  then try once more." followed by the error.
- EXT-8: Nothing typed into a form on the page is sent to the app: inputs, text areas and
  selects are left out of the page, and so are rich-text (`contenteditable`) boxes.
- EXT-9: A Jobright listing that can't be read isn't saved, and the popup
  shows the reason, such as "jobright.ai is limiting requests. Try again in 20 seconds." after
  waiting up to two minutes for the limit to lift. Any other Jobright page, such as
  recommended jobs, isn't saved either: "Couldn't read that page".
- EXT-10: The popup opens reading "Checking two weeks…" until the app answers.
- EXT-11: Opened while this page's save is still running, the popup reads "Saving…" with
  both buttons disabled, then shows that save's result. It never starts a second save: one that ended
  meanwhile is checked for again, as on opening.
- EXT-12: A popup that can't reach the extension's background script reads "Something went
  wrong in the extension." followed by the error in parentheses.
- EXT-13: In Safari, when the host starts but stops without answering, the popup reads "two
  weeks didn't answer." followed by the reason in parentheses.
- EXT-14: Opening "two weeks for Safari", the app a checkout's setup builds, shows "Turn on two weeks in Safari" while the
  extension is off, and "two weeks is on in Safari" once it's on, with "Open Safari Settings" (opens
  the extension's page in Safari's settings) and "Close". Either button quits the app.
- EXT-15: In Chrome and Edge the unpacked extension's ID is `kmhnalhjdnhnnlpkpniibebfljnoedad` on
  every computer.
- EXT-16: A browser connected in Settings (SET-124) also answers the Edge store's copy, whose ID is
  `jbmhiooclijlmdgenhbgidblhplpbfji`. One connected by an older version does after the updated app's first start.
- EXT-17: The installed app's extension saves with the app open or closed, and still does after an app
  update, with nothing to set up again.
- EXT-18: On any LinkedIn page (linkedin.com, its country sites, lnkd.in) the popup reads "LinkedIn's terms don't
  allow extensions to read its pages, so two weeks can't save from here. Open the job on the company's own site to
  save it, or add it by hand in the app." with no buttons. The page isn't read and the app isn't asked anything,
  running or not.

## Background behavior

- BG-1: Ghosting: at launch and hourly, an application in an open job search gets a "Ghosted" step
  when it went out (an Applied, Interview, Offer or Counter step has happened), its current status isn't offer,
  accepted, rejected, withdrawn or ghosted, nothing is dated today or later, and its latest happened
  step is the user's ghost days back. The step is dated that day. Open details and cards update.
- BG-2: Deleting a ghosted step dismisses it; it is not written again until new activity moves the
  ghost day past the deleted one.
- BG-3: No ghost days set means no ghosting.
- BG-4: At launch, companies with a website get a logo looked up when they have none or it is over
  90 days old. A user-chosen or removed logo is never looked up, and a miss isn't retried.
- BG-5: Home, the Applications list and details, and the company page re-read the time every minute
  and when the window regains focus: with auto-complete on, a step whose time passes reads as
  happened, and "today" in the Upcoming sort and dates rolls over at midnight, without leaving the
  page.
- BG-6: Every change to the resume folder goes into a hidden version history with no user action: about 2
  minutes after the last save, at once when a document's tabs close, and on quit. Changes the app wasn't
  told about are picked up within 5 minutes, and ones made while it was closed at the next launch. Commit
  messages read
  "Edited jobs/acme.md", "Renamed a.md to b.md", "Moved jobs/a.md to a.md", "Created jobs/x.md from
  master.md", "Deleted a.md", and "Edited a.md (outside edit)" for another program's change, which a `two-weeks` command's isn't. Rendered PDFs,
  `.DS_Store` and `desktop.ini` are left out. Nothing is written into the folder: the history lives in the
  app's data folder, one per resume folder, so switching back to a folder finds its old history. Each
  resume folder in the list (SET-22, SET-54) has its own history, with paths inside that folder.
- BG-7: At launch, anything deleted more than 30 days ago is removed for good, with what its delete
  removed with it (UNDO-5), and can't be brought back by undo or `two-weeks restore`. Anything deleted within
  the last 30 days still can, across restarts. A row that only pointed at a removed one stays, as it
  does when that row is deleted: a listing at a removed company shows no company, and an application
  in a removed folder shows at the top level.
- BG-8: Removing a deleted company or contact for good (BG-7) also deletes its logo or photo from the
  app's image folder, and removing a deleted work experience deletes its AI interview transcripts.
  The same launch, the database file is compacted so the removed text is gone from it.

## Developer features

- DEV-1: While developer features are on (SET-34), the Dev page links to "Onboarding" and "Animation
  tester". While off, neither page opens and the Dev item is gone.
- DEV-2: Dev builds only: The Dev page's "Icons" section shows each generated icon file, and each size inside
  the `.ico` and `.icns` files, with its path, pixel size, purpose and byte size below it.
  "Checker", "Light" and "Dark" switch the backdrop behind every icon. A file that fails to load shows
  "Couldn't load" in its card and the rest still show.
- DEV-3: The Animation tester page, headed "Animation tester" with "Back" to the Dev page, has a "Splash
  screen" panel: the splash plays in a box to the right of its controls (below them in a narrow
  window). "Loop", off at first, replays it 0.4 s after each play finishes, and starts one when turned
  on; it doesn't loop while "Show loader" is on. "Replay" replays it, "Show loader" holds it
  as if loading outlasted it (APP-1), and its sliders replay it when released. "Wordmark delay" (the pause
  between the ripples fading and "two weeks" sliding out) runs 0 to 2000 ms in 50 ms steps from 0 ms.
- DEV-24: The splash panel's ripple sliders: "Ripple growth" (how long a ring takes to grow, 100 to
  1500 ms, from 475 ms), "Ripple linger" (how much longer its fade lasts, 0 to 1000 ms, from 350 ms),
  "Ripple gap" (the second ring's delay, 0 to 600 ms, from 100 ms) and "Ripple spread" (how far a ring
  grows, 5% to 60% of the logo, from 30%). The real splash uses those starting values. "Reset all"
  returns the panel's sliders to them.
- DEV-25: On the Animation tester, Space replays the splash, including while a slider has focus. On a
  focused button, link, the "Loop" or "Show loader" switch or a value box, Space does that control's own thing.
- DEV-26: The Animation tester's "Onboarding rings" panel shows the tour's rings (ONB-37) on a stand-in for
  the Applications page's "Add" and for "Next" inside a teal-bordered popover, with sliders that apply on
  release: "Ring growth" (100 to 1500 ms, from 300 ms), "Ring linger" (0 to 1000 ms, from 500 ms), "Ring
  gap" (0 to 800 ms, from 110 ms), "Ring spread" (2 to 30 px, from 10 px) and "Ring repeat" (500 to
  4000 ms, from 1500 ms). The tour uses those starting values. "Reset all" returns them to those.
- DEV-27: Each Animation tester slider shows its value in a box beside it that follows the drag; typing
  a value there and pressing Enter or leaving it applies it, kept within the slider's range. Once a
  slider is off its starting value, a reset button beside it, named "Reset to" and that value, puts it back.
- DEV-28: The Animation tester's splash panel has a "Loader" group for the loading bar (APP-1): "Sweep"
  (how long the fill takes to cross once, 300 to 3000 ms, from 1400 ms), "Track width" (40 to 400 px,
  from 180 px), "Thickness" (1 to 16 px, from 4 px), "Fill length" (5% to 90% of the track, from 25%),
  "Gap below logo" (0 to 120 px, from 12 px) and "Easing" ("ease-in-out", "ease", "ease-in", "ease-out"
  or "linear", from "ease"). They change the bar on screen without replaying the splash. The real
  splash uses those starting values, and the panel's "Reset all" resets them too.
- DEV-32: The Animation tester's "AI tools check" panel plays onboarding's AI features step (ONB-43) with
  three made-up tools. "Replay" runs it again and "Keep looking" holds it on the check. Its sliders: "Check
  takes" (the made-up wait, 0 to 6000 ms, from 1500 ms), "Shortest showing" (0 to 4000 ms, from 1200 ms),
  "Ripple length" (500 to 5000 ms, from 2400 ms), "Ripple size" (100 to 240 px, from 170 px) and "Card
  stagger" (0 to 500 ms, from 90 ms). The two waits and the stagger replay it; the rest change the check on screen. Onboarding uses those
  starting values, bar the made-up wait. "Reset all" returns the sliders to them.
- DEV-33: The splash panel's sliders for the two squares (APP-1): "Square pop" (how long the dark one takes,
  100 to 1500 ms, from 350 ms), "Spin delay" (how far the teal one starts behind it, 0 to 1000 ms, from
  120 ms), "Spin length" (100 to 2000 ms, from 550 ms), "Spin turn" (0 to 720°, from 135°) and "Ripple delay"
  (the pause before the first ripple, 0 to 1000 ms, from 80 ms). They replay the splash, which uses those
  starting values, and the panel's "Reset all" resets them too.
- DEV-4: "Pretend no AI tools are installed" starts off. While on, onboarding (ONB-14) and Settings
  (SET-43) show every AI provider as not installed, including after "Check again". It resets when the
  app restarts and has no effect once developer features are off.
- DEV-5: The Dev page's "Open log window" button opens a "two weeks Logs" window, or focuses the one already
  open. It shows the lines main has kept from this run (up to 2000) and then each new one as it is logged,
  from main's console and the main window's console, each with its time, level and "[main]" or "[renderer]".
  "Filter" narrows to lines containing the text, ignoring case; the level menu ("All levels", "Info and up",
  "Warnings and errors", "Errors only") and source menu ("Main and renderer", "Main", "Renderer") narrow
  further. "Clear" empties the window only. New lines keep it scrolled to the bottom unless scrolled up. The
  footer reads "Also written to <path>", or "Not written to a file" when there is no log file.
- DEV-6: Every run writes the same lines to `main.log` (`logs/` in the repo in dev, `logs/` in the profile
  folder when packaged or under `TWOWEEKS_USER_DATA`), moving the last run's to `main.previous.log` on start
  and whenever `main.log` would pass 2 MB, so the two stay under 4 MB. If another
  program keeps the last run's from being moved on start, this run's lines follow it in `main.log`, until 2 MB if it still can't be moved then. The first start after updating from a
  version that logged raw text deletes its logs.
- DEV-30: Log lines never hold a user's name, email, phone, file paths, model names or anything they
  typed or imported, and say nothing of the computer but its OS name (DEV-31). A line is the app's own text,
  starting with a `[tag]`; an error shows its type, code and place in the app's code, and those of its causes,
  with a message it recognizes kept and its values replaced (`<redacted>`, `<path>`), and "(message withheld)"
  for any other; numbers and true/false show, and any other
  value reads "(text withheld)".
- DEV-31: Each run logs the app version, "packaged" or "dev" and the OS name, then "database opened",
  "migrations done, N applied", "services ready" and "ready". Uncaught errors, a failed IPC call with its cause
  (one refused with a message for the user, by that message's key), and an AI session that fails or whose CLI
  exits unasked are logged too, whether or not usage data is shared.
- DEV-7: Dev builds only: Ctrl+D (macOS Cmd+D) or the sidebar's "Dev tools" button (above Settings) opens
  and closes the "Dev tools" panel at the bottom left, on every page including onboarding. It shows the
  route, the open page's options, and an "App" section with "Pretend no AI tools are installed" (DEV-4). A
  page with no options reads "No dev options on this page." Escape inside the panel or its close button
  closes it. The key works while typing, including in the markdown editor, but doesn't open the panel while a
  modal dialog is open. Packaged builds have no panel, button or key.
- DEV-8: A page's dev options reset to their defaults when the page is left.
- DEV-9: Companies: "Show the empty list" shows "No companies yet." with companies saved, and
  "Open "Add company"" opens the add dialog.
- DEV-10: Each switch in the "Dev tools" panel shows its label beside it, and clicking the label flips it.
- DEV-11: The "Dev tools" panel's "App" section has a "Dark theme" switch, on while the app renders dark
  (the saved theme, or the OS setting when none is saved). Flipping it switches the whole app at once and
  saves the choice as the user's theme, so it survives a restart.
- DEV-12: The Dev page's "Slow machine" section and the "Dev tools" panel's "Slow machine" section each
  show "Slow data", "Slow network" and "Slow CPU", each a switch with an amount menu below it. All three
  start off, each turns on by itself, and both places show the same state: flipping one in the panel
  flips it on the page. The amount can change while off and is used once on. All reset when the app
  restarts, not when the window reloads.
- DEV-13: "Slow data" ("300 ms", "1 s" default, "3 s") delays every reply from main by that much, give
  or take half, so list loads and saves show their loading states. Saves still apply in the order sent.
- DEV-14: "Slow network" ("2 s" default, "8 s", "Flaky", "Offline") delays each request main makes to a
  site (reading a listing, a company's site name or logo) by about that much. "Flaky" waits 1 to 4 s and
  fails about one request in three; "Offline" fails every one. Cancelling a read still stops it at once.
- DEV-15: "Slow CPU" ("4×", "6×" default, "20×") slows the main window's rendering and scripts by that
  factor, and stays on across a reload. If it can't start, the switch goes back off and the section
  shows "Couldn't throttle the CPU: <reason>".
- DEV-16: The Dev page's "Show full AI messages" switch starts off and survives a restart. While
  developer features are on, the AI interview's header and the header of the AI chat under a document
  or an application question each have a bug button ("Full AI messages") that flips the same switch,
  pressed while it is on. With developer features off the button is gone and the chats show as usual.
- DEV-17: While "Show full AI messages" is on, a chat shows the full exchange in place of its bubbles;
  the box, Send, Stop, the "Thinking…" line and errors stay. Each session reads "Session started ·
  <model>", then a "System prompt" block, then a "To the model" block for every turn sent (the app's
  hidden follow-up turns included) and a "From the model" block for every reply, in order. A chat
  carried on in a new session shows each session in turn. "New chat" or a fresh interview clears it.
- DEV-18: Text in those blocks is tinted by a key shown above them: "System" (the system prompt and
  everything the app wrote around the user's message), "Hidden model output" (the 🐤 line, edit,
  style-edit, answer, count and update blocks, and all of a reply dropped for lacking the 🐤 line) and
  "Shown in the chat" (the user's own message and the reply text the chat shows). Hovering a part
  names its kind. A reply updates as it streams.
- DEV-19: A "System" part longer than 800 characters starts folded as "<n> characters from the app";
  clicking it shows the text.
- DEV-21: In dev, once main's code or a migration changes on disk while the app runs, a red warning icon
  ("Restart needed", hover "Main process code changed. Restart the app to apply it.") shows in the title
  strip. It goes away if the change is undone; renderer edits don't show it, since the page reloads.
- DEV-20: A session that started while developer features were off shows nothing; a chat with none
  recorded reads "No full messages for this chat yet. They are kept for sessions that start while
  developer features are on."
- DEV-22: The Dev page's "Colors" section shows a "Light" and a "Dark" panel side by side, whichever
  theme the app is in, each drawn on that theme's page color. Each lists every theme color with a swatch,
  its token name and hex, and under "Status palette" each status color by name and stored hex, its swatch
  lifted in "Dark" as dark mode draws it.
- DEV-23: The Dev page's "Page load timings" section has a "Reset timings" button. Clicking it changes
  it to a disabled "Timings reset"; after the next reload, the first visit to each page shows its
  loading outline (APP-10) even if that page drew quickly before.
- DEV-29: "Update state" on the Dev page and under App in the dev tools panel starts at "Real (what the
  app found)". Picking a state ("Dev build (never checks)", "Not checked yet", "Checking", "Up to date",
  "Downloading (Windows, macOS)", "Ready to install (Windows, macOS)", "Ready, version unknown",
  "Available (Linux)", "Check failed") shows it in the sidebar (NAV-19) and About (SET-97) at once, on any OS, with
  9.9.9 as the version. While one is picked, "Check for updates" and "Restart to update" do nothing;
  "Real" shows the real state again. The pick survives a page reload, the two controls stay in step,
  and it resets on restart.

## Known gaps

Behaviors a test might expect that don't exist yet. Don't write tests asserting them; update this list
when they land.

- GAP-3: No contacts page; contacts are reached through journal references, application People and
  company pages only.
- GAP-5: Not built: ATS score, job scraper.
- GAP-9: The import's AI tools have no model picker of their own; they use the one saved from the
  work experience interview, or the provider's default.
- GAP-11: The work search report (HOME-41) covers one job search.
