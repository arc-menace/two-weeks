---
title: Aus einer Tabelle importieren
description: Übernimm Bewerbungen, die du in einer Tabelle verfolgt hast, Schritt für Schritt in eine Jobsuche.
---

# Aus einer Tabelle importieren {#import-from-a-spreadsheet}

Wenn du deine Bewerbungen bisher in einer Tabelle verfolgt hast, musst du sie nicht neu eintippen. „Bewerbungen
importieren“ macht aus den Zeilen Bewerbungen und zeigt dir jede Zeile, bevor etwas gespeichert wird.
Gespeichert wird erst, wenn du im letzten Schritt auf die Schaltfläche zum Importieren klickst. Danach lässt
sich ein Import nicht rückgängig machen. Nimm dir also beim Prüfen Zeit.

## Die Datei auswählen {#choose-the-file}

<!-- covers APPS-IMP-1..3, APPS-IMP-19, APPS-IMP-32 -->

1. Öffne den Import mit „Bewerbungen importieren …“ im Abschnitt „Daten“ der [Einstellungen](/de/guide/settings)
   oder mit „Aus Tabelle importieren“ im Fenster „Bewerbung hinzufügen“.
2. Wähle deine Datei aus oder leg sie dort ab. Es kann eine .csv-, .xlsx-, .xls- oder .ods-Datei sein.
3. Prüfe „Importieren in“. Das ist die Jobsuche, in die die Bewerbungen kommen.

Wenn die Arbeitsmappe mehrere Tabellenblätter hat oder deine Spaltennamen nicht in der ersten Zeile stehen,
stelle „Tabellenblatt“, „Kopfzeile“ und „Daten beginnen in Zeile“ so ein, dass die Vorschau deine Spalten wie
erwartet zeigt.

## Spalten den Feldern zuordnen {#match-columns-to-fields}

<!-- covers APPS-IMP-6, APPS-IMP-8, APPS-IMP-18 -->

Der Schritt „Spalten“ führt jede Spalte deiner Tabelle auf. Wähle für jede das Feld, in das sie importiert
werden soll, oder „Nicht importieren“. Eine Spalte, deren Überschrift ein Feld oder eine gängige Bezeichnung
dafür nennt, ist schon zugeordnet. Oft bestätigst du also nur, was dasteht. Zuordnen musst du nur das Feld
„Jobtitel“.

![Der Schritt „Spalten“: fünf Spalten mit Beispielwerten, jede einem Feld oder „Nicht importieren“ zugeordnet, und eine Vorschau mit drei Zeilen.](shot:import-columns)

Deine Zellen brauchen kein bestimmtes Format. Der Import liest Datumsangaben, Gehälter und den Rest so, wie man sie
üblicherweise schreibt. Die Regeln stehen unter [So werden Zellen gelesen](#how-cells-are-read).

Ordne die Statusspalte zu, wenn du eine hast. Durch sie landet jede Bewerbung an der richtigen Stelle ihrer
Zeitleiste, und in den nächsten Schritten wirst du gefragt, was jeder ihrer Werte bedeutet.

### KI für eine unordentliche Tabelle nutzen {#use-ai-on-a-messy-sheet}

<!-- covers APPS-IMP-20..23 -->

Mit eingeschalteten KI-Funktionen bietet der Schritt „Spalten“ zwei Hilfen.

„Zuordnung vorschlagen“ füllt das Feld für jede Spalte und die Zuordnung der Status aus. Prüfe die Vorschläge,
bevor du weitermachst.

„Zeilen mit KI umschreiben“ ist für Tabellen gedacht, deren Zeilen sich nicht über Spalten zuordnen lassen.
Umgeschriebene Zeilen durchlaufen dieselbe Prüfung wie zugeordnete.

Beide senden den Inhalt der Tabelle über deinen KI-Anbieter an das Modell. Siehe [Was die KI-Hilfen
senden](#what-the-ai-helpers-send).

## Lücken über die Links zu den Anzeigen füllen {#fill-gaps-from-the-listing-links}

<!-- covers APPS-IMP-24, APPS-IMP-25 -->

In einer Tabelle steht meist ein Link und sonst wenig über den Job. Wenn eine Spalte „Link zur Anzeige“
zugeordnet ist, kannst du „Die Links zu den Anzeigen lesen und fehlende Angaben zu Beschreibung, Gehalt,
Arbeitsmodell und Veröffentlichungsdatum ergänzen“ anhaken. Der Import liest die Links dann für dich, genauso,
wie die App [eine Anzeige über ihren Link liest](/de/guide/applications#what-a-link-read-fills), wenn du eine
Bewerbung hinzufügst.

Eine Anzeige ergänzt nur, was in der Tabelle leer ist. Die Werte aus der Tabelle haben immer Vorrang. Bei einer
langen Tabelle dauert das eine Weile, und du kannst das Lesen jederzeit stoppen.

## Festlegen, was deine Status bedeuten {#say-what-your-statuses-mean}

<!-- covers APPS-IMP-9, APPS-IMP-10 -->

Wenn du eine Statusspalte zugeordnet hast, führt der Schritt „Status“ jeden Wert darin auf, zum Beispiel
„Telefoninterview“ oder „Keine Antwort“. Wähle für jeden einen deiner Status, „Status anlegen“, um den Wert in
deine Liste in den [Einstellungen](/de/guide/settings) aufzunehmen, oder „Ignorieren“.

## Prüfen und importieren {#review-and-import}

<!-- covers APPS-IMP-11, APPS-IMP-12, APPS-IMP-14, APPS-IMP-16 -->

Der Schritt „Prüfen“ zeigt jede Zeile, wie sie importiert wird. Lies sie durch, bevor du importierst.

- Wähle jede Zeile ab, die du nicht möchtest.
- Eine Zeile mit Warnung enthält einen Wert, der nicht lesbar war, zum Beispiel ein Bewerbungsdatum, das kein
  Datum ist. Sie wird ohne diesen Wert importiert.
- Ein Duplikat ist anfangs abgewählt. So verdoppelt sich deine Liste nicht, wenn du dieselbe Tabelle zweimal
  importierst.
- Eine Zeile ohne Jobtitel lässt sich nicht importieren.

Klicke dann auf die Schaltfläche zum Importieren. Jede Zeile wird für sich gespeichert. Ein Fehler hält also die
übrigen nicht auf. Eine Zusammenfassung nennt jede fehlgeschlagene Zeile mit dem Grund.

Die importierten Bewerbungen stehen auf der Seite [Bewerbungen](/de/guide/applications), jede mit einer Zeitleiste
aus ihrem Bewerbungsdatum und ihrem Status.

## So funktioniert es {#how-it-works}

Die Regeln hinter dem Import, falls eine Zeile nicht so angekommen ist, wie du es erwartet hast.

### Grenzen für Dateien und Felder {#file-limits-and-fields}

<!-- covers APPS-IMP-4, APPS-IMP-5, APPS-IMP-6 -->

Eine Datei darf bis zu 20 MB groß sein und 5.000 Zeilen pro Tabellenblatt haben.

Die Felder sind „Jobtitel“, „Unternehmen“, „Link zur Anzeige“, „Beworben am“, „Aktueller Status“, „Ort“,
„Gehalt“, „Beschreibung“, „Notizen“, „Arbeitszeit“, „Arbeitsmodell“, „Veröffentlicht am“, „Reisetätigkeit“,
„Karrierestufe“ und „Herkunft“.

### So werden Zellen gelesen {#how-cells-are-read}

<!-- covers APPS-IMP-8, APPS-IMP-11, APPS-IMP-31 -->

| Feld | So wird die Zelle gelesen |
| --- | --- |
| Datumsangaben | Ein Datum ohne Jahr („May 6“, „5/3“) ist das letzte solche Datum, das nicht nach heute liegt |
| Gehalt | Spannen, „k“, Währungssymbole und -codes sowie bloße Zahlen. Eine bloße Zahl gilt je nach Größe als Stunden- oder Jahreswert. Sie wird zum Grundgehalt der Anzeige |
| Arbeitszeit, Arbeitsmodell | Der Text wird den Werten der App zugeordnet |
| Reisetätigkeit | „25%“, „up to 25%“ und „10-20%“ (der obere Wert, 20). „none“ und „no travel“ sind 0 |
| Karrierestufe | Bezeichnungen wie „Senior“, „Sr.“ und „Entry level“ werden zu den Stufen der App. Ein Wert, den die App nicht kennt („Band 4“), bleibt, wie er geschrieben ist |
| Herkunft | Ein Wert, der einen Vorschlag des Felds „Herkunft“ nennt, etwa „Empfehlung“, wird als dieser Vorschlag gespeichert. Anderer Text bleibt, wie er geschrieben ist |

Ein Wert, der nicht lesbar ist, bleibt leer, und die Zeile bekommt beim Prüfen eine Warnung.

### So werden Links zu Anzeigen gelesen {#how-listing-links-are-read}

<!-- covers APPS-IMP-24..26, APPS-IMP-28 -->

Der Import liest den Link jeder Zeile, in der Beschreibung, Gehalt, Arbeitsmodell oder Veröffentlichungsdatum
fehlt. Zwischen zwei Anfragen an dieselbe Website liegen 2 Sekunden. Wenn du das Lesen stoppst, behalten noch
nicht gelesene Zeilen die Werte aus der Tabelle. Ein Link, der nicht lesbar ist, verhindert nicht, dass seine
Zeile importiert wird.

Links zu LinkedIn werden nie gelesen, weil die Nutzungsbedingungen von LinkedIn das nicht erlauben. Diese Zeilen
werden mit den Werten aus der Tabelle importiert.

### Was die KI-Hilfen senden {#what-the-ai-helpers-send}

<!-- covers APPS-IMP-20..23 -->

Beide Hilfen verwenden das Modell, das zuletzt für das KI-Interview im Journal gewählt wurde. „Zuordnung
vorschlagen“ sendet die Kopfzeile und die ersten 20 Datenzeilen. „Zeilen mit KI umschreiben“ sendet die Zeilen
der Tabelle. Eine Zeile, die nach Einschätzung der KI keine Bewerbung ist, lässt sich nicht importieren. Siehe
[KI-Einrichtung](/de/guide/ai).

### Duplikate und Unternehmen {#duplicates-and-companies}

<!-- covers APPS-IMP-14, APPS-IMP-15, APPS-IMP-17 -->

Eine Zeile ist ein Duplikat, wenn ihr Link oder Unternehmen und Titel zusammen mit einer Bewerbung
übereinstimmen, die schon in der Jobsuche oder in einer früheren Zeile steht.

Passt ein Unternehmensname zu einem deiner Unternehmen, wird die Zeile mit diesem verknüpft. Groß- und
Kleinschreibung, Satzzeichen und Rechtsformen wie „Inc“ spielen dabei keine Rolle. Jeder andere Name legt ein
neues Unternehmen an, das sich alle Zeilen mit diesem Namen teilen.

### Welche Zeitleiste eine importierte Bewerbung bekommt {#the-timeline-an-imported-application-gets}

<!-- covers APPS-IMP-16 -->

Jede importierte Bewerbung beginnt mit einem Ereignis „Gespeichert“ am Bewerbungsdatum oder im Moment des
Imports, wenn die Zeile keines hat. Eine Zeile mit Bewerbungsdatum bekommt an diesem Tag außerdem ein Ereignis
„Beworben“. Der aktuelle Status der Zeile folgt als Ereignis, das stattgefunden hat, ohne Datum, sofern nicht
schon das Ereignis „Gespeichert“ oder „Beworben“ dafür steht.
