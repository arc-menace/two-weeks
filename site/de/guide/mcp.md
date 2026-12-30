---
title: KI-Agenten (MCP)
description: Verbinde einen KI-Agenten wie Claude Code über MCP mit two weeks, damit er auf deine Bitte hin deine Bewerbungen, dein Journal und deine Lebensläufe lesen und aktualisieren kann.
---

# KI-Agenten (MCP) {#ai-agents-mcp}

Wenn du einen KI-Agenten wie Claude Code verwendest, kannst du ihn direkt mit deiner Jobsuche arbeiten lassen.
Du fragst in deinen eigenen Worten, etwa „Füge diesen Job hinzu und markiere ihn als beworben“ oder „Welche
Bewerbungen haben seit zwei Wochen nicht geantwortet?“, und der Agent liest und ändert two weeks für dich. Die
Verbindung läuft über MCP, das Model Context Protocol, das die meisten Agenten unterstützen.

Das ist getrennt von den [KI-Funktionen](/de/guide/ai) in der App und hängt nicht vom Schalter „KI-Funktionen“
ab. Jene sind Tools, die die App für dich ausführt. Hier verwendet ein Agent, den du ausführst, die App.

## Bevor du anfängst {#before-you-start}

<!-- covers SET-120 -->

Der Agent erreicht two weeks über den Befehl `two-weeks`.
[Schalte den Befehl also zuerst ein](/de/guide/command-line#turn-the-command-on). Prüfe ihn in einem neuen
Terminal:

```sh
two-weeks status
```

## Deinen Agenten verbinden {#connect-your-agent}

<!-- covers CLI-175 -->

In Claude Code führst du das einmal im Terminal aus:

```sh
claude mcp add two-weeks -- two-weeks mcp
```

Andere Agenten und Apps haben eine Einstellungsdatei oder ein Formular für MCP-Server. Füge einen Server namens
`two-weeks` hinzu, der den Befehl `two-weeks` mit dem einen Argument `mcp` ausführt. Im JSON-Format, das die
meisten verwenden, sieht das so aus:

```json
{
    "mcpServers": {
        "two-weeks": {
            "command": "two-weeks",
            "args": ["mcp"]
        }
    }
}
```

Wo das hingehört, steht in der Dokumentation deines Agenten. Starte den Agenten danach neu, damit er den Server
findet.

`two-weeks mcp` führst du nie selbst aus. Der Agent startet es, wenn er es braucht, und die App muss nicht offen
sein: Die erste Anfrage startet sie im Hintergrund ohne Fenster.

## Ausprobieren {#try-it}

Frag den Agenten etwas, das er nur aus deinen Daten beantworten kann, zum Beispiel:

- „Liste meine Bewerbungen auf, die in der Phase Vorstellungsgespräch sind.“
- „Füge diesen Job zu two weeks hinzu und markiere ihn als heute beworben“, zusammen mit dem Link der Anzeige.
- „Ich habe am Donnerstag um 14 Uhr ein Telefoninterview mit Riverbend Health. Trag es bei dieser Bewerbung
  ein.“
- „Lies mein Journal und sag mir, welche Jobs noch keine Highlights haben.“

Beim ersten Mal fragt der Agent dich wahrscheinlich bei jedem Tool um Erlaubnis. Ist das Fenster offen, siehst
du dort seine Änderungen, während er sie macht.

## Prüfen, was der Agent geändert hat {#review-what-the-agent-changed}

<!-- covers CLI-15, CLI-168, CLI-172 -->

Ein Agent kann eine Bitte falsch verstehen. Sieh dir seine Arbeit also an wie die von jedem anderen. Seine
Änderungen erscheinen im Fenster wie deine eigenen.

„Rückgängig“ im Fenster (Strg+Z oder Cmd+Z auf macOS) gilt nicht für die Änderungen eines Agenten. Gelöschtes
lässt sich 30 Tage lang zurückholen: Bitte den Agenten, es wiederherzustellen, oder führe im Terminal
`two-weeks trash list` aus und dann den Befehl, der dort dafür steht. Bei einem Lebenslauf oder Anschreiben
findest du den Pfad mit `two-weeks docs deleted` und gibst ihn bei `two-weeks docs restore` an. Siehe
[Ein Löschen rückgängig machen](/de/guide/command-line#undo-a-delete). Für eine Bearbeitung gibt es kein solches Rückgängig. Sag dem
Agenten dann, was er wieder eintragen soll. Dokumente behalten [ihren Verlauf](/de/guide/resume-history).

## So funktioniert es {#how-it-works}

### Was ein Agent tun kann {#what-an-agent-can-do}

<!-- covers CLI-175, CLI-176, CLI-177 -->

Jeder Befehl der [Befehlszeile](/de/guide/command-line#command-groups), der Daten liest oder ändert, ist für den
Agenten ein Tool. Es heißt wie die Wörter des Befehls, mit `_` verbunden: `apps list` ist `apps_list`, und
`journal jobs edit` ist `journal_jobs_edit`. Ein Agent kann also, was die Befehlszeile kann: Bewerbungen und
ihre Zeitleisten, Unternehmen, Kontakte, das Journal, Lebensläufe und Anschreiben, Einstellungen und das
Zurückholen von Gelöschtem. Änderungen durchlaufen dieselben Prüfungen wie Änderungen im Fenster.

`status`, `open` und `quit` sind keine Tools, und was
[im Fenster bleibt](/de/guide/command-line#what-stays-in-the-window), erreicht auch ein Agent nicht. Wo ein
Befehl Text aus einer Datei liest, gibt der Agent den Pfad einer Datei an.

### Was der Agent sieht {#what-the-agent-sees}

Die Verbindung zwischen dem Agenten und two weeks bleibt auf deinem Computer. Was der Agent die App tun lässt,
kann trotzdem ins Internet gehen, genau wie im Fenster: Fügt er zum Beispiel eine Bewerbung über ihren Link
hinzu, ruft die App diese Seite ab, und Nutzungsdaten werden gesendet, solange du sie nicht ausgeschaltet hast. Der
Agent fragt auf deinem Computer nach Daten und bekommt sie. Von da an werden sie behandelt wie alles andere,
was du diesem Agenten gibst: Was er liest, geht in der Regel an das Unternehmen, das sein Modell betreibt.
Dazu können die Namen und Angaben deiner Kontakte, deine Gehaltszahlen und deine Notizen gehören. Wenn dir das
wichtig ist, verwende einen Agenten, dessen Modell auf deinem eigenen Computer läuft, oder verbinde keinen.
Auf der [Datenschutzseite](/privacy) steht, was die App selbst sendet.

### Wenn der Agent den Befehl nicht findet {#if-the-agent-can-t-find-the-command}

Manche Apps durchsuchen nicht dieselben Ordner wie ein Terminal und melden, dass `two-weeks` nicht gefunden
wird. Gib ihnen statt `two-weeks` den vollständigen Pfad des Befehls. Im Terminal gibt `which two-weeks` ihn
unter macOS und Linux aus, unter Windows `where.exe two-weeks`.
