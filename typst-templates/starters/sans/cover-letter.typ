// Sans cover letter style. Same header and settings as its resume; then the
// date, the recipient block and the letter.
#let muted = luma(80)

#let entry(title, details, right) = heading(level: 3)[
  #title#for d in details [#text(weight: "regular")[, #d]]#h(1fr)#text(weight: "regular", fill: muted)[#right]
]

// The settings the Style form shows, each a front matter key passed to
// cover-letter() below. How to declare one is in the app's docs, "Resume markdown".
#let settings = (
  paper: (type: "choice", options: ("letter", "a4"), default: "letter"),
  margin: (type: "length", unit: "in", default: 1in),
  font: (type: "font", default: "Source Sans 3"),
  font-size: (type: "length", default: 11pt),
  line-spacing: (type: "choice", options: ("tight", "normal", "relaxed"), default: "normal"),
  accent: (type: "color", default: rgb("#1f4e79")),
  heading-case: (type: "choice", options: ("upper", "as-written"), default: "as-written"),
  heading-rule: (type: "boolean", default: false),
  name-align: (type: "choice", options: ("center", "left"), default: "left"),
  contact-separator: (type: "choice", options: ("|", "·", "•"), default: "|"),
)

#let cover-letter(
  name: none,
  contact: (),
  date: none,
  recipient: none,
  recipient-title: none,
  company: none,
  address: (),
  accent: rgb("#1f4e79"),
  paper: "us-letter",
  margin: 1in,
  font-size: 11pt,
  font: "Source Sans 3",
  line-spacing: "normal",
  heading-case: "as-written",
  heading-rule: false,
  name-align: left,
  contact-separator: "|",
  ..rest,
  body,
) = {
  set page(paper: paper, margin: margin)
  let spread = (tight: 0.85, normal: 1, relaxed: 1.2).at(line-spacing)
  set text(font: font, size: font-size, lang: "en", hyphenate: false)
  set par(justify: false, leading: 0.6em * spread, spacing: 1.1em * spread)
  set list(indent: 0.3em, body-indent: 0.5em, spacing: 0.5em * spread, marker: text(fill: accent)[•])
  set enum(indent: 0.3em, body-indent: 0.5em, spacing: 0.5em * spread)
  set terms(hanging-indent: 1.5em)
  set table(inset: 6pt, stroke: none)
  show raw: set text(font: "DejaVu Sans Mono")
  show link: set text(fill: accent)
  show heading: it => block(
    above: 1.2em,
    below: 0.6em,
    inset: if heading-rule { (left: 0.45em) } else { 0pt },
    stroke: if heading-rule { (left: 2.5pt + accent) },
    sticky: true,
  )[
    #set text(size: 1.1em, weight: "bold", fill: accent)
    #if heading-case == "upper" { upper(it.body) } else { it.body }
  ]

  if name != none {
    block(below: 1.5em, width: 100%, inset: (bottom: 0.6em), stroke: (bottom: 0.6pt + accent))[
      #set align(name-align)
      #block(below: 0.4em, text(size: 2.2em, weight: "bold", bottom-edge: "descender", name))
      #if contact.len() > 0 {
        text(size: 0.95em, fill: muted, contact.map(box).join[ #h(0.3em)#contact-separator#h(0.3em) ])
      }
    ]
  }
  [#date

  ]
  let lines = if recipient != none {
    (recipient, recipient-title, company, ..address)
  } else if company != none {
    (company, ..address)
  }
  if lines != none {
    block(spacing: 1.5em, lines.filter(l => l != none).map(l => [#l \ ]).join())
  }
  body
}
