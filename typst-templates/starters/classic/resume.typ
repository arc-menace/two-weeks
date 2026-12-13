// Classic resume style. The contract (what to export, the arguments) is in the
// app's docs, "Resume markdown". One column, real text, no hyphenation: what ATS
// parsers read reliably.

// `### Title | Company | Location | Dates`, joined in reading order on one line.
#let entry(title, details, right) = heading(level: 3)[
  #title#for d in details [#text(weight: "regular")[ · #d]]#h(1fr)#text(weight: "regular")[#right]
]

// The settings the Style form shows, each a front matter key passed to
// resume() below. How to declare one is in the app's docs, "Resume markdown".
#let settings = (
  paper: (type: "choice", options: ("letter", "a4"), default: "letter"),
  margin: (type: "length", unit: "in", default: 0.6in),
  font: (type: "font", default: "Libertinus Serif"),
  font-size: (type: "length", default: 10.5pt),
  line-spacing: (type: "choice", options: ("tight", "normal", "relaxed"), default: "normal"),
  accent: (type: "color", default: rgb("#1f4e79")),
  heading-case: (type: "choice", options: ("upper", "as-written"), default: "upper"),
  heading-rule: (type: "boolean", default: true),
  name-align: (type: "choice", options: ("center", "left"), default: "center"),
  contact-separator: (type: "choice", options: ("|", "·", "•"), default: "|"),
)

#let resume(
  name: none,
  contact: (),
  accent: rgb("#1f4e79"),
  paper: "us-letter",
  margin: 0.6in,
  font-size: 10.5pt,
  font: "Libertinus Serif",
  line-spacing: "normal",
  heading-case: "upper",
  heading-rule: true,
  name-align: center,
  contact-separator: "|",
  ..rest,
  body,
) = {
  set page(paper: paper, margin: margin)
  let spread = (tight: 0.85, normal: 1, relaxed: 1.2).at(line-spacing)
  set text(font: font, size: font-size, lang: "en", hyphenate: false)
  set par(justify: false, leading: 0.5em * spread, spacing: 0.75em * spread)
  set list(indent: 0.3em, body-indent: 0.5em, spacing: 0.4em * spread)
  set enum(indent: 0.3em, body-indent: 0.5em, spacing: 0.4em * spread)
  set terms(hanging-indent: 1.5em)
  set table(inset: 6pt, stroke: none)
  show raw: set text(font: "DejaVu Sans Mono")
  show link: set text(fill: accent)

  show heading.where(level: 1): it => block(above: 1em, below: 0.6em)[
    #set text(size: 1.6em, weight: "bold", fill: accent)
    #it.body
  ]
  show heading.where(level: 2): it => block(
    above: 1.1em,
    below: 0.55em,
    width: 100%,
    inset: (bottom: 0.25em),
    stroke: if heading-rule { (bottom: 0.6pt + accent) },
    sticky: true,
  )[
    #set text(size: 1.05em, weight: "bold", fill: accent, tracking: 0.04em)
    #if heading-case == "upper" { upper(it.body) } else { it.body }
  ]
  show heading.where(level: 3): it => block(above: 0.85em, below: 0.45em, width: 100%, sticky: true)[
    #set text(size: 1em, weight: "bold")
    #it.body
  ]
  show heading.where(level: 4): it => block(above: 0.7em, below: 0.4em, sticky: true)[
    #set text(size: 1em, weight: "regular", style: "italic")
    #it.body
  ]

  if name != none {
    align(name-align)[
      #block(below: 0.45em, text(size: 2.2em, weight: "bold", bottom-edge: "descender", fill: accent, name))
      #if contact.len() > 0 {
        text(size: 0.95em, contact.map(box).join[ #h(0.3em)#contact-separator#h(0.3em) ])
      }
    ]
  }
  body
}
