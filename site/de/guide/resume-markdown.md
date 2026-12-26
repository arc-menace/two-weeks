---
title: Lebenslauf-Markdown, Stile und Vorlagen
description: Wie du einen Lebenslauf oder ein Anschreiben in Markdown schreibst, Stil und Schriftarten änderst, das Dokument als Vorlage wiederverwendest und diese Vorlage weitergibst.
---

# Lebenslauf-Markdown, Stile und Vorlagen {#resume-markdown-styles-and-templates}

Ein Lebenslauf oder Anschreiben ist in two weeks eine Textdatei, die du in Markdown schreibst, und ein Stil, der
daraus ein PDF macht. Diese Seite zeigt, wie du eines von oben nach unten schreibst, sein Aussehen änderst und
es als Vorlage für die nächste Bewerbung wiederverwendest. Um Editor und Vorschau geht es unter [Lebensläufe und
Anschreiben](/de/guide/resumes).

Auf der Festplatte ist ein Dokument ein Ordner in deinem Lebenslauf-Ordner, und der Name des Ordners ist der
Name des Dokuments. Darin liegen `document.md`, dein Text, und eine Datei für den Stil, meist `style.typ`.
Bilder, die du hinzufügst, liegen daneben.

## Den Einstellungsblock ausfüllen {#fill-in-the-settings-block}

<!-- covers RES-15, RES-17, RES-18, RES-203 -->

`document.md` beginnt mit einem Einstellungsblock (Front Matter) zwischen zwei Zeilen mit `---`. Er enthält pro
Zeile ein `key: value`. Hier stehen dein Name und deine Kontaktdaten, fang also hier an. Im Editor trägt „Daten
aus Journal einfügen“ im Menü „Einfügen“ sie aus deinem Profil im [Journal](/de/guide/journal) ein.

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

`name` ist der große Name oben auf der Seite. `email`, `phone`, `location` und `links` bilden in dieser
Reihenfolge die Kontaktzeile darunter. Jeder Schlüssel ist optional. Lass also weg, was nicht erscheinen soll.

`links` ist eine Liste. Der einfachste Eintrag ist eine bloße Adresse wie `github.com/jane`. Sie erscheint ohne
`https://` oder `www.` und ist im PDF ein Link. Um einen anderen Text anzuzeigen, schreib ein Paar aus `text:`
und `url:` oder einen Markdown-Link in Anführungszeichen, `"[label](site)"`.

Ein Anschreiben hat für den oberen Teil des Briefs ein paar Schlüssel mehr: `date`, `recipient`,
`recipient-title`, `company` und `address`. Bei einem Anschreiben, das du für eine Bewerbung erstellst, sind das
Unternehmen und das heutige Datum schon eingetragen.

[Alle Schlüssel des Einstellungsblocks](#every-settings-key) stehen am Ende dieser Seite.

## Den Text schreiben {#write-the-body}

<!-- covers RES-16, RES-19, RES-38, RES-40, RES-42, RES-96, RES-204 -->

Unter dem Einstellungsblock steht gewöhnliches Markdown. Ein Lebenslauf nutzt darüber hinaus zwei Konventionen,
auf denen die Stile aufbauen.

Ein Abschnitt ist eine Überschrift zweiter Ebene, zum Beispiel `## Experience`. Der Stil „Classic“ zeigt sie in
Großbuchstaben mit einer Linie darunter.

Ein Eintrag, etwa ein Job oder eine Schule, ist eine Überschrift dritter Ebene, deren Teile durch `|` getrennt
sind, alles in einer Zeile:

```markdown
### Title | Company | Location | Dates
```

Der erste Teil ist fett, die mittleren Teile folgen nach „·“, und der letzte Teil steht am rechten Rand, wo
meist die Daten hinkommen. Mit zwei Teilen bekommst du einen Titel und eine rechte Seite. Beende die Zeile mit
`|`, damit rechts nichts steht: `### Title | Company |` zeigt links „Title · Company“.

Unter einem Eintrag schreibst du Aufzählungspunkte mit `- `. Eine Skills-Zeile ist eine fette Bezeichnung und
normaler Text, zum Beispiel `**Languages:** TypeScript, Go`. Um im PDF eine neue Seite zu beginnen, setze
`\newpage` (oder `\pagebreak`) allein in eine Zeile.

Du musst das nicht auswendig tippen. Das Menü „Einfügen“ im Editor ergänzt einen Abschnitt, einen Eintrag oder
eine Skills-Zeile mit Platzhaltern zum Ausfüllen.

Für die Formatierung innerhalb einer Zeile:

| Das bekommst du | So schreibst du es |
| --- | --- |
| Fett, kursiv | `**text**`, `*text*` |
| Unterstrichen | `[text]{.underline}` |
| Durchgestrichen | `~~text~~` |
| Tiefgestellt, hochgestellt | `~text~`, `^text^` |
| Kapitälchen | `[text]{.smallcaps}` |
| Link | `[text](https://example.com)` |

Um ein Bild zu verwenden, lege seine Datei in den Ordner des Dokuments. Liegt eine Datei außerhalb des Ordners,
scheitert das Rendern.

## Ein vollständiges Beispiel {#a-complete-example}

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

## Den Stil ändern {#change-the-style}

<!-- covers RES-15, RES-114, RES-118, RES-125, RES-127, RES-128 -->

Jedes Dokument wird mit der Stildatei in seinem eigenen Ordner gerendert. Eine Kopie behält ihren Stil, und wenn
du ein Dokument änderst, ändert sich nie ein anderes. Du kannst also frei experimentieren. Es gibt drei Wege,
einen Stil zu ändern. Probiere sie in dieser Reihenfolge, denn jeder macht mehr Arbeit als der davor.

### Das Stil-Formular ausfüllen {#fill-in-the-style-form}

Das Formular deckt Papierformat, Ränder, Schriftart, Farbe und das Aussehen der Überschriften ab. Für die
meisten Lebensläufe reicht das.

1. Öffne das Formular mit der Paletten-Schaltfläche („Stil“) im Markdown-Tab des Dokuments oder mit „Stil
   bearbeiten“ in seinem Rechtsklickmenü.
2. Ändere eine Einstellung und sieh zu, wie das PDF neu gerendert wird.
3. Speichere das Dokument.

Das Formular schreibt dafür Stil-Schlüssel wie `accent: "#336699"` aus dem Beispiel oben für dich in den
Einstellungsblock. Es ändert nie die Stildatei. Eine Änderung im Formular ist also eine Änderung am Markdown:
Sie lässt sich rückgängig machen und muss gespeichert werden. Wenn du die Schlüssel lieber selbst tippst,
findest du sie unter [Stil-Schlüssel und ihre Standardwerte](#style-keys-and-their-defaults).

### Den Stil einer anderen Vorlage übernehmen {#take-another-template-s-style}

Wenn eine andere Vorlage schon so aussieht, wie du es möchtest, klicke im Stil-Tab auf „Stil kopieren von …“ und
wähle sie aus. Die App kopiert die Stildatei dieser Vorlage in das Dokument. Die Vorlage muss von derselben Art
sein. Dein Text und deine Einstellungen bleiben, wie sie sind, und der alte Stil bleibt im
[Versionsverlauf](/de/guide/resume-history).

### Die Stildatei bearbeiten {#edit-the-style-file}

Für ein Layout, das das Formular nicht hergibt, stell den Stil-Tab von „Formular“ auf „Datei“ um. Dann
bearbeitest du `style.typ`, geschrieben in typst. Ein Stil kann dem Stil-Formular auch eigene Einstellungen
hinzufügen. [Eigene Lebenslauf-Stile](/de/guide/resume-styling) erklärt, was ein Stil ändern kann, wie du einen
schreibst und was fortgeschrittene Stile sind.

## Schriftarten {#fonts}

<!-- covers RES-126, RES-160, RES-161, RES-162 -->

Um die Schriftart eines Dokuments zu ändern, wähle im Stil-Formular eine aus dem Feld „Schriftart“. Das Feld
zeigt drei Gruppen:

- Die Schriftarten, die beim Rendern immer verfügbar sind: Libertinus Serif, New Computer Modern, DejaVu Sans
  Mono, Source Sans 3, Carlito, Liberation Sans und EB Garamond.
- Die Schriftarten im Ordner `.fonts` in deinem Lebenslauf-Ordner. Jedes Dokument kann sie verwenden.
- Die Schriftarten, die auf diesem Computer installiert sind, jeweils mit dem Hinweis „Von diesem Computer“.

Um eine eigene Schriftdatei zu verwenden, klicke auf „Schriftart hinzufügen …“ und wähle eine `.ttf`- oder
`.otf`-Datei.

Wenn ein Dokument eine Schriftart nennt, die nicht verfügbar ist, entsteht das PDF trotzdem, mit der
Ersatzschrift des Stils, und eine Meldung über der Vorschau nennt die fehlende Schriftart. [So kommt eine
Schriftart ins PDF](#how-a-font-reaches-a-render) erklärt, warum eine Schriftart auf einem anderen Computer
fehlen kann und wie die App das vermeidet.

## Vorlagen {#templates}

<!-- covers RES-45, RES-57, RES-70, RES-71, RES-74, RES-110..113 -->

Sobald ein Lebenslauf inhaltlich und optisch stimmt, mach ihn zum Ausgangspunkt für den nächsten. Eine Vorlage
ist ein Dokument, von dem neue Dokumente kopiert werden. Von jeder Art (Lebenslauf, Anschreiben) kann es
beliebig viele Vorlagen geben, und eine davon ist die Standardvorlage: die, mit der ein neues Dokument beginnt,
wenn du keine andere wählst.

Vorlagen stehen auf dem Tab „Vorlagen“ und werden wie jedes andere Dokument bearbeitet. Klicke mit der rechten
Maustaste auf ein Dokument, um zu ändern, was es ist:

- „Als Vorlage festlegen“ macht das Dokument zur Vorlage.
- „Als Standardvorlage festlegen“ macht eine Vorlage zum Standard. Der alte Standard bleibt eine Vorlage.
- „Aus Vorlagen entfernen“ macht aus einer Vorlage wieder ein gewöhnliches Dokument.

Um eine Vorlage von Grund auf neu zu beginnen, klicke auf dem Tab „Vorlagen“ neben „Lebensläufe“ oder
„Anschreiben“ auf das +. Damit entsteht eine frische Startvorlage im Stil „Classic“.

Oft bewährt es sich, eine Standardvorlage mit dem vollständigen, allgemeinen Lebenslauf zu haben und jeden
angepassten Lebenslauf davon zu kopieren.

### Änderungen einer Vorlage in eine Kopie übernehmen {#bring-a-template-s-changes-into-a-copy}

Ein Dokument, das aus einer Vorlage entstanden ist, merkt sich, aus welcher Vorlage und welcher Version.
Angenommen, du ergänzt in der Vorlage einen neuen Job, nachdem du drei angepasste Kopien erstellt hast. Wenn du
das nächste Mal eine der Kopien öffnest, bietet dir eine Leiste zwei Möglichkeiten:

- „Änderungen prüfen“ führt jede Änderung auf, mit „In diesen Lebenslauf kopieren“ (oder „In dieses Anschreiben
  kopieren“). Stehen die alten Zeilen noch in deinem Dokument, werden sie ersetzt. Wenn nicht, kommt der neue
  Text ungefähr an dieselbe Zeile, und du verschiebst ihn dorthin, wo er hingehört.
- „Als aktuell markieren“ kopiert nichts und blendet die Leiste aus, bis sich die Vorlage wieder ändert.

## Eine Vorlage weitergeben {#share-a-template}

<!-- covers RES-85, RES-86, RES-140, RES-164, RES-165 -->

Du kannst eine Vorlage als einzelne Datei an jemand anderen weitergeben oder auf einen anderen Computer
mitnehmen.

So gibst du eine weiter:

1. Klicke mit der rechten Maustaste auf das Dokument und wähle „Exportieren …“.
2. Speichere das `.zip`-Paket. Es enthält das Dokument, seine Stildatei, seine Bilder und die Schriftarten aus
   `.fonts`, die es nennt. Dein eigenes Dokument bleibt unverändert.
3. Lies die `document.md` des Pakets durch, bevor du es weitergibst. Dein `name`, `email`, `phone`, `location`
   und `links` sind durch Platzhalter ersetzt, aber der Text bleibt, wie er geschrieben ist. Ein Paket aus
   deinem eigenen Lebenslauf enthält also weiterhin deinen Werdegang.

So installierst du eine:

1. Klicke auf dem Tab „Vorlagen“ auf „Vorlage importieren …“ und wähle die `.zip`-Datei.
2. Prüfe das Fenster. Es zeigt Name, Art und Schriftarten der Vorlage und eine Vorschau in ihrem eigenen Stil.
3. Klicke auf „Installieren“. Die Vorlage kommt auf die oberste Ebene deines Hauptordners, ihre Schriftarten
   kommen in `.fonts`.

Wenn beim Exportieren das Fenster „Lizenzpflichtige Schriftarten“ erscheint, lies [Was ein weitergegebenes Paket
enthält](#what-a-shared-package-holds).

## So funktioniert es {#how-it-works}

### Alle Schlüssel des Einstellungsblocks {#every-settings-key}

<!-- covers RES-15, RES-17, RES-18, RES-153, RES-203 -->

| Schlüssel | Was er ist |
| --- | --- |
| `kind` | `resume` oder `cover-letter`. Wird beim Erstellen des Dokuments gesetzt. |
| `name` | Der große Name oben auf der Seite. |
| `email`, `phone`, `location`, `links` | Die Kontaktzeile unter dem Namen, in dieser Reihenfolge. |
| `date`, `recipient`, `recipient-title`, `company`, `address` | Der obere Teil eines Anschreibens, in dieser Reihenfolge. `address` ist eine Liste von Zeilen. Ohne `date` erscheint das heutige Datum. |
| `id`, `template`, `template-name`, `forkedFrom` | Werden von der App geschrieben. Lass `id`, wie es ist. Der Rest wird unter [So wird eine Vorlage gekennzeichnet](#how-a-template-is-marked) erklärt. |

Jeder Stil ist für eine Art geschrieben. Lass `kind` also, wie es ist. Wenn du es änderst, scheitert das Rendern
an der Zeile mit `kind`. Um die Art zu wechseln, erstelle ein neues Dokument aus einer Vorlage der anderen Art.

### Stil-Schlüssel und ihre Standardwerte {#style-keys-and-their-defaults}

<!-- covers RES-15, RES-131 -->

Diese Schlüssel ändern den Stil in den mitgelieferten Stilen „Classic“ und „Sans“. Das Stil-Formular schreibt
sie für dich, und ein Dokument ohne sie wird mit den Standardwerten gerendert.

| Schlüssel | Werte | Standard |
| --- | --- | --- |
| `paper` | `letter`, `a4` | `letter` |
| `margin` | Eine Länge in in, cm, mm oder pt, bis 2in | `0.6in`, bei Anschreiben `1in` |
| `font` | Der Name einer Schriftfamilie | Der des Stils |
| `font-size` | 7 bis 16pt | `10.5pt`, bei Anschreiben `11pt` |
| `line-spacing` | `tight`, `normal`, `relaxed` | Der des Stils |
| `accent` | Eine Hex-Farbe, zum Beispiel `"#336699"` | `"#1f4e79"` |
| `heading-case` | `upper`, `as-written` | Der des Stils |
| `heading-rule` | `true`, `false` | Der des Stils |
| `name-align` | `center`, `left` | Der des Stils |
| `contact-separator` | `"\|"`, `"·"`, `"•"` | Der des Stils |

Setze eine Farbe und `|` in Anführungszeichen, weil YAML sie sonst anders liest. Ein Wert, den das Rendern nicht
verwenden kann, lässt es scheitern, und die Meldung nennt die Zeile, zum Beispiel
`Render failed (line 4): paper must be letter or a4, not "legal"`.

### So kommt eine Schriftart ins PDF {#how-a-font-reaches-a-render}

<!-- covers RES-126, RES-160, RES-161 -->

Beim Rendern werden die auf deinem Computer installierten Schriftarten nie direkt gelesen. Wenn du eine
Schriftart mit dem Hinweis „Von diesem Computer“ wählst, kopiert die App ihre Dateien nach `.fonts` und schreibt
dann den Schlüssel `font`. So behält das Dokument seine Schriftart auch auf einem anderen Computer. „Schriftart
hinzufügen …“ macht dasselbe mit einer eigenen Datei.

### So wird eine Vorlage gekennzeichnet {#how-a-template-is-marked}

<!-- covers RES-57, RES-70, RES-71, RES-74, RES-110 -->

In der Datei ist eine Vorlage im Einstellungsblock gekennzeichnet: `template: true` für eine Vorlage,
`template: default` für die Standardvorlage und `template-name` für einen Anzeigenamen. Ein Dokument, das aus
einer Vorlage entstanden ist, hält Vorlage und Version im Schlüssel `forkedFrom` fest.

Wenn du die Standardvorlage entfernst oder löschst, während es von ihrer Art noch andere Vorlagen gibt, bittet
dich die App, den neuen Standard zu wählen.

### Was ein weitergegebenes Paket enthält {#what-a-shared-package-holds}

<!-- covers RES-84, RES-85, RES-86, RES-94, RES-140, RES-164, RES-165 -->

Ein Dokument, das zum Weitergeben zu groß ist, zum Beispiel wegen eines Bilds über 5 MB, wird nicht exportiert,
und die App sagt, warum.

Schriftarten, die mit deinem Computer oder mit Office gekommen sind, etwa Calibri oder Arial, sind meist nur für
diesen Computer lizenziert. Eine Schriftart, deren Lizenztext keine offene Lizenz nennt, kommt nicht ins Paket,
und das Fenster „Lizenzpflichtige Schriftarten“ nennt die betroffenen. Wenn du „Lizenzpflichtige Schriftarten
mitliefern“ anhakst, kommen sie trotzdem hinein. Das kann gegen ihre Lizenzbedingungen verstoßen.

Wenn ein installiertes Paket eine Schriftart nennt, die es nicht enthält, und du sie installiert hast, kopiert
die App sie von deinem Computer.

Vorlagen können von anderen Leuten stammen. Deshalb darf ein Paket nur eine `document.md`, eine Stildatei,
Textdateien mit Lizenzen, Bilder und Schriftarten enthalten. Ein Paket mit irgendetwas anderem, zum Beispiel
einem Lua-Filter, wird abgelehnt, und es wird nichts installiert.
