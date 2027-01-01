---
title: Tastenkürzel und Rückgängig
description: Die Standard-Tastenkürzel, wie du sie änderst und was sich mit „Rückgängig“ und „Wiederholen“ umkehren lässt.
---

# Tastenkürzel und Rückgängig {#keyboard-shortcuts-and-undo}

Auf dieser Seite kannst du eine Taste nachschlagen, eine ändern, die dir in die Quere kommt, oder herausfinden,
ob sich ein Fehler rückgängig machen lässt. Jedes Tastenkürzel hat einen Standard, den du in den Einstellungen
ändern kannst.

„Mod“ steht auf dieser Seite für Strg unter Windows und Linux und für Cmd auf macOS.

## Ein Tastenkürzel nachschlagen {#look-up-a-shortcut}

<!-- covers KEY-1, KEY-3, KEY-6 -->

Ein Tastenkürzel wirkt nur auf seiner eigenen Seite und nie, während ein Dialogfenster geöffnet ist.

**Überall**

| Aktion | Windows und Linux | macOS |
| --- | --- | --- |
| Zurück | Alt+← | Cmd+[ |
| Vorwärts | Alt+→ | Cmd+] |
| Rückgängig | Strg+Z | Cmd+Z |
| Wiederholen | Strg+Umschalt+Z | Cmd+Umschalt+Z |

**Bewerbungen**

| Aktion | Windows und Linux | macOS |
| --- | --- | --- |
| Bewerbung hinzufügen | Strg+N | Cmd+N |
| Bewerbungen durchsuchen | Strg+F | Cmd+F |
| Bewerbung speichern | Strg+S | Cmd+S |
| Ereignis auf der Zeitleiste nach vorne verschieben (mit fokussiertem Ereignis) | Strg+Umschalt+← | Cmd+Umschalt+← |
| Ereignis auf der Zeitleiste nach hinten verschieben (mit fokussiertem Ereignis) | Strg+Umschalt+→ | Cmd+Umschalt+→ |

**Dokumente**

| Aktion | Windows und Linux | macOS |
| --- | --- | --- |
| Dokument speichern | Strg+S | Cmd+S |
| Fett | Strg+B | Cmd+B |
| Kursiv | Strg+I | Cmd+I |
| Link einfügen | Strg+K | Cmd+K |

**Tabs, auf den Seiten „Bewerbungen“ und „Dokumente“**

| Aktion | Windows und Linux | macOS |
| --- | --- | --- |
| Tab schließen | Strg+W | Cmd+W |
| Nächster Tab | Strg+Bild ab | Ctrl+Bild ab |
| Vorheriger Tab | Strg+Bild auf | Ctrl+Bild auf |
| Zuletzt verwendeter Tab der Gruppe | Strg+Tab | Ctrl+Tab |
| Am längsten nicht verwendeter Tab der Gruppe | Strg+Umschalt+Tab | Ctrl+Umschalt+Tab |
| Tab nach links verschieben | Strg+Umschalt+Bild auf | Ctrl+Umschalt+Bild auf |
| Tab nach rechts verschieben | Strg+Umschalt+Bild ab | Ctrl+Umschalt+Bild ab |
| Zu Tab 1 bis 9 | Alt+1 bis Alt+9 | Ctrl+1 bis Ctrl+9 |
| Zum letzten Tab | Alt+0 | Ctrl+0 |
| Bereich 1 bis 3 fokussieren | Strg+1 bis Strg+3 | Cmd+1 bis Cmd+3 |

## Mit der Tastatur zwischen Tabs wechseln {#move-between-tabs-from-the-keyboard}

<!-- covers KEY-1, KEY-3 -->

Wenn mehrere Bewerbungen oder Dokumente geöffnet sind, ersparen dir die Tab-Kürzel den Griff zur Maus.

Um zum Tab zurückzuspringen, auf dem du gerade warst, halte Strg gedrückt (Ctrl auf macOS) und drücke Tab. Halte
die Taste weiter gedrückt und drücke Tab erneut, um jedes Mal einen Tab weiter zurückzugehen, zuletzt verwendete
zuerst. Sobald du die Taste loslässt, ist der Wechsel abgeschlossen. Strg+Umschalt+Tab geht in die andere
Richtung.

Um die Tabs in der Reihenfolge durchzugehen, in der sie auf dem Bildschirm stehen, nutze „Nächster Tab“ und
„Vorheriger Tab“. Sie gehen über Gruppen und Bereiche hinweg und beginnen am Ende wieder von vorn. „Zu Tab“ und
„Zum letzten Tab“ wirken in der fokussierten Gruppe.

## Ein Tastenkürzel ändern {#change-a-shortcut}

<!-- covers SET-15..18, KEY-5 -->

Wenn sich eine Standardtaste mit einem anderen Programm beißt oder du eine andere gewohnt bist, belege deine
eigene.

1. Öffne in den [Einstellungen](/de/guide/settings) den Abschnitt „Tastenkürzel“.
2. Klicke bei der Aktion auf „Belegen“.
3. Drücke die neue Tastenkombination und klicke dann auf „Speichern“.

„Zurücksetzen“ setzt eine Aktion auf ihren Standard zurück, „Alle zurücksetzen“ jede Aktion.

Wenn die gedrückte Taste schon von einer Aktion verwendet wird, mit der sie in Konflikt steht, warnt dich das
Fenster. Speicherst du trotzdem, steht bei der anderen Aktion „Nicht belegt“. Gib ihr also ebenfalls eine neue
Taste. Unter [Welche Tasten du belegen kannst](#which-keys-can-be-mapped) steht, was abgelehnt wird.

## Rückgängig machen und wiederholen {#undo-and-redo}

<!-- covers UNDO-1, UNDO-6, UNDO-7 -->

Die falsche Bewerbung gelöscht oder einen Tab geschlossen, den du noch brauchst? Drücke Mod+Z, um die letzte
Änderung auf der aktuellen Seite rückgängig zu machen, und Mod+Umschalt+Z, um sie zu wiederholen. Wenn du ein
Löschen rückgängig machst, kommt alles zurück, was dabei mit entfernt wurde.

Jeder Tastendruck zeigt kurz ein kleines Symbol. Wenn es grau ist und wackelt, lässt sich die Änderung nicht
mehr umkehren, weil das Element weg ist oder sich inzwischen geändert hat. Diese Änderung fällt dann aus dem
Verlauf.

In einem Textfeld ist Mod+Z das Rückgängig des Feldes selbst und nimmt deine Eingabe zurück.

„Rückgängig“ gilt für das Anlegen und Löschen von Dingen. Es gilt nicht für Änderungen, die du mit „Speichern“
in einem Formular gespeichert hast. Unter [Was du rückgängig machen kannst](#what-you-can-undo) und [Was du
nicht rückgängig machen kannst](#what-you-can-t-undo) stehen die vollständigen Listen.

## So funktioniert es {#how-it-works}

### Wann ein Tastenkürzel wirkt {#when-a-shortcut-runs}

<!-- covers KEY-1, KEY-3, KEY-6 -->

„Zurück“, „Vorwärts“, „Rückgängig“, „Wiederholen“ und „Bewerbung hinzufügen“ pausieren, während du in ein
Textfeld tippst. Die übrigen wirken trotzdem.

Buchstaben, Ziffern und Satzzeichen werden nach ihrer Position auf der Tastatur gelesen. Umschalt und die
Wahltaste (Option) auf macOS ändern also nicht, welches Tastenkürzel eine Taste auslöst.

### Welche Tasten du belegen kannst {#which-keys-can-be-mapped}

<!-- covers SET-15..18, KEY-5, KEY-6 -->

Einige Tasten werden abgelehnt:

- Eine Kombination braucht Strg, Cmd oder Alt, es sei denn, die Taste ist eine Funktionstaste (F1, F2 und so
  weiter). Umschalt allein reicht nicht.
- Die Kombinationen für Kopieren, Einfügen, Ausschneiden, Rückgängig, Wiederholen und Alles auswählen sind für
  das Bearbeiten reserviert.

Zwei Aktionen auf verschiedenen Seiten können sich eine Taste teilen. Deshalb liegen „Bewerbung speichern“ und
„Dokument speichern“ beide auf Mod+S. Eine Aktion unter „Überall“ oder unter „Tabs (Bewerbungen und
Lebensläufe)“ kann ihre Taste mit keiner anderen Aktion teilen.

Wenn eine neue Version von two weeks eine Standardtaste ändert, bekommst du den neuen Standard, sofern du die
Aktion nicht selbst neu belegt hast.

### So wird der Verlauf für „Rückgängig“ geführt {#how-the-undo-history-is-kept}

<!-- covers UNDO-1, UNDO-6 -->

Jede Seite hat ihren eigenen Verlauf, und die Seite „Bewerbungen“ hat einen pro Jobsuche. Der Verlauf bleibt
bestehen, bis du die App beendest.

Eine Änderung, die die App in mehreren Teilen vornimmt, ist ein einziger Schritt beim Rückgängigmachen. Eine
Bewerbung zusammen mit einem neuen Unternehmen hinzuzufügen, ist ein Schritt, ebenso mehrere Tabs auf einmal zu
schließen.

### Was du rückgängig machen kannst {#what-you-can-undo}

<!-- covers UNDO-2, UNDO-4, UNDO-5, UNDO-8, UNDO-9, SET-28 -->

- Das Anlegen oder Löschen einer Bewerbung, eines Ereignisses auf der Zeitleiste, eines Vor- oder Nachteils,
  eines Unternehmens, eines Jobs im Journal, eines Highlights, eines Kontakts oder einer Referenz.
- Das Löschen einer Jobsuche, eines Status oder einer Regel für automatische Vor- und Nachteile in den
  Einstellungen sowie „Auf Standard zurücksetzen“ in der Statusliste.
- Das Schließen, Anheften und Lösen von Tabs.
- Das Anlegen, Verschieben oder Löschen eines Ordners im Bereich „Dokumente“ auf der Seite „Dokumente“ und das
  Ziehen von etwas in einen Ordner.
- Das Entfernen eines Gehalts von einer Anzeige oder einem Ereignis.

Eine gelöschte Jobsuche kommt mit ihren Bewerbungen zurück, und ein gelöschter Status oder eine gelöschte Regel
steht wieder an der alten Stelle in der Liste.

### Was du nicht rückgängig machen kannst {#what-you-can-t-undo}

<!-- covers UNDO-3, BG-7 -->

- Änderungen, die du mit „Speichern“ in einem Formular gespeichert hast. Ausnahmen sind das Speichern eines
  neuen Kontakts und das Entfernen eines Gehalts. Beides lässt sich rückgängig machen.
- Änderungen in den Einstellungen, abgesehen von den oben genannten.
- Das Anlegen eines Unternehmens oder Kontakts über eine Auswahl in einem anderen Formular.
- Das automatische Anheften eines Tabs, wenn du ihn bearbeitest.

Beim Start der App wird alles endgültig entfernt, was vor mehr als 30 Tagen gelöscht wurde, zusammen mit dem,
was dabei mit entfernt wurde.
