# Resume guide

Each resume or cover letter is a folder in your resume folder. It holds `document.md`, your words in markdown, and one file for the style: `style.typ` or `pandoc-template.typ`. Images and other files you add sit beside them. two weeks turns the folder into a PDF with pandoc and typst, which come with the app.

## Writing in markdown

### Front matter

The settings block is the part between the two `---` lines at the top. It is also called front matter. It holds one `key: value` per line, and every key is optional.

```yaml
---
kind: resume
name: Jane Doe
email: jane@example.com
phone: 555-0100
location: Denver, CO
links:
  - https://github.com/jane
  - text: Portfolio
    url: https://jane.dev
---
```

| Key                                          | What it does                                                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `kind`                                       | `resume` or `cover-letter`, set when the document is made; anything else reads as a resume. Each style is for one kind, so leave it as it is. |
| `name`                                       | The big name at the top. Leave it out for no header.                                                                 |
| `email`, `phone`, `location`                 | The contact line under the name, in that order. The email becomes a link.                                           |
| `links`                                      | A list of links. A bare url shows without `https://` or `www.`; give `text:` and `url:` to choose the text.          |
| `date`                                       | Cover letters: the date line, as written. Without it, today's date.                                                  |
| `recipient`, `recipient-title`, `company`    | Cover letters: who the letter is to.                                                                                 |
| `address`                                    | Cover letters: a list of address lines.                                                                              |
| `signature-font`                             | Cover letters: signs with your `name` in this font. Made for it: Herr Von Muellerhoff, Mrs Saint Delafield, Sacramento and Homemade Apple. |
| `signature-text`                             | Cover letters: what `signature-font` writes, when it isn't your `name`, like a short form of it.                      |
| `signature-image`                            | Cover letters: signs with a picture in the document's folder instead, like `signature.png`.                          |
| `signature-size`                             | Cover letters: `small`, `medium` (the default) or `large`.                                                           |
| `closing-position`                           | Cover letters: where your sign-off, signature and name go: `below-text` (the default), `bottom-left` or `bottom-right`. |
| `max-pages`                                  | This document's page limit for the Page count check, a whole number from 1 to 20. Without it, or with any other value, the "Page limit" in Settings applies. |
| `template`, `template-name`                  | Set by "Make template" (see Templates and sharing).                                                                  |
| `id`, `forkedFrom`                           | Set by the app. Leave them alone.                                                                                    |

You don't have to write the header keys by hand. The "Details" bar above the editor opens a form for `name`, `email`, `phone`, `location` and `links` (and, in a cover letter, `date`, `recipient`, `recipient-title`, `company` and `address`). It writes the YAML for you, quoting what needs quoting, and an edit there undoes and saves like typing.

"Fill details from Journal", on the Details form and in the Insert menu, fills in your name, email, phone, location and links from your Journal profile.

The style settings (paper, margin, font and the rest) are front matter keys too. The Style form writes them for you; see Style settings.

### Headings and entries

- `## Experience` is a section heading.
- `### Job Title | Company | City, ST | Jan 2022 – Present` is an entry. The first part is bold, the middle parts follow it, and the last part sits at the right edge of the same line. Any number of parts works; with two you get a title and a right side. End the line with `|` to put nothing on the right: `### B.S. | University |` keeps both parts on the left.
- `###` with no `|` is a plain subheading.
- In the built-in styles, `#` is a large title, for a document without a `name`, and `####` a small italic heading.

A `|` anywhere in a `###` line splits it, even inside a word, so an entry heading can't show a literal `|`.

```markdown
## Experience

### Software Engineer | Acme | Denver, CO | 2022 – Present

- Cut checkout time by 40% by rewriting the payment flow
- Led a team of four
```

### Text

- `**bold**`, `*italic*`, `~~strikethrough~~`, `H~2~O` (subscript), `x^2^` (superscript), `[text]{.underline}` and `[text]{.smallcaps}`. The editor's toolbar adds these for you.
- `-` starts a bullet, `1.` a numbered item. In the built-in styles a blank line between items adds no space.
- `[text](https://example.com)` is a link; `<https://example.com>` shows the address itself.
- Straight quotes turn into curly ones, `--` into an en dash and `---` into an em dash.
- End a line with two spaces to break it without starting a new paragraph.
- `---` alone on a line, with blank lines around it, draws a line across the page.
- Tables, block quotes (`>`) and footnotes (`[^1]`) work, though a resume rarely needs them.

### Signing a cover letter

Pick "Typed" or "Image" under "Signature" in the "Details" bar. "Image" takes a picture of your signature, ideally a PNG with a clear background, or lets you draw one. Either way it is kept under "Saved signatures", so you can sign any other letter with a click. Sign your cover letter template and the letters you make from it are signed too. Exporting a template leaves the signature out.

The signature goes above the last line that is just your `name`, or at the end of the letter when there is no such line. To put it somewhere else, write `\signature` alone on a line.

"Closing position" moves your sign-off, signature and name together to the bottom left or bottom right of the page.

### Page breaks

`\newpage` (or `\pagebreak`) alone on a line starts a new page.

### Raw typst

For anything markdown can't say, put typst code in a fenced block marked `{=typst}`. It goes into the PDF as is:

````markdown
```{=typst}
#v(1em)
```
````

### Insert menu and completions

The Insert menu in the markdown tab adds a section, a job or project entry, a skills line (`**Category:** Skill, Skill`) and a page break; cover letters get a greeting and a closing instead of the entries. Typing `section`, `job`, `project`, `skills`, `pagebreak`, `greeting` or `closing` at the start of a line offers the same.

## Images

Put the image file in the document's folder and refer to it by name. Set a size with `{width=...}`:

```markdown
![](logo.png){width=1in}
```

Text in the brackets becomes a caption under the image ("Figure 1: …"), so leave them empty unless you want one. A subfolder works (`images/logo.png`); a file outside the document's folder doesn't, and fails the render.

## Fonts

Every document can use:

- Libertinus Serif, the Classic style's font
- Source Sans 3, the Sans style's font
- Carlito, the same size and spacing as Calibri
- Liberation Sans, the same size and spacing as Arial
- EB Garamond
- New Computer Modern
- DejaVu Sans Mono, for code

The "Font" list also shows the fonts installed on your computer, after the others, each drawn in its own font and marked with a computer icon. Picking one copies its files into a folder named `.fonts` at the top of your resume folder, so the document keeps its font on another computer.

Fonts that came with your computer or Office, like Calibri and Arial, are usually licensed for your computer only. When you export a template that uses one, it is left out unless you check "Include licensed fonts". Whoever imports the template and has that font installed gets it from their own computer.

To add a font file of your own, click "Add font…" under the "Font" list and pick a `.ttf` or `.otf` file, or put it in `.fonts` yourself. Any document can use the fonts there.

If a document names a font that isn't available, the PDF uses the style's fallback font and the preview says so.

The bundled fonts cover Latin, Greek and Cyrillic. Chinese, Japanese and Korean text and emoji need a font of your own that has them.

## Changing the style

Open a document's style with "Edit style" (in its row menu, or the palette button "Style" in the markdown tab). The Style tab has two views: "Form" and "File".

### The Style form

The form changes front matter keys in `document.md`, never the style itself. Picking the default removes the key. With the built-in styles it shows the keys under Style settings. A style can declare its own settings (see Declaring settings); then the form shows those instead. The settings are saved in the document, not in the style, so they stay when you change the style. "Reset to style defaults" removes them all, so the style renders as it was designed.

A key in the settings block that does nothing gets a warning in the editor: one the style doesn't use ("acccent isn't a setting this style uses"), or a setting left empty, like `accent: #1f4e79` without quotes, which YAML reads as a comment. Keys of your own are still allowed.

### Style settings

With the built-in styles these front matter keys set the style:

| Key                 | Values                                                          | Default                  |
| ------------------- | --------------------------------------------------------------- | ------------------------ |
| `paper`             | `letter`, `a4`                                                  | `letter`                 |
| `margin`            | a length in in, cm, mm or pt, up to 2in                         | `0.6in`, letters `1in`   |
| `font`              | a font family name                                              | the style's              |
| `font-size`         | 7 to 16pt; a bare number is pt                                  | `10.5pt`, letters `11pt` |
| `line-spacing`      | `tight`, `normal`, `relaxed`                                    | the style's              |
| `accent`            | a hex color like `"#1f4e79"`, for the name, headings and links  | `"#1f4e79"`              |
| `heading-case`      | `upper`, `as-written`                                           | the style's              |
| `heading-rule`      | `true`, `false` (the line under or bar beside section headings) | the style's              |
| `name-align`        | `center`, `left`                                                | the style's              |
| `contact-separator` | `"\|"`, `"·"`, `"•"`                                            | the style's              |

Put quotes around a color and around `|`; YAML reads them as something else otherwise.

A value the render can't use fails it with a message naming the key, like `name-align must be center or left, not "right"`, and "Go to line" takes you to it.

Under every style, "Checks" has "Page limit", the `max-pages` key: this document's page limit for the Page count check, the preview and the AI chat, in place of the one in Settings. Leave it empty to use the one in Settings. When the PDF is over the limit, the AI chat offers "Shorten to N pages", which cuts the weaker or less relevant bullets rather than shrinking the layout.

"Copy style from…", in the Style tab's header, copies the style of another template of the same kind over this document's. It shows your own document in each style to pick from. Your text stays as it is, and the old style stays in the version history. Your style settings stay too and still apply to the new style, unless you check "Clear the style settings, so the new style looks as it was designed".

### Editing style.typ

"File" shows `style.typ`, written in typst. A save re-renders the PDF. An error shows as `style.typ, line 3: …` with "Go to line".

### The style contract

This is everything a `style.typ` has to do. A resume's style exports a function named `resume`, a cover letter's one named `cover-letter`, and both export `entry`. The app calls the function with named arguments and the document as the last, unnamed argument (`body`), as in `#show: resume.with(..)`.

Every style gets:

- `name`: content, or `none` when there is no `name`.
- `contact`: an array of content: the email (a link), phone, location, then each link.
- `paper`: `"us-letter"` or `"a4"`.
- `margin`, `font-size`: lengths.
- `accent`: a color.

Only when they are set in front matter, so the style's own default applies otherwise:

- `font`: a string.
- `line-spacing`: `"tight"`, `"normal"` or `"relaxed"`.
- `heading-case`: `"upper"` or `"as-written"`.
- `heading-rule`: a bool.
- `name-align`: the alignment `left` or `center`.
- `contact-separator`: a string.

A cover letter's function also gets `date` (content, today's date when unset), `recipient`, `recipient-title` and `company` (content or `none`) and `address` (an array of content).

`entry(title, details, right)` draws one `### a | b | c | d` line: `title` and `right` are content and `details` an array of the parts in between. `right` is empty when the line ends with `|`. Return `heading(level: 3)[...]` so heading show rules still apply to it.

Take `..rest` so a setting added later doesn't break the style. The app sets the PDF's title and author; the style sets everything else (page, fonts, headings, the header). Files it reads, like images, are looked up in the document's folder.

A minimal resume style:

```typst
#let settings = (
  accent: (type: "color", default: rgb("#1f4e79")),
  gap: (type: "length", label: "Space above sections", group: "Spacing", unit: "in", default: 0.2in, min: 0in, max: 0.5in),
)

#let entry(title, details, right) = heading(level: 3)[
  #title#for d in details [ · #d]#h(1fr)#text(weight: "regular", right)
]

#let resume(
  name: none,
  contact: (),
  accent: rgb("#1f4e79"),
  paper: "us-letter",
  margin: 0.6in,
  font-size: 10.5pt,
  font: "Libertinus Serif",
  gap: 0.2in,
  ..rest,
  body,
) = {
  set page(paper: paper, margin: margin)
  set text(font: font, size: font-size, hyphenate: false)
  show heading.where(level: 2): it => block(above: gap, text(fill: accent, it.body))
  if name != none {
    text(size: 2em, weight: "bold", fill: accent, name)
    linebreak()
    contact.join[ | ]
  }
  body
}
```

With it, front matter like this sets the two settings it declares:

```markdown
---
name: Jane Doe
email: jane@example.com
accent: "#2e6b4f"
gap: 0.3in
---

## Experience

### Software Engineer | Acme | 2022 – Present

- Cut checkout time by 40%
```

### Declaring settings

Export `settings` to choose what the Style form shows. Each entry is a front matter key (lowercase letters, digits and `-`) and a dictionary with:

- `type`: `"color"`, `"length"`, `"number"`, `"boolean"`, `"choice"` or `"font"`.
- `label`: the field's name in the form; else the key ("Title case" for `title-case`).
- `group`: the form section it goes under; else "Settings".
- `default`: what the form shows when the key is unset. The function's own default is what actually renders, so keep the two the same.
- For `"choice"`: `options`, a list of strings. To show a friendlier name in the form, write an option as `(value: "as-written", label: "As written")`: the form shows the label, while front matter and your function get the value.
- For `"length"`: `unit`, used when the value has none (`pt` otherwise), and optional `min` and `max`.
- For `"number"`: optional `min` and `max`.

```typst
#let settings = (
  columns: (type: "number", default: 2, min: 1, max: 3),
  boxed: (type: "boolean", default: false),
  title-case: (type: "choice", options: ("upper", (value: "as written", label: "As written")), default: "upper"),
  body-font: (type: "font", default: "Libertinus Serif"),
)
```

A key that is set reaches your function as a named argument of its type: a color, a length, a number, `true`/`false` or a string. A key that isn't set isn't passed. A value outside what you declared fails the render, e.g. `columns must be a number from 1 to 3, not "9"`. Values are data, so text typed into front matter can never run as typst code.

The built-in keys (`paper`, `margin`, `font`, `font-size`, `line-spacing`, `accent`, `heading-case`, `heading-rule`, `name-align`, `contact-separator`) keep their own controls and checks when you declare them, so declare the ones your style uses or the form won't show them. Their `type` and `options` are the app's, whatever you write. Keys the app uses for other things (`name`, `email`, `date`, `company` and the rest of the front matter table) can't be declared. An entry the form can't use is skipped with a note saying why.

Without `settings`, the form shows the built-in list with "Your style.typ may not use every setting here."

### Advanced styles

An advanced style is a `pandoc-template.typ` in place of `style.typ`, as some shared templates have. It is a pandoc template, so it can lay out anything, but it is harder to edit: `$` marks pandoc variables and a literal `$` must be written `$$`.

In an advanced style:

- `$body$` is the document, `$name$` and the other front matter keys are pandoc variables.
- The built-in settings arrive checked as typst values: `$twPaper$`, `$twMargin$`, `$twFontSize$` and `$twAccent$` always; `$twFont$`, `$twLineSpacing$`, `$twHeadingCase$`, `$twHeadingRule$`, `$twNameAlign$` and `$twContactSeparator$` only when set, so test them with `$if(twFont)$…$endif$`.
- `$for(twContact)$[$twContact$]$endfor$` gives the contact items.
- You still need `entry`, since `###` entries call it.
- Settings declared in `settings` keep working: converting saves them in `template-settings.json` beside `pandoc-template.typ`, and the Style form shows them from there. Change that file if you change which settings the style takes; without it the form shows the built-in list and declared settings aren't passed.

## Templates and sharing

- A template is a document other documents start from. "Make template" in a document's row menu turns it into one; "Make default template" makes it the one new documents of its kind copy. In front matter that is `template: true` or `template: default`, with `template-name` as its display name.
- "New resume template" and "New cover letter template" on the Templates tab start one from the Classic starter.
- "New from template" and an application's "New resume" / "New cover letter" copy the whole template folder, style and images included. Later changes to the template show on the copy as "The template … has changed since you made this.", saying whether its text or its style changed. "Review changes" copies text changes in one at a time; "Update style" gives the copy the template's style, asking first when the copy's own style was edited.
- "Export…" in a row menu saves the document as a `.zip` to share. It holds `document.md` with your contact details swapped for placeholders, the style, any license `.txt` files in the folder, its images (subfolders too, but not a `fonts` folder or hidden files), and the fonts from `.fonts` whose file names start with a font family named in the style or picked in the Style form. An image over 5 MB, or more than 64 files or 40 MB in all, can't be exported: "photo.png is too large to share".
- "Import template…" on the Templates tab opens such a `.zip`, shows its first page, and adds it as a new template only when you say so. Its fonts go into `.fonts`; a font already there by that name is kept.

## Limits

Styles and templates can come from other people, so the render is locked down:

- No typst packages: `#import "@preview/…"` fails, and nothing is downloaded.
- typst reads files only from the document's folder.
- Only the bundled fonts and the ones in `.fonts` are used, never the computer's.
- A `pandoc-template.typ` can't include another file (pandoc partials like `$other()$`): "pandoc-template.typ includes another file, which an advanced style can't do".
- A `style.typ` or `pandoc-template.typ` that is a symlink counts as missing. A folder with both or neither fails: "This document has both style.typ and pandoc-template.typ. Remove one to render it."
- A style missing `resume`, `cover-letter` or `entry` fails with "style.typ doesn't define entry"; one that doesn't take an argument the app passes, with "style.typ: unexpected argument: …".
- `document.md` can be up to 5 MB and a `style.typ` or `pandoc-template.typ` 256 KB. pandoc and typst each get 60 seconds.
- An imported `.zip` can be up to 20 MB, with at most 64 files and 40 MB unpacked. It may hold only `document.md`, one of `style.typ` or `pandoc-template.typ`, license `.txt` files, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` and `.svg` images (5 MB each, in subfolders too) and a `fonts` folder of `.ttf`, `.otf` and `.txt` files (10 MB per font). Anything else, including Lua filters, is refused with a message naming the file.
