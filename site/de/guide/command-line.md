---
title: Befehlszeile
description: Verwende den Befehl two-weeks im Terminal, um Bewerbungen aufzulisten, hinzuzufügen und zu aktualisieren, mit deinem Journal und deinen Lebensläufen zu arbeiten, Gelöschtes zurückzuholen und deine Jobsuche zu skripten.
---

# Befehlszeile {#command-line}

Zu two weeks gehört ein Befehl, `two-weeks`, der im Terminal das meiste von dem kann, was das Fenster kann:
Bewerbungen auflisten und hinzufügen, Vorstellungsgespräche und Angebote eintragen, dein Journal bearbeiten,
Lebensläufe schreiben und exportieren und Einstellungen ändern. Er ist für alle gedacht, die gern im Terminal
arbeiten, und für Skripte. Diese Seite richtet den Befehl ein und geht dann die Aufgaben durch, bei denen er am
meisten nützt. Wie ein KI-Agent ihn für dich verwendet, steht unter [KI-Agenten (MCP)](/de/guide/mcp).

## Den Befehl einschalten {#turn-the-command-on}

<!-- covers SET-120, SET-121, CLI-201..203 -->

Der Befehl kommt mit der installierten App. Wie er in dein Terminal gelangt, hängt von deinem System ab.

Unter Windows schaltet ihn die Installation der App ein. Öffne ein neues Terminal, und er ist da.

Unter macOS öffnest du die [Einstellungen](/de/guide/settings) und schaltest im Abschnitt „Befehlszeile“
„two-weeks im Terminal verwenden“ ein. macOS fragt nach deinem Mac-Passwort, weil der Befehl in einem
Systemordner abgelegt wird. Die App muss dafür schon in deinem Programme-Ordner liegen.

Unter Linux installiert das deb- oder rpm-Paket den Befehl zusammen mit der App.

Öffne nach dem Einschalten ein neues Terminal. Ein Terminal, das schon offen war, kennt den Befehl nicht. Prüfe
dann, ob er funktioniert:

```sh
two-weeks status
```

Der Befehl gibt aus, ob die App läuft. „Not running.“ ist in Ordnung: Der Befehl startet die App selbst, wenn er
sie braucht.

Unter Windows und macOS gibt „Kurzname“ im selben Abschnitt dem Befehl einen zweiten, kürzeren Namen. Am
Anfang ist das `tw`, `tw apps list` ist also dasselbe wie `two-weeks apps list`. Ein Name, den schon ein
anderes Programm auf deinem Computer verwendet, bleibt unangetastet.

## Die ersten Befehle ausführen {#run-your-first-commands}

<!-- covers CLI-1, CLI-6, CLI-16 -->

So listest du die Bewerbungen deiner aktuellen Jobsuche auf:

```sh
two-weeks apps list
```

Die App muss dafür nicht offen sein. Ist sie geschlossen, startet der Befehl sie im Hintergrund ohne Fenster,
meldet das und gibt deine Liste aus.

Alle Befehle mit ihren Optionen zeigt:

```sh
two-weeks --help
```

Diese Liste ist lang. Hänge `--help` an eine Gruppe oder einen Befehl an, um nur diesen Teil zu sehen, zum
Beispiel `two-weeks apps --help` oder `two-weeks apps add --help`.

## Bewerbungen hinzufügen und aktualisieren {#add-and-update-applications}

<!-- covers CLI-8, CLI-9, CLI-13, CLI-19 -->

So speicherst du einen Job über seinen Link, wie es „Bewerbung hinzufügen“ im Fenster tut:

```sh
two-weeks apps add --url https://example.com/jobs/123
```

Die App liest Titel, Unternehmen und weitere Angaben von der Seite. Wenn du keinen Link hast oder die Seite sich
nicht lesen lässt, gib die Angaben selbst an. `--applied` hält außerdem fest, dass du dich beworben hast:

```sh
two-weeks apps add --title "Staff Nurse" --company "Riverbend Health" --applied
```

Jeder Befehl, der etwas hinzufügt oder auflistet, gibt eine ID aus, zum Beispiel `3f9a2c1e`. Mit der ID sagst du
späteren Befehlen, welche Bewerbung gemeint ist. Die ersten 4 Zeichen reichen, wenn keine andere ID damit
beginnt.

Um festzuhalten, wie es weiterging, füge der Zeitleiste der Bewerbung einen Schritt hinzu. Der Schritt heißt wie
einer deiner Status in den Einstellungen:

```sh
two-weeks apps step 3f9a Vorstellungsgespräch --date 2026-03-12 --time 14:00
```

`two-weeks apps show 3f9a` gibt die Bewerbung mit ihrer Zeitleiste aus. `apps edit` ändert ihre Angaben,
`apps pay` legt das Gehalt fest, und `apps favorite` gibt ihr einen Stern.

## Etwas nachschlagen {#look-things-up}

<!-- covers CLI-6, CLI-7 -->

Die meisten Gruppen haben ein `list` und ein `show`. Ein paar, die im Alltag nützlich sind:

```sh
two-weeks apps list --status Vorstellungsgespräch
two-weeks companies show "Riverbend Health"
two-weeks contacts list
two-weeks journal jobs list
```

`apps list` nimmt `--status` auch mehrfach, `--favorites` nur für Bewerbungen mit Stern und `--all` für alle
Jobsuchen auf einmal.

## Mit Lebensläufen arbeiten {#work-with-resumes}

<!-- covers CLI-181, CLI-183, CLI-186, CLI-187 -->

Deine Lebensläufe und Anschreiben sind Dateien in deinem Lebenslauf-Ordner. Die `docs`-Befehle benennen jedes
Dokument über seinen Pfad in diesem Ordner. `docs list` gibt die Pfade aus:

```sh
two-weeks docs list
two-weeks docs show "Riverbend Health/Resume"
two-weeks docs render "Riverbend Health/Resume" --out resume.pdf
```

`docs show` gibt das Markdown eines Dokuments aus, und `docs render` schreibt sein PDF, wie es „PDF speichern
unter …“ im Fenster tut. `docs check` führt die
[Lebenslauf-Checks](/de/guide/resumes#check-a-resume-before-you-send-it) darauf aus. `docs write` ersetzt das
Markdown eines Dokuments durch den Inhalt einer Datei. So speichert ein Skript oder ein anderer Editor in die
App.

## Ein Löschen rückgängig machen {#undo-a-delete}

<!-- covers CLI-31, CLI-168, CLI-172 -->

„Rückgängig“ im Fenster (Strg+Z oder Cmd+Z auf macOS) gilt nicht für das, was die Befehlszeile löscht. Dafür
gibt jedes Löschen sein eigenes Rückgängig aus, eine Zeile, die mit „Undo with:“ beginnt. Führe den Befehl aus
dieser Zeile aus, um das Gelöschte zurückzuholen.

Wenn du die Zeile nicht mehr hast, liste auf, was sich noch zurückholen lässt, jeweils mit seinem Befehl:

```sh
two-weeks trash list
```

Ein Löschen lässt sich 30 Tage lang rückgängig machen. Ein Löschen, das anderes mitnimmt, zum Beispiel eine
Bewerbung samt ihrer Zeitleiste, läuft nur, wenn du `--yes` anhängst.

Lebensläufe und Anschreiben holst du anders zurück. `docs delete` gibt einen `docs restore`-Befehl aus, und
`two-weeks docs deleted` listet die gelöschten Dokumente auf, die in `trash list` fehlen. Das Wiederherstellen
bringt die zuletzt gespeicherte Version zurück, verknüpft sie aber nicht wieder mit ihren Bewerbungen.

## In Skripten verwenden {#use-it-in-scripts}

<!-- covers CLI-16 -->

Hänge `--json` an einen beliebigen Befehl an, um die Antwort als JSON statt als Text zu bekommen:

```sh
two-weeks apps list --json
```

Die Antwort ist ein einzelnes Objekt. `ok` ist true oder false. Bei true enthält `data` das Ergebnis. Bei false
enthält `error` ein `kind` und eine `message`. Ein Skript kann sich auch nach dem Exit-Code richten, siehe
[Exit-Codes](#exit-codes). Auf der Standardausgabe erscheint nur die Antwort. Hinweise, etwa der zum Starten der
App, gehen an die Standardfehlerausgabe. Du kannst die Ausgabe also gefahrlos an ein anderes Programm
weiterleiten.

## So funktioniert es {#how-it-works}

### Der Befehl und die App {#the-command-and-the-app}

<!-- covers CLI-1, CLI-2, CLI-4, CLI-5, CLI-14, CLI-15 -->

Der Befehl liest deine Daten nie selbst. Er fragt die App. Eine Änderung über die Befehlszeile durchläuft
deshalb dieselben Prüfungen wie eine im Fenster, und ein offenes Fenster zeigt sie sofort.

Läuft die App nicht, startet der Befehl sie ohne Fenster. Eine so gestartete App beendet sich nach 15 Minuten
ohne Befehl von selbst. Mit diesen Befehlen steuerst du sie:

| Befehl | Was er tut |
| :- | :- |
| `two-weeks status` | Sagt, ob die App läuft. Startet sie nie. |
| `two-weeks open` | Öffnet das Fenster und startet die App, falls nötig. |
| `two-weeks quit` | Beendet die App. |

Hängst du `--ui` an einen anderen Befehl an, öffnet sich das Fenster, nachdem der Befehl gelaufen ist.

### IDs und Namen {#ids-and-names}

<!-- covers CLI-13 -->

Listen zeigen die ersten 8 Zeichen jeder ID. Ein Befehl nimmt die ganze ID oder einen beliebigen Anfang davon,
der mindestens 4 Zeichen lang ist und nur auf eine Sache passt. Unternehmen, Kontakte, Jobsuchen und Status
kannst du auch mit ihrem Namen angeben, in Anführungszeichen, wenn der Name ein Leerzeichen enthält. Um einen
Kontakt mit `apps contacts` oder `journal refs` zu verknüpfen, brauchst du seine ID.

Bei einem Befehl, der etwas bearbeitet, bleibt ein Feld unverändert, wenn du seine Option weglässt. Eine
Option mit leerem Wert, zum Beispiel `--location ""`, leert das Feld. Ein Pflichtfeld wie die
Stellenbezeichnung lässt sich nicht leeren.

### Befehlsgruppen {#command-groups}

| Gruppe | Womit sie arbeitet |
| :- | :- |
| `apps`, `steps` | Bewerbungen, ihre Zeitleisten, Gehalt, Kontakte, Vor- und Nachteile, Fragen und Dokumente |
| `searches` | Jobsuchen |
| `companies`, `contacts` | Unternehmen, ihre Standorte und Personen |
| `journal` | Dein Profil, Jobs, Highlights, Ausbildung, Zertifikate, Auszeichnungen, Skills und Referenzen |
| `docs` | Lebensläufe und Anschreiben: die Dateien, ihr Verlauf, ihr Aussehen und die Lebenslauf-Ordner |
| `settings`, `statuses`, `rules` | Einstellungen, deine Statusliste und automatische Vor- und Nachteile |
| `prompts` | Die Prompts und Notizen der KI-Funktionen |
| `restore`, `trash` | Gelöschtes zurückholen |

### Exit-Codes {#exit-codes}

<!-- covers CLI-16 -->

| Code | Bedeutung |
| :- | :- |
| 0 | Der Befehl hat funktioniert. |
| 1 | Der Befehl ist fehlgeschlagen, zum Beispiel weil die App einen Wert abgelehnt hat. |
| 2 | Der Befehl war falsch eingegeben: ein unbekannter Befehl, eine unbekannte Option oder ein fehlender Wert. |
| 3 | Die App war nicht erreichbar oder ließ sich nicht starten. |

### Was im Fenster bleibt {#what-stays-in-the-window}

Für ein paar Dinge gibt es keinen Befehl: eine Logo- oder Fotodatei auswählen,
[eine Tabelle importieren](/de/guide/spreadsheet-import), das KI-Interview und die anderen KI-Chats. Nimm dafür das Fenster.
`two-weeks open` bringt dich hin.
