---
title: KI-Einrichtung
description: Wie du die KI-Funktionen einschaltest, ein auf deinem Computer installiertes KI-Tool verbindest, Modelle wählst und Prompts anpasst, und was jede KI-Funktion sendet.
---

# KI-Einrichtung {#ai-setup}

Die KI-Funktionen sind optional. two weeks hat keine eigene KI. Es nutzt ein KI-Tool, das auf deinem Computer
installiert und mit deinem eigenen Konto angemeldet ist, oder ein Modell, das auf deinem Computer läuft. Du
wählst also das Tool und kannst genau sehen, was es bekommt. Diese Seite zeigt, wie du eines verbindest und
ausprobierst. Danach geht es um Modelle, Prompts und das, was jede Funktion sendet.

## KI-Funktionen einschalten {#turn-ai-features-on}

<!-- covers SET-6, ONB-8, SET-26 -->

Die Einrichtung fragt einmal danach, in ihrem letzten Schritt. Wenn du das übersprungen hast, öffne die
[Einstellungen](/de/guide/settings) und schalte im KI-Abschnitt „KI-Funktionen“ ein.

Du kannst sie jederzeit wieder ausschalten. Dann sind alle KI-Schaltflächen und Chats ausgeblendet, und der Rest
der App funktioniert wie vorher.

## Einen Anbieter wählen {#pick-a-provider}

<!-- covers ONB-13, ONB-14, SET-42 -->

Ein Anbieter ist das KI-Tool, das two weeks für dich ausführt. Es funktioniert mit vier Kommandozeilen-Tools:

- Claude Code von Anthropic
- Codex von OpenAI
- GitHub Copilot von GitHub
- Antigravity von Google

Wenn du eines davon schon nutzt, bist du fast fertig. Andernfalls:

1. Installiere eines nach der Anleitung des Herstellers. Jedes ist ein eigenes Programm, das mit deinem Konto
   und deinem Abo beim Hersteller läuft. Kosten sind also eine Sache zwischen dir und ihm.
2. Sieh wieder in den Einstellungen unter „KI-Anbieter“ nach. Wenn du KI-Funktionen einschaltest, sucht die App
   auf deinem Computer nach den Tools und zeigt die gefundenen. Hast du eines installiert, während die App
   geöffnet war, klicke auf „Erneut prüfen“.
3. Wähle das Tool aus, das du verwenden möchtest.

Jeder Anbieter kann jede Funktion ausführen, bis auf eine: Die Unternehmensrecherche braucht einen Anbieter, der
das Web nutzen kann, also jeden außer „Local model“, und „Websuche erlauben“ muss eingeschaltet sein. Mehr dazu
steht unter [Was jeder Anbieter kann](#what-each-provider-can-do).

### Stattdessen ein lokales Modell verwenden {#use-a-local-model-instead}

<!-- covers SET-42 -->

Wenn nichts deinen Computer verlassen soll, wähle „Local model“ als Anbieter. two weeks führt dann über
[Ollama](https://ollama.com) Modelle auf deinem eigenen Computer aus. Der Prompt verlässt deinen Computer nie,
und es gibt kein Konto. Die Antworten sind aber nur so gut und so schnell wie das Modell und deine Hardware.

Ein Server wie LM Studio, der die API von OpenAI versteht, funktioniert auch. Gib seine Adresse in den
Einstellungen unter „Serveradresse“ ein. Akzeptiert wird nur eine Adresse auf deinem Computer.

## Dich bei deinem Anbieter anmelden {#sign-in-to-your-provider}

<!-- covers SET-66, ONB-17 -->

Der Anbieter muss mit deinem Konto beim Hersteller angemeldet sein. Wie das geht, hängt vom Tool ab.

Bei Claude Code und Codex kann two weeks die Anmeldung starten. Wenn eines nicht angemeldet ist, zeigen die
Einstellungen unter „KI-Anbieter“ „Claude Code ist nicht angemeldet“ (oder „Codex ist nicht angemeldet“).

1. Klicke auf „Anmelden“.
2. Schließe die Anmeldung in deinem Browser ab. Die Anmeldeseite ist die des Herstellers.
3. Bei Claude Code fügst du den Code wieder in die App ein, falls die Seite einen zeigt. Bei Codex merkt die App
   von selbst, wenn du fertig bist.

two weeks bewahrt den Code nicht auf.

Bei GitHub Copilot und Antigravity meldest du dich im Tool selbst an. Beide können der App nicht sagen, ob sie
angemeldet sind. Ein lokales Modell braucht keine Anmeldung.

## Es ausprobieren {#try-it}

<!-- covers JRN-AI-1, JRN-IMP-1, APPS-ADD-16, RES-166 -->

Sobald ein Anbieter gewählt und angemeldet ist, erscheinen überall in der App KI-Schaltflächen. Drei gute
Stellen für den Anfang:

- Klicke auf der Seite [Karrierejournal](/de/guide/journal) auf „Aus Lebenslauf importieren“, damit die KI deinen
  Werdegang aus einem vorhandenen Lebenslauf einträgt, oder an einem Job auf „KI-Interview“, damit sie dich
  danach fragt und die Highlights entwirft.
- Klicke beim [Hinzufügen einer Bewerbung](/de/guide/applications) auf „Mit KI lesen“, um eine Anzeige auszufüllen,
  die beim ersten Lesen nicht richtig erkannt wurde.
- Öffne auf der Seite [Dokumente](/de/guide/resumes) den [KI-Chat](/de/guide/resume-ai) zu einem Lebenslauf und bitte
  um eine Änderung.

Die KI speichert nie etwas von sich aus. Der Entwurf eines Interviews, importierte Journaleinträge und
Unternehmensrecherchen warten auf deine Prüfung, und die Änderungen eines Chats an einem Dokument warten darauf,
dass du sie annimmst oder ablehnst.

Jede Funktion sendet deinem Anbieter nur, was sie braucht, und two weeks erhält nie eine Kopie. Die Liste steht
unter [Was jede Funktion sendet](#what-each-feature-sends).

## Modelle wählen {#choose-models}

<!-- covers SET-25, SET-44, JRN-AI-2, RES-168, RES-211 -->

Du musst nichts auswählen, denn jede Funktion beginnt mit einem Standard. Ändere ein Modell, wenn du für eine
Art von Arbeit ein anderes Modell deines Anbieters möchtest.

Es gibt vier Auswahlen, die sich jeweils verwandte Funktionen teilen:

| Funktionen | Wo du wählst |
| :- | :- |
| KI-Interview, „Aus Lebenslauf importieren“, Hilfe beim Tabellenimport | Im Fenster des Interviews oder Imports |
| Chat zum Lebenslauf und Chat zu einer Frage | Über die Zahnrad-Schaltfläche in der Kopfzeile des Chats |
| „Mit KI lesen“ | Einstellungen, KI, „Modell zum Lesen von Anzeigen“ |
| Unternehmensrecherche | Einstellungen, KI, „Unternehmensrecherche“ |

Manche Modelle haben außerdem einen Denkaufwand, von „Niedrig“ bis „Maximal“. Mit einem höheren darf das Modell
länger nachdenken, bevor es antwortet.

Jede Auswahl wird gemerkt. Wenn du den Anbieter wechselst, gelten wieder die Standards des neuen Anbieters.
Unter [Modelle und ihre Standards](#models-and-their-defaults) steht, was jeder Anbieter bietet.

## Die Prompts anpassen {#adjust-the-prompts}

<!-- covers SET-59..64 -->

Jede KI-Funktion arbeitet mit Anweisungen, die die App vorgibt. Wenn eine Funktion immer wieder etwas tut, das
du nicht möchtest, zum Beispiel eine Schreibweise oder einen Ton verwendet, den du nicht magst, kannst du ihre
Anweisungen in den Einstellungen im KI-Abschnitt unter „Prompts“ anpassen, für jede Funktion einzeln. Es gibt
zwei Wege, und du solltest den ersten zuerst probieren.

Um Notizen zu ergänzen, öffne die Zeile einer Funktion und schreib in „Notizen“. Sag ihr, was sie immer wissen
oder tun soll. Notizen werden nach den eigenen Anweisungen der App angefügt. Das ist die sicherere Wahl, denn
die Funktion bekommt weiterhin den Prompt der App, wenn ein Update ihn verbessert.

Um den Prompt zu ersetzen, schalte unter „Erweitert“ „Eigenen Prompt verwenden“ ein und bearbeite den Text. Die
Funktion arbeitet dann mit deinem Text. Die Schreibregeln der App, deine Notizen und das nötige Antwortformat
folgen weiterhin danach. Wenn ein Update den Prompt der App ändert, zeigt dir die App, was sich geändert hat,
und lässt dich den neuen Text übernehmen oder deinen behalten. Mit „Auf App-Prompt zurücksetzen“ kehrst du
jederzeit zurück.

## Eine fehlgeschlagene Antwort beheben {#fix-a-reply-that-failed}

<!-- covers SET-65, SET-67, SET-74 -->

Die meisten Fehler sagen dir, was zu tun ist. Diese drei kommen am häufigsten vor:

| Was du siehst | Was passiert ist | Was du tun kannst |
| :- | :- | :- |
| Eine Meldung, dass der Anbieter nicht angemeldet ist | Die Anmeldung beim Anbieter fehlt oder ist abgelaufen. | Melde dich wie oben beschrieben erneut an und wiederhole dann, was du gerade getan hast. |
| „Die KI hat 3 Minuten lang nichts gesendet“ | Die App hat aufgehört, auf eine stockende Antwort zu warten. Eine Antwort in einem Chat oder Interview, die weiter Text liefert, wird nicht abgebrochen. | Sende deine Nachricht erneut. |
| „Die KI hat den Faden verloren, deshalb wurde ihre Antwort verworfen“ | Jede Antwort muss mit einer Markierung beginnen, die die App verlangt und die du nie siehst. Fehlt sie, hat die KI meist ihre Anweisungen aus den Augen verloren, oft in einem sehr langen Gespräch. Die App zeigt dann nichts davon und übernimmt keine ihrer Änderungen. | Versuche es erneut. |

## Alte KI-Gespräche löschen {#delete-old-ai-conversations}

<!-- covers SET-47, RES-212 -->

Die App bewahrt die Gespräche aus Interviews und den Chat zu jedem Dokument und jeder Frage zur Bewerbung in
Dateien auf deinem Computer auf. Deshalb übersteht ein Chat das Schließen seines Tabs und einen Neustart der
App.

Um sie aufzuräumen, geh in den Einstellungen zu „Daten“ und klicke auf „Alte Gespräche löschen“. Das löscht
jedes Gespräch, das seit 30 Tagen nicht aktualisiert wurde. Gespräche, die Antigravity in seinem eigenen Verlauf
aufbewahrt, verwaltest du in Antigravity.

## So funktioniert es {#how-it-works}

### Wohin ein Prompt geht {#where-a-prompt-goes}

<!-- covers SET-42 -->

two weeks übergibt einen Prompt an den Anbieter auf deinem Computer, und der sendet ihn an seinen Hersteller:
Anthropic bei Claude Code, OpenAI bei Codex, GitHub bei GitHub Copilot, Google bei Antigravity. Dafür gelten
deine Vereinbarung mit ihm und seine Datenschutzerklärung. two weeks erhält nie eine Kopie. Bei einem lokalen
Modell bleibt der Prompt auf deinem Computer.

KI-Anbieter bewahren eventuell auch selbst eine Kopie jedes Gesprächs in ihrem eigenen Verlauf auf. Was sie
aufbewahren, entscheiden sie, und two weeks weiß davon nichts und hat darauf keinen Einfluss.

Unter [Datenschutz](/privacy) steht vollständig, was deinen Computer verlässt.

### Was jede Funktion sendet {#what-each-feature-sends}

<!-- covers JRN-AI-1, JRN-AI-12..14, JRN-IMP-1, JRN-IMP-8, APPS-ADD-16, APPS-ADD-29, APPS-IMP-20, APPS-IMP-21, CO-26, RES-166, RES-169, RES-184, RES-185 -->

| Funktion | Was sie tut | Was gesendet wird |
| :- | :- | :- |
| KI-Interview auf der Seite [Karrierejournal](/de/guide/journal) | Fragt nach einem früheren Job und entwirft Highlights aus deinen Antworten. | Deine Nachrichten, dieser Job mit seinen Highlights und aus dem Rest des Journals dein Ort, deine Links, Ausbildungen, Zertifikate, Auszeichnungen, Highlights außerhalb des Berufs, Notizen und Skills. Nie deine E-Mail-Adresse oder Telefonnummer. |
| „Aus Lebenslauf importieren“ auf der Seite [Karrierejournal](/de/guide/journal) | Liest eine Datei mit deinem Lebenslauf und schlägt Journaleinträge vor, die du prüfst. | Der Text der Datei und dein gespeichertes Journal, damit beides zusammengeführt werden kann. |
| „Mit KI lesen“ beim [Hinzufügen einer Bewerbung](/de/guide/applications) | Liest die Seite einer Anzeige und füllt ihre Felder und Skills aus. | Die Seite der Anzeige und die Namen der Skills in deinem Journal. |
| Hilfe beim [Tabellenimport](/de/guide/spreadsheet-import) | Ordnet die Spalten deiner Tabelle Feldern zu oder schreibt Zeilen so um, dass sie passen. | Der Inhalt der Tabelle. Beim Vorschlagen einer Zuordnung werden die Kopfzeile und die ersten 20 Zeilen gesendet. |
| [Unternehmensrecherche](/de/guide/companies) | Durchsucht das Web nach einem Unternehmen und schlägt Fakten und Notizen vor, die du prüfst. | Name, Website und Profilfakten des Unternehmens sowie der Link zu Bewertungen und die Bewertung, die du gespeichert hast. Nie deine Notizen oder Bewerbungen. |
| [Chat zum Lebenslauf](/de/guide/resume-ai) | Bearbeitet einen Lebenslauf oder ein Anschreiben, wie du es wünschst. | Das Dokument, wie es im Editor steht, seine Stildatei, die eingeschalteten Lebenslauf-Checks, dein Journal, deine Standardvorlage für Lebensläufe und bei einem Dokument, das mit einer Bewerbung verknüpft ist, die Anzeige dieses Jobs. Claude Code kann auch die anderen Dokumente im selben Lebenslauf-Ordner lesen. |
| [Chat zu einer Frage](/de/guide/resume-ai) | Entwirft oder ändert eine Antwort auf eine Frage zur Bewerbung. | Die Frage und deine bisherige Antwort, die Anzeige der Bewerbung, was die App über das Unternehmen weiß, und dein Journal. |

Die Unternehmensrecherche ist die einzige Funktion, die ins Web geht, und das nur, wenn „Websuche erlauben“
eingeschaltet ist. Dein Anbieter informiert sich über das Unternehmen und liest die gefundenen Seiten. Der
Suchanbieter und diese Websites sehen also die Anfragen. Claude Code und Antigravity dürfen im Web suchen und
Seiten lesen, sonst nichts: keine Dateien, keine Befehle. Codex und GitHub Copilot lassen sich nicht so streng
beschränken.

### Was jeder Anbieter kann {#what-each-provider-can-do}

<!-- covers SET-42, SET-101, CO-26 -->

Die Anbieter unterscheiden sich in einem Punkt, der hier zählt: Die Unternehmensrecherche funktioniert mit jedem
Anbieter außer „Local model“, das das Web nicht nutzen kann.

Außerdem muss „Websuche erlauben“ eingeschaltet sein, in den Einstellungen in der Gruppe „KI“. Das ist
ausgeschaltet, bis du es einschaltest, und gilt nur für diesen Computer. Solange es ausgeschaltet ist, lässt sich
„Mit KI recherchieren“ auf der Seite eines Unternehmens nicht anklicken und nennt den Grund, und der Tab
„Recherche“ auf der Seite „Unternehmen“ ist ausgeblendet.

Claude Code und Antigravity lassen sich allein auf Web-Tools beschränken. Codex und GitHub Copilot nicht, und die
Einstellungen warnen dich, wenn du eines davon verwendest. GitHub Copilot kann Webseiten öffnen, aber nicht
suchen.

### Modelle und ihre Standards {#models-and-their-defaults}

<!-- covers SET-25, SET-44, JRN-AI-2, RES-168, RES-211 -->

Die Modelle kommen von deinem Anbieter. Claude Code bietet Haiku, Sonnet und Opus. Codex und Antigravity bieten
die Modelle, die sie selbst aufführen. GitHub Copilot bietet nur „Auto“, dabei wählt Copilot das Modell. Ein
lokales Modell bietet die Modelle, die auf seinem Server installiert sind.

| Funktionen | Standard mit Claude Code |
| :- | :- |
| KI-Interview, „Aus Lebenslauf importieren“, Hilfe beim Tabellenimport | Sonnet, Niedrig |
| Chat zum Lebenslauf und Chat zu einer Frage | Opus, Mittel |
| „Mit KI lesen“ | Haiku |
| Unternehmensrecherche | Haiku |
