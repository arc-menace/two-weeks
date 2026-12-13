// The work search report (sc-498). Everything shown comes from report.json as display text and
// is read as data, so nothing the user typed is ever typst source. The shape is WorkSearchReport
// in src/shared/workSearchReport.ts; the app writes the file beside this source's root.
#let report = json("/report.json")

#let muted = luma(85)
#let hairline = luma(190)
#let accent = rgb("#1f4e79")

// A url or an email has no spaces, so it gets places to wrap inside a narrow cell. Not at a
// hyphen: that splits a phone number.
#let breakable(s) = s.replace("/", "/\u{200B}").replace(".", ".\u{200B}").replace("@", "\u{200B}@")

#set document(title: report.title, author: if report.claimant != none { report.claimant } else { () })
#set page(
  paper: "us-letter",
  flipped: true,
  margin: (x: 0.5in, top: 0.5in, bottom: 0.7in),
  footer: context {
    set text(size: 8pt, fill: muted)
    grid(
      columns: (1fr, auto),
      report.footer,
      [Page #counter(page).display() of #counter(page).final().first()],
    )
  },
)
#set text(font: "Source Sans 3", size: 9.5pt, lang: "en", hyphenate: false)
#set par(justify: false, leading: 0.5em, spacing: 0.6em)

#text(size: 17pt, weight: "bold", fill: accent, report.title)
#v(-0.3em)
#grid(
  columns: (auto, 1fr),
  column-gutter: 0.8em,
  row-gutter: 0.45em,
  ..if report.claimant != none { (text(fill: muted)[Claimant], strong(report.claimant)) },
  text(fill: muted)[Period], strong(report.period),
  text(fill: muted)[Summary], report.summary,
)
#v(0.2em)
#line(length: 100%, stroke: 0.6pt + hairline)

#let lines(items, fill: black) = for item in items {
  linebreak()
  text(size: 8.5pt, fill: fill, item)
}

#let row(r) = (
  r.date,
  [#strong(r.activity)#lines(r.details, fill: muted)],
  [#strong(r.employer)#lines(r.employerLines)#for l in r.links {
      linebreak()
      link(l.url, text(size: 8.5pt, fill: accent, breakable(l.text)))
    }],
  // An empty cell is content too: `none` isn't a table cell.
  [#r.contacts.map(person => [#person.first()#lines(person.slice(1).map(breakable), fill: muted)]).join(parbreak())],
  [#r.method],
  r.position,
  r.result,
)

#for week in report.weeks {
  v(0.5em)
  // Kept with what follows, so a week's heading never ends a page alone.
  block(sticky: true, below: 0.6em, grid(
    columns: (1fr, auto),
    text(size: 11pt, weight: "bold", week.heading),
    text(fill: muted, week.count),
  ))
  if week.note != none {
    block(sticky: true, above: 0.4em, below: 0.6em, text(size: 8.5pt, fill: muted, week.note))
  }
  if week.rows.len() == 0 {
    block(above: 0.5em, text(style: "italic", fill: muted, report.emptyWeek))
  } else {
    table(
      columns: (1.2fr, 1.2fr, 2.05fr, 1.5fr, 0.75fr, 1.4fr, 1.05fr),
      inset: (x: 5pt, y: 5pt),
      align: left + top,
      stroke: (x, y) => (
        top: if y == 0 { 0.8pt + black } else { 0.5pt + hairline },
        bottom: 0.5pt + hairline,
      ),
      table.header(..report.columns.map(c => text(size: 8.5pt, weight: "bold", c))),
      ..week.rows.map(row).flatten(),
    )
  }
}
