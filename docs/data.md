# Data

The database and the models. `db-model-changes.md` is the checklist for a schema change.

**Timestamps are ISO text in SQLite, `Date` in the API.** Converted only in `mappers.ts`. `Date` survives IPC
via structured clone. IDs come from `$defaultFn(randomUUID)`, so rows inserted outside the app get none,
except natural-key rows, below.

**Sync's stamp is `version`, not `objectUpdated`** (sc-330, `db/version.ts`). `objectUpdated` is the UI's
"last edited" and the Last Update sort, so a favorite and the offer celebration skip it on purpose; sync
keyed off it would never ship those. Every synced table (all but `deviceSettings`)
has `version`, filled by Drizzle on every builder write rather than by the write helpers, so no handler can
forget it; raw SQL bypasses it and reads `''`. Making `objectUpdated` the sync stamp instead would have had
the Last Update sort know which writes count. Mappers drop it, so the models and renderer never see it.

**Every stamp comes from one hybrid logical clock** (sc-329, `db/clock.ts`). Sync merges by last writer wins,
and two laptops' wall clocks drift by minutes, so raw wall time would lose the edit made second on the slower
one. `version` is `<ISO wall>-<4-hex counter>-<device id>`, sorting as plain text: the wall never goes back,
the counter orders stamps within a millisecond, and the device id breaks a tie between laptops. Receiving
another device's stamp moves the clock past it, so a later edit sorts later whatever the walls say. ISO
columns (`objectCreated`, `objectUpdated`, `objectDeleted`, `eventDateSetAt`, the fetched-at columns, the
prompts' "today") read the same clock's wall through `nowIso()`/`nowDate()`, which spend no counter; lint
bans `new Date` and `Date.now()` in `main/handlers`. Timers and cache ages (`purge.ts`, the source switch,
the PDF sweep) stay on the wall, since they measure elapsed time, not order.
- The last reading persists as the newest `version` in the database (`startClock`, after the migrations),
  not in a file: every row write stamps one, so there is nothing second to keep in step. A copied database
  only moves the clock forward.
- A remote stamp over `MAX_DRIFT_MS` (1 hour) ahead of this laptop is refused (`ClockDriftError`): taking it
  would push every later stamp that far ahead. Within it, the clock runs ahead of the wall until the wall
  catches up, which shows as an edit time a little in the future.
- `scripts/seed.ts` has no install, so it stamps with a fixed seed device id.

**Rows unique on a natural key get their id from it** (sc-332, `db/naturalIds.ts`): skills, application
contacts and references, journal tags, as uuid v5 of the normalized key. Two devices adding "React" offline then make the
same row, and sync merges fields instead of breaking the unique index. Re-adding a deleted one revives its
tombstone as just added (a new `objectCreated`), since the primary key refuses a second row; undoing the old
delete afterwards is a no-op. A skill rename is a new key, so a new row, repointing nothing since tags name
skills as text. The partial unique indexes stay as a backstop for raw inserts. Owned-slot uniques (a
tracker's listing, pay slots, document links) are one-owner relations, not natural keys, and keep random ids.

**Deletes are soft, until the purge.** Handlers stamp `objectDeleted`. Reads, updates and deletes exclude stamped rows via
`notDeleted(table)` (SQL builder) or `NOT_DELETED` (relational queries, including inside `with`). Updating a
deleted row throws `not found`; deleting twice returns `false`. Nullable relations to a deleted row read
null. The required `applicationTracker.jobSearch`/`jobListing` relations are not filtered where a read
follows them, which is safe because both cascade to or with the tracker.

**Every committed write announces what it changed, on one channel** (sc-351, `db/changes.ts`). Triggers log
each inserted or updated row into `change_log`, and `writeTransaction` drains the log before it commits, so no
handler reports its own writes and none can be missed: window, CLI and the ghost sweep alike. Each row is named
by the record the renderer re-reads on its own (`CHANGE_TABLES`), walking `OWNERSHIP` up from pay and journal
entries; a package nothing points at yet is dropped, since linking it is a write too. A tracker's parts
(listing, steps, pros/cons, questions, documents, contacts) are change tables of their own (sc-451), so editing
one doesn't re-read the tracker; parts written with their tracker are folded into it (`foldIntoTrackers`),
so a tracker create, delete or restore names only the tracker. A journal
entry with no job is the one owned row that may have no owner, so it is announced as `journalEntry`
(`UNOWNED_CHANGE_TABLE_OF`) and the renderer keeps those in a list of their own (sc-376). A moved entry
is announced only by the list it joins, so re-reading a list drops its entries from every other one
(`claimEntries`). Restoring a company also names the contacts, jobs and listings that point at it (`logUntouched`,
sc-832): while it was deleted they read no company, so the renderer can't match them to it. Restoring an office
names its listings for the same reason; a listing left reading none would write that on its next save. A delete needs none,
since what it holds still shows the company or office. The log and
triggers are recreated after the migrations on every start, not in a migration, because a migration that
rebuilds a table drops its triggers. No delete triggers: deletes are soft. Main batches announcements for 50ms
with the watcher's folder changes into one `data:changed` (`main/app/changes.ts`).
- The renderer re-reads only what a push names (`applyChanges` in each store, queued one push at a time in
  `store/app.ts`, and held until the first load lands): the ids written, plus the journal rows showing a changed company or contact. Rows
  the api no longer returns are dropped, new ones added. Small lists (skills, statuses, rules) reload whole.
- Actions still update their own store from what their call returns, so an awaited action shows its result.
  What the journal holds of another store's row (a company's name) waits for the push; there are no
  cross-store patch helpers.
- **The application store holds one map per table, not hydrated trackers** (sc-357, `store/applicationTables.ts`):
  trackers (listing their children by id, in the api's order), listings, pay, steps, pros/cons, questions,
  documents and contacts. `applicationTrackers` joins them back, reading companies from their own store, so a
  company or search push re-reads no tracker; a tracker whose search isn't held is left out. Each
  joined view is cached on its row and rebuilt only when a part has a new identity, so the same rule as
  `reconcile` holds. Views are frozen, since a write into a cached view would never reach the tables: write
  through an action, and in tests seed with `seedApplicationTrackers`. The api still hydrates, since the CLI and
  main read trackers whole, but only a `CompanyRef` of each listing's company and the search's id (see API return shapes). The journal still holds company copies; normalize it the same way if it grows.
- The push follows the window's own writes too, so most re-reads match. `store/reconcile.ts` keeps every part
  of the held copy that matches and gives only changed parts a new identity, so a matching re-read changes
  nothing on screen. It never writes into the held copy, since a draft may point at its parts.
- Part ids are re-read in one `applicationTracker:getParts` call: the asked rows still live, plus each owning
  tracker's ids of those kinds through the tracker read's own `with` clause, so order and filtering can't drift
  from a whole read. Deleted rows still name their tracker, which is how it learns to drop them. The store
  swaps in those rows and lists only (`placeTrackerParts`), skipping trackers the same push re-reads whole, so
  the tracker row (but for a new `stepsUpdated`) and its other lists keep their identity. A listing is re-read with `jobListing:get`.
- More than 25 trackers, companies, searches, experiences or contacts in one push (an import) reload that list
  whole instead of one read each. Listings keep a read each: their only whole read is every tracker hydrated,
  which costs more than that many single rows.
- A created company is read back alone, since a whole re-read gave every company a new identity and so rebuilt
  every joined tracker. It goes last in the store: `company:getAll` is unordered, so no other place was promised.

**A restore is the delete in reverse.** `restoreDeleted` clears the row's stamp and every owned row carrying
the same moment, so a row deleted on its own earlier stays deleted. It refuses when an owner is deleted.
A cascade's stamp comes from `nowIsoUnique()`, a millisecond past every reading the clock gave, since ISO
readings repeat within a millisecond and a child removed in the owner's own millisecond (a CLI edit then
delete) would otherwise come back with it (sc-554). That beats a delete-batch column: no schema change, and
every earlier delete stamp, whatever wrote it, is older, including across a restart (the clock resumes past
the newest `version`). `deleteOwnedAt` is the only way to start a cascade and mints the stamp itself, so a
new caller can't pass an ordinary one.
Steps go back after the step they followed unless dates now forbid it; `RestoreContact` brings back the
reference and application links its delete stamped, and `RestoreWorkExperience` and
`RestoreApplicationTracker` leave out links to contacts deleted since. Only undo calls the `*:restore` channels.

**Cascade is by ownership, not by reference.** A delete propagates only to rows it owns; `OWNERSHIP` in
`db/ownership.ts` is the full list and `NON_OWNING` names the foreign keys that deliberately don't cascade.
Application history outlives what it points at: deleting a company leaves listings, experiences and
contacts, which read the company as null. Cascades run in one transaction. A company delete can first move its
listings to another company (a duplicate's merge); it returns the moved ids, and the offices the move
cleared, so undo can move back only those still at the target, each to its old office. Contacts and experiences don't move: only applications were asked for.

**Every foreign id a write sets is checked live, in the same transaction.** SQLite's FK check only proves the
row exists, not that it's un-deleted. `assertLive(tx, table, id, label)` throws `AppError` otherwise. Foreign
keys are enforced (libsql sets the pragma) and indexed explicitly, since SQLite doesn't.

**Every write goes through `writeTransaction` (`src/db/index.ts`), one at a time.** libsql gives each transaction
its own pooled connection and the local driver is synchronous, so a write that lands while another transaction is
open can't wait (busy timeout just blocks the event loop) and fails with SQLITE_BUSY. Single statements count: one
that fails this way also leaves a lock behind that makes the next commit fail. Reads don't conflict. The write
helpers in `main/handlers/shared.ts` take only a `tx`, and `getDb()` is typed read-only (`ReadDb`) rather than
linted, so a write through an alias fails too. Tests arrange data with `writableDb()` from their helpers. Nesting
throws rather than deadlocking, so pass `tx` down.

**The database is in WAL mode** (sc-238). `runMigrations` sets it, and it is saved in the file, so every
pooled connection has it. A commit is one fsync instead of several: the demo seed went from ~3.0s to ~0.9s.
`synchronous` stays FULL. NORMAL would save a little more (~0.6s), but it is per connection and SQLite refuses
it inside a transaction, so it would take a statement before each write on whichever connection the pool hands
out next. `will-quit` holds the quit for `closeDb`'s checkpoint, since libsql closes connections lazily and
the process would exit first. A crash, `app.exit`, a quit during startup or a Windows logoff still leaves the
WAL, which SQLite replays on the next open, so anything that copies or deletes the file must take `-wal` and
`-shm` with it.

**One user action, one channel, one transaction.** A save that writes several rows goes to main whole
(`CreateApplication`, `workExperience:createWithEntries`, `workExperience:saveWithEntries`,
`jobListing:saveWithPay`, `applicationTrackerStatus:saveWithPay`, `applicationTrackerStatus:deleteAfter`) rather than the renderer looping one call per
row: a failure midway would leave half a save, and each call re-reads what it changed. Rows written in one
transaction can share a millisecond, so rows written together that must keep their order get a fractional order key (`shared/orderKey.ts`) rather than sorting by `objectCreated`. The resume import
still writes per row on purpose, so it can keep what saved and list what failed. Undoing a pay removal is the
open case: restore, then relink, deleting the package again if the relink fails, so only a crash between the
two leaves an unlinked package. A restore that takes the owner would close it.

**IPC payloads are not trusted.** Handlers list the columns they write rather than spreading the payload; a
raw payload could otherwise set `id` or `objectCreated`. Constrained values are validated in the handler and
rejected with `AppError`, never clamped. The table CHECK is the backstop.

**A value past its CHECK throws on read, naming the row** (sc-514, sc-707, sc-709). An enum column reads
through `oneOf`; every JSON text column has a `json_valid` CHECK (`jsonCheck`, `db/checks.ts`) and reads
through `jsonColumn`. Both throw with `table.column of row <id>` rather than read a default: read as empty, a
corrupt value would be saved back over the real data on the row's next write. Valid JSON of the wrong shape
still reads what it can, since the CHECK can't see shape and the normalizers exist to drop what a build no
longer knows (a removed shortcut action, a profile or research of another version, which the next lookup
replaces). A navigator folder's list is stricter (sc-508): anything but a list of keys throws, since the keys
are the folder's whole content.

**API return shapes.** `getAll*` returns `[]`, `create*` returns the new id, and both throw on failure. Only
`get*`-by-id returns `null`. Reads hydrate nested objects; writes take ids (`JobListing` has a `CompanyRef`,
`NewJobListing` has `companyId`). `New*` types are `Omit`-derived from the read model.
A listing's company and hirer hydrate as `CompanyRef` (`{ id, name }`, sc-194), not the whole row: every
tracker read carries one per listing, and the profile and research JSON grow without bound. A reader that wants
more (a logo, the profile for a prompt) reads the company itself: `companyOf` in the company store,
`GetCompany` in main, `company:getAll` in the CLI. The renderer's joined tracker hands the store's row as the
ref, so a rename shows without a re-read. `two-weeks apps show --json` and the apps edit outputs print the ref too.
A tracker carries only its `jobSearchId` (sc-475): the renderer already holds every search, and a whole copy on
each tracker was ~11KB of the 90-tracker seed's `getAll`. Readers wanting the name look it up (`jobSearch:getAll`
in the CLI, the search store in the renderer). `applicationTracker:update` takes `ApplicationTrackerUpdate`
(`id`, `jobSearchId`, `notes`, what it writes), built by `applicationTrackerUpdateOf` for the same reason as
`jobListingUpdateOf`: TypeScript lets a whole tracker through where the slim type is asked for.
No listing read carries its `description` (sc-474): it was ~16% of the seed's init payload and the largest
per-listing term with real 5-10KB descriptions, yet only the details pane, the job description tab and the AI
chats show it. They read it with `jobListing:getDescription` (`useListingDescription` in the renderer, which
keeps each one under the listing's `objectUpdated` so any edit makes it stale). `JobListingUpdate.description`
is optional and left out means the column is kept, so a write from a view that never loaded it can't wipe it;
the pane sends it only when the user changed it. A save that leaves it out carries the loaded text over to the
new stamp, so a title edit doesn't re-read it. Of the CLI's JSON, only `apps show` puts it back on the listing.
Steps and pay carry only the stamps some reader uses (sc-731): every step is in the init read, since each card
draws its whole mini timeline, so trimming beat loading steps on demand (~41KB of the seed's ~486KB). The rest
still earn their place: ids are sent back by edits, a step's `objectCreated` dates an undated step and when one
was logged, and the listing's package stamps date an edit the listing row doesn't record. Main dates the steps
instead (`stepsUpdated`, also on each `getParts` answer, since a step write re-reads only parts), and the .ics
reads a step's `objectUpdated` itself for `SEQUENCE`. Every read maps a step or package the same way, so a step
re-read alone matches the tracker read.
No more is trimmed for now (sc-734): what's left of the seed's ~435KB is fields readers use. A derived
`loggedAhead`, sending `objectCreated` only for undated steps, or dropping step pay's stamps each save a few
percent of a local IPC read and reshape types every reader shares; omitting nulls saves a quarter but turns null
into undefined across the tracker types. sc-486 projected a heavy user at 0.3-0.5MB of steps, so revisit,
starting with null omission, when a real profile's init nears 1MB.

**Each install has a device id in `userData/device.json`, not the database** (sc-336, `main/device.ts`). Cloud sync
will name every change by its device, so the id is made at the first launch, before the clock starts, long before
sync is on. A file keeps it per install: a database copied or restored from another laptop would bring that laptop's
id, so a missing file always gets a new one. A new id would split the install's history into two devices, so:
- A damaged file (unparseable, or no uuid) takes back the device on the newest `version` stamp (sc-519), which is
  why `createServices` reads it after the migrations. Only a database with no stamps mints a new one. Refusing to
  start was the alternative, but it strands the user over a file they can't fix and the stamps already hold the
  answer. The risk: a damaged file beside a database copied from another laptop, before any local edit, adopts
  that laptop's id.
- An unreadable one (any read error but ENOENT) fails startup rather than be overwritten.

Telemetry never sends it (`telemetry.md`); only its prefix reaches the renderer.

**Stored orderings are fractional keys, not integers** (sc-331, `shared/orderKey.ts`, the `fractional-indexing`
package). `applicationTrackerStatus.position`, `applicationStatusOption.sortOrder`, `compensationItem.sortOrder`,
`journalTag.sortOrder` and `journalEntry.position` are text keys that sort as plain strings (never `localeCompare`). A row goes between its neighbours without
renumbering them, so two devices moving rows offline each change only the row they moved, and last writer wins
on that row. Two devices inserting at one spot write equal keys: reads tie-break by id and nothing repairs them,
except that a row dropped between two equal keys also rekeys the later one (`keysInOrder`), since no key fits
between equals. A new option goes after every option's key, deleted ones too, so a restore can't collide. Pay
items still rewrite every kept row on save (their fields ride along), so a reorder there stamps them all.

**There is exactly one user, and one device settings row beside it** (sc-333). Each is pinned to `'singleton'`
by a CHECK. Startup makes both (`createSingletonRows`, after seeding, which wants an empty database) before
anything reads them, so `user:get` and `deviceSettings:get` never return null and no reader handles a missing
row; one missing anyway throws. The renderer's copies are null only until `initStore()`. `user` holds what follows the person to another
machine (profile, goals, ghosting, pay target, calendar, resume checks, prompt notes, the save and font
switches); `deviceSettings` holds what only means something here: local paths (resume folders), the AI
provider and its models (installed per machine), theme, shortcuts, the window's active search and the
telemetry consent. Cloud sync sends `user` and never `deviceSettings`: sync moves whole rows, and a mixed
row would ship a local path to the other machine. `user:update` and `deviceSettings:update` take a patch and
set only its columns (sc-537), and of a JSON column only the keys named (sc-729), so a CLI write between a
window's read and its save survives (see `renderer.md`). Theme and shortcuts could have
gone either way; they sit with the provider as per-machine taste. The device row lives in the database rather
than `userData/device.json` (sc-336) because the active search is a foreign key and every write wants the
same transaction, validation and change push as the rest; the device id stays in the file, since it must not
come with a copied database.

**The active job search is a device setting with a fallback.** `deviceSettings.activeJobSearchId` picks where
new applications go and what the list and dashboard show, per machine, so two laptops can each show their
own search. The store falls back to the newest open search, then the newest of any, when it's null or
deleted. `UpdateDeviceSettings` checks it is live only when a patch moves it.
It is switched from the sidebar's menu and edited (name, icon, dates) in Settings; a search with an end date
reads as finished but can still be picked; Add asks first and offers an open one. A new search from Settings
becomes the current one. Delete cascades to every application, so Settings shows the count, keeps the last
search (Add always has somewhere to go) and offers Undo through `jobSearch:restore`.

**A listing belongs to its application.** There is no listings page. `CreateApplication` writes the listing
and tracker in one transaction; deleting the tracker deletes the listing. `jobListingId` is NOT NULL with a
partial unique index, and nothing re-points it. A company created from the modal's picker is written
immediately and survives a cancel.

**Compensation is a package of items, owned by whatever points at it.** A package holds no back-reference;
`jobListing.compensationId` (stated pay) and `applicationTrackerStatus.compensationId` (an offer, counter or accepted terms) each own one. That puts offer
history on the timeline, which already dates and orders it, instead of a second `stage` list. Several parentFk
edges share the package table, so `assertCompensationUnclaimed` refuses a package another slot already holds.
An owner's pay is saved with it (`saveWithPay`, sc-192): written over the package the row holds, read in the
transaction rather than taken from the payload, so a stale form can't write over another owner's package.
New pay on an event starts from the closest earlier package (`priorPackage`, else the listing's), copied as a
draft and written only on save, so a cancel leaves no orphan.
Pay over time (`PayComparison`, under the timeline) shows once an event carries pay.

**One item shape covers pay and benefits.** Amount + period, percent + `percentOf`, or quantity + unit fit
nearly every kind, so a new kind is a string, not a migration; `details` JSON holds what only one kind needs
(equity vesting). `category` (`pay`/`benefit`) is explicit and CHECKed so an unknown kind from a scraper or
the AI is still classified. Money is integer hundredths of the package currency for every currency, percents
are basis points. Items are edited with their package: an update reconciles by id, and array order is display
order.

**The yearly estimate is cached on the package.** `expectedAnnual` (shared, so main and the renderer
agree) writes `estimatedAnnualMin/Max` on every save for list sorting: the user's `annualOverrideMin/Max`
when set, else `estimateCompensation`'s expected figure. The override is one range on the package, not a
second package, since the calculation is only wrong when a listing gives too little to go on; per-item
ranges already cover the rest. Its warnings aren't cached. Benefits and
one-time pay never reach the figure; anything it can't annualize contributes 0 and a warning.

**Summary pay falls through offer → listing** (`summaryCompensation`). Only events that have
happened by the timeline's own rule count, and `compensationFromCompany` false marks the user's counter so it
is skipped. A package with no pay figure falls through.

**Discriminators are open text, not CHECKs.** `employmentType`/`engagementType`/`workplaceType`/`seniority` accept any
string, since a CHECK means a table rebuild per new value and a scraper or AI parse may produce one. Known
values in `shared/jobListing.ts` feed the selects; a saved unknown value is added to its select so a save
doesn't erase it.

**An application's `origin` holds a known key or the user's own words in one column.** It is on the tracker, not
the listing, since it is about the user, not the job. A suggestion saves as its key, unlike a contact's role,
which saves the translated text: origins can then be counted together whatever the UI language was.

**Journal tags are rows; key metrics and the other lists are JSON text columns** (sc-334). Tags are the
list users edit most, so under per-field sync a JSON column would lose one of two tags added on two devices.
`journalTag_table` has one nullable FK per owner kind (job, entry, education, certification, award), each an
`OWNERSHIP` edge, with a CHECK that exactly one is set; a polymorphic owner column couldn't be an edge. The
id is uuid v5 of owner id and `skillKey(name)`, so the same tag added twice is one row, a respelling keeps
it, and re-adding a removed one revives its tombstone. Handlers take the `tags` array, normalize it, and
`writeTags` writes only the rows that changed (order as `sortOrder` keys); mappers rebuild the array, so the
models and renderer see `string[]`. Key metrics, profile links, listing skills, pro/con conditions
and shortcuts stay JSON: whole-value last-writer-wins is fine for them. The handler normalizes those before
`JSON.stringify`; the mapper parses through the same normalizer, so an entry of the wrong shape is dropped.

**A listing's skills are a JSON column of `{ name, years }`; the user's years are a `skill` row per name.**
A listing's `years` is what it asks for. Journal tags stay plain strings and read the user's years from
`skill_table` by name (case-insensitive, `skillKey`), so a skill tagged on several experiences has one figure;
a tag needs no row until it has years. A row is also a skill in its own right (the Skills section's "Add
skill", or a note), so clearing years or the note writes null rather than deleting it, and only an untagged
row can be deleted. The Skills section shows the note in place of where the skill is tagged, since the
user's words say more than a list of titles.
Years save from the chip at once, not with the form, since they aren't the form's. A listing skill is
highlighted when any journal tag (job, entry, education, certification) or skill row has its name
(`journalSkills`), and flagged when the user's years are below the listing's; unknown years on either side
count as a match. The parser fills skills only from JSON-LD `skills`, and only short terms: the few boards
that set it (9 of ~29k harvested pages) put requirement sentences there.

**The profile is user columns, edited in the journal, not Settings** (sc-61, sc-226). Name, email, phone,
location and links are resume source material like the rest of the journal, so they sit with it; onboarding
asks for none of them, to keep it short. Links are a JSON column of `{ label, url }` (owned by the
row, never queried across rows), stored as typed and turned into a url by `toSiteUrl` on display. A blank label
reads as the site's host.

**Education, certifications and awards are flat tables that own only their tags.** No company link: a school or issuer is
rarely a company the user tracks. An award may name the job it came from (`workExperienceId`, in `NON_OWNING`:
deleting the job leaves the award). Their tags feed the same skill matching as job tags.

**Journal months are `'yyyy-mm'` text end to end, never a `Date`.** A month as a `Date` is midnight UTC, which
renders as the previous month west of Greenwich. The strings compare correctly as text. A null `endMonth`
means current only when there's a `startMonth`.

**A reference link is owned by its experience.** `OWNERSHIP` must stay a forest, so the contact edge is in
`NON_OWNING` and `DeleteContact` stamps the links itself, so no live link names a deleted contact and no
read filters one out. A partial unique index stops duplicates; the handler checks first for a readable message.
An application's people (`applicationContact`) follow the same rules under the tracker, but carry only
the `contactId`: the renderer reads the contact from the journal store, so a contact edit needs no
tracker refresh. The journal store drops a removed contact's links from the application store with the
contact (`dropContactLinks`), from its own delete or a push, rather than leaving them to the links' own
re-read, which can land after the contact's.

**Deleted rows are purged for good after `PURGE_AFTER_DAYS` (30)** (sc-195, `db/purge.ts`). Kept forever,
a deleted contact or application stays in the file and every copy of it. Not "everything before this
session": a CLI delete prints a restore that must work across restarts, and sync will need tombstones for a
while. At launch, in the background (`purgeAndSweep`), it takes each row stamped before the cutoff with
everything it owns whatever that row's own stamp (nothing could restore it without its owner), and the
links a NOT NULL non-owning key ties to it (a purged contact's references). Nullable keys on rows that stay
are cleared, so they read as they did while the row was soft-deleted. A row whose staying owner holds it by
a NOT NULL key (a live tracker's listing) is kept. Hard deletes announce nothing; the rows were already hidden.
- Then the files only purged rows named: images (`SweepImages` runs after it) and a purged job's,
  education's or award's interview transcripts. Document files outlive rows anyway (a document link is only the link), and "Restore a
  deleted document" reads git history, not rows.
- Then VACUUM, only after a purge, since freed pages still hold the deleted bytes. In WAL mode it writes
  every page through the WAL, hence the `wal_checkpoint(TRUNCATE)` after; a reader still open can make that
  busy (logged; a later checkpoint finishes it). Measured on a 100 MB test db: 60k rows purged in ~1s, a
  no-op purge 25ms, VACUUM of 50 MB ~0.15s. Nothing waits on it but later writes in the queue.
- Exports (the .ics files, `journal export`, an exported PDF's name, Data Export) build only from live reads, so none
  carries a deleted row inside the window either; a test pins each, and
  "Back up now" does; the automatic backups keep them, and expire instead (Backups).
- The FK check on a hard delete can't use a partial index, so `applicationTracker.jobListingId` and both
  `compensationId` keys have a plain index beside their partial unique one (5s to 0.4s for 30k rows).

## Backups

`src/main/backup/` (sc-141). There is no sync to recover from, and a new version's migrations run on real data.

- **A start with pending migrations copies the database first** (`migrateWithBackup`), with `VACUUM INTO`, since a
  file copy would miss the WAL. If the copy fails the app doesn't start: migrating without one is the risk. Images
  aren't in it, as no migration touches them. Its name needs the version that ran before, which nothing in the
  database records, so `userData/app-version` does. Versions up to 1.0.0-beta.3 didn't write it, so the first copy
  after one of them is named `unknown`.
- **Nothing is put back after a failed migration.** Drizzle runs every pending one in a single transaction, so the
  database is still as it was, the last version still opens it, and retries copy the same good data, which is why
  pruning can't push out the only good backup. A test pins this; if it stops holding, the failure must restore the copy.
- **A manual backup leaves out deleted rows and the files named by them**, since it can go anywhere, and a deleted
  contact shouldn't go with it. The automatic ones keep them, so restoring one brings back all there was, undo
  included. They are deleted after `PURGE_AFTER_DAYS` instead, or they would keep what the purge removes for
  good. That runs only once the app has started, so a start that keeps failing never deletes one. It trusts the
  clock as the purge does; always keeping the newest would keep deleted rows for as long as no update comes.
- **A manual backup is a zip** of a database snapshot, images, attachments, interviews and chats. Left out: the
  resume folders and their history (the user's own files), `device.json` (a copied id would make two
  installs one device), `active-month.json` (this install's, `telemetry.md`) and `research-jobs.json` (work in progress).
- **A restore happens at the next start**, before the database opens, because on Windows libsql holds the file until
  the process ends. Picking a file only unpacks, checks and migrates it in `userData/restore/<token>`; migrating
  there means a backup that can't be is refused while the app still works. The yes backs up the current data and
  writes `restore/ready`, which the next start reads. Unpacked files are flushed before `ready` is written. A
  damaged `ready` counts as none, and a restore it had begun is undone. One that is there but can't be read stops
  the start: going on deletes the folder, and what a restore cut short had set aside is in it.
- **A picked database must have every table and column in the schema** (`hasWholeSchema`), whatever migrations it
  lists. A start fails on a missing table only once the restore is in place, when the data it replaced is just a
  zip the app can't open to restore.
- **A picked `.db` brings the `-wal` beside it**, where an app that crashed left its newest changes. Copied, not read
  through SQLite, which would write to the user's own files. One over a minute older than the database is left out:
  it belongs to an earlier copy, and SQLite would take the database back to it without a word.
- **A restore renames attached files to names every system can write** (`portableName`), in their rows too. They
  keep the user's own names, and macOS and Linux allow ones Windows doesn't. Done at the restore rather than when
  attaching, so nobody's file is renamed for a move they never make, and files attached earlier are covered.
- **A restore that fails is undone**, so a bad one can't lock the user out. What it replaces is set aside in
  `restore/<token>-replaced` until everything new is in place. Every move is a rename, so a start cut short carries
  on at the next. Only when the undo fails too does the app not open.
- **Writes wait from that safety copy until the quit** (`src/db/writeHold.ts`), or an edit made while it is zipped
  would report saved and be in neither place. That covers the database and the AI transcripts; an image or
  attachment is only reported saved with its row. At the quit they fail if the restore is ready. Calling the restore
  off at the unsaved changes prompt, or quitting before it is ready, lets them through instead and stops it. No
  safety copy, no restore: over the size cap there is no restore either.
- **A restore keeps this install's usage data choice**, so an old backup can't turn sharing back on. The other
  device settings come along, since most restores are on the same machine.
- **A backup is too new when it has a migration this version doesn't**, not by comparing versions: that is what
  makes it unreadable, and most releases change no schema.
- **A start refuses a database by the same rule** (`refuseNewerDatabase`, sc-788), before a waiting restore or
  anything else touches the data. By name, never by hash, which a checkout's line endings change. It reads through
  `node:sqlite`, since libsql would hold the file and fail the restore's rename on Windows, and as `immutable`
  when there is no WAL, so not even a `-wal` appears. In dev this also stops a profile that ran another branch's
  migration: use a profile per branch (`npm start <name>`), or delete that one.
- fflate checks no CRCs, so the manifest carries its own, and it lists every file, so a missing one is caught too.
- Writing streams, but restore reads the zip whole: fflate's streaming reader finds an entry's end by its signature, which
  an attached .docx (itself a zip) contains. Hence the 1.9 GB cap, under Node's 2 GiB read limit.

## Migrations

- A migration that has shipped in a release is never edited, deleted or squashed into a new baseline: beta users'
  databases have already run it, and a new baseline would try to create tables they have. The first is
  `20261213185757_baseline`, in 1.0.0-beta.1. `git ls-tree --name-only <latest release tag> drizzle/` lists the
  shipped ones. One that hasn't shipped can still be regenerated. Do that rather than hand-patch a snapshot.
- **A default added to a list the user owns is written at startup, not by a migration** (`AddLaterDefaultStatuses`):
  SQL can't know the app's language or make an order key. `user.laterStatusesAddedAt` marks it done, since the
  rows alone can't say so once a deleted one is purged.
- Two branches each adding a migration can leave the newest snapshot knowing only one branch's tables, so the
  next `db:generate` emits `CREATE TABLE` for existing ones. Tests still pass (apply works); only generate
  breaks. Regenerate after merging.
- Adding a CHECK rebuilds the table, copying columns from that branch's snapshot. Merged in from another
  branch, it silently drops columns the other branch added. Check both migrations when merging schema work.
