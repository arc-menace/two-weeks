# Renderer

Mechanisms shared across pages. Page-specific decisions sit with their page.

**No component library: controls come from `src/components/ui/`, styled with Tailwind** (sc-349). Vuetify was
removed once the app's own kit covered nearly everything it drew; what was left was a button and 337 kB of CSS
whose cascade layers beat Tailwind's utilities. `AppButton`, `PageTabs`, `ComboField`, `ProgressRing` and
`ProgressBar` replaced the last Vuetify tags and keep its sizes, so the swap moved no layout. Menus and dialogs
are native (`popover`, `<dialog>`): top layer, focus trap, light dismiss and Escape come free. Kit styles sit
in `@layer components`, under utilities, so a caller's class wins without `!`. A kit part styled with inline
utilities doesn't get that: two utilities for one property resolve by Tailwind's sort order, not the class list, so
a caller wanting smaller text in `ToggleSwitch`'s label puts it in the slot rather than a class (sc-706). Tailwind's Preflight stays off:
`index.css` carries the small reset the app was laid out on, and Preflight would also drop heading sizes and
default borders. Colors have one source, `shared/themeColors.ts` (sc-504): main's window background and the
title bar overlay import it, and `index.css`'s `@theme` and `index.html`'s splash, which can't import TS, are held
to it by `test/shared/themeColors.test.ts`. Generating the CSS instead would put a build step in front of Tailwind's
`@theme`, which it reads from the stylesheet. `--color-page` is the window, `--color-primary` the button teal, the
same in both themes because filled buttons carry white text, and `--color-violet` the third hue beside teal and
warning amber. The marketing site keeps its own copy.

**The "two weeks" wordmark is the site header's: Figtree at 800, bundled from `@fontsource-variable/figtree`**
(`AppLogo.vue`), so the app's splash and sidebar match the site and nothing is fetched (`font-src 'self'`).
The rest of the app keeps the system stack, as the site's UI pieces do.

**Which theme shows is one rule, `effectiveTheme` in `shared/theme.ts`** (sc-505). Main runs it on the saved
choice and `nativeTheme.shouldUseDarkColors` for each new window (frame color, title bar overlay, and the
`--two-weeks-theme` switch preload stamps on `<html>` before the first paint); the renderer runs it on the same
choice and `prefers-color-scheme`, which in Electron is that same OS signal. Until the page's settings load it
shows main's answer (`window.startupTheme`), so nothing flips on the first frame and preload needn't guard its
stamp. Main re-reads the choice on every device settings change, so a window opened later (macOS, a CLI-started
app) starts right too. Main pushing the theme to the page instead would make every toggle wait on a round trip.
On Windows main also sets `nativeTheme.themeSource` to the choice (sc-109): Electron tints a hovered minimize or
maximize black or white by Chromium's light/dark mode, never the overlay color, so with the app dark on a light OS
the hover was black on near-black. It leaves `prefers-color-scheme` agreeing with the choice, which the renderer
ignores while a choice is set, and native menus and dialogs on Windows follow the app's theme. macOS and Linux keep the OS's mode; their frames don't need it.

**Text and its backgrounds clear WCAG AA (4.5:1) in both themes** (sc-189), pinned by
`test/shared/themeContrast.test.ts`. `--color-primary` (#007b67) is the lightest teal that holds 4.5:1 under white
and on the surface; every brand shade in both themes is its OKLCH hue at another lightness, so a retune moves one hue.
Primary is only a fill under white text: teal text, outlines, spinners and tab underlines use `brand-500`, which
lightens in dark mode where primary would sink to 2.7:1. Filled colored buttons darken on hover, since mixing in
white drops the label under 4.5:1. Danger splits the same way (sc-690): `danger` is text and lightens in dark
mode to hold 4.5:1 on every surface and its own tint, which leaves it ~2:1 under white, so fills under white text use
`danger-fill`, one red in both themes. Its tint inside a dark modal is held to 4:1 only: the red light enough
for 4.5:1 there read as pink. `ink-faint` is text, so it clears 4.5:1 too; borders that used it got darker
with it rather than keeping a second, lighter grey. The marketing site's light theme uses the same ramp; its dark
theme keeps its own brighter accent under dark ink.

**AI has its own accent, cobalt** (`--color-ai-*`), so a user can tell at a glance which controls hand their
data to an AI tool. It covers what starts an AI run (`AppButton color="ai"`, `ContextMenuItem.ai`), what shows
one working (spinners, `ProgressBar color="ai"`, `tw-accent-ai` on the chat box) and what the AI made (the
proposal bar, the interview's changed entries). Saving or accepting that output stays primary teal: that's the
user's own commit, and an all-cobalt AI flow would leave no sign of which button keeps the result. Setup (the
onboarding provider picker, sign-in, Settings' AI section) also stays teal, since nothing there runs the AI.
`ai` is a fill under `ai-on` and stays the same in both themes; text, icons and outlines use `ai-text`, which
lightens in dark mode as `brand-500` does.

**A status color is stored once and drawn per theme** (sc-189, `composables/statusColor.ts`). The palette is dark
enough to hold a white icon at 4.5:1 in light mode (amber is the app's warning brown, since no bright amber holds
white), but those shades sink into dark cards. So every status color is drawn through an OKLCH relative color
bounded by `--status-lift` and `--status-text-min/max`: dark mode lifts it to lightness 0.8 (4.5:1 on cards, ink
icons on fills) and chip text to 0.86, and light mode caps chip text at 0.48 to hold 4.5:1 on its own tint. Converting the stored hex
per theme instead would mean two palettes and a migration; the CSS bound also covers any hex set through the CLI,
which `iconColorOn` gives an ink icon in light mode when it is light.
`--radius-sm/md/xl` hold Vuetify's values, which its classes drew over Tailwind's, until sc-130 settles the scale.

**Scrollbars stay native.** No custom-drawn bars, so macOS's "Show scroll bars" and "Increase contrast"
settings still apply. Card lists keep `pe-bar-gap` between the cards and their bar, and the onboarding card
pads both sides with it so its bar sits midway between the content and the card's border. Overlay bars (macOS unless set
to Always) take no width and draw over that padding, so `scrollbars.ts` sets `data-scrollbars` and the gap grows
by a fixed bar width; the real width can't be measured. Other scroll boxes keep plain padding and let the bar
float over it. The thumb has its own `--color-scrollbar` token, fainter than `ink-faint`, since a thumb needs only 3:1.

**Onboarding's theme control is a one-click sun/moon toggle; only Settings offers "System".** A first-run
user is already following the OS, so the welcome step only needs a way off it; three segments would crowd the
spot where Back sits on later steps.

**Settings' save line counts writes in the stores, not the sections.** `store/saveStatus.ts` `track()` wraps the
IPC write inside each user, settings and job search store action, so a new section built on those actions needs
no wiring. Writes from other pages count too; harmless, since only Settings shows the line. It is the one setup
store, for the timer rule in `docs/testing.md` (sc-728).

**A write with no error line of its own goes through `showIfFailed`** (`composables/failureNotice.ts`, sc-184),
and `FailureNotice.vue` in `App.vue` shows why it failed. A form or dialog keeps its own error beside the button
(`useBusy`). Settings has some thirty controls that write as they change, so a line per control was the
alternative. Showing every unhandled rejection was another, but most are background reads nobody asked for;
those stay in `crashReports.ts`.

**`updateUser` and `updateDeviceSettings` send only the fields they change, and show them at once**
(`store/singletonWrites.ts`, sc-537). Main sets only those columns, so a CLI or other-window write landing
between this window's read and its send survives, which no queue of one window's own writes could promise; a
form sends only what it changed from where editing began (`profileChanges`). A JSON column (`aiPrompts`,
`keyboardShortcuts`, `resumeValidation`) goes as a patch of the keys it changes (sc-729): one check or limit,
one shortcut (`set`, or `reset` to drop the override, since null already means unbound), one task's notes,
switch or parts. Each patch type is branded (`ColumnPatch`, `shared/columnPatch.ts`, sc-733) and made only by its
builder (`resumeValidationPatch`, `aiPromptsPatch`, `shortcutsPatch`, `resetShortcutsPatch`): with only optional
fields, the types otherwise took the whole stored column, and the AI prompts patch has its exact shape, so no
structural rule could tell them apart. Lint keeps `asColumnPatch` to the builders and tests (for odd shapes);
main's param check casts what it checked to the brand. `shared/settingsPatch.ts` lays a patch over a row, both
in the store, to show it and keep it over rows main sends meanwhile, and in main, over the row read inside the write transaction, so the writers
check the merged value. Merging in JS inside the transaction rather than `json_set` in SQL keeps one merge for
both sides and lets the writers' normalizers see the result; writes are queued (`writeTransaction`), so the
read can't go stale. A patch never carries another's change, so a failed one leaves nothing behind. Undo
(`record`) skips JSON columns, whose patch isn't a value to write back. Delayed text saves go through
`useDebouncedSave`.

**An async read's loading, error and value are one `useRequest` state.** Separate refs can disagree (an error
shown while loading, a failure reported in another read's slot) and each read hand-rolled its own "latest
wins" counter. The `tag` says which kind of read is running (a listing's plain, retry or AI read), so a page
needs no extra flag for it. `listingParse` and the version history use it; `CompanyDetailsPage`'s profile
lookup, `ImportTemplateDialog` and `RenderPreview` still keep separate refs until they are next touched.

**Markdown is rendered with `marked` + DOMPurify, renderer-side.** `composables/markdown.ts` is the only HTML
producer. Links are forced to `target=_blank rel=noopener`; forms, buttons, `<style>` and `style` attributes
are stripped; inputs become disabled checkboxes (GFM task lists). The CSP blocks remote images.
`renderMarkdown` remembers its last 500 results for sources up to 4,000 characters, oldest out first: enough for
a large journal's entries at about 10 MB if every one were full length (source and html, two bytes a character)
and far less in practice, where an unbounded cache would keep every job description read.
`MarkdownView` renders a change at once and then at most once a frame, since a streaming reply is parsed whole
each time; waiting a frame for every change would have left a lone edit a frame late. Those renders aren't
remembered, or a reply's prefixes would push out the journal. The text held for a frame lands after
`usePinnedScroll`'s scroll, so that scrolls again on the next frame.

**A popover in a list row builds its content on open** (`ConfirmButton`, `SkillChip`, as `IconPicker` did): a
journal page held several hundred closed prompts. The popover element stays, since `popovertarget` needs it.
`IconPicker` gives every row of icons a grid track but builds only the cells near the scroll position, plus the
Tab stop and the focused cell wherever they are, each placed by row and column. A render limit that grows on
scroll was the alternative; it never shrinks, and End would have built all 2,000 anyway.

**Links open in the default browser, never in Electron.** `main/app/window.ts` denies every new window and off-origin
navigation and passes the url to `shell.openExternal` only for http, https and mailto, since `openExternal`
can launch local programs. Relative hrefs are dropped, which is why company links go through `toSiteUrl()`.
The only navigation allowed in place is to the app page itself: the dev server's origin, or the exact
packaged `index.html` (query and hash ignored), since any other `file:` page would get the preload bridge.
Routing uses memory history, so it never navigates the window.

**Applications open in tabs: tabs in groups, groups in up to three side-by-side panes**
(`composables/tabLayout.ts`, pure; `store/tabs.ts` wraps it). Groups are unlimited; a pane shows one group at a
time, its most recently focused. A card click replaces the one unpinned (preview) tab, VS Code style;
Ctrl/middle/double-click, a drag, or an edit pins. Pinning on edit is what lets a click replace the preview
without asking about a draft. Unpinning a tab closes the old preview, which by that rule holds no draft.
Every active tab (per group, per pane) is derived from one most-recently-focused list, not stored. A pane needs
`MIN_TAB_PANE_WIDTH`; panes that don't fit share the last column, never merged, so a narrow window doesn't
destroy the layout. Details are one flat list placed by grid column, so moving a tab never remounts it and
loses its draft. Layouts are per job search, in localStorage (per machine, like the sidebar); a search with no
stored layout opens its first application. The tab menu's closes act on the tab's own group and ask about each
dirty tab in turn. With more than one group, each has a handle to drag it between groups or panes.
- Every drag has a keyboard way, one step at a time (`tabStepPosition`, `groupStepSlot`, sc-660), rather than a
  "Move to…" picker: groups and panes have no names to list, and a step crosses into the next one. Tabs have keys
  (VS Code's Ctrl+Shift+PageUp/PageDown); groups only the tab menu, as they move rarely.
- The model is `tabLayout.ts`, not named for either page (sc-462): the resume page's tabs use it too, each
  owner keeping its own storage key.
- A local delete closes the tab itself and remembers where it was for the undo. A tracker that a pushed
  re-read no longer finds (the CLI deleted it) is closed by `dropDeadTabs` after every re-read, which
  remembers nothing: there is no undo here to reopen it.
- The Ctrl+Tab walk is `stepRecentWalk`, which starts over whenever the focused tab isn't the one it last
  put there or one of its tabs closed, so the tab area never has to notice closes and clicks mid-walk.
- A tab's pin and close buttons are siblings of its `role="tab"`, and the `tablist` is an empty element that
  names the tabs with `aria-owns` (sc-661): a tab may hold nothing to press and a tablist only tabs, but the
  buttons have to be drawn between the tabs. Hiding them from screen readers instead would have left voice
  control nothing to click.

**Pages mount on click behind a skeleton, never after their chunk** (`composables/lazyPage.ts`). A plain
`() => import()` route makes vue-router keep the old page until the chunk downloads and runs, which felt like
a stuck click on first visits. Each lazy route is a sync wrapper that renders `PageSkeleton` and swaps the
page in. The first visit also waits one painted frame, because that render (fresh code, every card or
journal section) is itself slow; later visits mount directly so there is no flash. A hidden window fires no
frames, so there the page mounts without the wait. The route has already
switched by the time a chunk can fail, so the wrapper shows `PageLoadError` with a retry rather than leaving
the skeleton up or keeping the old page. Chunks are fetched one by
one in idle time once the data is loaded and the splash's logo has stopped moving (`prefetchPages`), not at
startup, since eager imports held first paint, and not after the splash's hold, which is a second of idle
time before the first click (`startupPrefetch.ts`). So the prefetch can finish during the hold, and the first
page visited may then mount directly, without its skeleton. Monaco isn't prefetched: evaluating it blocks for long enough to jank whatever the user is doing, so
the Resumes editor area has its own skeleton instead. That skeleton draws as many tabs as are stored
(`documentTabsHint.ts`, read from localStorage without loading the page) and stays up through the restore,
or is the empty state when none are stored, so a visit never flashes placeholders that turn into nothing. Leave guards still work from inside the wrapper
because `onBeforeRouteLeave` registers on the matched route, not on the route component.

**A page switch never waits on its animation** (`composables/pageFade.ts`). Only the new page fades: fading the
old one out first would delay every click, and a crossfade would keep two full pages drawn. `AppLayout` animates
`<main>`, which by then holds only the new page, except behind a skeleton: `lazyPage` fades that page in if the
skeleton was never seen.

**A skeleton is never seen for a frame** (`composables/skeletonReveal.ts`). On a fast machine the first
render took a few ms, so the skeleton flashed. A timer can't decide it: the render is synchronous, so the
skeleton has to be painted before it starts. Instead a CSS animation keeps the skeleton at opacity 0 for
100 ms and then shows it whole (a fade-in looked wrong); the compositor runs that while the render holds
the main thread. The page renders under it (opaque, page `inert`) until it has shown 300 ms. Each page's first-render time is stored per machine, and a page that
last took under 100 ms mounts directly, skipping even the invisible frame. A skeleton that replaces
another in the same patch (page outline → editor and document list placeholders) keeps its timing rather
than restarting. Whether the skeleton was seen is judged as soon as the page has rendered, not after its
paint: judged later, a page painted at 90 ms got the skeleton revealed over it at 100 ms, a double flash.
An unseen skeleton leaves with no fade for the same reason, since its reveal could fire mid-fade. The
editor's placeholders get the delay but no minimum time: once tabs are restored, `TabArea` shows them
whatever the empty slot holds.

**Back and forward walk the router's memory history** (`composables/historyNav.ts`): mouse buttons 3/4, the
BrowserBack/Forward keys, and the `navigation.back/forward` shortcuts (Alt+←/→, ⌘[/⌘] on macOS). Leave guards
still run. Finishing onboarding replaces its route so Back can't return to it. The sidebar's Companies link
goes back to the company page last open, unless the user returned to the grid.

**Keyboard shortcuts are actions in a registry, not keys in components** (`shared/shortcuts.ts`). Pages
register handlers by action id (`useShortcuts`); one window listener in `AppLayout` runs the handler for the
pressed binding, skipping while a `<dialog>` is open and, unless the action is `whileTyping`, while a text field
has focus. The applications board's modal reads `applications.save`, `edit.undo` and `edit.redo` off its own keydown (`applications.md`, Board), and the timeline its two step moves, which need a focused step. Only overrides are stored (`deviceSettings.keyboardShortcuts`, JSON, null unbinds), so new defaults reach
existing users; a default that collides with a user's binding reads as unbound. Keys are read by `code` for
letters, digits and punctuation, so Shift and macOS Alt don't change them. Tab defaults follow VS Code
(Mod+W, Ctrl+PageUp/Down, Ctrl+Tab walks the group's recent tabs while held, Alt+1..9/0, Mod+1..3 panes). Reset only drops the override, never taking the key back.
A lone Alt or F10 is always `preventDefault`ed: on Windows an unhandled one reaches the native window, which
enters menu mode (no menu, so keys just stop until a click). That includes Alt's release after a handled Alt+1.

**Page dev tools are dev-build only, and their key is outside the registry** (`components/dev/DevToolsPanel.vue`,
`composables/devTools.ts`). Gated on `import.meta.env.DEV`, not `devFeaturesEnabled`: forcing a UI state is for
working on the app, and the build flag drops the panel from packaged builds. Mod+D is a constant rather than a
registry action so packaged builds leave it free to map; the shared rules (`isReservedBinding`,
`effectiveBindings`, `withBinding`) take a `dev` flag that reserves it, so a mapping saved in a packaged build
reads as unbound in dev instead of silently losing to the panel. The panel listens in the capture phase so it
beats Monaco's own Mod+D, but lets the key through while a modal is open, for Settings' key mapper. Pages call `useDevOptions(title, { key: { toggle | choice | action } })` and read the
returned refs; in packaged builds the refs stay at their defaults and nothing registers, so pages need no DEV
check. The refs are made per mount, so a forced state can't follow the user to another visit. The panel is a
manual popover: top layer above every dialog and menu, no focus trap, so the page stays usable while it is open.
A modal `<dialog>` still makes it inert, so it can't force a dialog's state yet (known gap in `docs.md`).

**The editors' tab focus key is Monaco's, outside the registry and reserved** (sc-664,
`tabFocusBinding` in `shared/shortcuts.ts`). Monaco handles Ctrl+M (Ctrl+Shift+M on macOS) before the
window listener, so an action on it would silently stop working inside the editors. `isReservedBinding`
refuses it, `effectiveBindings` reads a saved binding on it as unbound, and Settings lists it as a fixed row.
Rebinding Monaco's own key was the alternative, but every Monaco and VS Code user already knows this one.

**The guided tour is our own, on `AnchoredPopover`, not a library** (sc-124, `composables/tour/`). The
popover anchors to the spotlight box, which is cut to the window, so CSS anchor positioning places it and no
stop needs markup beyond `data-tour`. A stop taller than the window has no room above or below, so a last
`@position-try` puts the popover inside the box. driver.js (MIT, no deps) was the fallback; Shepherd and Intro.js are AGPL or paid. Steps are
data in `steps.ts`; `runner.ts` has the rules (skip a missing stop, a newer move wins) with the router and DOM
passed in, so it tests without them. The offer is a flag Finish sets rather than a saved "seen" field: it only
ever shows straight after onboarding, so nothing needs remembering, and Settings reruns it.
- A stop that waits for a click cuts a hole in the click blocker (a `clip-path` over just that element)
  rather than dropping the blocker, so the rest of the page still can't take the user off the tour. It moves
  on when the next stop's element appears, not on the click itself: the click opens a dialog or a page
  asynchronously, and the next stop's element is what the tour needs anyway.
- A stop inside a modal `<dialog>` teleports the blocker, spotlight and popover into it. Everything outside
  an open modal is inert, and the dialog is in the top layer, above anything `z-index` can reach; a popover
  shown after the dialog would draw above it but still be inert.
- The dim is one layer with a `clip-path` cutout per lit box, rather than the spotlight's own spread
  shadow, which could only ever light one box. A stop's `card` places the popover inside another element's
  box (anchored to a second, invisible box), for a stop where beside the lit element covers what it shows.
- A `center` card can't rely on fallbacks (`position-try` judges overflow before transforms, and knows nothing
  of the button to keep clear of), so `measure()` moves the invisible box it is anchored to instead. Over
  something narrower than itself it lines up with the side away from the lit box, not the middle, and goes
  above that box if it still covers it.
- The `above` card is set with `top: anchor(top)` and lifted by its own height with `translate`, with no
  fallbacks. `bottom: anchor(top)` with a `flip-block` fallback, the obvious way, crashed Electron's
  renderer on the "Interview me" stop. Fallbacks couldn't rescue it anyway: `position-try` judges overflow
  before transforms, so a translated card never looks off screen. It stays on screen only because its
  stop scrolls the target to the middle of the page; a new `above` stop needs room above its target too.
  Worth retrying the plain way after an Electron upgrade.
- The modal's stops are look-only (the blocker covers the dialog), so the user never fills in a form whose
  Add would write a listing against the example search.

**The tour's example search lives only in the stores** (`demoData.ts`, `demoMode.ts`). Pages read the stores,
which load once at startup, so swapping in the example fills every stop on a fresh install with no database
rows to clean up after a crash, and the user's real rows never mix with it. While it shows, the app store
holds `data:changed` pushes (after any re-read already running lands); ending reloads every store from the
database instead of restoring a copy, so a change made meanwhile (the CLI, a sweep) isn't lost. The copy is
only the fallback for a failed reload, which would otherwise leave the example up and every push held. The tab layouts in localStorage are put back as they
were, since opening the example's application writes them. It is safe only because the click blocker keeps
the user from editing the example: a write to an example id would fail in main. The example companies carry a
profile already, since opening a company's page looks up one it lacks, and that lookup would fail in main.
Documents are files, not store rows, so the Documents stop gets a folder of its own in main instead
(`documents.md`); the layout keys its page on the swap, so a Documents page open when the tour ends rereads.

**The slow-machine simulation runs in main, not DevTools** (`main/app/devThrottle.ts`). DevTools' throttles only
reach the renderer, but data comes over IPC and site requests are Node `fetch` in main, so neither would slow
down. Slow data delays the reply in `wrap()` after the handler runs, so replies can land out of order (what a
slow machine does) but writes never reorder. Slow network lives in `siteFetch` (`main/http.ts`); every request
to a site must use it, and it checks the signal right before `fetch`, so a cancel that arrives while the request
waits in the site queue isn't missed by a fetch not yet listening. Slow CPU is CDP's `Emulation.setCPUThrottlingRate` via `webContents.debugger`. State is in
main's memory so it survives a reload and dies with the process. Unlike the page options it also works in
packaged builds from the Dev page, since that is where a slow machine really matters.

**Undo is per page, in the renderer, for the session** (`composables/undo.ts`). One history per route path
(the applications page per job search), so a press never changes something on another page. Store actions
record `{ undo, redo }` after a change through a `record` argument (the page's history by default), and an
entry replays through the same actions passing `noUndo`. A recorder is passed, not a global flag, so a change
made elsewhere while an undo or batch is awaiting never lands in the wrong place. Undoing a create deletes it and redo restores it, so later entries keep valid ids. An entry
that finds the row gone or changed resolves false and is dropped; the toast then shakes greyed. So does one that
would delete an application with unsaved edits (sc-187): refusing loses an undo, asking first is sc-177's. A
multi-step change (`undoBatch`: Add with a new company, a saved job's interview save, a multi-tab close) is one
entry, all or nothing: a step that fails puts back the ones already reversed. Not recorded: a company or contact made from a picker inside a form (undoing it would strand the
draft) and the automatic pin on an edit. A company delete is recorded on the companies grid's history, where
the page lands and the company comes back. Mod+Z is not `whileTyping`, so
text fields keep their own undo. Not built: the rest of Settings (sc-176) and form saves (sc-177); a save's
undo will ask about unsaved edits on the same form first. `updateUser` records only when a caller passes `record`
(the resume import), so settings and profile saves stay unrecorded until those land; its replay skips a
field edited since (`ai.md`).

**Removed pay is the one undoable part of a pay save** (sc-456): a removal loses figures that took typing,
while an edit is a form's Save. Undo reads the owner from the api, not the store, so pay linked from the CLI
meanwhile isn't overwritten; once the relink is written the package is kept and the undo counts, even if the
store update after it fails. The reset returns the ids it soft-deleted, read in its transaction, because the
store's list can be stale (a CLI add or delete). Its undo swaps rows one channel call at a time rather than
through a new transactional channel; a row already the way the swap wants it still counts, and a call that
throws puts back the rows already swapped, so the list is never half old statuses and half defaults.

**Education, certifications and awards each have their own create/update/delete/restore, for now** (sc-381).
A shared `flatList` helper typed cleanly, but at three kinds it saved about as many lines as it added, and
undo would replay through the helper rather than the store action, against the rule above. Nothing else
fits it: skills have no update, and contacts, entries, references and the tracker's children each differ.
A fourth kind with no hydrated relations, a whole-list reload and all five calls is the point to build
the helper and convert all four; don't add a fourth copy.

**A change from outside the window doesn't overwrite a draft** (`composables/outsideChange.ts`, sc-454).
Every editor remembers the row's draft it opened on. When the row's draft moves without a save from here,
an untouched draft follows; an edited one keeps its edits and shows `ui/ChangedOutsideBar.vue`, and Save
rebases the edited fields onto the row as it is now, so the outside change to the rest survives.
`useDraftEditor` and `useListEditor` (with `editDraftOf`) do this for their users. The row's draft is the
stamp, not `objectUpdated`: not every row has one, and a change to a column the form doesn't show
shouldn't raise the bar. The details pane keeps its own stamp (listing, pay and notes `objectUpdated`)
since its draft is three drafts and a description that loads late. Fields written as they change
(goal, target pay) use `useWrittenFields`: they only hold a value while it is invalid, so only then does
a change from outside raise the bar.

**Unsaved edits can save without asking** (`user.saveEditsWithoutAsking`), set from the prompt's checkbox or
Settings. It only remembers Save, never Discard, since a discarded draft can't be undone. A save that fails
still asks.

**Escape on a changed form modal asks "Discard changes?", not Save** (`composables/escapeDiscard.ts`,
sc-659). Keyboard users press Escape to leave a list or popover inside the form, so it can't drop a draft
silently; a Save choice would have to validate and create an item that doesn't exist yet, and
`saveEditsWithoutAsking` would turn Escape into a save. Cancel and Close (X) are deliberate, so they still
close at once. It handles the Escape key rather than the dialog's `cancel`: Chromium lets a page refuse
a close request only once per user activation, so a second Escape after "Keep editing" would close it.

**A page's open forms register themselves, and the page asks once about all of them**
(`composables/unsavedEdits.ts`, sc-185). The Journal has a dozen independent forms, so the page passing refs
down, or a prompt per form, would grow with each one. `useDraftEditor` registers its users; `useListEditor`'s
call `askBeforeLeaving`, since only they know how their form saves. Only Company, Journal and Settings ask;
the applications page has its own rule per tab. An interview that is still going doesn't count, since its
transcript brings it back, but an unsent answer and an open draft edit do. Save refuses an unsent answer:
sending it would start an AI turn the page is about to stop, and the transcript has no place to keep it. A
draft edit saves before the other forms, as a new item's Save ends the interview it goes to. A new item's form
counts only what was typed after the last reply (`watchKeptForm`). Once it has filled the form it counts,
because edits to the form from there are on no disk.
Every form is checked before any is saved. The Journal's job cards hold their layout while a form in them is open
(`useOpenFormsInside`): moving a job to another card mounts its forms again and would lose what is typed in them.
A failed save on the way out is shown by `FailureNotice.vue`, as the form may be in a collapsed section.
Closing the window asks only about documents: an application's edits aren't covered there either.

**Changes from outside a page go through `composables/leaveGuard.ts`.** The page on screen registers one
guard (the applications page registers its prompt over every dirty tab), and the sidebar's job search switch awaits it.
Route changes still use `onBeforeRouteLeave`. Company, Journal and Settings register only the route guard: a job
search switch leaves their forms as they are. A language pick reloads the window, which skips the route guard, so
Settings hands `LanguageSetting` its question. The sidebar's collapsed state is per machine, in localStorage.

**Popovers share one motion, `.tw-pop` in `index.css`.** It is CSS on the native popover (`@starting-style`,
`transition-behavior: allow-discrete`), so openers and light dismiss need no script. A closing popover stays drawn for
the fade, so what it shows must not change as it closes: `AnchoredPopover` holds `closed` until the fade is over
(`composables/afterFade.ts`), and
the search and combo lists are removed by `<Transition name="tw-pop">`, which freezes their rows. CSS can't tell when
one has flipped above its anchor, so `composables/popoverSide.ts` reads it off the flipped margin as it shows. A
transition keeps the start it began with, so what transitions is a distance and the direction stays a live factor.

**Modals share one motion, on `dialog` itself in `index.css`**, so a new one needs no class. As with popovers, a
modal that empties itself on `close` does it through `afterFade`, or it would fade out blank. The state it clears is
set again by whatever opens it, since one opened again mid-fade is never cleared. A closed one is `inert` while it
fades: without that, a double click on "Add" would add twice. A modal with `position: fixed` content opts out of the
scale, which would make the modal that content's containing block.

**A list whose rows slide in and out has no `gap`**: each row is a wrapper holding the space under it, so
`<TransitionGroup name="tw-reveal">` closes the space with the row instead of jumping by it at the end. A grid can't
do that, since what comes and goes can share a row with what stays, so "Show all" on the Companies page measures the
whole box from script (`composables/listExpand.ts`). `SwapTransition` clips with `overflow: clip`: `hidden` would make
it a scroller and unpin a sticky header inside.

**The Documents panel's folders move by two means** (`composables/sectionFold.ts`). Rows under a subfolder or an
application grow by CSS (`.tw-reveal`), and the top folders around them follow. A top folder's own height is measured
and animated from script: open ones shrink to share the panel, so animating toward its rows' natural height would
finish early, or hang before closing. The end is measured with every row laid out as if done, since "Expand all" also
opens folders inside. Motion is on only for the render a click causes, so a search still opens its matches at once.

**A page's list collapses to a rail, by itself in a narrow window** (`composables/collapsibleList.ts`, sc-783:
the application cards, the documents panel). At the 720px minimum the cards' 400px left the details about 80px,
and an editor beside the panel about 200px. Shrinking both left neither usable, and raising the minimum
would take split-screen windows away. So a narrow window shows one at a time. Narrow is measured on the page,
not the window, so collapsing the sidebar counts. Expanding the list there isn't saved: the saved choice is for
windows with room for both. The exception is a size of card picked from the applications dropdown, an explicit choice. Compact application cards are narrower, so the width counted as narrow follows the card size,
which is saved apart from the collapse. The other side is hidden, not removed, so drafts and editors survive.
A toggle or a pick slides the list's width with a script animation, not a CSS transition, which would also run on
a resize. The list's contents keep one width for the whole slide and are clipped, so cards don't rewrap on every frame.
Closing, the cards also shrink to exactly how their logos are then drawn (`ApplicationSummaryCard.vue`), since swapping
200px cards for 56px ones in one frame was jarring; a change to either size has to be made to both.
Only the cards that can come into view shrink, here and between the two sizes of card: the selected card is held in
view, so those are the ones within a window's worth of it, counted at the least height a card has meanwhile. The
skipped ones above it are made up for by one margin on the first card, which moves the rest as they would have, so
what is on screen doesn't change; a height animated on every card was a layout per card per frame. With no
selected card in the list nothing holds the view, and every card animates as before.
The application list's sizes are one dropdown rather than a collapse button beside a size setting, so there is one
control for how much the list shows.

**localStorage goes through `composables/persisted.ts` (sc-356).** Every key is JSON and every read goes through a
`parse(stored: unknown)` that returns a valid value, so missing, corrupt and denied storage all fall back in one
place. `persisted(key, parse)` is a ref whose watch is in a detached scope, since shared ones (resume layout, navigator
view) outlive the component that first asked; the tab
layouts use `readStored`/`writeStored` because they restore only once the live ids are known. Bare `"true"`/`"false"`
from before the helper are valid JSON, so no stored key changed.

**Inline add/edit lists keep one mode, not an `adding` flag beside an `editingId`** (`composables/listEditor.ts`,
sc-362). `idle | adding | editing` makes the two forms exclude each other without each opener remembering to close
the other, so they never share a draft or an error. One busy flag (`composables/busy.ts`, shared with `useDraftEditor`)
keeps a save and a delete from overlapping. Skills' years and delete stay outside it: they save at once and
shouldn't be dropped while a note saves.

**Rows edited in place (profile links) are keyed by row object, in a WeakMap** (`composables/editableRows.ts`,
sc-705), not by index, so a moved row keeps its DOM and focus can follow it. The keys stay off the rows, unlike the
compensation draft's `key`, so the rows stay the saved shape: the Details panel copies them from the file whenever it
changes, and no copy or save has to remember to add or strip a key. A moved row's focus falls back to its other move
button at an end, rather than its first field, so the user can keep pressing to move it back. A list of plain strings
(the cover letter's address lines) is held as `{ line }` objects so it can be keyed the same way (sc-720).

**Accessibility targets WCAG 2.2 AA, held in the tokens and the kit rather than per page** (sc-678), so a new
page inherits it. Dividers and a control's own edge are separate tokens because only the edge needs 3:1, and
darkening every divider would make the app heavy. Fills under white (buttons, the on toggle) use `primary`, not
the light dark-mode `brand-500`, as in sc-189. A ring that a
scroll box or rounded frame would clip is drawn inset rather than dropped. Roving focus reads option order from
the DOM because v-for ref arrays aren't kept in order. Reduced motion limits which properties transition instead
of shortening durations, so fades survive and nothing waits on a transitionend that never fires; keyframes opt out
where they're defined because a busy spinner must keep turning. Only the OS setting counts; there's no in-app one.
Field validation isn't `role="alert"`, which would interrupt typing, and a streamed AI reply is announced once when
it finishes, never per token. Focus falls back to `<main>` when its element is removed. A delete from a list
focuses the item in its place, else the one before, else the list's add button (`composables/deleteFocus.ts`,
sc-663). Lists opt in with `data-focus-*` attributes rather than refs, so a row component (a journal item) can do it
without its parent, and the neighbour is found by position after the render, since a neighbour can re-render (two
job cards merging). It lands on the row's first control, not the same control as the deleted one: the delete was
often in a form or popover the neighbour doesn't have open. Deletes started outside the list (an application's
details pane, the timeline panel, the contact modal) focus the list's neighbour too, not the pane they came from,
which closes or empties; the modal only when it opened from the contact's own row, so contact lists key rows by
contact. In the Resumes navigator an application is both a row of its folder and a list of its own, so deleting its
last document lands on the application rather than the next one. Rows that go along with a delete are named up front
(`leaving`), as links to a deleted document go only when main's push lands, after focus has moved. That push can
also re-sort the rows, and moving an element in the DOM drops its focus, so the navigator puts it back
(`keepFocusOnMove`). A new experience's
unsaved highlights end at the Tags field, not the nearer Save or Cancel, where a repeated Enter would submit or drop
the draft. A11Y-4's net stays for every other removal. A clickable card is a stretched button in its heading
(`.tw-card-target`, sc-662), not a button around the card: a button can't hold the favorite button or a heading. The
card, not the button, takes mouse events, since positioned parts inside it (the timeline) paint above the stretch.

**`window.api` unwraps Vue's proxies itself** (`src/api.ts`). Neither the context bridge nor IPC's structured
clone can copy a Proxy, so preload exposes its raw bridge as `ipcBridge` and the page wraps it, passing every
argument through `cloneSafe` (proxies unwrapped at every depth, arrays and plain objects copied). A caller sends
store rows and drafts as they are. It lives in the page rather than preload because a proxy can't cross the bridge
to get there.
