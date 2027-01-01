# Resume page

The editor UI. Files and history are in `documents.md`, the render pipeline and markdown conventions in `rendering.md`.

**The resume page is a frame the editor stories fill** (sc-150, `components/resume/ResumeWorkspace.vue`).
It owns the route, the resizable Documents panel and the tools-missing message; the navigator
and document tabs go in its slots. The panel doesn't scroll; each navigator section scrolls its own rows under
the Documents / Templates tabs (`NavigatorSection.vue`), so headings never move when one collapses; open
sections shrink with `flex: 0 1 auto` rather than splitting the height evenly, so a short one stays short. The panel has no header, so the tabs sit at the top, and it collapses to a rail from its bottom edge ("A page's list
collapses to a rail", `renderer.md`). Panel width is per machine, in localStorage like the sidebar. Its handle (`ui/ResizeHandle.vue`) is the AI chat's too. Its main area draws no card, since the tabs draw their own like the applications page's.

**The navigator finds documents by application, not by their place on disk** (sc-255,
`components/resume/DocumentNavigator.vue`, rules in `composables/documentNavigator.ts`). It mirrors no
folder on disk (sc-151 was dropped); the app owns the layout under `jobs/` (`documents.md`). It reads `documents:index`,
every document and loose markdown and PDF file with its front matter id, kind and template role, and joins
it to the trackers' links in the renderer, so the cards need no IPC of their own.
- The navigator joins its `entries` prop through `documentLinks` itself rather than reading the store's
  `links` (sc-407): the rule is still the one function, and the list and its links can't come from two
  different reads of the folder. Its component tests and the harness also pass entries without the store.
- "Other documents" excludes a file linked from any search, not just the active one, so switching
  searches doesn't make another search's documents look orphaned.
- Delete is `applicationDocument:deleteDocument`, which trashes the document's folder and drops every link
  with its id, since a link to a trashed document only shows as missing. File links get Unlink only: the copy is
  the app's, and goes with the link once its row is purged (`documents.md`).
- A rename moves the open model and tab ids to the new path in place (`renamePath`) rather than closing
  and reopening, so unsaved edits and undo survive. The model's uri keeps the old path, which nothing reads.
- Cards sort by what needs work: saved with nothing linked first, applied with documents in and closed
  ones last (`navigatorRank`), so the cards worth opening are at the top without filtering.
- The cards are built in steps, so each change redoes only its own: `cardBases` (items, last change) on a
  tracker or folder change, `currentStatuses` on the shared clock (`useNow`), `applicationCards` joining
  them, and `shownCards` filtering and sorting on a search keystroke. The clock ticks each minute and on
  window focus, so `currentStatuses` hands back its last map when no status changed and `applicationCards`
  keeps every card that didn't: a tick redraws nothing, a step that completes redraws its row. A row's
  status dot is the card's, so it and the rank can't disagree.
- Expanded cards and the filter are per machine in localStorage, one shared object like `resumeLayout`.
- The panel rereads on folder events (sc-146) and after each of its own actions.

**The navigator's folders are virtual** (sc-375, `store/navigatorFolders.ts`,
`main/handlers/navigatorFolderHandler.ts`, rules in `shared/navigatorFolders.ts`). A folder is a row;
moving something into one changes no file, so a move never has to ask about unsaved edits or reopen
tabs. An application names its folder (`applicationTracker.folderId`); an other-documents folder lists
its files as `id:` / `path:` keys in a JSON column, since loose markdown and PDFs have no id and a
second table would need its own ownership and change routing for a list that small. Lookups try the id
key then the path key, so a file filed before its first save gave it an id keeps its folder; rename
and "Make document" rekey path keys (`rekeyDocument`). A rename by another program loses a path key's
folder, which is acceptable for loose files. Keys aren't pruned against the index on reload, since
a resume folder that is briefly unavailable would empty every folder; a delete from the app drops its
keys instead (`forgetDocument`).
- Applications folders belong to a job search (owned by it, so they go and come back with it); other
  documents' to none, since those documents aren't any search's.
- Deleting a folder moves its contents up rather than cascading, so `parentId` and `folderId` are
  non-owning. The delete returns what it moved so undo can put it back.
- Depth (10 levels below a top folder) and cycles are checked in main and, for drop targets, by the same
  shared functions in the renderer.
- Dragging and "Move to…" (sc-432) decide where an item may go in one place
  (`composables/navigatorMoves.ts`), so the list never offers a folder a drop would refuse. "Move to…" is
  a dialog rather than a submenu since `ContextMenu` has no submenus, and it is how the keyboard files a row.
- Searching or filtering prunes folders with no match and shows the rest open, so a match is never
  hidden in a closed folder.

**Documents open in the applications page's tabs** (sc-256, `composables/documentTabs.ts`,
`components/resume/DocumentTabs.vue`). `TabArea.vue`/`TabStrip.vue` are shared with the applications tabs
and take the layout and its changes as props; both pages use the same pure layout model
(`tabLayout.ts`). Markdown and its render are separate tabs (`markdown:<path>`, `pdf:<path>`; a folder
PDF is `file:<path>`) rather than a view toggle, so "side by side" is just two
panes. No preview tab: documents are opened deliberately from the panel, so every tab is pinned.
- A document's model lives while any of its tabs is open, and its save state is one thing across them:
  unsaved markdown or style edits put the dot on every tab of it, and Save on any of them saves both. So
  closing one of several tabs doesn't ask, as the edits stay with the rest; only the last tab asks, and
  the Style tab about the style, which closes with it. Rejected: a dot only on the tab that "holds" the
  edits, with a discard on close reverting the buffer for the tabs left open, which made the markdown
  and its PDF read as two files.
- Each markdown tab has its own Monaco editor (bodies stay mounted, hidden), so view state needs no saving.
- The layout is one per machine in localStorage, written synchronously on every change. Restoring drops
  tabs whose file is no longer listed or can't be read.
- Tab shortcuts have their own `tabs` scope, which conflicts with every other, since both tabbed pages
  register them.
- A file tab of an application's document leads with who it is for, "Acme · Resume" (sc-419,
  `documentName`), since every application's documents are named "Resume" and "Cover Letter". The owner is
  the linked application's company, else the folder under `jobs/`. Always, not only when two open tabs
  share a name: a title that changes as other tabs open and close is worse than a longer one. The close
  prompt and the leave dialog use the same name, through the tabs' `nameOf`.
- A tab id's second half is a file path only for `PATH_TAB_KINDS`; for the rest it is an id. Renames,
  deletes and folder moves all read that list (sc-462), where each used to exclude id kinds by name, so
  a new id kind is safe from them without being listed anywhere. A removed link closes its tabs with `forgetLink`.
- A document opened only for a Style tab that then fails to open is closed again, on open and on restore:
  with no tab, nothing else would close it, and it would keep a chat and take reloads.
- An application's job description is a tab too (`listing:<tracker id>`, sc-258,
  `components/resume/JobDescriptionView.vue`), so it can sit beside the markdown while tailoring. It reads the
  stores rather than a copy, so edits elsewhere show live, and needs no model. `openListing` is the entry
  point the AI editor can reuse to show what it read.
- The work journal is a read-only tab too (`journal:work`, `components/resume/JournalView.vue`), to read
  while writing. It reads the journal store like the job description reads its listing; editing stays on
  the Journal page rather than a second set of forms here.
- A document's look file is a tab too (`style:<path>`, sc-318, `composables/openStyles.ts`,
  `components/resume/StyleEditor.vue`). Its list is separate from `openDocuments.ts` since a look file has
  no render, front matter or id of its own. The rules for a buffer over a file on disk (dirty, conflicts,
  keep mine, the save queue) are shared: two copies of them drifted into sc-384, so each list holds a
  `composables/fileBuffer.ts` per file (sc-385). sc-377 chose that over one generic collection, which needed
  a hook per difference. A style's kind switch is `otherFile` on what the buffer reads: it never matches,
  and taking it starts a fresh undo. Front matter edits stay in the components, through the buffer's
  `replace`, since only documents have front matter and each caller's error differs. The tab also holds
  the document's model, so a save can
  re-render and "Go to line" works with only the Style tab open. A style save always renders: the look
  changed, which "Out of date" (a buffer newer than its render) doesn't track.
- Style files are highlighted by our own Monarch tokenizer (sc-540, `composables/typstLanguage.ts`), since
  Monaco ships no typst grammar. It colors rather than parses: `#` starts code, which runs to the end of
  the line for a statement (`#let`, `#set`) or through a call's brackets otherwise. A pandoc template's
  `$var$` reads as math, which is how typst would see it; a separate pandoc-typst language wasn't worth it
  for the one file.
- The Style tab opens on a settings form (sc-319, `components/resume/StyleForm.vue`), with "File" for the
  text. The form edits only front matter, through `withFrontMatterKey` on the document's model, so the
  AI and other editors see YAML, switching between form, style and full template loses nothing, and an edit
  renders, undoes and saves like typing. Its controls are data (`shared/styleSettings.ts`: type, options,
  default, label); `two-weeks.lua` checks the built-in keys from rules generated out of the same list
  (sc-532, `rendering.md`). The sc-319 keys reach the style only when set, so each starter keeps its own defaults and
  documents without them render as before (`templates.settings.test.ts` checks unset equals the defaults written
  out). Fonts come from `typst fonts` on the render's font path (`documents:styleOptions`). No Insert
  menu entries: the menu inserts body blocks, and the form covers front matter.
- The controls are the settings the style declares (sc-320, contract in `rendering.md`), so an
  edited or shared style shows only knobs that do something. `documents:styleSchema` reads them with
  `typst eval --in -` on a fixed source that imports `/style.typ` and puts its `settings` in
  `#metadata(..) <tw-settings>`, normalized in typst (colors as hex, lengths in pt), under the render's
  sandbox. Real typst, so nothing is parsed by hand; `eval` rather than `typst query`, which
  0.15 deprecates. Cached per `style.typ` stamp, and only the saved file: the form reads again when the
  style is saved or changes on disk, not on every keystroke. A style without `settings` (and a full
  template) gets the sc-319 list and "may not use every setting" note. A schema that doesn't evaluate shows its typst error instead of controls.
- **A front matter key that does nothing is a Monaco warning, not a render failure** (sc-416,
  `shared/frontMatterWarnings.ts`). Unknown keys stay legal, since users and other tools add their
  own. `openDocuments` keeps each model's saved schema (by model, so a rename keeps it) and reads it
  again when `openFolder` sees the style saved, replaced or changed on disk; until the first read, and
  when the schema doesn't load, it warns only about empty settings, as every declared key would read
  as unknown. An advanced style gets the same, since every key is a pandoc variable to it. The app's own keys are `shared/frontMatterKeys.ts`; `RESERVED_KEYS` in
  `styleSettings.ts` repeats them until the style settings stream that owns that file imports it.
- "Reset to style defaults" removes the keys of the form's style settings but `max-pages`, which is
  the app's check rather than the style's, in one `replace`, so one undo takes it back. The starters
  carry no commented settings block, which the form's real keys would sit beside. It sits in the
  Style tab's header, as it acts on the whole form, which `StyleForm` exposes to `DocumentTabs`.
- The form shows an unset key's default as a real value, not a placeholder, so it reads as what the
  PDF uses. Showing or retyping it writes nothing, so the key stays unset and follows the style if its
  default changes; picking the default over another value writes it, and the reset is how to unset.
- The header and letter keys (`name`, contact, `links`, a cover letter's recipient and `address`) have a
  Details panel at the top of the markdown tab (sc-412, `components/resume/DocumentDetailsPanel.vue`,
  `shared/documentDetails.ts`), over the folded front matter they live in, rather than a view in the
  Style tab (they aren't style) or a tab of their own (they belong with the words). Like the Style form it
  edits the model, here with `withFrontMatterEntries`, since `links` and `address` are lists. A link or
  address line with no text stays in the panel until it has some: written, an empty url fails the render.
  It opens by itself while the name is missing or a field it shows holds a starter placeholder, decided at mount so typing the
  name doesn't fold it away, and a toggle is kept per document in localStorage (`documentDetailsOpen`, by
  front matter id else path, the newest 200), since the choice is about that document's header.
- A drawn signature (sc-792, `composables/signaturePad.ts`) is kept as strokes and drawn again at print size for the PNG,
  rather than read off the pad's canvas. Drawing saves through the same image path as a picked file, so touch and pen support
  is only the pad. A PNG rather than an SVG, so there is one kind of signature image to check and export.
  The PDF scales every signature to its size's height, so the crop has a least height; a flat line cropped tight printed
  inches wide.
- Both edit helpers find a key's line by scanning lines, with `frontMatterKeyOf` decoding a quoted key the
  way YAML does (sc-704), rather than editing through the `yaml` AST: re-stringifying the block would lose
  the user's comments and formatting. The key line keeps its quotes on write.

- "Copy style from…" and "Update style" work on the saved file, so they wait for a save rather than ask about edits. When
  the file under the buffer switches kind (theirs, or the app's), the buffer takes it with a fresh undo
  stack, so undo can't put a style's text into a pandoc template. Under unsaved edits it is a conflict
  that can only be taken (sc-388): the edits are the old kind's text, so keeping them would save typst as
  a pandoc template, and merging two kinds means nothing. The tab keeps the buffer's file name
  (`name`) apart from the folder's (`diskName`) until the buffer takes the new file.
- **"Copy style from…" lives only in the Style tab** (sc-413, once "Change style…" with entries in the
  PDF tab and the row menu too). Swapping the whole look is a style decision, so it sits where the style
  is edited, and with one entry its header's save lock covers it rather than a redirect from elsewhere.
  It runs through `DocumentTabs`' `replaceStyle` and `openFolder.replaceStyle`. Clearing the style
  settings after a replace is an edit to the markdown buffer, opened for it, rather than a write from
  main, so it renders, undoes and waits for a save like the form's reset; it takes out the old style's
  keys, read before the replace, the new one's and the built-in list, since a key from any of them would
  override the new style.

**The AI chat sits under a markdown tab's editor, one chat per open document** (sc-292,
`components/resume/ResumeChatPanel.vue`, `composables/resumeChat.ts`; the session is in `ai.md`).
`DocumentTabs.vue` keeps the chats by Monaco model, not path or tab, so a rename keeps the
conversation and closing the panel or switching to the PDF doesn't stop a reply. A chat is made with
its document and disposed when its tabs close; nothing runs until the first message.

**The AI chat's proposed edits show in the tab in place of the editor** (sc-291,
`components/resume/ProposalDiff.vue`, `ProposalBar.vue`; the rules are in `ai.md`). Monaco's diff
editor, inline by default like a git diff with the unchanged parts folded, side by side from the bar's
switch (per machine in `resumeLayout`). The original side is the buffer's own model, so an accepted
hunk shows at once; the proposed side is a scratch model the component makes from the chat's text.
The markdown tab and the Style tab each show their file's, as the conflict view does, and a conflict
diff wins over it. "Edit the document" in the bar shows the editor instead, with the bar kept, rather
than locking the buffer: typing lines the proposal up again.
- Accept and Reject are kit buttons in a view zone under each hunk, teleported from the component so
  they keep the app's i18n. Not Monaco's margin arrow: it draws only side by side and only reverts,
  and a hunk needs both. Hunks are the diff editor's own (`getLineChanges`), so the buttons sit on the
  blocks it draws; the zones clear on any change until the diff catches up, since a stale hunk would
  name the wrong lines. `ignoreTrimWhitespace` is off, so a change of spaces shows before it lands.
  Monaco draws its text layer over view zones, so a zone with controls needs a `z-index` or it gets no clicks.

**Leaving the page parks the chats rather than ending them** (sc-427, `composables/keptChats.ts`). The
page drops every model on leave, so a chat held by model went with it, a reply in progress included.
`DocumentTabs.vue` parks each chat on unmount by the document's front matter id (else its path) or the
question id, and opening that document or question takes it back. The page disposes its models in
`onUnmounted`, after the tabs' own unmount hook, so the chats can still read them.
- A reply in progress finishes rather than the leave asking about it: the leave already asks about
  unsaved edits, and a second question for a reply that can land safely is one too many. Its edits
  wait in the chat (`detach` swaps in a stand-in buffer) and go into the buffer when the page opens it
  again, only if it reads as it did on leaving, which is the file after a Save. After a Discard, or a
  change on disk, they are dropped with the usual skipped message, rather than written over the file:
  main never writes documents, and that change would be lost. Dropped edits read as undone (the
  buffer is back at the reply's start), so the model is told with the next message. With review on
  (sc-291) nothing waits: the edits are the chat's proposal, which the reopened buffer lines up with
  as with any change, so edits on text a Discard put back come back stale rather than dropped.
- A question's draft is parked with its chat instead: the answer saves through the store as typed,
  and its draft already merges a change from elsewhere, so an answer written while away just lands.
- A parked chat with no reply in progress stops its session, as Stop does, and one whose reply ends
  while parked does then, with the tab's dot: nothing shows it, and a session holds a CLI process.
  The next message carries it on from the conversation.
- Kept until the app quits or AI is turned off. A document not reopened keeps its chat parked, with no
  session, until it is. A document with no id keyed by path loses its chat if renamed while away. Open and height are per
machine in `resumeLayout`. The
unseen-reply dot goes through the tab strip's `tab-actions` slot rather than a new `TabArea` prop.
- "New resume with AI" (sc-297, `ai.md`) reaches a chat through `DocumentTabs`' exposed `startBuild`,
  since the tabs own the chats; the page only opens the tab first. Its Discard bar is keyed by model
  like the chat, so a rename keeps it, and lasts until Keep or the document closes.

**An application question is a tab too** (`question:<question id>`, sc-429,
`components/resume/QuestionView.vue`), so its answer can sit beside the resume and the job description it
draws on. Like the listing tab it reads the store, not a file, so it has no model, isn't dirty and never
prompts: the answer saves as typed. `DocumentTabs.vue` keeps each open question tab's draft and chat by
question id, made when the tab opens and disposed when it closes, as documents' chats are by model. The
navigator lists questions on their application's card rather than in a section of their own, since a
question is only ever about one application. A deleted question's tab stays, saying so, so an undo brings
it straight back.

**One Monaco model per open document, owned by the page** (sc-152, `composables/openDocuments.ts`). Undo, cursor
and folds survive switching documents, so switching never prompts; closing a dirty tab, leaving the page or
closing the window does.
Models are disposed on unmount. Monaco (~4 MB) is imported on first open, not at startup.
- The rules that span the open documents, styles, tabs and folder index are one module,
  `composables/openFolder.ts` (sc-382, sc-402): folder changes, a look replaced, template default
  succession, "save before export", start-up, and rereading the index after every write. The index
  rereads after every buffer write through one `onSaved` on each of `openDocuments` and `openStyles`
  rather than a `saved` event per caller, which missed the save shortcut and the close prompt (sc-401).
  It constructs the three collaborators and hands them out rather than absorbing them, so a rule that
  touches only one of them goes in that one (the save shortcut's Style-tab rule is `documentTabs`'s
  `save`). That keeps it to the cross-module rules. Dialogs are ports that return
  answers (`ask`, `pickSuccessor`, `confirmRemove`, `confirmSave`), so wording stays in components and
  tests pass fakes (`openFolder.test.ts`; `ResumesPage.test.ts` mounts the page with its children
  stubbed, for the wiring only). Rejected: the rules as free functions the page wires up, which leaves
  the wiring (which callback goes where, when the index rereads) untested, the problem it was for.
  `DocumentTabs.vue` takes the module as one `folder` prop.
- `store/documents.ts` stays the index and its writes, since five dialogs and the application page use
  it; the module only decides when the resume page rereads it, so replacing a style calls main
  directly and `lookChanged` rereads once. Lifetime stays with the page's unmount. Overlapping index
  reads (several saves at once) resolve to the latest one started (sc-655), so an older reply can't
  land over a newer one.
- Rename, "Make document", a new template and opening a file a dialog created are in the module too
  (sc-699): each writes the index and moves or opens a tab. The page keeps their busy flag, error and
  dialogs. The "Make it a document?" confirm stays in the page rather than becoming a port, since it
  comes before the rule runs, not in the middle of it.
- Deleting or untemplating a kind's default makes the picked successor the default first, so the kind is
  never without one, and puts the old default back if the delete or untemplate then fails (sc-697). If
  that write fails too, the error adds that the default moved, so it isn't silent.
  Rejected: delete first, then set the successor, which leaves no default if the second write fails, and
  one main-side handler, which the two separate store writes didn't need.
- Every editor feature is registered (`features/register.all`), with markdown and typst the only languages
  and only the editor worker. The worker is a separate file loaded relative to its chunk; if Electron
  refuses it under `file://`, Monaco runs it on the main thread with a console warning.
- Monaco's Tab indents, so each editor names its tab focus toggle in a corner hint while it has focus
  (sc-664, `composables/tabFocusHint.ts`). A hint on focus rather than a status bar: the editors have no
  status bar, and a line that is always there is noise for everyone who never needs it. The key is
  Monaco's (Ctrl+M, Ctrl+Shift+M on macOS) rather than one we bind, so it can't be remapped; the shortcut
  rules reserve it (`renderer.md`).
- Dirty is the model's alternative version id against the one last saved, so undoing back to the saved text
  reads clean.
- Where the buffer stands against the file (clean, edited, conflict, missing) and the render's progress are
  small unions changed only by the pure per-event functions in `documentSync.ts` (sc-360), the first through
  `fileBuffer.ts`, since seven
  handlers each setting their own subset of flags left which combinations could hold unanswerable. Keep mine
  leaves no version matching the file, so undoing every edit after it still reads dirty.
- An open file that an outside change touched but that can't be read (still being written) shows in the
  page's open-error alert until a later reread of it lands (sc-698), rather than a sync state of its own:
  it is usually gone by the next event, and "missing" would offer a Save that writes over the file
  mid-write. `openFolder` keeps the failures per path (`readErrors`) beside, not in, each collaborator's
  `openError`, so clearing one never clears a failed open. They live in `openFolder` though each touches
  one collaborator because they follow folder events, which only it sees. Rereads after the app's own
  writes (`reloadAll`) still skip an unreadable file quietly, since their write went through.
- A first save adds an `id` to the front matter (sc-145); that change goes into the buffer as its own undo step,
  editing only the span that differs.
- With auto-render on, every change goes to `documents:render`; main does the debouncing (sc-147). Off, edits
  only mark the document out of date until Rerender or a save (sc-272). Opening always renders, or reuses the
  cache when nothing changed. Renders took ~1.6s in sc-144, which
  can feel busy on a slow machine, hence the switch.
- The front matter's YAML error is a Monaco marker, set on every change from `parseFrontMatter`. Front matter
  starts folded unless it has an error.
- Leaving the page drops every model, so with several unsaved the prompt is one list with Save or Discard
  per document (`UnsavedDocumentsDialog.vue`, `confirmAll`) rather than a dialog each. It lists dirty models
  (documents and styles), not tabs, since nothing stays open to revert. One unsaved, and closing tabs, keep
  the single prompt.
- Window close: the page cancels `beforeunload` while anything is dirty; Electron then shows nothing, so main
  asks on `will-prevent-unload`. Discard or Cancel only, since main can't save.

**The preview is pdf.js, not Chromium's PDF viewer** (sc-153, `components/resume/PdfView.vue`). The built-in
viewer needs `plugins: true`, goes back to page 1 whenever its source changes, and its toolbar and page can't be
themed. pdf.js draws pages to canvases, so a new render is drawn off screen and swapped in at the same scroll
offset; resize and zoom keep the same spot proportionally. A resize or zoom while new bytes are still drawing
restarts that load rather than redrawing the old document, which would supersede it.
- The size pages are fitted to never depends on whether scrollbars show (a stable gutter for the width,
  `offsetHeight` for the height). Otherwise the fit adds or removes a bar, which changes the fit, and the preview
  flickers. The cost is an empty scrollbar's width at the side of a page that needs no bar.
- A view with no width draws nothing and loads when it gets one: a tab body stays mounted under
  `display: none`, where the fit's 50px floor drew every page tiny and the draw on showing lost the scroll.
  The offset is saved on each scroll, since a hidden view reads 0.
- Links are plain `<a target="_blank">`s placed over each link annotation (`composables/pdfLinks.ts`), not
  pdf.js's annotation layer, which needs its link service and CSS for what is only web links here. The window's
  open handler sends them to the browser. Only http, https and mailto become hrefs, since a shared document's
  `javascript:` link would otherwise run in the app.
- Bytes come over IPC, not a URL. `documents:readRenderedPdf` takes only a path in the render cache shaped like
  a render's output; `documents:readPdf` only a `.pdf` inside the resume folder. Both are window channels, since
  the CLI's JSON can't carry bytes.
- Imported with the first preview (~430 KB, plus a 1.2 MB worker copied as an asset). If the worker can't start
  under `file://`, pdf.js runs it on the main thread with a "fake worker" console warning.
- Canvases only, no text layer, so preview text can't be selected.
- Auto-render and zoom are per machine in `resumeLayout`, which hands every caller the same object so one
  component's write can't put back another's stale field.
- Page counts above the page limit show in the warning color, unless that check is off. The limit is the
  document's `max-pages` front matter key when valid (sc-294), as of the markdown the shown PDF was made
  from, else the user's. It is a front matter key, not a setting per file elsewhere, so it travels with
  the document and its templates; the Style form shows it under every style, as "Checks".

**Resume checks run in the renderer on the rendered PDF, after every render** (sc-368,
`shared/resumeValidation.ts`, `composables/resumeChecks.ts`, `components/resume/ValidationPanel.vue`). Reading
a one-page PDF's text takes milliseconds, so there is no button to run them. They read the PDF rather than
the markdown because the point is what an applicant tracking system gets back out of the file: page count,
size, whether there is text at all, and what a resume parser makes of it. `RenderPreview` opens the bytes it
already loaded as a second pdf.js document, since the parser needs `fontExtraProperties`.
- The parser is a port of OpenResume's (`shared/openResume/`, its README lists the changes), not a
  dependency: upstream ships it only inside its app. It is AGPL-3.0 like this app. It finds a section by a
  bold, uppercase line or a known keyword, and a new entry by a wider line gap, so both starters parse; it
  can't split "Title · Company" into its parts, so the checks need only an entry's date, not its title.
- The checks are pure functions of what was read (text items, image count), the markdown, the listing's
  skills and the settings, so the CLI or the AI tools can run them without the renderer. Tables are counted
  in the markdown since a PDF has no table to find; images are counted in the PDF, so a style's count too.
- Placeholder text (sc-411) looks for `STARTER_PLACEHOLDERS`, kept beside the starters in `documentStarters.ts`
  and listed as the PDF prints them (an entry heading's `|` prints as `·`, so its parts are listed apart).
  `resumeChecks.test.ts` renders both starters and expects every listed string found, so an edit to either
  shows. Matching is case-sensitive so prose like "your name" doesn't warn, and longest first so the
  starter email isn't listed again as `example.com`. Templates skip it: they keep the starter text on purpose.
- Fonts (sc-426) takes typst's missing-font warnings from the render that made the PDF shown: its notices
  carry the family and front matter line (`missingFontsIn`), so nothing reads stderr a second time and a
  reused PDF's sidecar notices count too. A PDF found in the cache from an earlier session, shown under a
  failed render, has no render behind it, so `notices` is absent (unknown) and the check is skipped
  rather than passed; a render with no warnings says `notices: []`. Templates run it, since a shared template imported without
  its licensed font is the usual cause. The AI chat isn't told about it (RES-178): it can't add a font.
- Listing skills, not words from the description: the skills are already curated per listing, and picking
  keywords out of prose would warn about words nobody chose.
- Settings are one JSON column, `user.resumeValidation` (checks turned off, the two limits), so adding a
  check needs no migration; a new check is on for everyone. A setting out of range reads as the defaults.

**Spell check is Electron's spellchecker, called from preload** (sc-274). Monaco draws its own text, so
Chromium's underline never appears in it. `webFrame.isWordMisspelled`/`getWordSuggestions` are synchronous and
local, so `window.spellcheck` is a second preload bridge rather than IPC; only "Add to dictionary" crosses to
main (the session's custom dictionary, the OS one on macOS). `shared/spellcheck.ts` picks the words: no front
matter, code, urls, link targets, attributes or `\commands`, and no word with a digit or a capital after its
first letter (acronyms, "TypeScript"). Verdicts are cached per word for the session. On Windows/Linux the
dictionary downloads on first use and every word passes until it has, so main forwards the session's
`spellcheck-dictionary-initialized` and the renderer drops its cache and rechecks open documents.
