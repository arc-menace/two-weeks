---
title: Versionsverlauf und gesendete Kopien
description: Kehre zu einer früheren Version eines Lebenslaufs oder Anschreibens zurück, hol ein gelöschtes Dokument wieder und halte genau die Version fest, die du mit einer Bewerbung gesendet hast.
---

# Versionsverlauf und gesendete Kopien {#version-history-and-sent-copies}

Jede Änderung an deinem Lebenslauf-Ordner wird in einem Versionsverlauf festgehalten, ohne dass du etwas tun
musst. Hierher kommst du, wenn eine Änderung danebenging, wenn du etwas gelöscht hast, das du noch brauchst,
oder wenn du genau sehen möchtest, was ein Unternehmen bekommen hat.

## Eine frühere Version ansehen und wiederherstellen {#see-and-restore-an-earlier-version}

<!-- covers RES-106, RES-107, RES-108 -->

Angenommen, du hast letzte Woche einen Abschnitt gestrichen und möchtest ihn jetzt zurück.

1. Öffne den Verlauf des Dokuments mit „Versionsverlauf“ in seinem Rechtsklickmenü oder mit der Uhr-Schaltfläche
   in der Kopfzeile seines Markdown-Tabs.
2. Wähle eine Version. „Änderungen“ vergleicht sie mit dem Dokument, wie es jetzt ist, und „PDF“ zeigt sie
   gerendert mit dem Stil, den sie damals hatte. Auch Versionen von vor einer Umbenennung sind aufgeführt.
3. Klicke auf „Diese Version wiederherstellen“ und bestätige.

Text und Stil des Dokuments kehren zu dieser Version zurück. Du kannst das gefahrlos ausprobieren: Die ersetzte
Version bleibt im Verlauf, und das Wiederherstellen kommt als neue Version dazu. Du kannst also wieder zurück.
Ungespeicherte Änderungen werden ersetzt. Speichere vorher, wenn sie im Verlauf stehen sollen.

## Ein gelöschtes Dokument wiederherstellen {#restore-a-deleted-document}

<!-- covers RES-109, RES-156 -->

Auch ein gelöschtes Dokument lässt sich aus dem Verlauf zurückholen.

1. Klicke oben im Bereich „Dokumente“ auf die Schaltfläche „Gelöschtes Dokument wiederherstellen …“ (ein
   Uhr-Symbol). Sie zeigt gelöschte Dokumente aus jedem Lebenslauf-Ordner, die neuesten zuerst.
2. Klicke bei dem gewünschten auf „Wiederherstellen“.
3. Verknüpfe das Dokument wieder mit seiner Bewerbung, denn Verknüpfungen mit Bewerbungen werden nicht
   wiederhergestellt.

Der ganze Ordner kommt an seinen alten Ort zurück, so wie er beim Löschen war. Die Grenzen stehen unter [Was
beim Wiederherstellen geschrieben wird](#what-a-restore-writes).

## Ein Dokument als gesendet markieren {#mark-a-document-as-sent}

<!-- covers RES-123, RES-124 -->

Wenn du einen Lebenslauf oder ein Anschreiben eingereicht hast, markiere das Dokument als gesendet. Die App hält
fest, welche Version hinausging und wann. So siehst du später genau, was dieses Unternehmen bekommen hat. Das
hilft vor einem Vorstellungsgespräch, wenn sich der Lebenslauf inzwischen weiterentwickelt hat. Du kannst das
Dokument weiter bearbeiten, die gesendete Kopie ändert sich nicht.

Um eines zu markieren, öffne auf der Seite „Dokumente“ im Bereich „Dokumente“ die Bewerbung, klicke darunter mit
der rechten Maustaste auf das Dokument oder die angehängte Datei und wähle „Als gesendet markieren“. Bei
ungespeicherten Änderungen bittet dich die App, zuerst zu speichern. Dasselbe geht auch in der Bewerbung selbst.
Siehe [Details zur Bewerbung](/de/guide/application-details).

Sobald ein Dokument markiert ist, bietet dasselbe Menü:

- „Gesendete Version öffnen“ öffnet ein schreibgeschütztes PDF der gesendeten Version.
- „Erneut als gesendet markieren“ ersetzt den Eintrag durch die Version und das Datum von heute. Nutze das, wenn
  du eine aktualisierte Fassung sendest.
- „Als nicht gesendet markieren“ entfernt den Eintrag.

## So funktioniert es {#how-it-works}

Die Regeln hinter dieser Seite, falls du wissen möchtest, warum die App etwas so gemacht hat.

### Wann eine Version festgehalten wird {#when-a-version-is-recorded}

<!-- covers BG-6, RES-92 -->

Die App hält von selbst eine neue Version fest: etwa 2 Minuten nach deinem letzten Speichern, wenn die Tabs
eines Dokuments geschlossen werden und wenn du die App beendest. Änderungen, die ein anderes Programm an deinen
Dateien vornimmt, werden innerhalb von 5 Minuten erfasst oder beim nächsten Start, falls die App geschlossen
war. Erfasst wird jede Datei im Ordner eines Dokuments, auch Stil und Bilder. Gerenderte PDFs gehören nicht dazu
und Änderungen, die du nie gespeichert hast, auch nicht.

### Wo der Verlauf liegt {#where-the-history-is-kept}

<!-- covers BG-6, RES-92 -->

In deinen Lebenslauf-Ordner wird nichts geschrieben. Der Verlauf liegt im Datenordner der App, einer pro
Lebenslauf-Ordner. Ein Sync-Programm bekommt ihn also nie zu sehen. Das heißt auch, dass eine Sicherung des
Lebenslauf-Ordners deine Dokumente enthält, aber nicht ihren Verlauf.

Wenn ein Verlauf beschädigt und nicht lesbar ist, beginnt die App einen neuen und weist auf der Seite
„Dokumente“ darauf hin. Deine Dateien bleiben unberührt. Nur die älteren Versionen sind weg.

### Was beim Wiederherstellen geschrieben wird {#what-a-restore-writes}

<!-- covers RES-108, RES-109, RES-156 -->

Das Wiederherstellen einer Version schreibt ihren Text und Stil über die des Dokuments und behält die anderen
Dateien in seinem Ordner.

Die Liste der gelöschten Dokumente reicht 500 Einträge im Verlauf zurück. Ein vor langer Zeit gelöschtes
Dokument fehlt darin also vielleicht. Wenn inzwischen etwas anderes den Namen des gelöschten Dokuments hat, wird
das Wiederherstellen abgelehnt.

### Was eine gesendete Kopie ist {#what-a-sent-copy-is}

<!-- covers RES-123, RES-124 -->

Die gesendete Kopie ist die gespeicherte Datei, wie sie war, als du sie markiert hast. Eine angehängte Datei hat
kein „Gesendete Version öffnen“, da sie sich nie ändert.
