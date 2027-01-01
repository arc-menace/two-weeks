# Applications

The applications list and board, the timeline, and how a listing gets in.

## Timeline

**"Complete" is derived; `completed` is a nullable override.** Null defers to `user.autoCompleteStatuses` and
`eventDate`. `isStatusComplete()` is the only resolver. Clicking a step writes the opposite of what it
currently *reads as*, not of the stored value. The editor offers all three states. An untimed step
dated before its day auto-completes at the end of that day, not its stored midnight (sc-223), so an
interview booked for today stays upcoming while it is today. One dated on its own day or later is a
record and is done at once, so logging "Rejected" or "Accepted" takes effect (and celebrates)
immediately. "Dated" is `eventDateSetAt`, bumped when the date moves to another day, not
`objectCreated`: an undated step given today's date today is a record. The cost: a step added this
morning for this afternoon with no time reads as done.

**Home's "Follow up" reuses `ghostDate` with a shorter wait** (sc-224): a week, or half the ghost
days when shorter, so the nudge always comes before the ghosting and both agree on what "quiet"
means. It only lists applications sitting at an interview: a cold application rarely has anyone
to follow up with, so it isn't worth a nudge. "Did this happen?" skips steps marked not happened: that is an answer, not a loose end.

**A status event copies its preset, it doesn't reference one.** Picking an `applicationStatusOption` copies its
text, icon and color, so renaming or deleting a preset never rewrites history (and the option table has no
FK). A status typed in the editor is added to the options on save. The optional `title` is display only.

**What a status means is a stored `kind`, never its text.** `applicationStatusOption.kind` is copied onto the
step like icon and color; the stats, ghosting and the Saved-only filter read it. Free text misread custom
statuses both ways ("Not applied" counted, "Sent" didn't). Validated in the handler and CHECKed on both
tables, so a stored unknown value fails the read rather than quietly dropping out of the stats. The editor shows a kind picker only for a status with no preset. Typing a
name preselects `guessStatusKind`'s pick until the user changes the select; it is UI help only.
The status filter matches by text, since it lists statuses, not kinds; only its default reads kind.

**Groupings of kinds come from one table** (`KIND_MEANINGS`, `shared/applicationStatus.ts`), since
per-consumer lists drifted apart. Accepted is over everywhere, the navigator's "Needs work" and "Hide
closed" included: nothing more goes out for it. Ghosting needs a done step that is in flight (applied,
interview, offer, counter), so a counter with no applied step can ghost, but a withdrawal or rejection
before applying can't make it. Single-kind rules (the applied date, the starting steps an import adds) stay
inline, since they name one kind rather than a phase.

**A follow-up is a kind that is never the current step** (sc-470, `current` in `KIND_MEANINGS`).
Chasing a reply doesn't move the application, so `currentStatus` passes over it and every reader
sees the step it chased; the status filter drops follow-up options, which nothing can sit at. It
still counts as activity for ghosting. It has no phase, so the phase groupings (sent, in flight)
ignore it. A kind, not a no-kind step, since no-kind steps ("Coffee chat") do stand as current and
the rule can't read text. The name guess takes only "followed up": "Follow-up interview" is an
interview. An imported row at a follow-up status sits at its earlier step, by the same rule.

**Only offer, counter and accepted steps carry pay** (`PAY_KINDS`), checked in the status handler for a
clear message and by a CHECK, so a restore or anything else writing rows can't break it either. Counters got their own kind rather than staying "None", since the rule reads
kind, never text, and a counter isn't an offer to the stats. Ghosting treats a counter like any open step:
the company owes the reply.

**The next-event pills go by kind, and by list order between interviews** (`shared/nextEvents.ts`). A table
of status names would break on renamed or translated ones. Interview stages share one kind, so the user's
order in Settings says which comes next. Finding a step's place in it is the one match by text, as a step keeps no
option id. A deleted status gets no pill rather than a built-in fallback:
deleting it said it isn't wanted.

**"Resume sent" on an applied step is the document link's sent mark, not a column on the step.** The sent
mark already keeps the version that went out (`documents.md`), and one record means the Documents section
and the timeline can't disagree. The field edits the most recently marked resume link; picking another
unmarks it, since the field names the one that went out. Marking stamps today, not the step's date.

**Every application starts with a "Saved" step.** `CreateApplication` writes it in the same transaction,
`completed: true` so it reads as happened with auto-complete off. Text, icon and color come from the user's
first live `saved` kind option, else `SAVED_STATUS`. `savedAt` backdates it (the seed uses it).
`applied` adds an Applied step after Saved the same way (`APPLIED_STATUS` fallback), and Saved takes
its date unless `savedAt` is given, and a Saved day after the Applied day is refused since the timeline
lists Saved first. Add, the CLI and import all go through this, so the three can't drift. Import passes the
option a row's status maps to when it is Saved- or Applied-kind, so that step isn't written twice.
Add opens on Saved: most listings are saved first and applied to later, once a resume is tailored.
Neither date may be after today, since both steps are written as happened. An import row with a future date
applied keeps its Applied step undated instead of failing: that they applied matters more than a typo'd
date, and an undated step doesn't make one up.

**The offer-accepted dialog fires on a store write, not on state** (`celebrateIfAccepted`). Only the
create, update and mark-complete actions call it, when that write turns a step into a done `accepted` one
(`acceptsOffer`), so imports, the CLI, seeded data, undo/redo (the restore path) and a step that comes due by
date alone never open it. `applicationTracker.celebratedAt` makes it once per application; it is stamped in
the background, and a failed stamp only logs, so the step save never waits on it. Deleting the last
`accepted` step clears it in the delete's transaction, so a mistaken accept can be redone; this is done in
main so the CLI's deletes count too. Finish ends the
tracker's own search, which is usually the current one. Confetti is hand-rolled (`composables/confetti.ts`).

**Ghosting writes a real step** (`GhostQuietApplications`), so it shows in history and stats. Main runs it
at startup (awaited, before the window) and hourly; its writes announce themselves like any other. Each candidate is re-read and written in its own transaction, so activity since the sweep's first read
counts and one failed write is logged without dropping the others or the push. The rule is `ghostDate` in `shared/ghosting.ts`: the application went out (a done applied,
interview, offer or counter step), its current status isn't over or an offer, nothing is dated today
or later, and the latest done step is `ghostedAfterDays` local days back. The step is dated that day, not
when the sweep ran. Null days turns it off; finished job searches are skipped. A reply after a ghost
makes the reply current, so it can ghost again later. Deleting the step dismisses it: a deleted ghosted step
dated on or after the computed day blocks a rewrite until new activity moves the day past it.

**Status icons are a folder, not a list.** `composables/icons.ts` reads `src/assets/icons/*.svg` through
`virtual:icons` (`config/iconsModule.mts`), one module of markup: an eager glob was ~2,000 dev requests that
held the window back ~40s. A component is made on an icon's first lookup and kept, not 2,002 at import, since
the module is in the entry chunk and runs before first paint. The data stays an object literal: as
`JSON.parse` of a string it read about 2 ms faster (4 against 6 in Node's V8), not worth an escaping layer.
The plugin rejects a root `<svg>` with anything but `viewBox`. The stored value is a basename validated as
`[a-z0-9-]{1,64}` and resolved by lookup; colors are validated `#rrggbb` because they go into a style
attribute.

**Timeline order is a stored `position`, kept in date order by the writes.** A computed sort can't put an
undated or dragged step at a chosen spot among dated ones, so the handlers give the placed step a fractional
key between its neighbours (see `data.md`), writing only that row.
Create and a changed date place a step before the first one on a later day (`dateSlot`), so creation order is
the default within a day; a new undated step goes last (`newStepSlot`), and "Add event" starts undated when
a step is dated after today, so a new event never lands in front of a scheduled one. Dragging (`MoveApplicationTrackerStatus`)
moves undated and same-day steps freely; a dated step dropped past one on another day, in either direction, has
its date cleared after a confirm (`slotKeepsDateOrder`), so dates never contradict the order. Stats and the
pay summary still read time (`statusSortKey`), not position.

**The summary card's timeline draws one connector for the whole row**, a `::before` at `--tw-marker-center`,
not one per step, so the line spans the card however few steps show. Its markers are the details timeline's
`TimelineMarker`.

**Date inputs round-trip through local midnight.** `toDateInputValue()`/`fromDateInputValue()` in
`statusDraft.ts`. `toISOString()` and `new Date('yyyy-mm-dd')` are UTC and shift the day by one.

**A step's time is a flag, not a guess from midnight** (sc-390). `eventDate` stays one datetime and
`eventHasTime` says whether its time of day was set. Midnight couldn't mean "no time": seeded,
imported and ghosted steps carry arbitrary times, and a midnight interview is possible. A separate
time column would have made every date rule (sorting, completion, ghosting) combine two columns. An
all-day step edited without a time keeps the time it was stored with.

## Calendar export

**Export only, no accounts** (sc-390). A one-event .ics or a provider's prefilled new-event page;
nothing is read back and nothing needs OAuth or a network call from the app. Provider APIs, a
subscribed feed (needs a hosted URL, so Cloud sync first) and OS calendar APIs were deferred. Updating
or deleting an exported event, and importing an invite, are out of scope.

**Main builds the .ics from the database**, by step id (`calendar:openIcs`), so the file it writes to
temp and hands to `shell.openPath` is never renderer text. The links are built in the renderer, since
they only reach the browser through the link guard. Both use `shared/calendar.ts`.

**The bulk export sends step ids, not a range** (sc-424, `calendar:saveIcs`). The renderer already
holds the Upcoming rule (auto-complete, passed times) in `eventsToExport`, so it picks the steps and
main still builds every event from the database. Main doesn't check the ids belong to the active
search: they are the user's own steps either way, and the file only goes where they pick. It always uses a save dialog: a many-event file is
usually imported into a web calendar, and opening one in a desktop client can create a new calendar.

**`SEQUENCE` is `objectUpdated` in Unix seconds**, not a counter. It rises with every edit without a
write per export, and an unchanged step re-exports with the same value, which is right. `UID` is the
step id.

**Times go out in UTC** (`Z`), so the file needs no `VTIMEZONE`; all-day steps use `VALUE=DATE` and the
local day. Duration is a column with a one-hour default, offered only with a time.

**The custom link is checked as a URL after substitution**, against a sample event on save and the
real one on click, and only http(s) passes, since it goes to `shell.openExternal`. `{startDate}`,
`{endDate}` and `{allDay}` exist because the UTC forms can't express an all-day event.

**The Outlook.com and Office 365 link formats are undocumented by Microsoft.** They follow the
[add-event-to-calendar docs](https://github.com/InteractionDesignFoundation/add-event-to-calendar-docs)
(`deeplink/compose`, `rru=addevent`, `startdt`/`enddt`, `allday`). If one stops working, check there first.

## Work search report

Proof of job search for an unemployment claim (sc-498, HOME-41 to HOME-48): `shared/workSearchReport.ts`
(what counts, the rows), `main/report/workSearchReport.ts` (reads, typst, save),
`typst-templates/report/work-search.typ`, `components/home/WorkSearchReportDialog.vue`.

**One generic report, not one per state.** States differ in how many activities a week they want
(Colorado: one verifiable a week, five recommended; most two or three; the strictest four or
five; a federal rule proposed in November 2026 would make five the floor) but their logs ask for
the same things: date, activity, employer with address, phone or site, person contacted, how
contacted, position sought, result. Sources: Colorado's "Track Your Work-Search Activities" log,
[Larimer County's summary of the Colorado rules](https://www.larimer.gov/ewd/information-unemployment-insurance-work-search-requirements),
the [Texas](https://www.twc.texas.gov/sites/default/files/ui/docs/work-search-log-twc.pdf),
[New Jersey](https://www.nj.gov/labor/myunemployment/assets/forms/work_search_record.pdf),
[Rhode Island](https://dlt.ri.gov/ui/worksearch/) and
[Washington](https://esd.wa.gov/sites/default/files/2025-11/ESD-job-search-log-251110%20Accessible.pdf)
logs, and [NELP's state comparison](https://www.nelp.org/publication/work-search-requirements/). So the
report carries those columns and counts per week, and judges no week against a quota: the quota is
the state's, and it changes.

**Weeks run Sunday to Saturday**, the benefit week states certify, unlike Home's Monday weeks. Every
week the range touches is listed, empty ones too, since a gap is what an audit looks for and the user
should see it before the agency does. The dialog opens on the week just ended, the one a claim
certifies. A range may span two years, Colorado's audit window.

**An activity is something the user did that has happened** (`isActivity`): any done step but Saved
(browsing counts nowhere) and the endings (rejected, ghosted, withdrawn are the company's answer or the
user stopping), which show as the row's result instead. Steps of no kind count: "Assessment" and
"Coffee chat" are the exams and networking the state lists name. Undated steps are left out and
counted in the dialog rather than dated by when they were logged: a log shouldn't state a day nobody
recorded. The count takes a step a date would make an activity (marked done, or unmarked with
auto-complete on), so "Give it a date" is always true. A step dated after today is left out even
when marked done.

**The result is where the application stands when the report is made**, not at the end of its
range, so a report for a past week shows a later rejection. A log's result column asks what came of
the contact, and the timeline's current step is the one answer the app holds.

**The row's words are fixed per kind, not the user's status text**, so an agency reads "Application
submitted" whatever the status is called; the user's own name for the step goes under it.

**"How contacted" is what the user recorded on the step** (sc-500, `shared/contactMethod.ts`), else
only what the record shows ("Online" for a listing or step with a link), else an empty cell to fill in
by hand: a guess would be a false statement on a document sent to a state agency. The fallback is
worked out when the report is made, not saved as a default, so a link added later still counts and an
unrecorded step stays unrecorded.

**The employer's phone is a column on the company**, typed by the user, not taken from a contact: the
logs ask for the employer's number, and a contact's already prints under "Person contacted".

**Activities with no application are their own model on the search** (sc-499, `jobSearchActivity`),
not steps on a stand-in application: they have no listing, position or result, and as fake
applications they would count in every stat. They show on Home in their own card and in the report
only, not on the week board, the goal or the stats, which are about applications. Their types follow
Colorado's log (Job Board, Referral, Networking, Reemployment Service, Skills Development) split the
way people say them. In a row the event or service takes the employer column, as Colorado's log puts
"Networking Event Name & Location" there, and the notes print under the type, since the logs ask what
was done or learned; Colorado's "Skills Developed" goes there rather than in a field of its own.

**Main builds it from the database for one job search**, like the .ics export, so the file is never
renderer text; the dialog counts with the same shared function. It reads only the companies, offices
and contacts of the applications listed, and the search's own logged activities.

**typst alone renders it, with the rows as data** (`compileTypst`): the template reads `report.json`
from its root, a temp folder removed after the save, so no user text is typst source. A file rather
than `--input`, since a long report would pass Windows' command line limit. Every string in it is
display text built in `buildWorkSearchReport`, so the template only lays out.

Not built: reporting across job searches.

## Board

The page's second view (sc-800, APPS-BOARD-1 to APPS-BOARD-20): `ApplicationBoardView.vue` (header, columns,
modal), `ApplicationBoard.vue`, `ApplicationDetailsModal.vue`; `pages/ApplicationsPage.vue` picks between it
and `ApplicationListView.vue` and keeps what both need (add, import, the leave guard).

**Only one view is mounted.** Hiding the list would leave its tabs' details alive behind the board, and the
modal would then be a second details pane on the same application, each with its own draft. So the switch
settles the list's unsaved edits like a page leave and unmounts it. The choice is per machine, like the
collapsed list.

**The columns are the status checklist** (`currentStatusOptions`, shared with the header), so the board and
the filter can't list different statuses, and unchecking a status removes its column. A hidden status keeps
its column while a shown card sits at it, since a box is unchecked when any application at its text is
hidden, not only when all are. Applications with no current status, which the filter never hides, get a
column of their own rather than being left off.

**A drop changes the timeline; nothing stores a column** (`BoardDropDialog.vue`). A column is the current
status, which is read off the timeline, so the only way to move a card is to make that status current. A
drop opens the timeline's own event form filled in for the column (`completed: true` so it is current with
auto-complete off, like the Saved step; dated today, or undated when a step is dated later, since a dated
event is slotted before those and would not be the current status), since an interview wants its time and an offer its details, and
writes through `createApplicationTrackerStatus` like the editor's Add. So it is undoable, celebrates an accept
and can be ghosted from. Only the event's own failure keeps the dialog up: what follows it (a typed status
kept as an option, the resume marked sent) reports to the board instead, since the form left open after the
event was written invited a second one. "Don't ask again" (`boardQuickDrop`, per machine) writes
that same draft unseen, for people who use the board like a ticket system; the header's switch is the way
back, since the checkbox goes with the dialog.

**A drop back onto Saved or Applied offers to remove what came after** rather than adding a second
"Applied" at the end, which reads as applying twice and leaves the interview in the history of an application
that is not at one. Only those two kinds: a later status met twice (a second interview) is a real new event.
Adding one at the end stays a choice, for someone who did re-apply. The removal is
one channel (`applicationTrackerStatus:deleteAfter`), so a failure leaves the timeline whole, and its undo another
(`restoreAfter`), all or none as well. The dialog sends the ids of the events it counted, and main refuses when
those after the step are no longer exactly them: the CLI or the ghost sweep can add one while the dialog
is up, and it would go without the user having seen it.

"No status" takes no drop, since no step puts an application there. A status that is no longer an option
gives its event the kind of the step it was found on.

**The modal is the details pane, not a copy of it**, with one slot for its close button, so every section
edits as in a tab. It closes like a tab (`composables/settleEdits.ts`, shared with the tabs): the
Save/Discard/Cancel prompt, or a silent save with `saveEditsWithoutAsking`. Not the form modals'
"Discard changes?" (`renderer.md`): that rule is for a form whose Save creates something, and here Save
writes an application that exists. The details' own Escape handlers (event form, new question) prevent the
key, so the modal only closes on one nothing inside used. A click outside closes it from script, not `closedby="any"`:
Chromium may not let a page refuse that close, which would skip the prompt. It handles "Save application", Undo and Redo
itself, since the page's shortcuts are off while a dialog is open and a step deleted by mistake would
otherwise stay gone until the modal closed.

**The board doesn't touch the tabs.** A card opens the modal and the stored layout stays as the list left
it. Home and a company page still focus the application's tab, and also set
`tabs.requestedApplicationTrackerId` for the page to take: focusing a tab that is already focused changes
nothing a board could watch. An undo's reveal doesn't set it: it runs on any page (Home's follow-up), where
the request would wait and open the modal on the next visit, and on the board the card moving shows the change.

**Column order is the board's own, per machine** (`boardColumnOrder`, status keys), not the status options'
`sortOrder`. Moving the options would reorder the checklist, Settings and the status picker on every
machine from a drag on one board, and a status that is no longer an option has no `sortOrder` to move. The
whole list is saved on a move, hidden statuses included, so a column unchecked today comes back where it
was; one added since goes after the status it follows in the checklist (`orderStatuses`). Saved keys that are no
status here now are kept too, since a status that is no longer an option may be on another job search's board. The grip takes
Left and Right, so reordering isn't mouse-only. The landing place is a bar in the gap, not a
column-sized opening: an opening moves the columns under the pointer, so the place it marks shifts as it
is aimed at, which made it hard to hold. The drag's picture is a copy of the column on a solid backing:
Chromium drew the see-through column itself together with the columns beside it.

**A drag near the board's edge scrolls it** (`onBoardDragOver`), for cards and columns alike. A native drag
takes the wheel and the scrollbar away, so a column out of view was hard to reach. It steps on animation frames rather than on `dragover`,
which stops firing as often once the pointer is still.

**The board zooms with CSS `zoom`, not a transform or smaller text** (`boardZoom`, per machine). `zoom` lays
out again, so at 70% more columns fit the page and the scroll boxes keep the right extent; a `scale` would
shrink the picture and leave the layout as wide as before. Fixed levels rather than a slider, so a step is
one click and the wheel can't land between two. The header stays at full size, since it is the page's, and so
does the modal, which is the details pane. The drop dialog sits beside the zoomed element, not in it: a top layer
dialog still takes its parent's zoom, and above 100% its buttons ran off the window.

**The switch between views is `out-in`**, a fade each way, because only one view may be mounted: a
cross-fade or a card-to-column morph needs both at once, and with both mounted an application's details
would exist twice.

**The tour picks the view, whatever the choice** (`demoView`, set by each stop's reveal): its stops point at
the cards column and the details pane, and one shows the board itself rather than describing a switch the
user would have to find, with the example's applications already spread over the columns. It comes after
the event stops, which have just moved an application from Saved to Applied, the thing a column shows. The
user's own choice is never written, so it is back when the tour ends.

Not built: moving a card from the keyboard, reordering cards within a column, and hiding a column other
than through the status filter.

## List and details

**The details pane reads first, edits on request.** `ApplicationOverview.vue` shows the listing's facts off
the drafts in a few lines; the form (`JobListingFields` without title and description) opens in its place from
"Edit details" and closes on Done, Cancel, Save or Revert, so the page is mostly things to act on (timeline, notes,
people, documents) rather than inputs. Sections share `ui/PaneSection.vue` for one header style. The body is a
`@container` grid: one column, or a 22rem side column for People and Documents from `@5xl`; below that the
column wrappers are `display: contents` and `order-*` interleaves the sections.

**One listing form, two callers.** `JobListingFields.vue` is the Add modal's and the details pane's form; the
modal swaps in its reading url field through a slot, and both put a `CompensationEditor` in the `pay` slot.
Columns follow the container (`@container`), not the window. The details pane saves the stated package through
`updateJobListing(listing, pay)`, one `jobListing:saveWithPay` transaction, so a refused listing (its company
deleted in another view, say) leaves the pay as it was.

**One compensation editor, fed a draft.** `CompensationEditor.vue` edits a `CompensationDraft` in place; the
caller converts with `compensationFromDraft`. Figures are typed in whole currency and percents ("150k" reads),
not hundredths and basis points. Each row shows one measure (amount, percent, count, unlimited), and only that
measure's fields are written, so switching measure drops the others. A row with no figure writes every figure
field null, period included, and a count writes no period, so defaults the row doesn't show never reach the
model.

**The applications header filters by current status, an exclude list.** `composables/applicationFilter.ts`.
A tracker's status is its last step in timeline order that reads as done. Statuses match by lowercased text,
since an event copies its preset; excluding means a new status shows without opting in. The default hides
by kind (`endedByCompany`: rejected, ghosted), so a "Rejected" renamed "Declined" stays hidden. A checkbox
toggle overrides kind for that text only, so the kind rule still covers statuses in other job searches
(the filter is shared). A box reads the kinds on the applications at its text, not the option's, since
steps keep the kind they were picked with; any hidden one leaves it unchecked. The filter never moves the tabs. Last Update is the newest `objectUpdated ?? objectCreated`
across the tracker, listing, pay packages and steps (a deleted step leaves no trace); main dates the steps (`stepsUpdated`, `data.md`). Pay sorts by the summary package's cached yearly max,
ranking only pay in `payCurrency` (the user's, else the most common), as there are no exchange rates; pay in other
currencies follows unranked, before no pay. Upcoming by the soonest dated step from the start of today, done or not;
Pros/Cons by the score, rule matches included (the list passes them in, since `filterApplications` has no store).
Missing values sort last in both directions. Session-only, in the store. The header goes compact (search stays,
filters move to a second row behind a toggle) when the full row overflows, measured rather than a breakpoint, since the filters'
width follows their labels.

**Auto pros and cons are rules matched live, never stored on the application.** `proConRule` is user config
like the status options; `prosConsFor` evaluates every rule against a tracker on render, so editing a rule
changes every application and a listing edit shows at once. Only the user's own items (`applicationProCon`,
owned by the tracker) are rows. Weights are 1-5; the score is pro weights minus con weights. Missing data
never matches (no pay is neither over nor under a threshold), except `noBenefits`, which is about the
listing saying nothing. Pay compares the summary package's cached yearly max only when it is in `payCurrency`, since a rule's
amount has no rates to other currencies; benefits are read off every package, since an offer often restates only pay.
A condition is JSON, normalized on write and read; an unreadable one maps to null and never matches. Like
favorites, pros and cons don't move Last Update.

**A card reads the shared clock itself and keeps what it showed when a tick changes nothing** (`composables/now.ts`).
Passed down as a prop, the time redrew every card and timeline each minute and on every window focus. Now a focus
within the minute shown is skipped, and what reads the time (the filtered list, the board's columns, a card's pay
and counts, a timeline's steps) hands back its old value when the new one is the same, so only a card whose text
changed is redrawn. The list and the sort score through `prosConsWeighed`, which skips the titles. The Add and
Import dialogs are built when first opened and then kept, not unmounted on close, so a close never cuts their
own closing short. Import stays in the page's chunk: Settings imports it too, so a chunk of its own saved little
and a failed load would have left the Import button dead.

**Favorites are a flag on the tracker, not a rating.** A 1-5 interest scale was planned (sc-49) and dropped
for a star the list can filter to. It has its own channel, `applicationTracker:setFavorite`, which skips
`objectUpdated`, so starring doesn't move a card in the Last Update sort. The row's sync `version` still
moves (`data.md`), so sync ships the star.

**Application questions are rows on the tracker, not documents** (sc-429, `applicationQuestion_table`). An
answer is a few hundred characters pasted into a form, with no render, look or history worth a folder, so
it lives with the application like pros and cons and is hydrated on it. Both the details pane and the
resume page edit it through `composables/questionDraft.ts`, which saves on a pause rather than on a Save
button (an answer has nothing to submit) and takes an outside change only when nothing is waiting.
- The limit is off by default (`characterLimit` null). Counting is UTF-16 units (`text.length`), the same as
  `maxlength`, which is what most application forms enforce; a form that counts code points would read an
  emoji as one where this reads two. The answer is stored untrimmed, since spaces and line breaks count.
- "Block" is `maxlength` on the textarea, so the browser stops typing and cuts a paste. It never truncates
  text already there: an answer switched from highlight, or written by the AI, stays over and shows red,
  since cutting it would lose words the user can't get back.
- The highlight is a mirror div behind a transparent textarea with the same box metrics, both sized by
  `field-sizing: content` so they grow together. Past `max-h-[60vh]` the textarea scrolls and the mirror
  copies its `scrollTop`, so they still can't drift. A contenteditable or Monaco would mark
  the text directly, but the answer has to be plain text, and the details pane loads no Monaco.
- No undo for edits: they save as typed, so each save would be an undo entry. Create and delete have undo.

## Listing import

**A pasted listing url is read in main into a `ParsedListing` (`shared/listingImport.ts`), without AI.** Main
because the renderer's CSP and CORS block the requests. Cancels go by a renderer-picked request id, since an
AbortSignal can't cross IPC; a cancelled read resolves null.

**Structured data first, site parsers only where it is missing.** Layers by priority, merged per field (first
non-null wins, except pay; see below): a board source in `sources/`, the page's schema.org `JobPosting` JSON-LD, heuristics on the
page text, then pay and onsite days read from the chosen description. JSON-LD alone covers most boards
(Google for Jobs requires it), so a source exists only for what it lacks:
- Greenhouse: no JSON-LD; the public board API has everything, pay included, so the page isn't fetched.
  A job on the company's own site (`?gh_jid=`) renders in an iframe that the page trim drops, so that page
  is read only for the board slug: from its Greenhouse links, then the domain's name. Job ids are global, so a
  wrong slug 404s rather than finding another company's job. With no slug found, the page is read generically.
  EU boards use the same `boards-api.greenhouse.io`: `boards-api.eu.greenhouse.io` has no DNS record.
- Lever: JSON-LD lacks workplace and pay; the postings API has them.
- LinkedIn: never read (sc-829). Its terms ban automated reading and it blocks the app's requests, so
  `readListing` and `readSentPage` refuse its hosts before any request, for every caller, and the Add modal says
  why instead of offering Retry. There is no "read anyway": the terms bar that too. It had a source until then,
  over the signed-out guest posting. A tracking link that redirects there stops before the request: listing reads
  follow redirects one at a time (`onRedirect` in `http.ts`), since fetch can't be stopped between them.
- Jobright: JSON-LD gives workplace only when remote, one location of several, and some titles a "[Remote]"
  prefix; the page's `__NEXT_DATA__` has all three, plus the company's site (`companyResult.companyURL`),
  which deleted listings keep after their JSON-LD is gone. Its description is Jobright's rewrite, not the original,
  with a company blurb appended that is cut. The original posting's url shows only to signed-in users, so
  it isn't followed. Pages need no sign-in.
- Workable, ADP Workforce Now, Flo Recruit: the page is an empty shell with no JSON-LD, so only the JSON API its
  own script calls is read. None is documented, so a change there breaks the read. Workable needs a second call for the
  employer's name. ADP and Flo Recruit name no employer (Flo Recruit has a url slug, `eversheds-sutherland`), and it
  stays empty rather than guessed. ADP answers a closed job with 200 and no title, which reads as gone.
- Avature: no JSON-LD, but the facts are label and value pairs in template classes shared by every employer.
  Labels are the employer's own, so they are matched by wording. A site on the employer's own domain isn't recognised.
- Workday: JSON-LD names the legal entity with a numeric code ("2100 NVIDIA USA"); the code is stripped.

The company's site comes from JSON-LD `hiringOrganization.url`, then `sameAs`, skipping social and
Crunchbase profiles and any link on the board's own host. It is used only for a company Add creates, never
to overwrite an existing company's url, since the board may be wrong about which company it is.

**Seniority comes from a stated level, then the title; travel from the prose.** A board's level label
(a short JSON-LD `experienceRequirements`) ranks with its layer. JSON-LD
`occupationalCategory` is not read: it names a field ("Executive Assistant", "Management Occupations"), and
it would outrank the title. The title is read last, below the AI, and the description never is: "work with senior engineers"
is not a level. In titles, "Manager" and "Executive" don't count (a Product Manager or Account Executive is an
individual contributor), and "Staff" only beside a tech role word, since a Staff Accountant or Staff Nurse is
an ordinary rank. The labels "Mid-Senior level" and "Associate" span levels, so they read as null and the
title decides. JSON-LD has no travel field; a stated range keeps its upper bound, the most it can ask.
Travel patterns only allow a short list of words between "travel" and the percent ("up to", "approx.",
"domestic"): a looser gap read "Travel Nurse - earn 20% more" as 20 and "100% remote no travel" as 100. When
several figures match, the first one in the text wins.

`normalize.ts` maps every spelling to the app's values and reads anything it doesn't recognise as null.
Dates are local midnight of the day the site wrote; "1 week ago" counts back from now. Location is one
free-text column, several places joined with `; `, as boards write it.

**Pay is read as a whole package, merged per kind.** Every layer returns a `NewCompensation`; base pay,
its currency and hours come from the highest layer that has them, and every other kind from whichever layer
names it first, so a board's salary and the prose's benefits both land. Structured units take any period;
in text, one-time pay and a lone weekly, monthly or daily figure (too often a stipend) read as null.
`parsePayText` runs over whole page text, so it skips ranges that are funding ("$50-$100 million"), side pay
("Referral bonus of $500 - $1,000") or a "401(k)", and prefers a range after a pay word, then one with a unit,
over the first. "Up to $X" is a max with no min. Dots are thousands only for EUR and BRL.
A listing with several regional ranges still fills one, and nothing judges whether it fits the job's place: the
location is free text, and a wrong guess would hide the right range. `payNotes.ts` keeps the range's heading and
the other ranges in the base pay's notes instead (sc-813). It takes only ranges close by and worded as pay, since
a page also has deal sizes and related jobs' pay. A board's own figure (JSON-LD, Lever) gets the text's notes only
when the text's best range is the same figure; otherwise the notes could be about another one.
`payExtras.ts` reads bonus, equity, benefits and hours off prose (description, JSON-LD `jobBenefits` and
`incentiveCompensation`). It names a kind only by unambiguous wording ("RSUs", never bare "equity", which is
as often "pay equity"; lowercase "commission" so the EEOC doesn't match) and gives it a figure only across
filler words, so "$120K plus bonus" stays a bare bonus. A kind with no figure still becomes an item, which
the estimate reports as a warning. A figure is tried only against hits within the 40-character gap: `fromPage`
runs it over the whole page on main, and every figure against every hit took 12-65s on a 2MB pay-dense page,
now 60ms (sc-213). So the page text needs no cap past
the fetcher's 2MB, which could only risk dropping the listing's own pay.

**The modal fills only what the user hasn't changed.** A field still empty or still holding the last fill
takes the next one; the pay editor counts as one field, compared by what it would save. Everything read is
shown, so changing the url keeps what was filled, as a typed field would be. A parsed company name selects an existing company (case, punctuation and legal suffixes
ignored, `shared/companyName.ts`) or waits in the picker's box. A name left in the box on Add is matched the
same way, and only created if nothing matches; a failed Add deletes the company it made.

**Descriptions are stored as markdown.** `toMarkdown.ts` converts the trimmed HTML as the last step of
`readListing`, so every layer and heuristic reads HTML. A small converter rather than turndown: the input is
only `cleanHtml`'s tag set. Line breaks are bare newlines (the renderer sets marked `breaks`); `<pre>` becomes
prose, since its whitespace is already collapsed; a table with one column or block content in a cell is
layout and is unwrapped. The details form shows the description rendered, with Edit for the textarea.

**Trimming.** `node-html-parser` with `parseNoneClosedTags`: without it an unclosed tag (any truncated page)
parses in quadratic time and loses `<body>`. `header`/`footer`/`aside` are dropped only outside sectioning
content. A `<form>` is dropped unless it holds the page's `<h1>` (Greenhouse puts its application form on
the page; old ASP.NET pages wrap everything in one). EEO questions outside a form are kept on purpose: a
fetched page holds the questions, never the user's answers. `<pre>` is parsed as markup, not the library's default raw
text. Pages decode by the header's charset, then a `<meta>`, then UTF-8. `parseHtml` first writes the
table end tags HTML lets pages omit (the parser would nest each `<tr>` in the cell before it), and reads any
element over 200 levels deep as text, since `render` and `toMarkdown` recurse per level. A read that fails
after the page arrived says "Couldn't read that page", not "Couldn't reach that page".

## Spreadsheet import

**Main reads the file and does every parse; the renderer only sends choices** (`src/main/import/`, sc-68). The
path comes from the dialog and stays in main: `import:openFile` keeps the parsed sheets under a token, and
preview and commit name the token, sheet, mapping, status choices and target search. Commit reruns the
normalizer rather than trusting the preview, since IPC payloads aren't trusted. The token is dropped on
commit or when the dialog closes. The channels are window-only, so the CLI has no import. A dropped file
comes over as its name and bytes (`import:openDropped`), not a path (`webUtils.getPathForFile`), so the
renderer still can't point main at a file the user didn't hand over.

**One `ImportSession` per token holds the sheets, the rewrite, the listing reads and both runs' stop handles**
(`src/main/import/session.ts`, sc-359), so `CloseImport` stops and drops them in one place. A run keeps its
session object, not the token, so one that ends after the close writes to the dropped object instead of
bringing the token back.

**The dialog is a pure reducer plus a composable** (`importWizardState.ts`, `importWizard.ts`, sc-359), like
the interview. A rewrite or listing read runs only while its own step shows, and every run, preview load and
mapping suggestion carries an id, so an answer the wizard has moved past (Back during a rewrite, a newer
preview) is dropped by id rather than by comparing file tokens. The run state sits on the wizard, not inside
its step, since later steps read the rewritten rows and Back shows the result again.

**Listing reads during import are cached by url under the token** (sc-165), so a changed mapping, a rewrite
or a second run reuses them, and preview and commit apply them only when `choices.readListings` is set.
Spacing and the 429 wait are the site queue's (`main/http.ts`, see structure.md), per request host rather
than per row, since one read can hit a board's API and its page; the import only asks it to wait out a 429
rather than fail, and gives each request its own timeout from when it leaves the queue.

**SheetJS is vendored as `deps/xlsx-0.20.3.tgz`.** The npm registry copy is stuck at 0.18.5, which has known
CVEs, and npm 12 refuses remote tarballs, so the CDN tarball is checked in and installed as a `file:`
dependency. Dependabot won't track it: upgrade by replacing the tarball. A csv is read with `raw`, so its cells
stay text ("$120k", "2026-05-03") for the normalizer; workbook date cells come back as local midnight.

**The header aliases in `shared/applicationImport.ts` are the export format too:** each field's first header
is what Data Export (sc-67) writes, so an export imports cleanly.

**Pay accepts bare numbers here.** The column is known to be pay, so "120000" or "120k-150k" read through
`payFromNumbers` (period by size); text with a symbol or code tries `parsePayText` first. Pay with no currency
takes the user's currency setting when it is saved, so pay sorts and matches with theirs.

**Travel and seniority read like their listing fields** (sc-423). Travel accepts a bare figure ("25", "up
to 25%") since the column is known to be travel, then falls back to `parseTravel` for prose. A
percent-formatted workbook cell (in any column) is read as its shown text, since its raw 100% is 1, the
same as a plain 1.
Other numbers below 1 are scaled as shares, since a csv or the AI rewrite writes 25% as "0.25".
Seniority goes through `mapSeniority`, which also reads a bare "Staff" label as the level (only titles need
the tech-word guard); a value it can't map is kept as written, as the open-text column allows. A listing
read fills both when empty but never triggers a read for them: few sheets have the columns, so nearly
every row would be read, at 2 seconds a request per site.

**The user picks the header row and the first data row**, since trackers often put a title or an example
row above the data. The defaults are the first non-blank row and the one after it. Only the first 20
non-blank rows go to the renderer, enough to pick a header from.

**`test/main/import/fixtures/clean/` holds one committed file per format** (csv, xlsx, ods), read end to end by
`fixtures.test.ts`. `generate.ts` wrote them; rerun it only to change their content, since the point is
fixed bytes across parser changes and SheetJS upgrades. The xlsx and ods are SheetJS-written, so they don't
prove files from Excel or LibreOffice read the same; add a real export beside them when one is handy.
`messy/` (from `generate-messy.ts`) holds trackers for trying the AI rewrite by hand:
combined role and company cells, statuses in free text, section and total rows. No test reads them.

**AI help is two one-shot jobs on the same token** (sc-164, `src/main/ai/importAssist.ts`). "Suggest
mapping" sends the header and 20 sample rows and fills the dialog's selects; the user still confirms them.
"Rewrite rows" sends every row in batches of 50 on one session and turns each reply into cells in
`IMPORT_FIELDS` order, kept beside the token. `choices.rewritten` makes preview and commit read those
through `readImportRow` with an identity mapping, so the AI's values meet the same normalizer, statuses
and duplicate checks as a cell, and nothing is written before the user confirms. A rewrite remembers the
sheet and row range it came from and is refused for others. Cells over 300 characters are cut in the
prompt; the reply copies them whole with `{ "column": n }` rather than echoing them, which also keeps
dates and numbers as their cell types. A stop or a CLI error keeps the batches done.

**One transaction per row.** A bad row fails alone. New status options are created before any row; a new
company is created inside the first row that names it and reused after that row commits, so a failed row
leaves no company behind.

## Data export

Applications, companies and contacts for use in a spreadsheet (sc-67, SET-115 to SET-119): `main/export/`
(`dataExport.ts` reads and saves, `exportTables.ts` the columns, `exportFiles.ts` the bytes, `workbookStyle.ts` the
colors), `components/settings/DataExportDialog.vue`. A backup (data.md) is the copy to restore from.

**Headers and type names are English in every language**, since the import matches English only. `exportTables.ts`
takes the shared fields' headers from `IMPORT_FIELDS`, and a test maps them back.

**The status is the current one, not the timeline.** Steps don't fit one row per application.

**Pay is in the file twice**: as numbers to sort and sum, and as one "Pay" text the import reads. The text is
unformatted ("120000-150000 USD / year") so it doesn't depend on the format locale.

**SheetJS writes the workbook and `workbookStyle.ts` edits its XML.** The free build writes no fills, frozen rows,
conditional formats or dropdowns, and a second spreadsheet library for those wasn't worth it. Each edit throws when
the XML it expects is missing, so a SheetJS upgrade fails the tests rather than losing the styling. Status colors are
conditional formats, so they follow the dropdown. Its options are on a hidden "Statuses" sheet, since a list written
in the rule itself stops at 255 characters.

**A csv marks text that would run as a formula with a leading '.** Listing text comes from websites. The import drops
the mark. The csv has a BOM, without which Excel garbles accents.

**Known gaps:** pay in a currency the import doesn't read (`CODE` in `listing/pay.ts`, so JPY) and one-time base pay
export but don't import, and pay with only a minimum comes back with it as the maximum too. An
application with an offer exports the offer's pay, which the import saves as the listing's. Status history, work experience, the journal and resumes aren't
exported.

**Origins have their own name table** (`ORIGIN_NAMES` in `shared/applicationImport.ts`), apart from the type
names: the column is the user's own text, which may spell an employment type or a contact method ("phone") and
must export as typed. The import reads those names and the Origin field's own labels.
