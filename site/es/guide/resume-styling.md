---
title: Custom resume styles
description: Go past the Style form. Edit a resume's style file, write a style of your own, add settings to the Style form, and what the renderer does and doesn't allow.
---

# Custom resume styles {#custom-resume-styles}

The Style form covers the common choices: paper, margins, font, color and a few layout switches. When
you want something it doesn't offer, the style itself is a file you can rewrite. This page walks
through changing a built-in style, writing one of your own and giving it settings. It is for people
who are comfortable editing a small file of code.

The same reference is inside the app. Click the question mark button ("Resume guide") in a Style
tab's header.

## Decide how far to go {#decide-how-far-to-go}

<!-- covers RES-15, RES-114, RES-125, RES-137, RES-138 -->

A resume or cover letter is a folder holding `document.md`, your words, and `style.typ`, its style.
The style is written in [typst](https://typst.app/docs/), a typesetting language.

There are three levels of control, and each document can sit at any of them. Start at the top and
go down only when a level can't do what you want:

| Level | What you edit | Good for |
| :- | :- | :- |
| The Style form | Settings at the top of `document.md` | Paper, margins, font, color, heading look |
| The style file | `style.typ` | A different layout, new settings of your own |
| An advanced style | `pandoc-template.typ` | Deciding where every field goes on the page |

Every document has its own copy of its style, so you can't break another document by experimenting.
The old style stays in the [version history](/es/guide/resume-history). When you are happy with a style,
make the document a [template](/es/guide/resume-markdown#templates) so new documents start from it.

## See what a style can change {#see-what-a-style-can-change}

<!-- covers RES-15, RES-96 -->

The app sets the PDF's title and author. The style decides everything else about how the words look:

- the page: paper size, margins, columns, a footer or page numbers
- the header: where your name and contact details go, such as centered, on one line, in two columns
  or in a sidebar
- section headings: size, color, case, a rule under them, a bar beside them, a filled band
- entries: how the parts of a `### Title | Company | Location | Dates` line are arranged, such as
  dates in a column on the left
- text: fonts, sizes, weights, colors, and the spacing of paragraphs and bullets
- images: a logo or photo from the document's folder

Think about who reads a resume first. Many employers run resumes through a parser, and parsers
read a single column of real text most reliably. Columns, sidebars and text inside images can come
out scrambled or not at all. The [resume checks](/es/guide/resumes#check-a-resume-before-you-send-it)
read your PDF the way a parser would, so run them after a layout change.

## Edit the style file {#edit-the-style-file}

<!-- covers RES-103, RES-118, RES-125, RES-137 -->

Editing the file is how you get a layout the form doesn't offer. The style belongs to this one
document, so a mistake costs nothing elsewhere.

1. Open the document's Style tab with "Edit style" in its right-click menu.
2. Switch the tab from "Form" to "File". This shows `style.typ`.
3. Edit and save. The PDF re-renders on each save.

A mistake in the style shows in the preview as "style.typ, line 3:" and typst's message, and "Go to
line" takes you there. The last good PDF stays up until the style works again.

It is easier to change one of the built-in styles than to start from an empty file. Here are a few
changes to show the shape of things. Each replaces the matching part of the Classic style.

Page numbers in the footer:

```typst
set page(
  paper: paper,
  margin: margin,
  footer: context align(center, text(size: 0.8em, counter(page).display("1 of 1", both: true))),
)
```

Section headings on a filled band:

```typst
show heading.where(level: 2): it => block(
  above: 1.1em,
  below: 0.6em,
  width: 100%,
  inset: (x: 0.5em, y: 0.3em),
  fill: accent.lighten(85%),
  text(fill: accent, weight: "bold", upper(it.body)),
)
```

Your name on the left and your contact details stacked on the right:

```typst
if name != none {
  grid(
    columns: (1fr, auto),
    align: (left + bottom, right + bottom),
    text(size: 2.2em, weight: "bold", fill: accent, name),
    text(size: 0.9em, contact.join(linebreak())),
  )
}
```

Dates in a column on the left of each entry:

```typst
#let entry(title, details, right) = heading(level: 3)[
  #grid(
    columns: (7em, 1fr),
    text(weight: "regular", right),
    [#title#for d in details [#text(weight: "regular")[ · #d]]],
  )
]
```

To take the whole style of another template instead, use "Copy style from…" in the Style tab. It
copies that template's style over this document's and leaves your text alone.

## Write a style from scratch {#write-a-style-from-scratch}

<!-- covers RES-103, RES-136 -->

When no built-in style is close to what you want, write the file yourself. A `style.typ` has to
define two things, and the app calls them for you:

- A function named `resume`, or `cover-letter` for a cover letter. It receives the document's
  settings as named arguments and the document itself as the last argument, and returns the page.
- A function named `entry`, which draws one `### a | b | c` line.

`resume` and `cover-letter` receive:

| Argument | What it is |
| :- | :- |
| `name` | Your name as content, or `none` when the document has no `name` |
| `contact` | A list of content: the email (as a link), phone, location, then each link |
| `paper` | `"us-letter"` or `"a4"` |
| `margin`, `font-size` | Lengths |
| `accent` | A color |
| `font`, `line-spacing`, `heading-case`, `heading-rule`, `name-align`, `contact-separator` | Passed only when the document sets them, so give each a default |
| `date`, `recipient`, `recipient-title`, `company`, `address` | Cover letters only. `address` is a list of lines |

`entry(title, details, right)` gets the first part of the line as `title`, the last as `right`, and
the parts between as the list `details`. Return a `heading(level: 3)` so heading rules still apply
to it.

End the argument list with `..rest`. A setting the app adds later then doesn't break your style.

A complete, minimal resume style:

```typst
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
  ..rest,
  body,
) = {
  set page(paper: paper, margin: margin)
  set text(font: font, size: font-size, hyphenate: false)
  show heading.where(level: 2): it => block(above: 1em, text(fill: accent, it.body))
  if name != none {
    text(size: 2em, weight: "bold", fill: accent, name)
    linebreak()
    contact.join[ | ]
  }
  body
}
```

If a style doesn't define one of the functions, the render fails with "style.typ doesn't define
entry". If its function doesn't accept an argument the app passes, it fails with "style.typ:
unexpected argument:" and the name, which `..rest` prevents.

## Add your own settings to the Style form {#add-your-own-settings-to-the-style-form}

<!-- covers RES-130, RES-132, RES-133, RES-134, RES-136 -->

A style can declare settings, and the Style form then shows a control for each one. That way you, or
anyone you share the template with, can adjust the style without opening the file.

Define `settings` in `style.typ`. Each entry is a key and a description of it:

```typst
#let settings = (
  accent: (type: "color", default: rgb("#1f4e79")),
  page-numbers: (type: "boolean", label: "Page numbers", group: "Page", default: false),
  gap: (
    type: "length",
    label: "Space above sections",
    group: "Spacing",
    unit: "in",
    default: 0.2in,
    min: 0in,
    max: 0.5in,
  ),
  columns: (type: "number", default: 1, min: 1, max: 3),
  title-case: (type: "choice", options: ("upper", "as written"), default: "upper"),
  body-font: (type: "font", default: "Libertinus Serif"),
)
```

| Field | Meaning |
| :- | :- |
| `type` | `"color"`, `"length"`, `"number"`, `"boolean"`, `"choice"` or `"font"` |
| `label` | The control's name in the form. Without it, the key is used |
| `group` | The form section the control goes under |
| `default` | What the form shows when the document hasn't set the key |
| `options` | For `"choice"`: the list to pick from |
| `unit`, `min`, `max` | For `"length"`: the unit for a bare number, and its limits. `"number"` takes `min` and `max` too |

The form writes each setting into the settings block of `document.md` under its key, such as
`gap: 0.3in`. A key that is set reaches your function as a named argument of its type, so add an
argument with the same name and the same default: `gap: 0.2in`. A key that isn't set isn't passed,
and your function's own default applies.

Once a style declares `settings`, the form shows only those. To keep a built-in control such as
`margin` or `font`, declare it too. [Rules for declared settings](#rules-for-declared-settings) has
the rest.

## Add one-off typst to a document {#add-one-off-typst-to-a-document}

<!-- covers RES-96 -->

For a single spot that markdown can't describe, you don't need to touch the style. Put typst code in
a fenced block marked `{=typst}` in `document.md`, and it goes into the PDF as written. This adds
space:

````markdown
```{=typst}
#v(1em)
```
````

And this sets a list in two columns:

````markdown
```{=typst}
#columns(2, gutter: 1em)[
  - TypeScript
  - Go
  #colbreak()
  - SQL
  - Python
]
```
````

Inside the block you are writing typst, and markdown is not read there.

## Write an advanced style {#write-an-advanced-style}

<!-- covers RES-102, RES-222 -->

A style receives your details already sorted into `name`, `contact` and the rest. An advanced style
goes one step lower: it is the pandoc template itself, so it decides where every field of the
settings block lands and can lay out anything. Few resumes need it.

A document has one when its template came with a `pandoc-template.typ` in place of `style.typ`.

In an advanced style:

- `$body$` is the document, and `$name$` and the other keys of the settings block are pandoc
  variables. A literal `$` is written `$$`.
- The built-in settings arrive checked, as `$twPaper$`, `$twMargin$`, `$twFontSize$` and `$twAccent$`.
  The optional ones, such as `$twFont$`, exist only when the document sets them, so test for them
  with `$if(twFont)$…$endif$`.
- `$for(twContact)$[$twContact$]$endfor$` gives the contact items.
- You still define `entry`, because `###` lines call it.
- Settings you declared keep working. Converting saves them in a `template-settings.json` file
  beside `pandoc-template.typ`, and the Style form reads them from there. Edit that file if you change which
  settings the style takes.

A document's folder needs exactly one of `style.typ` and `pandoc-template.typ`.

## How it works {#how-it-works}

### From markdown to PDF {#from-markdown-to-pdf}

<!-- covers RES-15, RES-125 -->

To make the PDF, the app converts your markdown to typst with pandoc, hands it to the style, and
typst lays out the pages. Both programs come with the app and run on your computer.

### Rules for declared settings {#rules-for-declared-settings}

<!-- covers RES-130, RES-132, RES-133, RES-134 -->

- Once a style declares `settings`, the form shows only those.
- A value outside what you declared fails the render with a message naming the key.
- The keys the app uses for content, such as `name`, `email` and `company`, can't be declared.
- Values are passed as data. Text typed into a document's settings can never run as code.

### What the renderer doesn't allow {#what-the-renderer-doesn-t-allow}

<!-- covers RES-84, RES-95, RES-96, RES-102, RES-160 -->

Styles and templates can come from other people, so rendering is locked down. A style can't reach
outside its own document:

| Limit | What it means |
| :- | :- |
| No typst packages | `#import "@preview/…"` fails, and nothing is downloaded. Everything a style needs has to be written in it. |
| No files from elsewhere | typst reads only from the document's own folder, so an image has to be in that folder or a subfolder of it. |
| No system fonts | A render uses the fonts that come with the app and the ones in your resume folder's `.fonts` folder. See [Fonts](/es/guide/resume-markdown#fonts) for adding one. |
| No included files or filters | An advanced style can't pull in another file, and a shared template package with a Lua filter is refused. |
| Size and time | `document.md` can be up to 5 MB and a style up to 256 KB. pandoc and typst each get 60 seconds to finish. |

The built-in fonts cover Latin, Greek and Cyrillic. Chinese, Japanese or Korean text and emoji need a
font of your own that has them.
