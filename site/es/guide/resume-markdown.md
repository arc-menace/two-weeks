---
title: Resume markdown, styles and templates
description: How to write a resume or cover letter in markdown, change its style and fonts, reuse it as a template and share that template.
---

# Resume markdown, styles and templates {#resume-markdown-styles-and-templates}

A resume or cover letter in two weeks is a text file you write in markdown, plus a style that turns
it into a PDF. This page walks through writing one from the top down, changing how it looks, and
reusing it as a template for the next application. The editor and the preview are on
[Resumes and cover letters](/es/guide/resumes).

On disk, a document is a folder in your resume folder, and the folder's name is the document's
name. Inside are `document.md`, your words, and one file for the style, usually `style.typ`. Images
you add sit beside them.

## Fill in the settings block {#fill-in-the-settings-block}

<!-- covers RES-15, RES-17, RES-18, RES-203 -->

`document.md` starts with a settings block (front matter) between two `---` lines. It holds one
`key: value` per line. This is where your name and contact details go, so start here. In the
editor, "Insert my details" in the "Insert" menu fills them from your profile in the
[Journal](/es/guide/journal).

```markdown
---
kind: resume
name: Jane Doe
email: jane@example.com
phone: 555-0100
location: Denver, CO
links:
  - github.com/jane
---
```

`name` is the large name at the top of the page. `email`, `phone`, `location` and `links` make the
contact line under it, in that order. Every key is optional, so leave out what you don't want
shown.

`links` is a list. The simplest item is a bare site such as `github.com/jane`, which shows without
`https://` or `www.` and is a link in the PDF. To show different text, write a `text:` and `url:`
pair, or a quoted markdown link, `"[label](site)"`.

A cover letter has a few more keys for the top of the letter: `date`, `recipient`,
`recipient-title`, `company` and `address`. A cover letter you create for an application has the
company and today's date filled in already.

[Every settings key](#every-settings-key) is listed at the end of this page.

## Write the body {#write-the-body}

<!-- covers RES-16, RES-19, RES-38, RES-40, RES-42, RES-96, RES-204 -->

Below the settings block is ordinary markdown. A resume uses two conventions on top of it, and the
styles are built around them.

A section is a second-level heading, such as `## Experience`. The Classic style shows it in
uppercase with a rule under it.

An entry, such as a job or a school, is a third-level heading with its parts separated by `|`, all
on one line:

```markdown
### Title | Company | Location | Dates
```

The first part is bold, the middle parts follow it after "·", and the last part sits at the right
edge, which is where dates usually go. With two parts you get a title and a right side. End the
line with `|` to put nothing on the right: `### Title | Company |` shows "Title · Company" on the
left.

Under an entry, write bullets with `- `. A skills line is a bold label and plain text, such as
`**Languages:** TypeScript, Go`. To start a new page in the PDF, put `\newpage` (or `\pagebreak`)
alone on a line.

You don't have to type these from memory. The "Insert" menu in the editor adds a section, an entry
or a skills line with placeholders to fill in.

For formatting inside a line:

| To get | Write |
| --- | --- |
| Bold, italic | `**text**`, `*text*` |
| Underline | `[text]{.underline}` |
| Strikethrough | `~~text~~` |
| Subscript, superscript | `~text~`, `^text^` |
| Small caps | `[text]{.smallcaps}` |
| Link | `[text](https://example.com)` |

To use an image, put its file in the document's own folder. A file outside the folder fails the
render.

## A complete example {#a-complete-example}

<!-- covers RES-15, RES-16, RES-42 -->

```markdown
---
kind: resume
name: Jane Doe
email: jane@example.com
phone: 555-0100
location: Denver, CO
links:
  - github.com/jane
  - text: Portfolio
    url: https://jane.dev
accent: "#336699"
---

## Experience

### Senior Engineer | Acme | Denver, CO | Jan 2022 – Present

- Led the move to a new billing system.
- Cut page load time by **30%**.

## Skills

**Languages:** TypeScript, Go, SQL

## Education

### B.S. Computer Science | State University | 2019
```

## Change the style {#change-the-style}

<!-- covers RES-15, RES-114, RES-118, RES-125, RES-127, RES-128 -->

Each document renders with the style file in its own folder. A copy keeps its style, and changing
one document never changes another, so you can experiment freely. There are three ways to change a
style. Try them in this order, since each takes more work than the one before.

### Fill in the Style form {#fill-in-the-style-form}

The form covers paper size, margins, font, color and the look of headings, which is enough for most
resumes.

1. Open the form with the palette button ("Style") in the document's markdown tab, or "Edit style"
   in its right-click menu.
2. Change a setting and watch the PDF re-render.
3. Save the document.

The form works by writing style keys, such as `accent: "#336699"` in the example above, into the
settings block for you. It never changes the style file. So a form edit is an edit to the markdown:
it can be undone, and it needs saving. [Style keys and their defaults](#style-keys-and-their-defaults)
lists the keys if you would rather type them.

### Take another template's style {#take-another-template-s-style}

When another template already looks the way you want, click "Copy style from…" in the Style tab and
pick it. The app copies that template's style file into the document. The template has to be of the
same kind. Your text and settings stay as they are, and the old style stays in the
[version history](/es/guide/resume-history).

### Edit the style file {#edit-the-style-file}

For a layout the form can't produce, switch the Style tab from "Form" to "File" to edit
`style.typ`, which is written in typst. A style can also add settings of its own to the Style form.
[Custom resume styles](/es/guide/resume-styling) covers what a style can change, how to write one, and
advanced styles.

## Fonts {#fonts}

<!-- covers RES-126, RES-160, RES-161, RES-162 -->

To change a document's font, pick one from the "Font" field in the Style form. The field lists
three groups:

- The fonts every render can use: Libertinus Serif, New Computer Modern, DejaVu Sans Mono, Source
  Sans 3, Carlito, Liberation Sans and EB Garamond.
- The fonts in the `.fonts` folder inside your resume folder. Every document can use them.
- The fonts installed on this computer, each marked "(from this computer)".

To use a font file of your own, click "Add font…" and choose a `.ttf` or `.otf` file.

When a document names a font that isn't available, the PDF is still made, in the style's fallback
font, and a message above the preview names the missing font.
[How a font reaches a render](#how-a-font-reaches-a-render) explains why a font can go missing on
another computer and how the app avoids it.

## Templates {#templates}

<!-- covers RES-45, RES-57, RES-70, RES-71, RES-74, RES-110..113 -->

Once a resume reads and looks right, make it the starting point for the next one. A template is a
document that new documents are copied from. Each kind (resume, cover letter) can have any number
of templates, and one of them is the default: the one a new document starts from unless you pick
another.

Templates are listed on the panel's "Templates" tab and are edited like any other document.
Right-click a document to change what it is:

- "Make template" makes the document a template.
- "Make default template" makes a template the default. The old default stays a template.
- "Remove from templates" turns a template back into an ordinary document.

To start a template from scratch, click the + on the "Resumes" or "Cover letters" heading of the
"Templates" tab, which writes a fresh Classic starter.

A common setup is one default template that holds your full, general resume, with each tailored
resume copied from it.

### Bring a template's changes into a copy {#bring-a-template-s-changes-into-a-copy}

A document made from a template remembers which template it came from and which version. Say you
add a new job to the template after making three tailored copies. The next time you open one of
the copies, a bar offers two choices:

- "Review changes" lists each change with "Copy to this resume" (or "Copy to this cover letter").
  Where the old lines are still in your document, they are replaced. Where they aren't, the new
  text is added at about the same line for you to move where it belongs.
- "Mark as up to date" copies nothing and hides the bar until the template changes again.

## Share a template {#share-a-template}

<!-- covers RES-85, RES-86, RES-140, RES-164, RES-165 -->

You can give a template to someone else, or move one to another computer, as a single file.

To send one:

1. Right-click the document and pick "Export…".
2. Save the `.zip` package. It holds the document, its style file, its images and the fonts from
   `.fonts` that it names. Your own document is unchanged.
3. Read the package's `document.md` over before you share it. Your `name`, `email`, `phone`,
   `location` and `links` are swapped for placeholders, but the body is kept as written, so a
   package made from your own resume still holds your work history.

To install one:

1. Click "Import template…" on the "Templates" tab and pick the `.zip`.
2. Check the dialog, which shows the template's name, kind and fonts, with a preview rendered in
   its own style.
3. Click "Install". The template is added at the top of your primary resume folder, and its fonts
   go in `.fonts`.

If export shows a "Licensed fonts" dialog, see
[What a shared package holds](#what-a-shared-package-holds).

## How it works {#how-it-works}

### Every settings key {#every-settings-key}

<!-- covers RES-15, RES-17, RES-18, RES-153, RES-203 -->

| Key | What it is |
| --- | --- |
| `kind` | `resume` or `cover-letter`. Set when the document is made. |
| `name` | The large name at the top of the page. |
| `email`, `phone`, `location`, `links` | The contact line under the name, in that order. |
| `date`, `recipient`, `recipient-title`, `company`, `address` | The top of a cover letter, in that order. `address` is a list of lines. With no `date`, today's date shows. |
| `id`, `template`, `template-name`, `forkedFrom` | Written by the app. Leave `id` as it is. The rest are explained under [How a template is marked](#how-a-template-is-marked). |

Each style is written for one kind, so leave `kind` as it is. If you change it, the render fails on
the `kind` line. To switch kinds, make a new document from a template of the other kind.

### Style keys and their defaults {#style-keys-and-their-defaults}

<!-- covers RES-15, RES-131 -->

These keys change the style in the built-in Classic and Sans styles. The Style form writes them for
you, and a document without them renders with the defaults.

| Key | Values | Default |
| --- | --- | --- |
| `paper` | `letter`, `a4` | `letter` |
| `margin` | A length in in, cm, mm or pt, up to 2in | `0.6in`, cover letters `1in` |
| `font` | A font family name | The style's |
| `font-size` | 7 to 16pt | `10.5pt`, cover letters `11pt` |
| `line-spacing` | `tight`, `normal`, `relaxed` | The style's |
| `accent` | A hex color, such as `"#336699"` | `"#1f4e79"` |
| `heading-case` | `upper`, `as-written` | The style's |
| `heading-rule` | `true`, `false` | The style's |
| `name-align` | `center`, `left` | The style's |
| `contact-separator` | `"\|"`, `"·"`, `"•"` | The style's |

Put quotes around a color and around `|`, since YAML reads them as something else otherwise. A
value the render can't use fails the render and names the line, for example
`Render failed (line 4): paper must be letter or a4, not "legal"`.

### How a font reaches a render {#how-a-font-reaches-a-render}

<!-- covers RES-126, RES-160, RES-161 -->

Renders never read your computer's installed fonts directly. When you pick a "(from this computer)"
font, the app copies its files into `.fonts` and then writes the `font` key, so the document keeps
its font on another computer. "Add font…" does the same with a file of your own.

### How a template is marked {#how-a-template-is-marked}

<!-- covers RES-57, RES-70, RES-71, RES-74, RES-110 -->

In the file, a template is marked in its settings block: `template: true` for a template,
`template: default` for the default, and `template-name` for a display name. A document made from
a template records the template and its version in the `forkedFrom` key.

If you remove or delete the default while its kind has other templates, the app asks you to pick
the new default.

### What a shared package holds {#what-a-shared-package-holds}

<!-- covers RES-84, RES-85, RES-86, RES-94, RES-140, RES-164, RES-165 -->

A document that is too large to share, such as one with an image over 5 MB, isn't exported, and the
app says why.

Fonts that came with your computer or with Office, such as Calibri or Arial, are usually licensed
for that computer only. A font whose own license text doesn't name an open license is left out of
the package, and a "Licensed fonts" dialog names the ones affected. Checking "Include licensed
fonts" packs them anyway, which may break their license agreement.

When an installed package names a font it doesn't carry and you have that font installed, the app
copies it from your computer.

Templates can come from other people, so a package may hold only a `document.md`, one style file,
license text files, images and fonts. A package with anything else, such as a Lua filter, is
refused and nothing is installed.
