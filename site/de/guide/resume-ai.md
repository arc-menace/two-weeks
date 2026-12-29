---
title: KI-Chat auf der Seite „Dokumente“
description: Lass eine KI einen Lebenslauf an einen Job anpassen, einen aus deinem Journal erstellen, ein Dokument bearbeiten oder eine Antwort auf eine Frage zur Bewerbung entwerfen, und prüfe dann, was sie getan hat.
---

# KI-Chat auf der Seite „Dokumente“ {#ai-chat-on-the-documents-page}

Mit eingeschalteten KI-Funktionen hat jedes Dokument und jede Frage zur Bewerbung auf der Seite „Dokumente“
einen Chat. Du bittest um eine Änderung, und die KI schlägt Änderungen am Dokument vor, die du annimmst oder
ablehnst.

Der Chat verwendet das KI-Tool, das du eingerichtet hast. Wie du eines auswählst und installierst, steht unter
[KI-Einrichtung](/de/guide/ai).

## Einen Lebenslauf an einen Job anpassen {#tailor-a-resume-to-a-job}

<!-- covers RES-166, RES-169, RES-173, RES-176, RES-361 -->

Am häufigsten wirst du einen Lebenslauf auf eine bestimmte Anzeige zuschneiden. Beginne mit einem Lebenslauf,
der mit einer Bewerbung verknüpft ist, damit die KI mit der Anzeige des Jobs arbeiten kann.

1. Öffne den Lebenslauf und klicke in der Kopfzeile seines Markdown-Tabs auf die Schaltfläche mit dem Zauberstab
   („KI-Chat“). Der Chat öffnet sich unter dem Editor.
2. Klicke auf „Lebenslauf anpassen“. Das beginnt ein neues Gespräch mit der Nachricht „Tailor my resume to this
   job“.
3. Warte, während die KI arbeitet. Sie bearbeitet den Lebenslauf, kürzt ihn, wenn er dein Seitenlimit
   überschreitet, und gleicht dann seine Angaben mit deinem Journal ab.
4. Geh die vorgeschlagenen Änderungen durch und nimm die an, die du möchtest. Siehe [Die Änderungen
   prüfen](#review-the-edits).
5. Lies die Karte „Angaben-Check“ unter dem Gespräch und korrigiere, was sie bemängelt. Siehe [Angaben mit
   deinem Journal abgleichen](#check-claims-against-your-journal).

Die KI greift neben dem Dokument auch auf dein [Journal](/de/guide/journal) zurück. Sie kann also ein Highlight
einbringen, das im Lebenslauf fehlt. Deshalb lohnt es sich, das Journal ausführlich zu halten. Unter [Was die KI
bekommt](#what-the-ai-is-given) steht die vollständige Liste.

## Einen neuen Lebenslauf aus deinem Journal erstellen {#build-a-new-resume-from-your-journal}

<!-- covers RES-235..237, RES-350 -->

Die KI kann auch einen Lebenslauf aus deinem Journal schreiben, statt einen vorhandenen zu bearbeiten.

1. Klicke bei „Andere Dokumente“ auf das + oder öffne das Menü „Aktionen“ einer Bewerbung und wähle „Neuer
   Lebenslauf mit KI …“.
2. Wähle eine Vorlage oder einen anderen Lebenslauf als Grundlage und gib dann die Zielposition und das
   Seitenlimit an.
3. Wähle unter „Stellenbeschreibung“ eine Bewerbung oder füge eine Anzeige ein. „Keine“ geht auch.
4. Wähle ab, welche Berufserfahrung nicht hinein soll, und klicke auf „Erstellen“.

Die App legt das Dokument an, und die KI füllt es direkt im Editor aus. Lies es durch und speichere es, um es zu
behalten, oder klicke auf „Verwerfen“, um das Dokument zu löschen.

## Um eine andere Änderung bitten {#ask-for-any-other-change}

<!-- covers RES-166, RES-171, RES-174, RES-176 -->

Du kannst auch eine eigene Bitte oder eine Frage zum Dokument eingeben und Enter drücken. „Kürze das auf eine
Seite“ und „Ist mein Kurzprofil zu lang?“ funktionieren beide.

Solange die KI antwortet, lässt sich im Editor nichts ändern. „Stoppen“ beendet die Antwort und behält, was bis
dahin geschrieben war. Wird eine Antwort fertig, während du in einem anderen Fenster bist, zeigt dir das ein
Punkt am Tab des Dokuments.

Die KI kann auch den Stil des Dokuments bearbeiten. Eine Änderung am Stil wartet im Stil-Tab des Dokuments auf
deine Prüfung, und das PDF zeigt den neuen Stil, sobald du sie annimmst.

## Die Änderungen prüfen {#review-the-edits}

<!-- covers RES-171, RES-172, RES-351..356, RES-371 -->

Wenn eine Antwort fertig ist, erscheinen ihre Änderungen anstelle des Editors als Vergleich: entfernte Zeilen in
Rot, hinzugefügte in Grün. Die PDF-Vorschau zeigt, wie das Dokument mit ihnen aussehen würde.

- „Annehmen“ übernimmt eine Änderung ins Dokument und speichert es.
- „Ablehnen“ lässt diesen Teil, wie er war.
- „Alle annehmen“ und „Alle ablehnen“ gelten für alles, was die Antwort geändert hat, auch den Stil.

Du kannst auch eine weitere Nachricht senden, während Änderungen warten. Dann überarbeitet die KI sie. Um eine
angenommene Änderung zurückzunehmen, nutze das Rückgängig des Editors (Strg+Z, auf macOS Cmd+Z) und speichere
dann.

Wenn Änderungen lieber direkt in den Editor kommen sollen, klicke auf die Zahnrad-Schaltfläche („Einstellungen
des KI-Chats“) und schalte „Änderungen der KI prüfen, bevor sie ins Dokument kommen“ aus. Die Änderungen kommen
dann ungespeichert an, als hättest du sie selbst getippt, und „Änderungen rückgängig machen“ unter einer Antwort
setzt das Dokument auf den Stand vor dieser Antwort zurück. Diese Schaltfläche funktioniert nur, solange sich
danach nichts geändert hat.

Die App prüft die Arbeit der KI außerdem für dich und lässt sie reparieren, was sie kaputtgemacht hat. Siehe [So
werden Änderungen geprüft](#how-edits-are-checked).

## Angaben mit deinem Journal abgleichen {#check-claims-against-your-journal}

<!-- covers RES-227..231 -->

Eine KI kann übertreiben, was du getan hast. Der Angaben-Check vergleicht das Dokument mit deinem Journal und
deinem Master-Lebenslauf und führt jede Angabe auf, die dort nicht belegt ist. Er läuft am Ende von „Lebenslauf
anpassen“, und „Angaben prüfen“ in der Kopfzeile des Chats startet ihn für jeden Lebenslauf und jedes
Anschreiben.

An jeder aufgeführten Angabe steht „Nicht in deinem Journal“ oder „Sagt mehr als dein Journal“, mit dem Grund.
Korrigiere die falschen. Wenn eine Angabe stimmt und im Journal nur die Einzelheit fehlt, stellt dir die Karte
vielleicht eine Frage. Beantworte sie und klicke auf „Antworten senden“. Dann schlägt sie Änderungen am Journal
vor, die du prüfst und speicherst.

Auch diesen Check macht eine KI. Lies den Lebenslauf also selbst, bevor du ihn sendest.

## Antworten auf Fragen zur Bewerbung entwerfen {#draft-answers-to-application-questions}

<!-- covers RES-184, RES-185, RES-187 -->

Der [Tab einer Frage](/de/guide/resumes#answer-application-questions) hat denselben Chat mit denselben
Modelleinstellungen. Klicke auf „Antwort entwerfen“, um ein neues Gespräch mit „Draft an answer to this
question.“ zu beginnen. Du kannst auch eine eigene Bitte eingeben, zum Beispiel um eine Änderung an deiner
bisherigen Antwort.

Die KI schreibt die ganze Antwort in das Feld „Antwort“, und sie speichert sich von selbst, genau wie beim
Tippen. „Änderungen rückgängig machen“ unter der Antwort der KI stellt wieder her, was vorher dastand, solange
du es seitdem nicht geändert hast.

## Ein Modell wählen und Gespräche verwalten {#pick-a-model-and-manage-conversations}

<!-- covers RES-168, RES-173, RES-212 -->

Mit der Zahnrad-Schaltfläche („Einstellungen des KI-Chats“) wählst du das Modell und seinen Denkaufwand. Eine
neue Wahl gilt ab deiner nächsten Nachricht.

Jedes Dokument hat sein eigenes Gespräch, und es ist noch da, wenn du zum Dokument zurückkommst. Hat sich ein
Gespräch verlaufen, klicke auf „Neuer Chat“, um von vorn zu beginnen. Das Dokument bleibt, wie es ist.

## So funktioniert es {#how-it-works}

Die Regeln hinter dieser Seite, falls du wissen möchtest, warum die App etwas so gemacht hat.

### Was die KI bekommt {#what-the-ai-is-given}

<!-- covers RES-169, RES-177, RES-178, RES-186, RES-227, RES-236, RES-238 -->

Deine erste Nachricht zu einem Dokument beginnt eine Sitzung, und die KI bekommt:

- den Text des Dokuments, wie er im Editor steht, samt ungespeicherten Änderungen
- die Stildatei des Dokuments
- dein Journal
- deine Standardvorlage für Lebensläufe als deinen Master-Lebenslauf
- die Stellenanzeige, wenn das Dokument mit einer Bewerbung verknüpft ist
- die Lebenslauf-Checks, die du in den [Einstellungen](/de/guide/settings) eingeschaltet hast: das Seitenlimit, das
  Größenlimit und, wenn „Bilder und Tabellen“ eingeschaltet ist, die Anweisung, ohne Tabelle zu gestalten

Mit Claude Code als Anbieter kann die KI auch die anderen Dokumente im selben Lebenslauf-Ordner lesen. Sie
ändert nur das, das du geöffnet hast.

„Angaben prüfen“ sendet das Dokument, dein Journal und deinen Master-Lebenslauf. „Neuer Lebenslauf mit KI …“
sendet von den Jobs in deinem Journal nur die Berufserfahrung, die du angehakt gelassen hast.

Was du zwischen Nachrichten änderst, erreicht die KI mit deiner nächsten Nachricht. Sie arbeitet also immer mit
dem Dokument, wie es dann ist.

Bei einer Frage bekommt die KI die Frage, ihr Zeichenlimit, deine bisherige Antwort, die Stellenanzeige der
Bewerbung, was die App über das Unternehmen weiß (und gegebenenfalls über die Personalvermittlung, die den Job
ausgeschrieben hat) und dein Journal.

Die KI läuft als Tool auf deinem Computer und ist mit deinem eigenen Konto angemeldet. Alles aus diesen Listen
geht über dieses Tool an den Anbieter, den du gewählt hast, und two weeks erhält nie eine Kopie. Siehe
[Datenschutz](/privacy).

### So werden Änderungen geprüft {#how-edits-are-checked}

<!-- covers RES-177, RES-178, RES-179, RES-188 -->

Nach einer Antwort mit Änderungen rendert die App das Ergebnis und prüft es. Wenn die Änderungen das Rendern
scheitern lassen, das PDF über dein Seiten- oder Größenlimit bringen, bei eingeschaltetem Check „Bilder und
Tabellen“ eine Tabelle hinzufügen oder eine Überschrift wiederholen, sagt die App das der KI. Diese hat dann bis
zu zwei Versuche, es zu beheben. Was übrig bleibt, erscheint in Rot als „Durch die Änderungen sind Probleme
entstanden.“

Eine Antwort, die das Zeichenlimit einer Frage überschreitet, geht bis zu zweimal zum Kürzen an die KI zurück.
Ist sie dann immer noch zu lang, sagt der Chat, um wie viele Zeichen.

### Wenn Änderungen nicht übernommen werden {#when-edits-are-not-made}

<!-- covers RES-181 -->

„Einige Änderungen konnten nicht übernommen werden.“ bedeutet, dass die KI auf Text verwiesen hat, den die App
im Dokument nicht finden konnte. Die übernommenen Änderungen bleiben. „Die KI hat den Faden verloren, deshalb
wurde ihre Antwort verworfen“ bedeutet, dass die Antwort nicht den Anweisungen der App gefolgt ist. Sende eine
weitere Nachricht, um weiterzumachen.

### Was ein Gespräch behält {#what-a-conversation-keeps}

<!-- covers RES-168, RES-173, RES-212 -->

Das Gespräch zu einem Dokument bleibt erhalten, wenn du den Chat oder den Tab schließt oder die App neu
startest, und deine nächste Nachricht führt es fort. Auch beim Umbenennen oder Verschieben des Dokuments bleibt
es. „Lebenslauf anpassen“ und „Antwort entwerfen“ beginnen von vorn, bevor sie ihre Nachricht senden, wie „Neuer
Chat“.

Modell und Denkaufwand sind eigene Einstellungen dieses Chats, getrennt von denen des Interviews im Journal.
