---
title: Eigene Lebenslauf-Stile
description: Geh über das Stil-Formular hinaus. Bearbeite die Stildatei eines Lebenslaufs, schreib einen eigenen Stil, füge dem Stil-Formular Einstellungen hinzu und erfahre, was das Rendern erlaubt und was nicht.
---

# Eigene Lebenslauf-Stile {#custom-resume-styles}

Das Stil-Formular deckt die gängigen Optionen ab: Papier, Ränder, Schriftart, Farbe und ein paar Schalter fürs
Layout. Wenn du etwas möchtest, das es nicht bietet: Der Stil selbst ist eine Datei, die du umschreiben kannst.
Diese Seite zeigt, wie du einen mitgelieferten Stil änderst, einen eigenen schreibst und ihm Einstellungen
gibst. Sie ist für alle gedacht, die sich zutrauen, eine kleine Datei mit Code zu bearbeiten.

Dieselbe Referenz gibt es auch in der App. Klicke in der Kopfzeile eines Stil-Tabs auf die Schaltfläche mit dem
Fragezeichen („Lebenslauf-Anleitung“).

## Entscheiden, wie weit du gehst {#decide-how-far-to-go}

<!-- covers RES-15, RES-114, RES-125, RES-137, RES-138 -->

Ein Lebenslauf oder Anschreiben ist ein Ordner mit `document.md`, deinem Text, und `style.typ`, seinem Stil. Der
Stil ist in [typst](https://typst.app/docs/) geschrieben, einer Sprache für den Schriftsatz.

Es gibt drei Stufen der Kontrolle, und jedes Dokument kann auf jeder davon stehen. Beginne oben und geh nur
weiter nach unten, wenn eine Stufe nicht kann, was du möchtest:

| Stufe | Was du bearbeitest | Gut für |
| :- | :- | :- |
| Das Stil-Formular | Einstellungen am Anfang von `document.md` | Papier, Ränder, Schriftart, Farbe, Aussehen der Überschriften |
| Die Stildatei | `style.typ` | Ein anderes Layout, neue eigene Einstellungen |
| Ein fortgeschrittener Stil | `pandoc-template.typ` | Entscheiden, wo jedes Feld auf der Seite steht |

Jedes Dokument hat seine eigene Kopie seines Stils. Beim Experimentieren kannst du also kein anderes Dokument
kaputtmachen. Der alte Stil bleibt im [Versionsverlauf](/de/guide/resume-history). Wenn du mit einem Stil zufrieden
bist, mach das Dokument zur [Vorlage](/de/guide/resume-markdown#templates), damit neue Dokumente damit beginnen.

## Was ein Stil ändern kann {#see-what-a-style-can-change}

<!-- covers RES-15, RES-96 -->

Die App setzt Titel und Autor des PDFs. Alles andere daran, wie der Text aussieht, entscheidet der Stil:

- die Seite: Papierformat, Ränder, Spalten, eine Fußzeile oder Seitenzahlen
- den Kopf: wo dein Name und deine Kontaktdaten stehen, zum Beispiel zentriert, in einer Zeile, in zwei Spalten
  oder in einer Seitenleiste
- Abschnittsüberschriften: Größe, Farbe, Schreibweise, eine Linie darunter, ein Balken daneben, ein farbig
  gefülltes Band
- Einträge: wie die Teile einer Zeile `### Title | Company | Location | Dates` angeordnet sind, zum Beispiel mit
  den Zeiträumen in einer Spalte links
- Text: Schriftarten, Größen, Schriftstärken, Farben und die Abstände von Absätzen und Aufzählungspunkten
- Bilder: ein Logo oder Foto aus dem Ordner des Dokuments

![Das Stil-Formular mit Einstellungen für Seite, Text, Überschriften und Kopfbereich, daneben das PDF, das sie ändern.](shot:style-form)

Denk daran, wer einen Lebenslauf zuerst liest. Viele Unternehmen schicken Lebensläufe durch einen Parser, und
Parser lesen eine einzelne Spalte mit echtem Text am zuverlässigsten. Spalten, Seitenleisten und Text in Bildern
können durcheinander ankommen oder gar nicht. Die
[Lebenslauf-Checks](/de/guide/resumes#check-a-resume-before-you-send-it) lesen dein PDF so, wie es ein Parser tun
würde. Sieh sie dir nach einer Änderung am Layout also an.

## Die Stildatei bearbeiten {#edit-the-style-file}

<!-- covers RES-103, RES-118, RES-125, RES-137 -->

Über die Datei bekommst du ein Layout, das das Formular nicht bietet. Der Stil gehört nur zu diesem einen
Dokument, ein Fehler hat also anderswo keine Folgen.

1. Öffne den Stil-Tab des Dokuments mit „Stil bearbeiten“ in seinem Rechtsklickmenü.
2. Stell den Tab von „Formular“ auf „Datei“ um. Er zeigt dann `style.typ`.
3. Bearbeite die Datei und speichere. Das PDF wird bei jedem Speichern neu gerendert.

Ein Fehler im Stil erscheint in der Vorschau als „style.typ, Zeile 3:“ mit der Meldung von typst, und „Zu Zeile“
bringt dich dorthin. Das letzte funktionierende PDF bleibt stehen, bis der Stil wieder funktioniert.

Es ist einfacher, einen der mitgelieferten Stile zu ändern, als mit einer leeren Datei zu beginnen. Hier sind
ein paar Änderungen, die zeigen, wie so etwas aussieht. Jede ersetzt den entsprechenden Teil des Stils
„Classic“.

Seitenzahlen in der Fußzeile:

```typst
set page(
  paper: paper,
  margin: margin,
  footer: context align(center, text(size: 0.8em, counter(page).display("1 of 1", both: true))),
)
```

Abschnittsüberschriften auf einem gefüllten Band:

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

Dein Name links und deine Kontaktdaten rechts untereinander:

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

Zeiträume in einer Spalte links von jedem Eintrag:

```typst
#let entry(title, details, right) = heading(level: 3)[
  #grid(
    columns: (7em, 1fr),
    text(weight: "regular", right),
    [#title#for d in details [#text(weight: "regular")[ · #d]]],
  )
]
```

Um stattdessen den ganzen Stil einer anderen Vorlage zu übernehmen, nutze „Stil kopieren von …“ im Stil-Tab. Das
kopiert den Stil der Vorlage über den dieses Dokuments und lässt deinen Text in Ruhe.

## Einen Stil von Grund auf schreiben {#write-a-style-from-scratch}

<!-- covers RES-103, RES-136 -->

Wenn kein mitgelieferter Stil dem nahekommt, was du möchtest, schreib die Datei selbst. Eine `style.typ` muss
zwei Dinge definieren, die die App für dich aufruft:

- Eine Funktion namens `resume` oder bei einem Anschreiben `cover-letter`. Sie bekommt die Einstellungen des
  Dokuments als benannte Argumente und das Dokument selbst als letztes Argument und gibt die Seite zurück.
- Eine Funktion namens `entry`, die eine Zeile `### a | b | c` darstellt.

`resume` und `cover-letter` bekommen:

| Argument | Was es ist |
| :- | :- |
| `name` | Dein Name als Inhalt oder `none`, wenn das Dokument kein `name` hat |
| `contact` | Eine Liste von Inhalten: die E-Mail-Adresse (als Link), Telefon, Ort, dann jeder Link |
| `paper` | `"us-letter"` oder `"a4"` |
| `margin`, `font-size` | Längen |
| `accent` | Eine Farbe |
| `font`, `line-spacing`, `heading-case`, `heading-rule`, `name-align`, `contact-separator` | Werden nur übergeben, wenn das Dokument sie setzt. Gib jedem also einen Standardwert |
| `date`, `recipient`, `recipient-title`, `company`, `address` | Nur bei Anschreiben. `address` ist eine Liste von Zeilen |

`entry(title, details, right)` bekommt den ersten Teil der Zeile als `title`, den letzten als `right` und die
Teile dazwischen als Liste `details`. Gib ein `heading(level: 3)` zurück, damit Regeln für Überschriften
weiterhin gelten.

Beende die Liste der Argumente mit `..rest`. Dann macht eine Einstellung, die die App später ergänzt, deinen
Stil nicht kaputt.

Ein vollständiger, minimaler Stil für einen Lebenslauf:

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

Wenn ein Stil eine der Funktionen nicht definiert, scheitert das Rendern mit „style.typ definiert entry nicht“.
Nimmt seine Funktion ein Argument nicht an, das die App übergibt, scheitert es mit „style.typ: unexpected
argument:“ und dem Namen. Das verhindert `..rest`.

## Dem Stil-Formular eigene Einstellungen hinzufügen {#add-your-own-settings-to-the-style-form}

<!-- covers RES-130, RES-132, RES-133, RES-134, RES-136 -->

Ein Stil kann Einstellungen deklarieren, und das Stil-Formular zeigt dann für jede ein Bedienelement. So kannst
du den Stil anpassen, ohne die Datei zu öffnen, und alle, mit denen du die Vorlage teilst, können das auch.

Definiere `settings` in `style.typ`. Jeder Eintrag besteht aus einem Schlüssel und einer Beschreibung dazu:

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

| Feld | Bedeutung |
| :- | :- |
| `type` | `"color"`, `"length"`, `"number"`, `"boolean"`, `"choice"` oder `"font"` |
| `label` | Der Name des Bedienelements im Formular. Fehlt er, wird der Schlüssel verwendet |
| `group` | Der Abschnitt des Formulars, in dem das Bedienelement steht |
| `default` | Was das Formular zeigt, wenn das Dokument den Schlüssel nicht gesetzt hat |
| `options` | Bei `"choice"`: die Liste, aus der gewählt wird |
| `unit`, `min`, `max` | Bei `"length"`: die Einheit für eine bloße Zahl und ihre Grenzen. `"number"` kennt `min` und `max` ebenfalls |

Das Formular schreibt jede Einstellung unter ihrem Schlüssel in den Einstellungsblock von `document.md`, zum
Beispiel `gap: 0.3in`. Ein gesetzter Schlüssel erreicht deine Funktion als benanntes Argument seines Typs. Füge
also ein Argument mit demselben Namen und demselben Standardwert hinzu: `gap: 0.2in`. Ein Schlüssel, der nicht
gesetzt ist, wird nicht übergeben, und es gilt der Standardwert deiner Funktion.

Sobald ein Stil `settings` deklariert, zeigt das Formular nur noch diese. Um ein mitgeliefertes Bedienelement
wie `margin` oder `font` zu behalten, deklariere es ebenfalls. Der Rest steht unter [Regeln für deklarierte
Einstellungen](#rules-for-declared-settings).

## Einmaliges typst in ein Dokument einfügen {#add-one-off-typst-to-a-document}

<!-- covers RES-96 -->

Für eine einzelne Stelle, die sich in Markdown nicht beschreiben lässt, musst du den Stil nicht anfassen. Setze
typst-Code in `document.md` in einen Codeblock mit der Kennzeichnung `{=typst}`, und er kommt so ins PDF, wie er
dasteht. Das hier fügt Abstand ein:

````markdown
```{=typst}
#v(1em)
```
````

Und das setzt eine Liste in zwei Spalten:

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

Innerhalb des Blocks schreibst du typst, und Markdown wird dort nicht gelesen.

## Einen fortgeschrittenen Stil schreiben {#write-an-advanced-style}

<!-- covers RES-102, RES-222 -->

Ein Stil bekommt deine Angaben schon sortiert in `name`, `contact` und die übrigen. Ein fortgeschrittener Stil
geht eine Stufe tiefer: Er ist die pandoc-Vorlage selbst. Er entscheidet also, wo jedes Feld des
Einstellungsblocks landet, und kann alles anordnen. Wenige Lebensläufe brauchen das.

Ein Dokument hat einen solchen Stil, wenn seine Vorlage mit einer `pandoc-template.typ` statt einer `style.typ`
kam.

In einem fortgeschrittenen Stil gilt:

- `$body$` ist das Dokument, und `$name$` und die anderen Schlüssel des Einstellungsblocks sind
  pandoc-Variablen. Ein wörtliches `$` schreibst du als `$$`.
- Die mitgelieferten Einstellungen kommen geprüft an, als `$twPaper$`, `$twMargin$`, `$twFontSize$` und
  `$twAccent$`. Die optionalen wie `$twFont$` gibt es nur, wenn das Dokument sie setzt. Prüfe sie also mit
  `$if(twFont)$…$endif$`.
- `$for(twContact)$[$twContact$]$endfor$` liefert die Kontaktangaben.
- `entry` definierst du weiterhin, weil `###`-Zeilen es aufrufen.
- Einstellungen, die du deklariert hast, funktionieren weiter. Beim Umwandeln werden sie in einer Datei
  `template-settings.json` neben `pandoc-template.typ` gespeichert, und das Stil-Formular liest sie von dort.
  Bearbeite diese Datei, wenn du änderst, welche Einstellungen der Stil kennt.

Der Ordner eines Dokuments braucht genau eine der beiden Dateien `style.typ` und `pandoc-template.typ`.

## So funktioniert es {#how-it-works}

### Von Markdown zum PDF {#from-markdown-to-pdf}

<!-- covers RES-15, RES-125 -->

Für das PDF wandelt die App dein Markdown mit pandoc in typst um und übergibt es dem Stil, und typst setzt die
Seiten. Beide Programme kommen mit der App und laufen auf deinem Computer.

### Regeln für deklarierte Einstellungen {#rules-for-declared-settings}

<!-- covers RES-130, RES-132, RES-133, RES-134 -->

- Sobald ein Stil `settings` deklariert, zeigt das Formular nur noch diese.
- Ein Wert außerhalb dessen, was du deklariert hast, lässt das Rendern scheitern, mit einer Meldung, die den
  Schlüssel nennt.
- Die Schlüssel, die die App für Inhalte verwendet, wie `name`, `email` und `company`, lassen sich nicht
  deklarieren.
- Werte werden als Daten übergeben. Text, der in die Einstellungen eines Dokuments eingegeben wird, kann nie als
  Code laufen.

### Was das Rendern nicht erlaubt {#what-the-renderer-doesn-t-allow}

<!-- covers RES-84, RES-95, RES-96, RES-102, RES-160 -->

Stile und Vorlagen können von anderen Leuten stammen, deshalb ist das Rendern abgeschottet. Ein Stil kommt nicht
über sein eigenes Dokument hinaus:

| Grenze | Was sie bedeutet |
| :- | :- |
| Keine typst-Pakete | `#import "@preview/…"` schlägt fehl, und es wird nichts heruntergeladen. Alles, was ein Stil braucht, muss in ihm selbst stehen. |
| Keine Dateien von anderswo | typst liest nur aus dem Ordner des Dokuments. Ein Bild muss also in diesem Ordner oder einem Unterordner davon liegen. |
| Keine Systemschriften | Beim Rendern stehen die Schriftarten bereit, die mit der App kommen, und die im Ordner `.fonts` deines Lebenslauf-Ordners. Wie du eine hinzufügst, steht unter [Schriftarten](/de/guide/resume-markdown#fonts). |
| Keine eingebundenen Dateien oder Filter | Ein fortgeschrittener Stil kann keine andere Datei einbinden, und ein weitergegebenes Vorlagenpaket mit einem Lua-Filter wird abgelehnt. |
| Größe und Zeit | `document.md` darf bis zu 5 MB groß sein, ein Stil bis zu 256 KB. pandoc und typst haben jeweils 60 Sekunden Zeit. |

Die mitgelieferten Schriftarten decken lateinische, griechische und kyrillische Schrift ab. Für chinesischen,
japanischen oder koreanischen Text und Emojis brauchst du eine eigene Schriftart, die sie enthält.
