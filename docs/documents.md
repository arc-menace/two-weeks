# Documents

Resumes and cover letters as files on disk: the folder, its history, sharing and application links. Rendering is in `rendering.md`, the editor in `resume-page.md`.

**Resumes and cover letters are files in a folder the user can see, not database rows** (sc-145). Users
can open, sync or back them up with any tool, and the AI tools and pandoc read files anyway. The database holds
only the folders (`deviceSettings.resumeFolder`, null for `Documents/two weeks`, and `deviceSettings.otherResumeFolders`), which
only the `documents:*Folder` channels write; a new path only ever comes from the dialog, or typed into the CLI (cli.md). A document's identity is the `id`
in its YAML front matter, so links to it survive renames and moves outside the app; one without an id
reads as a resume and gets one on its first save. Front matter that doesn't parse is saved untouched.
`parseFrontMatter` hands back the same object for the same block (the last 16 read), because the editor's
markers and forms each parsed it on every keystroke, mostly for edits below it. Callers only read it.

**The store's state is one object behind one holder** (sc-683). The store is several modules (roots, files,
listing, templates, the watchers; each file's header says which). Its options and watchers are a
`DocumentStore` (`documentStoreState.ts`) that createServices builds and installs, so installing another
(a profile, the next test) replaces all of it at once. The parts reach it through the holder rather than
taking it as an argument: the IPC table, the render service and the AI modules call them directly, and
threading an instance through all of them was more change than the tests gained. `folderWatchers.ts`
imports nothing of the store, so its write gate is tested alone. The error keys stay
`errors.documents.documentStore.*`, naming the store as a whole.

**The tour's example documents are a real folder that stands in for the user's** (`main/documents/tourExample.ts`).
The Documents page reads, renders and opens files through main, so faking documents in the renderer would
mean faking most of the store and the renderer. Instead, while the tour shows, `listedRoots` returns only an
empty folder in temp; the page fills it with the starters as it does any empty folder, and every write the
page could make lands there, never in the user's folders. Hiding drops the folder and its history gitdir.
Its path is fixed (`exampleFolder`), so startup deletes what a crash left behind, history included. Show and
hide take turns, since a hide that ran during a show's setup would find nothing to hide.

**There can be several resume folders, one of them primary** (sc-372, `main/documents/resumeFolders.ts`).
Users keep resumes in more than one place (a synced folder, an old archive). The primary is where the app
creates things (new documents, `jobs/` copies, imported templates, starters); the others are read, edited,
watched and versioned the same way. A picked folder is used as is, so one that already has files works.
- Paths stay one string, so every channel takes the same shape for any folder. The primary's are relative to it; another
  folder's start with its mount, `.<folder name>` (numbered when names repeat; `.fonts` is never a mount).
  A dot because the list hides dot entries and `checkName` refuses them, so a mount can't collide with
  anything in the primary; a dot-led first name that is no mount is refused rather than read as a hidden
  primary path, so a stale one never writes there. Mounts follow list order, and Make primary swaps two
  folders' paths, so a path the renderer kept could land in another folder. Every list change returns
  `moves` (each folder's old mount to its new one, null when it left), and the renderer rewrites its
  stored tabs with them; that is enough because the change is made in Settings, while the Documents page
  is unmounted. `resolveRelative` (`documentRoots.ts`) splits a path into its folder and the path inside it;
  history, the watcher and `own()` only ever see the inside path, so they are per folder.
- Folders can't overlap: a document in two would list twice and get two histories. A pick inside a listed
  folder is refused; a pick holding listed folders asks, then takes their place (the primary's place when
  it held the primary). A folder holding the app's data folder, or inside it, is refused, since its history
  could track its own gitdir. Comparisons use the real path, case folded on Windows and macOS.
- A missing folder can't be made primary: the primary is created when missing, which for an unplugged
  drive would put a stand-in on the boot disk and then block the drive's mount point.
- A pick holding more than 500 files asks first, since the watcher walks the whole folder at start and
  history status-checks it on every commit. The count stops at 501 so a huge folder answers fast, and skips
  dot entries like the watcher, so a small git repo isn't "large". Asking is two steps
  (`pickFolder` returns a token, `confirmFolder` saves), so the renderer still never sends a new path; the
  confirm reworks the pick against the list as it is then.
- Moves between folders are refused: each has its own history, and a rename can't cross drives.
- Fonts from every folder's `.fonts/` are on the render's path, so a document renders the same in any
  folder; export takes a font name from the primary first.
- "Mark as sent" stores `sentFolder` (absolute) with the inside path rather than the mounted path, so the
  sent version stays readable after mounts renumber or the folder leaves the list (its history stays in
  `userData`).
- A missing other folder (an unplugged drive) lists empty and shows "Not found" in Settings rather than
  failing the page; only the primary is created when missing.

**Each document is a folder that carries its own look** (sc-316, `main/documents/documentFolder.ts`):
`document.md` (content and front matter) and the look, `style.typ` or `pandoc-template.typ` (sc-317), plus
whatever the user puts beside them (images). A shared look picked by name drifted from the documents once a starter was copied,
and sc-317/318 make the look editable per document. Fixed file names, so changing `kind` strands nothing; the
folder's name is the document's name. Every path the store, IPC and renderer use is the folder's.
- `main/documents/documentPaths.ts` is the guard: renderer paths are relative and `/`-separated, `..` and
  absolute paths are refused, and the deepest existing part is `realpath`ed so a symlink can't lead out.
  The list skips symlinks and dot entries (temp files, `.fonts`). A folder counts as a
  document only when it and its `document.md` are real (lstat), and its insides aren't listed.
- The app writes only `document.md`, `style.typ`, `pandoc-template.typ`, a full template's `template-settings.json` (sc-324, `rendering.md`) and signature images. Nothing goes inside a document but what
  its own operations write: creating, moving or making a folder there is refused, so documents never nest.
- A cover letter's signature image is one of those files (sc-792, `main/documents/signature.ts`), in the letter's folder rather than on
  the profile: a letter stays whole when moved or shared by hand, and signing the template signs every copy with no
  second place to look. It is numbered rather than written over, so undoing the front matter finds the old one; replaced
  ones stay in the folder. Export leaves out all of them, and the keys, as it does contact details.
- Signatures to reuse are kept in the primary resume folder's `.signatures/` (sc-792), like `.fonts/`: files the user owns
  and syncs with their documents, with no table to migrate. Signing copies one into the letter, so removing it there or
  picking another primary folder breaks no letter. As with the rest of the folder, a backup leaves them out.
- A loose `.md` (dropped in from outside) lists under Other documents, isn't a template and doesn't open or
  render. "Make document" moves it to `<name>/document.md` (one rename, so its inode and history stay) and
  writes the default look beside it, rather than guessing a look on every render.
- Templates are front matter, not a setting (sc-269): `template: true` makes a document one "New from
  template" can copy, `template: default` the one each kind starts from, `template-name` its display name.
  The flags mark the folder; copying a template copies the whole folder. Flags rather than fixed paths or a
  stored id so the user can rename, move or swap templates outside the app. The flags can disagree after
  outside edits, so `templatesOf` resolves them the same way in main and the renderer: the first `default` in
  list order, else the first template. A kind with templates therefore always has a default and copying
  never has to refuse over the flags. Flags are added and removed by editing only their lines
  (`withFrontMatterKey`), so the user's comments survive. Copies read the saved file, not an open buffer.
- Removing or deleting the default asks for the next one rather than letting `templatesOf` pick, so the user
  always knows which it is. The renderer sets the new default before the removal, since main has no
  "replace the default" call.
- Starters are the built-in looks, Classic and Sans (`typst-templates/starters/<look>/<kind>.typ`, each a
  `style.typ`), copied
  in as template folders only into an empty primary folder while no other folder has a template (a second set
  would bring a second default per kind), when the resume page opens: one per look and kind,
  Classic's the defaults. Their text is `shared/documentStarters.ts`, header fields from the journal profile,
  placeholders where unset. "New … template" and "Recreate the starter" write Classic. The cover letter's
  `recipient`, `recipient-title` and `address` are YAML comments (sc-411): an application fills in `company`, `job-title`
  and `date` but can't know those, and a placeholder street in folded front matter went out unnoticed.
- Saves write a temp file beside `document.md` and rename over it. A save to a document whose folder is gone
  recreates it with the default look; a folder that is there never gets a template added. Deletes send the
  whole folder to the OS trash (`shell.trashItem`, passed in by `main.ts`). Non-markdown files are listed but
  never written, renamed, moved or deleted.

**Outside edits are found by rescanning, with `fs.watch` only as the trigger** (sc-146,
`main/documents/documentWatcher.ts`). Node's recursive `fs.watch` covers mac, Windows and Linux now, so chokidar
would only add a dependency; its events are too coarse to trust anyway (editors save by swapping files, macOS
coalesces), so each burst, after 200ms quiet, rereads the paths its events named and diffs stamps against the
last snapshot (sc-523). A folder can be thousands of files (a picked one past the 500-file ask), so an edit
shouldn't cost a walk of all of them.
- A named path is reread as the document holding it, as it is now or as the snapshot had it, so a folder that
  gains or loses its `document.md` is reread whole. Dot paths are skipped like the walk skips them.
- The whole folder is rewalked when an event names no path (a coalesced or overflowed event).
- The two names of a rename can land in separate bursts, or one can race a walk, so a rename is paired
  without a walk: an added entry also rereads any path the snapshot holds with its inode, and a path gone
  without a pair is held one more burst before it is reported as removed. A delete is reported one debounce
  later for it.
- A writer that stalls longer than the debounce partway through one write gets two `changed` reports, the
  second with the final content. That is the debounce working, not a double report: waiting longer would
  delay every change, and a scan only starts after the quiet gap (sc-477).
- A document is one entry keyed by its folder: `document.md`'s stamp (mtime, size, inode) plus every other
  file's under it. A change to any of its files is one `changed` for the folder, and a folder rename is one
  `renamed` (same `document.md` inode), so the events stay `{ type, path }` / `{ from, to }` whatever is
  inside. A loose file is an entry of its own.
- The app's own writes run through `own()` (`folderWatchers.ts`): scans wait for them, and they re-stat their paths into
  the snapshot, so they raise no event while a concurrent outside write to another document still does. Pass
  the document's folder, never a file inside it. Wrap only leaf writes; the lock isn't reentrant.
- The CLI's writes skip `own()`'s watcher guard (`asOutsideWriter`, set by the socket), so the watcher reports them like another
  program's, renames and deletes included. History notes them as the app's own: a report that names what a CLI write
  touched in the last 5 seconds isn't labelled. A real outside edit to the same document in that time loses its label too, and a report later than that (a CLI write
  that started the app on a slow folder) keeps it.
- The template menu items reread open documents after them, since their front matter edits are own writes. An open copy
  with unsaved edits gets the conflict bar rather than silently dropping the flag on its next save.
- The renderer keeps each open document's last known disk text, so a touch that changes nothing is ignored,
  but a `changed` document re-renders with auto-render on: the change may be its template alone. A deleted
  document's buffer counts as unsaved so closing it still asks; its saved version is kept so one that comes
  back unedited reloads instead of raising a conflict.
- On an error (an unplugged drive) the watcher retries every 5s.
- An app write made while `WatchResumeFolder()` runs waits until it finishes (sc-442): unguarded, a write after
  the first walk left that walk's stamp stale, and the startup walks reported it as an outside edit. The wait
  starts at the call, not at `watchFolder()`, since the folder list isn't known until the device settings are read.
  The wait gives up after 5s (`WRITE_HOLD_MS`, sc-655) and writes anyway: a slow first walk (a large or
  network folder) would otherwise stall every save there, and the worst case unguarded is the write
  reported as an outside edit.
- `fs.watch` can return before it is live (Linux adds subfolders one by one, FSEvents lags), so a write right
  after start was never reported (sc-425). The watch is armed before the first walk, so a write during the walk
  raises an event once it is live, and after each start (and retry) full walks repeat a debounce apart until two
  agree (sc-523), at most 5 so a folder a sync client keeps changing is left to events. A watch that comes up
  later than that still misses writes until its first event; on Windows it was live within milliseconds, mac
  and Linux are unmeasured. Arming first once split a burst in two on Windows under load, back when one
  rescan came at a fixed time; the startup walks now go through the debounce like any event, so a burst
  pushes them back, and the held removals pair a rename a walk raced. A watch that fails drops its pending scans: walking a folder that just went away
  would report every document as removed.
- A save renames its temp file over the old one, which Windows refuses while another program (a virus scanner,
  the indexer, the app's own history commit) has the file open, so the rename retries for up to 1s before
  failing as locked (sc-523). Before it, an id repair could lose that race and never be retried.
- A document whose folder can't be read mid-walk (moved or deleted between the stat and the read) counts as
  gone rather than as an edit with no files, so the rename that moved it still pairs.

**The index keeps each file's front matter by its stamp, and lookups that overlap share a walk**
(`documentListing.ts`). Finding one id read every document, on each save, link lookup and window focus. A
walk still stats every file but reads one only when its stamp moved (mtime, size, inode, device: the
watcher's `stampOf`), the one the watcher already trusts. The app's own writes also drop what `own()`
names, whatever case they name it in, since a same-length rewrite (an id repair) can keep the stamp on a
disk with coarse times, and a walk drops the files it no longer finds. The map is on the `DocumentStore`,
so a profile or a test starts empty. A lookup joins a walk only until that walk starts listing the folders,
or the folder list changes: later, the caller may have just written, so it gets its own.

**Version history is one linear git history per folder, kept by isomorphic-git, outside the folder**
(sc-155, `main/documents/history.ts`). Pure JS, so no git binary to ship. The gitdir is
`userData/history/<hash of folder path>.git` with the folder as its work tree, so the folder holds only
documents and sync clients never see `.git`; switching folders starts or resumes that folder's own history.
Git only reads the folder: no checkout, merge or push, and the app's writes stay plain file writes.
- One branch, never switched. Branches per application were considered: a checked-out branch would hide the
  other applications' files from the user, and merging them back would put conflict markers in front of
  users. Forks are tracked by front matter and commits instead (sc-157).
- Commits batch: 2 minutes after the last noted change, when a document closes (`documents:closed`), before a delete (or a
  restore would bring back an older version, or not find a new name) and after it (or a new document at that path
  would read as an edit of the deleted one), on quit
  (`before-quit` waits up to 5s; anything saved during the window's own close prompt waits for the next
  launch), and when the folder is opened at startup or switched to. `statusMatrix` finds the changes, so a commit is a
  snapshot of whatever the folder holds and knows nothing of its layout, and the commit at opening takes
  whatever changed while the app was closed. Changes while it runs are noted rather than polled for (sc-525):
  font writes skip `own()` and note themselves (`noteFonts`), and the watcher hands the dot entries
  `fs.watch` names (`.fonts/`, which the list hides) to history without the "(outside edit)" label, since it
  can't tell the app's own font copies from another program's. An event without a file name waits for the
  next commit, at the latest the next launch.
- The store's `own()` notes each write by the document's folder; the store adds a message only where a diff
  can't tell, such as renames (git sees a delete and an add) and copies ("Created jobs/Acme - Engineer/Resume
  from Classic Resume"). Other lines are derived from the diff, each file named by the path noted for it, so
  a save reads "Edited jobs/Acme - Engineer/Resume", not its `document.md`; the watcher's changes get
  "(outside edit)". `.fonts/` and every file in a document folder, the template included, are tracked.
- PDFs, `.DS_Store`, `desktop.ini`, `Thumbs.db` and the store's `.*.tmp` files (beside `document.md`) are
  left out.
- A missing or unreadable gitdir (HEAD, the head commit or its tree) never blocks editing: it is logged,
  a broken one is kept beside it as `.broken.git`, a new history starts from the folder as it is, and the
  resume page shows a notice once per launch. Other commit errors keep the notes for the next try rather
  than resetting, since most are transient (a locked file).
- `log` with a path follows renames, but isomorphic-git drops the commit that created a file when the
  only later change to it was a pure rename. So a document's timeline (`DocumentWalk`, sc-156) doesn't use
  it: it walks the one branch comparing the folder's app files' blobs with the parent's, stepping to the
  old path on a "Renamed/Moved X to Y" line, else on a document deleted in the same commit with the same
  `document.md` blob or, failing that, the same front matter `id` (sc-525): a rename while the app was
  closed is a delete and an add, and an edit in the same commit changes the blob. The deleted list skips a
  delete matched the same way. Where the document appears from nothing, the walk goes on back to the last commit
  that had the path and continues if that holds the same document (blob, else `id`), so a restored document keeps
  its older versions (sc-803); another document of the same name ends it. Trees are cached by oid, so unchanged subtrees cost one read for the whole walk.

**Old versions are read from history, and restoring is a plain write plus a commit** (sc-156,
`main/documents/documentVersions.ts`). Nothing is checked out. Listing a timeline or deleted documents
commits what is pending first, so the newest version is what is on disk; a restore commits before and after,
so the text it replaces stays in the history. A restore writes only the app's files (`DOCUMENT_FILES`),
removes the ones the version didn't have (sc-655: a later `template-settings.json` would check the old
template's front matter against settings it never declared, and a later look would leave two), and
keeps today's `id` if the version had none, so links survive. A deleted document comes back as its whole
folder (images too), at its old path only; its application links were dropped by the delete and stay
dropped. Deleted documents sort by commit date, which git keeps to the second, so a tie keeps its
folder's log order (sc-552); two folders have no shared log, so a same-second tie across folders keeps
folder order. A version's PDF renders from a scratch copy of its folder in the OS temp dir with its own template,
cached under a `version-` key the startup sweep clears. History is a tab kind (`history:<path>`) sharing the
document's model, so the diff shows unsaved edits.

**History reads go through `documentVersions.ts`; `history.ts` stays keyed by folder** (sc-409).
`history.ts` can't look up the folder: the store imports it, and a write must name the folder it happened
in even mid-switch. The id repair beside the store (`OldestInHistory`) is the one reader that asks
`history.ts` directly, for the same reason. So `documentVersions.ts` owns folder lookup, commit-before-read
and one failure rule: a caller that needs a commit id (`SnapshotVersion`: sent, template up to date, the
commit before a restore) refuses with an `AppError`; everything else, including the commit after a restore,
warns and carries on, since the notes are kept for the next try. The commit before a restore refuses because
keeping the replaced text is its whole point. The store's fork commit is the one write-side exception
(`TrySnapshot`): a copy without a fork commit is still a copy, so it gets the id alone. The store hands a
rename over as `{ moved: { from, to } }` and `history.ts` writes and parses the "Renamed/Moved X to Y" line,
so both ends of that format live in one file. The line stays the record rather than a trailer or git note: old commits and outside renames only
have the line, and a second record would mean reading both forever.

**A copy shows its template's changes since the fork** (sc-157, `main/documents/templateChanges.ts`,
`shared/templateChanges.ts`). Its text changed when a commit since the fork commit changed the template's
`document.md` (followed through renames, as above), or its saved text differs from the head commit, so
opening a copy commits nothing. The bar says "has changed" rather than a count (sc-415): commits batch
every two minutes, so the number meant nothing to the user. The hunks are a `diff` (jsdiff)
`structuredPatch` of the template at the fork against its file now, computed in main. "Copy to this
resume" works on the open buffer, not the file: the hunk's old lines are found nearest their old line and
only those change; when they are gone the added lines are inserted at the hunk's line for the user to
place, rather than guessing. "Mark as up to date" asks main for the template's head commit (committing
first) and sets `forkedFrom` in the buffer with `withFrontMatterKey`, saving when the buffer was clean, so
it never conflicts with unsaved edits.
- **The style is compared at the fork too** (sc-415, `lookChanges`). Each copy carries its own look
  (sc-316), so a fix to the template's `style.typ` reached no copy. The template's look file at the fork
  commit is read from history and compared with its file now and with the copy's: the style changed
  when the template's moved and the copy doesn't already have the new one, so "Update style"
  (`ReplaceDocumentStyle` from the template) clears it without touching `forkedFrom`, which would hide
  text changes. The copy's style counts as edited when it matches none of the template's looks since
  the fork (at the fork, each version since, now), so a style an earlier "Update style" gave it isn't
  mistaken for the user's edit and no history of the copy is needed; then "Update style" asks first. A
  shared look that documents name was rejected in sc-316 and stays out. `lookChanges` reads each
  version's look through `VersionFiles`, like every other history read (sc-409).

## Sharing templates

- Sharing is a `.zip` of a document folder (sc-302, `main/documents/documentPackages.ts`), since a file is all
  sharing needs and there is no gallery. Export puts in `document.md` with the contact keys swapped for
  placeholders (no `id`, flags or `forkedFrom`; `template-name` set so the import has a name; the body stays,
  since stripping a resume's history would leave nothing worth sharing), the template, license `.txt` files,
  images (sc-325) and the `.fonts/` files whose name starts with a family the template's `font:`, front matter
  `font` or a declared `"font"` setting names (the schema read, so a style's own keys count). Export checks
  import's limits first, so it never writes a zip import refuses. Import allows only those
  (`document.md`, exactly one of `style.typ` and `pandoc-template.typ`, `template-settings.json`, license `.txt` files, images at any
  depth with names safe on every platform, not under `fonts/`, and `fonts/*.ttf|otf|txt`), each with a size
  limit checked against both the zip's claim and the inflated bytes. Inflating streams in small pushes and
  stops as soon as an entry or the total passes its limit (sc-522), since a zip can lie about its sizes and
  inflating it whole first would let a zip bomb exhaust main's memory. Entries are written as plain files, so
  a symlink in the zip can't become one on disk. A zip of the folder (one wrapping folder) and macOS's
  `__MACOSX` and `.DS_Store` are taken as is, since that is what zipping a folder by hand makes.
- Import stages the package in `userData/template-imports/<token>` (emptied each launch), renders the preview
  from there with `RenderFolder` (its fonts on the path), and installs only on the user's yes, so a package
  that renders badly never reaches the folder. Install adds a template folder at the top named by its
  `template-name` (else the zip's name, numbered when taken), never replacing one, and writes its fonts into
  `.fonts/` (sc-524): the same bytes by that name are skipped, and a different file by that name keeps it
  while the package's goes in numbered (`Inter-2.ttf`), so neither the user's fonts nor the template's look
  is lost. The dialog lists those renames before Install, worked out in install's order so they match.
- **The Font picker draws each family in itself** (`composables/fontPreviews.ts`). Installed ones the page
  draws by name; one only a render has (the app's, `.fonts/`) is sent over IPC by family name, its upright
  regular file only, and registered under a `tw-preview-` alias so it can't shadow an installed family.
  Typst's built-in fonts have no file to send, so they stay in the UI font rather than shipping copies.
- **Export leaves out fonts whose license may not allow sharing them** (sc-417, `main/render/fontLicense.ts`).
  Picking a font from this computer copies Calibri or Arial into `.fonts/`, and those licenses cover use on
  that computer, not handing the file on. A font counts as open only when its own `name` table license (IDs
  13 and 14) names an open license (OFL, Apache, GUST, Bitstream Vera, GPL, public domain); one with no
  license text counts as licensed, since nothing says it may be shared. The license is read, not where the
  file came from, so a font added by hand is judged the same. Before such an export a dialog names the
  families, with "Include licensed fonts" off by default and remembered on the user (`exportLicensedFonts`).
- **Import copies a missing family from the importer's own installed fonts**, so a shared template that left
  Calibri out still renders in Calibri for anyone who has it. It goes in the staged `fonts/` (the preview
  uses it) and then `.fonts/` like the package's own, so the file never travels in the zip.
  The trade-off against sc-316's "same PDF on every machine": an importer without that font gets the
  style's fallback and the preview's missing-font notice, accepted so licensed files aren't passed around.
  Whether a package already brings a family is read from its font files' own names, not file-name prefixes,
  so `ArialNarrow.ttf` doesn't stand in for Arial.

## Application links and exports

**An application links documents through `applicationDocument_table`, not columns** (sc-108). An application
can have several resumes and cover letters. Each row is either an attached file (`fileName` + `fileHash`) or a
`documentId` (the front matter id of a resume folder document, so the link survives renames and moves); a CHECK
keeps exactly one. The pick only comes from main's open dialog, so `linkFile` and `openFile` are window
channels. Linking a document without an id writes one. Rows are owned by the tracker; nothing deletes the
user's file. A copy made outside the app shares its id until the app gives it its own, below.
- **A copy made outside the app gets a fresh id; the original keeps its own** (sc-521,
  `main/documents/documentIdRepair.ts`), or links follow whichever copy lists first. The first signal that
  differs picks the original: where the id was last seen alone, the folder history committed first (a copy
  made while the app was closed), the older folder birthtime, the older ctime, list order. Birthtime can't
  lead: a Finder or Explorer duplicate keeps its source's, and ctime moves on every save. A name containing
  "copy" was rejected: it depends on the OS language and the user may rename either. Restore keeps today's
  id even when the version holds another, so a copy's pre-repair version doesn't share it again.
- **An attached file is a copy, not a path** (sc-335, `main/documents/attachments.ts`):
  `userData/attachments/<link id>/<original name>`. A path means nothing on another machine, so it could
  never sync, and a copy can't go missing when the user moves the original. Not `userData/documents`: a
  `TWOWEEKS_USER_DATA` profile's resume folder is `Documents`, the same folder on a case-insensitive disk.
  The live-row unique index is on the hash, so the same contents under another name count as attached.
- Unlink keeps the copy so undo and restore find it; the sweep after the startup purge counts deleted rows
  as live, so a copy goes with its purged row. It skips folders under a minute old, since a copy is written
  before its row.
- That rule is one function, `documentsById` in `shared/documents.ts` (sc-407), used by main's
  `FindDocumentPaths` and the renderer's `composables/documentLinks.ts`, so the two can't disagree and the
  reverse join (document to applications) uses the same winner: a copy that didn't win isn't linked, and
  deleting it leaves the original's links (sc-406). `documentLinks` answers both directions (a link's entry, a document's
  applications) for the navigator, tabs, exports, Sent and the new-document dialog. It sits beside
  `openFolder.ts`, not in it, because it is a pure join of the index and the trackers with no events. The
  applications page still asks main (`resolveApplicationDocuments`) rather than load the index, and it
  agrees by construction. Deleting a document drops its links only when it is their target.
- A linked PDF opens in a read-only `linked:<link id>` tab (sc-300) rather than the OS. It reads through
  `applicationDocument:readPdf` by link id, so the renderer never names a path outside the resume folder;
  `documents:readPdf` stays limited to the folder. Other file types still go to `shell.openPath`, since
  pdf.js is the only viewer the app has.
- Main loads pdf.js only through `main/pdfjs.ts` (the CLI's `docs check`, PDF resume import). In node it brings
  `@napi-rs/canvas`, whose font scan crashes Electron on Linux, so the loader turns the scan off. Main can't draw
  pages with system fonts because of it; it only reads text.
- An open linked tab rereads when its copy changes (sc-323, `main/documents/linkedPdfWatcher.ts`): the copy
  is the app's, but "Show in file explorer" lets another app edit it. The folder watcher never sees
  `userData/attachments/`, so each open tab asks main to watch its link's folder (a file watch ends when an
  app saves by swapping files) and releases it on close; main pushes `applicationDocument:pdfChanged` and
  the tab bumps its own version. The path comes from the link, never the renderer. A watch is per link
  id, so a renderer reload that skips the release leaves at most one idle watch per link until quit.

**Exports render the saved file, and "sent" is a history commit on the link** (sc-259,
`main/documents/pdfExport.ts`). What gets uploaded should be what the history can show later, so "Save PDF
as…" and "Mark as sent" save a dirty document first, and a drag (which can't stop to ask) uses the saved file
and says so.
- `RenderSaved` reuses the editor's cached PDF when its stamp matches the saved text, else renders under
  `saved-<key>`, so it never cancels or overwrites a render of unsaved edits. The sweep drops `saved-` PDFs at
  startup like any key no folder has.
- A drag needs a real file with the name the recipient sees, so `documents:prepareDrag` (on hover) writes
  `userData/pdf-exports/<render key>/<name>.pdf`, replacing that document's older copy, and
  `documents:startDrag` hands it to `webContents.startDrag` on `dragstart`. Not the render cache, whose
  sweep keys by folder; copies older than a day go at startup. macOS needs an icon: a PDF's, from
  `app.getFileIcon`. A copy gone by `dragstart` is written again rather than refusing the drag (sc-323),
  and a reused copy is touched so the startup sweep doesn't take it as days old. A keyboard can't start
  an OS drag, so Enter or Space on the handle runs "Save PDF as…", the export that ends in the same file.
  The last export folder is `userData/pdf-export.json`, per machine like the window.
- "Mark as sent" commits the history now and stores `sentCommit` with `sentPath` (the folder's path in that
  commit, which `ReadHistoryFolder` needs; the document may be renamed since). The sent tab
  (`sent:<link id>`) renders it through `applicationDocument:renderSent`, so the renderer never names the
  commit. A file link gets only `sentAt`: its copy never changes, so the date is enough. A broken history
  refuses the mark rather than store a date with nothing behind it. Marking doesn't add a timeline step.

**An application's documents go in `jobs/<Company> - <Job title>/`, named by the app** (sc-257,
`CreateApplicationDocument`). With no folder tree the user never picks folders, so one call copies, places and
links. The folder is worked out from the listing each time, not stored: renaming the job puts later documents
in a new folder and leaves earlier ones where they are, since links follow the `id`. Each document is a
subfolder, `Resume/` and `Cover Letter/` by default, copied whole from its source so it keeps that look
(sc-316). Names collide on purpose (several "Resume"s), so the store tries `Resume 2` and on, claiming each
with a plain `mkdir` rather than checking first.
- Only a template's copy gets `forkedFrom: <template id>@<history commit>` (sc-157); a copy of another
  document keeps that one's, since its text came from the same template. The copy commits the history first so
  the commit holds the template as copied. The id rather than a path, so a renamed or moved template is still
  found; without a history (it failed, or a test) it is the id alone and no changes are shown. A cover letter's company, job title and date
  are written with `withFrontMatterEntries`, so a template whose front matter the app can't edit is copied as is.
- Deleting the last document in a `jobs/<folder>/` trashes the folder, so deletes don't leave empty folders
  behind. Only that one level: the user's own folders elsewhere are left alone.
