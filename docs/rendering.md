# Rendering

Markdown to PDF: the bundled tools, the render service, a document's look and the markdown conventions the templates, the formatting helpers (sc-154) and the AI tools share.

**pandoc and typst ship with the app, so the resume editor needs no setup** (sc-144). Markdown → PDF is
`pandoc --pdf-engine=typst`. Pinned in `scripts/fetch-tools.ts` with sha256s from the GitHub releases; the
binaries are fetched, not committed. Like the Claude CLI they are spawned directly, never through a shell.
Settings → About runs `--version` on both each time it opens, so a `tools:fetch` or a quarantined binary shows
without a restart. Dev startup logs the same check as a reminder; packaged builds skip it rather than spawn
pandoc every launch. Cost: pandoc.exe is 235 MB unpacked (42 MB zipped), typst.exe 52 MB (22 MB).

**Licenses.** pandoc is GPL-2.0-or-later, typst Apache-2.0. Both run as separate, unmodified programs.
`THIRD_PARTY_NOTICES.txt` holds the source links, a written source offer for pandoc and the full license
texts, committed because the mac and linux pandoc archives carry no license files. Bumping a version means
updating it too.

**Fonts: typst's embedded set, the app's `typst-templates/fonts/`, and the user's `.fonts/`** (sc-316).
Embedded: Libertinus Serif, New Computer Modern (+ Math), DejaVu Sans Mono. Without `--ignore-system-fonts`
typst falls back to system fonts for missing glyphs (a ✓ came out in Segoe UI Emoji on Windows), so output
differs by OS; the render service passes it. typst embeds no sans-serif text font, so the app ships Source
Sans 3 (OFL-1.1, regular, italic, bold and bold italic only) and keeps it on every render's font path, not
in one document's folder, so any template can use it. It also ships Carlito, Liberation Sans and EB Garamond
(sc-417, OFL-1.1, the same four styles, about 7 MB together): open stand-ins with Calibri's and Arial's
metrics and a Garamond, the fonts people look for first, so a resume needs no font licensed to one computer.
`.fonts/` in the resume folder is on the path too when
it is a real folder: the user's own fonts, and where imported templates put theirs.

**Installed fonts are copied into `.fonts/` when picked, never read from the OS** (sc-417,
`main/render/fonts.ts`). Renders keep `--ignore-system-fonts`: with system fonts on, a render took ~0.25s
longer (379 families on a Mac) and glyph fallback differed by OS again. The Style form lists installed
families from `typst fonts --variants` without the flag, which gives typst's own family names and each
file, so main copies files it found itself, never a path from the renderer. A copy is named with its family
in front when the file name doesn't start with it (`times.ttf` → `Times New Roman-times.ttf`), since export
takes `.fonts/` files by that prefix and export's name rule. "Add font…" can only learn the family once
typst reads the copy, so it renames the copy after. A name a different file already has gets a number
before the extension (`Inter-2.ttf`, sc-524) rather than dropping either, and the same bytes are not copied
twice; the number keeps the family prefix export matches by. typst still picks fonts by family, not file,
so two versions of one family in `.fonts/` can still stand in for each other. Families over 50 MB (CJK, emoji) are refused to keep them out of the
folder's history. A `.ttc` copies and renders but export skips it, as packages take `.ttf`/`.otf` only.

**A missing font is a notice, not an error.** typst warns "unknown font family" (lowercased) and exits 0
with a fallback, so the render reads its stderr and returns `notices` with the front matter line when a
font key names it. Notices go in the cache sidecar so a reused PDF keeps them. Libertinus covers Latin,
Greek and Cyrillic; CJK and emoji render as missing glyphs.

## Render service

**Rendering is two steps, pandoc → typst source → typst, not `--pdf-engine=typst`** (sc-147,
`main/render/renderDocument.ts`). With the typst source in hand, a typst error's line is traced back to the markdown.
Broken front matter is reported from our own YAML parse before pandoc runs, with its file line. Front matter
fields reach the template as pandoc metadata.
- **A typst error finds its markdown line through line markers from our own pandoc reader** (sc-526,
  `typst-templates/markdown-lines.lua`). pandoc's `markdown` reader keeps no source positions and
  `sourcepos` exists only for commonmark (pandoc 3.12 refuses `markdown+sourcepos`). Moving documents to
  `commonmark_x` would change how existing markdown reads (list indents, `\newpage`) and wrap every block
  and word in a position Div/Span. So the reader parses with `markdown` as before and again with
  `commonmark_x+sourcepos` only for lines, pairing top-level blocks by type and opening text. The dialects
  can split the same lines into different blocks (a list with no blank line above it), so a block with no
  pair gets no line rather than its neighbour's: a wrong line is worse than none. Top-level only, since a
  comment inside a typst list item or call could change the output. A full template's lines aren't
  markdown, so its error is still found by its text. The second parse costs ~25 ms a render.
- PDFs go to `userData/render-cache/<hash of folder path>.pdf`, never the resume folder, so typing doesn't write
  the user's files and the watcher and history repo never see build output. Export copies out of it (sc-259, `documents.md`). Keyed by path,
  not front matter id, because copying a document to tailor it copies the id too; two sharing a key cancelled
  each other's renders and overwrote each other's PDF. A rename just renders fresh.
- `SweepRenderCache` runs at startup like the image sweep: it deletes PDFs no document folder keys to (so a
  deleted document's, or every one after a folder switch) and temp files over 10 minutes old. If the
  folder can't be listed it deletes nothing, since an unplugged drive would look like every document was deleted.
- An unchanged document reuses its cached PDF (sc-272, `main/render/renderStamp.ts`), so opening a tab or
  restoring tabs at launch doesn't wait on pandoc. Each render writes `<key>.json` beside the PDF: a hash of the
  markdown it was given, the stamps (size, mtime, inode) of every file in the document folder (any template
  file name, so sc-317's `style.typ` counts with no change here), the font folders, the Lua filter and the
  tool binaries (a tool or app update changes them). The sidecar is removed before the PDF is replaced and
  written after, so a crash between can't vouch for the wrong PDF; a failed render leaves both, still true
  of each other. A call with nothing waiting (opening a tab) checks before the debounce, so a hit is instant.
  One that replaces a waiting or running call (typing) checks after it, and a replaced check stops between
  files: checked first, every keystroke walked the document and font folders in main. So undoing back to the
  rendered text reads "Unchanged" a debounce later, not at once. Stamps rather than content
  hashes since the folder may hold images; a touch with no change re-renders once. "Rerender" passes
  `force`, the escape hatch if a stamp is ever wrong. The sweep removes a stamp with its PDF.
- Template thumbnails (sc-303) are the template's PDF from the same cache, through `documents:templatePreview`:
  the saved file, reused when fresh. While the editor has a render of that template waiting or running, it
  gets what the cache holds rather than cancel it, so a template with unsaved edits may show them until its
  next render of the saved file. The renderer draws page 1 once per render into an object url
  (`composables/templateThumbnails.ts`), and asks again on each mount, so an edited template updates.
- "Copy style from…" thumbnails (sc-413, `main/render/stylePreview.ts`) render the user's saved
  `document.md` in a scratch folder holding the candidate template's folder (its look file, images)
  under the document's own files minus its look, as a history version renders: the user picks a
  style by how their own resume looks, not by placeholder text. Not cached by stamp, since the
  dialog opens rarely; the template's own thumbnail shows until it lands or if it fails.
- Calls are debounced 800ms per document; a newer call cancels the waiting or running one (it resolves null)
  and kills its processes. typst writes beside the cached PDF and renames over it, so a failure keeps the old one.
- Page count is read from the PDF's page tree (`main/render/pdfPages.ts`): typst writes it uncompressed. A real typst
  PDF in `test/main/render/fixtures/` pins that; if a typst bump starts compressing it, pages read as null.
- typst's `--root` is the document's folder and the source comes on stdin, so an image beside `document.md`
  resolves by its bare name, and a template can't read the user's other documents.
- `compileTypst` runs one of the app's own typst sources with no pandoc step, under the same sandbox and
  the app's fonts only: the work search report (sc-498, `applications.md`), whose rows it reads as a JSON
  file in its root.

## The look

**The look is the document's own style or pandoc template plus one Lua filter** (sc-148, sc-316, sc-317,
`main/render/documentTemplate.ts`, `typst-templates/` shipped via `extraResource`). Markdown stays plain so the
AI tools and other editors can read and write it; `document.md` goes through its folder's look whatever its
`kind`, since the folder was made for that kind. A folder with neither or both look files fails the render
with a message saying which rather than falling back to a look, which would hide that it is gone. The
filter checks the built-in settings and hands them to the template as raw typst (settings a style declares
go as data, sc-320, below), so user text never lands in code
position; a bad value fails the render as `two-weeks[<key>]: <message>` on stderr, which the render service
shows with the key's front matter line. `--data-dir` points at `typst-templates/` so a pandoc setup in the
user's home can't change output.
- `style.typ` is the default look and plain typst (sc-317): the `$if(name)$` parts of a full template made it
  hard to edit by hand, and most edits will come from the AI or the Style form anyway. The app owns a glue
  pandoc template per kind (`typst-templates/glue/`) that imports `/style.typ` and does `#show:
  resume.with(...)` with the settings (contract under "Resume markdown"). The arguments come from the
  `RULES` table in `two-weeks.lua` as `twStyleArgs`. `RULES` is generated from `STYLE_SETTINGS`
  (`shared/styleSettingsLua.ts`, `npm run style-rules`; a test fails while it is stale) because the form
  and the filter each checked their own copy and could disagree (sc-532). A new built-in setting is an
  entry in `STYLE_SETTINGS`; the filter needs code only for a new type or a value typst spells
  differently (paper names, alignments). `templates.settings.test.ts` runs each built-in case through
  both checks with real pandoc, the form side on a format locale whose lists drop the serial comma.
  The Lua messages are generated in English, and a choice's list of options is pinned to en-US in the
  form too (`formatChoiceList`, sc-702), so the two word a refusal alike on any format locale. Pinned
  rather than passing the form's list into each render, so the filter's rules stay generated and fixed.
  A built-in default is passed to every style, so give one only to a key the style contract
  always passes (paper, margin, font-size, accent).
  `pandoc-template.typ` stays the escape hatch; `documentTemplate()` is the one place that picks the file.
- typst runs in the document's folder, so an error in `style.typ` names it relative to there and the render
  reports "style.typ, line 3: …" (it isn't a markdown line), with `styleLine` so "Go to line" opens the
  Style tab there (sc-318). A full template is expanded into the source, so its error goes to the
  template line with the same text, which finds its literal lines. An error on the glue's own lines (up to the `)`
  closing its `#show:`) is the style breaking the contract: "style.typ doesn't define entry" for an
  unresolved import, else "style.typ: <message>". A missing `resume`/`cover-letter` when `style.typ` defines
  the other kind is a `kind` edited away from the style, so the error says that, on the `kind` line (sc-420).
- **The UI and the Resume guide call `pandoc-template.typ` an "advanced style"** (sc-414); "template"
  there only ever means a document others are copied from, and "look" is a code and docs word, the UI
  saying "style". The code keeps "full template" (`TEMPLATE_FILE`) and the file
  name, since renaming them buys users nothing.
- **No "Convert to advanced style…"** (removed after sc-414): turning a style into a pandoc template
  confused more than it helped. A full template now only arrives with a template that has one.
- "Copy style from…" (once "Change style…", sc-413) and "Update style" (sc-415) both go through
  `ReplaceDocumentStyle` (sc-318): it copies a template's look file over the document's and removes the
  other kind, so a document can go back from a full template to a style. Same kind only: a
  resume's style doesn't export `cover-letter`. `document.md` is untouched, so settings in front matter carry over.
- A style isn't a pandoc template, so the partial check doesn't apply to it; it gets the same typst limits
  (root, no packages) as any template.
- Templates come from strangers (shared templates), so one gets no code of its own: only our Lua filter
  runs, a template that uses a pandoc partial is refused (`$../x()$` reads any file, `../` included), and a
  symlinked template counts as missing. typst's package paths point at a folder that never exists, and
  typst downloads `@preview` packages with no flag to stop it, so it runs with every proxy variable set to a
  closed local port, and without the shell's `TYPST_*` or `NO_PROXY`.

- Declared keys that aren't built-in are checked in main against the schema (`declaredValues`, the same
  check the form shows) and reach the style as data: one `--input tw-settings=<json>` that the glue
  `json()`-decodes and spreads into the style's call. Never spliced into typst source, so a value can't
  land in code position; key names must be lowercase kebab, and the app's own keys (`name`, `date`, …)
  are refused. A built-in key a style declares keeps its built-in control and Lua check (the schema adds
  only its default), so their checks and full templates' `tw<Name>` variables are unchanged.
- **A full template's declared settings live in `template-settings.json` beside it** (sc-324).
  A pandoc template can't be imported to query its settings, so renders read the file instead; it
  arrives with a template that has one. A separate file rather than a comment in the template, so the
  user's template edits can't break it. It may come from a stranger's package, so a broken one fails the
  render, since nothing else would report it. The file doesn't follow later template edits; it is the
  user's to edit or delete.
- The schema read is cached per `style.typ` by a stamp of every file in its folder but `document.md`
  (`inputsStamp`), so a style importing another file there refreshes when that file changes.

- ATS: one column, real text in reading order (the entry date is `h(1fr)` on the same line, not a grid or a
  second column), hyphenation off so keywords aren't split across lines.

## Resume markdown

**The user-facing version is `src/assets/resume-guide.md`** (sc-299), shown read-only in the Resume guide
tab (`guide:resume`, `components/resume/GuideView.vue`) from the Style tab's header and the Templates tab.
One shipped markdown file rather than help text in components, so the AI tools can hand the same text,
style contract included, to a model; the renderer imports it `?raw`, and so does the resume chat's prompt,
by section (sc-326, see ai.md). It is the full reference for users:
change it with the code. `templates.styles.test.ts` renders its example style, front matter and markdown, and
`styleSettings.test.ts` checks it names every built-in setting, option and snippet prefix. This section
keeps only what the code needs explained.

Front matter, all optional:
- Header: `name`, `email`, `phone`, `location`, `links` (a list; a bare url shows without its scheme,
  a `text:`/`url:` pair or `"[label](url)"` sets the text; a site with no scheme gets `https://` so the PDF
  link opens). The contact line joins what is set with `|`. No `name`, no header.
- Cover letter: `date` (else today, long form), `recipient`, `recipient-title`, `company`, `address` (a list of
  lines).
- Signature (cover letters, sc-792): `signature-font` (a family; signs with `signature-text`, else `name`) or `signature-image` (a file in the
  document's folder, wins over the font), `signature-size` (`small`, `medium`, `large`).
- `closing-position` (cover letters, sc-792): `below-text` (default), `bottom-left` or `bottom-right`.
- Settings: `paper` (`letter` default, or `a4`), `margin` (`0.6in` resume / `1in` letter; in, cm, mm or pt, up
  to 2in), `font-size` (`10.5pt` / `11pt`, 7 to 16, pt only; a bare number is pt), `accent` (`#rrggbb`, default
  `#1f4e79`, for the name, section headings and links).
- Style settings (sc-319), unset meaning the style's own choice: `font` (a family name), `line-spacing`
  (`tight`, `normal`, `relaxed`), `heading-case` (`upper`, `as-written`), `heading-rule` (`true`, `false`:
  Classic's rule under section headings, Sans's bar beside them), `name-align` (`center`, `left`),
  `contact-separator` (`"|"`, `"·"`, `"•"`; quote `|`, YAML reads it as a block scalar). Classic: Libertinus
  Serif, uppercase, rule, centered. Sans: Source Sans 3, as written, bar, left. Cover letters default to
  no rule and headings as written.

**The style contract** (sc-317, `style.typ`, plain typst). A resume's style exports `resume`, a cover letter's
`cover-letter`, and both export `entry`. The app calls `#show: resume.with(..)` (or `cover-letter`) with
named arguments and the document as `body`:
- Both: `name` (content or `none`), `contact` (array of content: email link, phone, location, links, in
  that order), `accent` (color), `paper` (string, `"us-letter"` or `"a4"`), `margin` (length),
  `font-size` (length). Settings are checked and defaulted before they arrive.
- Only when set in front matter (sc-319), so the style supplies the default: `font` (string),
  `line-spacing` (`"tight"`, `"normal"` or `"relaxed"`), `heading-case` (`"upper"` or `"as-written"`),
  `heading-rule` (bool), `name-align` (`left` or `center`, an alignment), `contact-separator` (string). A
  full template gets every setting as a `tw<Name>` variable (`twFont`, `twHeadingRule`, …), raw typst; the
  sc-319 ones only when set, so test them with `$if(..)$`.
- `cover-letter` also: `date` (content, today when unset), `recipient`, `recipient-title`, `company`
  (content or `none`), `address` (array of content).
- Take `..rest` so settings added later don't break the style.
- Export `settings` (sc-320) to say which knobs the Style form shows; without it the form shows the
  built-in list. One entry per front matter key (lowercase kebab), each a dictionary with `type` and
  optional `label`, `group` (form section) and `default` (shown in the form; the function's own default
  is what renders):
  ```typst
  #let settings = (
    accent: (type: "color", default: rgb("#1f4e79")),
    gap: (type: "length", unit: "in", default: 0.25in, min: 0in, max: 1in),
    columns: (type: "number", default: 2, min: 1, max: 3),
    boxed: (type: "boolean", default: false),
    title-case: (type: "choice", options: ("upper", "as written"), default: "upper"),
    body-font: (type: "font", default: "Libertinus Serif"),
  )
  ```
  A key the user sets arrives as a named argument of that type (`color`, `length`, int or float, bool,
  string); unset, it isn't passed. A `choice` option may be `(value: .., label: ..)` (sc-650): the form
  shows the label, front matter and the style get the value, and errors name values since that is what
  the user types; two options with one value would be two rows writing the same thing, so the setting
  is skipped with a note (sc-701). Option values and the default are trimmed, as front matter values
  are, so `"upper "` is `upper` and repeats `"upper"` (sc-721). A length is written with `pt`, `mm`, `cm` or `in` (bare: `unit`). The
  built-in keys above keep their own types and checks. Other types are skipped with a note.
- `entry(title, details, right)`: one `### a | b | c | d` heading; `title` and `right` are content,
  `details` an array of the middle parts. Return `heading(level: 3)[..]` so show rules apply.
- The app sets the document's title and author and smart quotes; the style sets everything else (page,
  fonts, headings, the header). Files it reads resolve from the document's folder.

Body:
- `## Section` is a section heading (in the starters: accent color, with Classic's rule under it or Sans's bar
  beside it). `#` is a big title for a document without a `name`.
- `### Title | Company | Location | Dates` is an entry: the first part bold, the middle ones after it with `·`,
  the last right-aligned on the same line. Two parts give title and right side; no `|` is a plain subheading.
  A trailing `|` passes `right` as empty, so a part's place doesn't depend on how many parts there are
  (sc-418); other empty parts are dropped.
  `|` splits inside a word too, so a literal pipe can't appear in an entry heading. A plain line pattern rather
  than fenced divs or attributes because it reads as a resume in any markdown viewer and models write it
  without being taught.
- pandoc writes a list with blank lines between items as a loose typst list; the starters set `list(spacing:
  ..)` so both read the same. A style that doesn't gets wider gaps in loose lists.
- `\newpage` or `\pagebreak` alone on a line starts a new page. Raw typst (```` ```{=typst} ````) passes through.
- An image alone in a paragraph with alt text becomes a pandoc figure, captioned "Figure N: <alt>"; empty
  brackets give a plain image.
- `contact` is always an array: the filter wraps it in `MetaList`, since an empty Lua table reached the
  template as `true` and a name with no contact details printed "true" (sc-299).

**The Lua filter places a letter's signature, not the style** (sc-792). Each document carries its own `style.typ`, so a
`signature` argument in the contract would sign only letters made after it, and a style that ignored it would
drop the signature without a word. In the body it reaches every style and full template. It goes above the last line that
is just `name`, so nobody has to mark the spot; `\signature` is for the letters that guess is wrong about.
- It isn't in `STYLE_SETTINGS`: a signature is the sender's, not the look, so "Reset to style defaults" and
  "Copy style from…" leave it, and the Style form's Font list leaves out its fonts.
- The four signature fonts (Herr Von Muellerhoff, Mrs Saint Delafield, Sacramento, Homemade Apple; OFL-1.1 but the
  last, Apache-2.0; 285 KB) sit with the app's other fonts, so any render finds them. They cover Latin only; a name in
  another script falls back to the style's font.
- The image's typst line ends in `// tw-signature`, how `renderDocument.ts` knows an error there is about the image and
  gives the front matter line; no markdown line made it. Its name goes to pandoc as `--metadata`, since pandoc reads
  front matter as markdown and would turn `Jane's.png` into a name with a curly quote.
- A style may declare a setting by one of the signature names, since one could before the app used them. The
  style keeps it, and the app doesn't sign that letter. The same goes for `closing-position`.
  A full template that reads one straight from the front matter, without declaring it, isn't noticed: both apply.
- `closing-position` is in the filter for the same reason. It pushes the closer down with `v(1fr)`, not `place`, so a
  full page moves it to the next one rather than printing over the text. In a style that puts the body in a box of its
  own height it only aligns.

**Snippets live in `shared/resumeSnippets.ts`** (sc-154), in VS Code snippet syntax since both the Insert menu
and Monaco completions take it; `snippetText` gives the AI tools the same text with the placeholders filled.
`templates.styles.test.ts` renders each one. Completions are offered only at the start of a line below the front
matter, and word suggestions are off, so prose doesn't pop a list on every word.
- Bold, italic and link shortcuts are registry actions, but the editor runs them from a capture listener on its
  own element rather than the window dispatch: Monaco takes Ctrl+I (suggest) and Ctrl+K (chords) first.
- "Fill details from Journal" replaces whole entries (`withFrontMatterEntries`), since `links` is a list that
  `withFrontMatterKey`'s one-line edits refuse.
