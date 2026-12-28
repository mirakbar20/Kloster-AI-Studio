---
title: Zwischen Fragen, Bearbeiten und Agent wählen
description: Was das Modell in jedem Modus sehen und vorschlagen kann und welcher zu deiner Aufgabe passt.
---

Kloster AI Studio bietet drei Arten, mit einem Modell zu arbeiten. Sie unterscheiden sich darin, was das Modell sehen und was es vorschlagen kann. In allen drei bleiben deine Dateien, wie sie sind, bis du etwas anderes entscheidest, außer du schaltest den Autopiloten ein.

## Fragen: Fragen zum Code

Fragen ist eine Unterhaltung. Das Modell sieht deine Nachrichten und die Dateien, die du anhängst, und antwortet mit Text. Es kann dein Projekt nicht durchsuchen, keine Datei ändern und keinen Befehl vorschlagen.

Nutze es, um:

- eine Funktion oder eine Fehlermeldung zu verstehen
- zwei Lösungswege zu vergleichen
- eine zweite Meinung zu Code zu bekommen, den du geschrieben hast

Du kannst bis zu vier Textdateien aus dem Projekt anhängen, jede bis 32 KB. Das Modell bekommt eine Kopie vom Moment des Anhängens. Wenn du die Datei später änderst, häng sie noch einmal an. In den Modi Bearbeiten und Agent ist ein Anhang ein Hinweis: Das Modell bekommt den Namen und liest die Datei selbst.

Du kannst auch ein Bild in PNG, JPEG oder WebP bis 3 MB anhängen oder mit `Ctrl+V` (`Cmd+V` auf dem Mac) einfügen. In allen Modi bekommt das Modell das Bild selbst. Nicht jedes Modell kann Bilder sehen. Wenn der Anbieter sagt, dass deines es nicht kann, sagt es dir die App.

## Bearbeiten: eine gezielte Änderung

Im Modus Bearbeiten kann sich das Modell auch umsehen. Es kann Dateien auflisten, suchen und Teile von Dateien im Projektordner lesen. Dann schlägt es Änderungen vor, und es kann einen Befehl vorschlagen, etwa einen Testlauf.

Ein Lauf in diesem Modus ist kurz: bis zu zehn Runden mit dem Modell und 40 Werkzeugaufrufe. Das passt zu Arbeit, die du in einem Satz beschreiben könntest:

- „Füge der Bestellseite eine Ladeanzeige hinzu.“
- „Benenne diese Option um und passe jede Stelle an, die sie verwendet.“

## Agent: Arbeit in mehreren Schritten

Der Modus Agent hat dieselben Werkzeuge und mehr Spielraum: bis zu 25 Runden und 100 Werkzeugaufrufe. Das Modell beginnt mit einem kurzen Plan, den du in der Unterhaltung unter **Details** lesen kannst.

Nutze ihn, wenn das Modell erst etwas herausfinden muss, bevor es anfangen kann:

- „Finde heraus, warum dieser Test unter Windows fehlschlägt, und behebe es.“
- „Verschiebe die Datumsfunktionen in eine Datei, ohne dass Importe kaputtgehen.“

## MCP-Server und Skills

In den Modi Bearbeiten und Agent kannst du dem Modell mehr mitgeben. Beides findest du in den **Einstellungen**, und am Anfang ist es leer.

- Ein **MCP-Server** bietet zusätzliche Werkzeuge, zum Beispiel für einen Browser, eine Datenbank oder GitHub. Jede Aktion wartet wie ein Befehl auf deine Zustimmung. Kloster kann nicht rückgängig machen, was ein Server getan hat.
- Ein **Skill** ist eine Anweisung für eine Art von Arbeit, etwa das Durchsehen von Code. Das Modell liest sie, wenn sie zur Aufgabe passt. Du kannst einen schreiben oder einen Ordner mit einer `SKILL.md` hinzufügen.

## Seiten im Web

In den Modi Bearbeiten und Agent kann das Modell darum bitten, eine öffentliche Seite zu lesen, zum Beispiel Dokumentation. Du siehst zuerst die ganze Adresse und genehmigst sie wie einen Befehl. Die App öffnet die Seite dann ohne deine Anmeldungen und gibt ihren Text an das Modell. Adressen in deinem eigenen Netzwerk werden abgelehnt. Selbst im Web suchen kann das Modell nicht. Füge dafür einen MCP-Server hinzu.

## Regeln für dein Projekt

Schreib in eine Datei namens `AGENTS.md` oder `CLAUDE.md` im Hauptordner des Projekts, wie du dir die Arbeit wünschst, zum Beispiel wie man die Tests startet. Die App gibt sie in allen drei Modi an das Modell. Wenn es beide Dateien gibt, verwendet sie `AGENTS.md`. Die Regeln können deine Zustimmung nicht abschaffen.

## Welchen du wählst

| Du willst                                        | Modus      |
| ------------------------------------------------ | ---------- |
| Etwas verstehen                                  | Fragen     |
| Etwas ändern, und du weißt wo                    | Bearbeiten |
| Etwas ändern, und das Modell muss erst nachsehen | Agent      |

Wenn du unsicher bist, fang mit Fragen an. Es verbraucht die wenigsten Tokens, und die Antwort zeigt dir oft, wie du die Aufgabe für die anderen beiden schreibst.

## Was passiert, wenn du sendest

Im Modus Fragen erscheint die Antwort Wort für Wort, und du kannst sie jederzeit anhalten. Eine angehaltene oder fehlgeschlagene Antwort hat die Schaltfläche **Noch einmal versuchen**. Eine Antwort, die ihre maximale Länge erreicht hat, sagt das und hat die Schaltfläche **Antwort fortsetzen**.

In den Modi Bearbeiten und Agent erscheint der Lauf in der Unterhaltung. Wenn er eine Entscheidung braucht, siehst du eine Liste mit jeder vorgeschlagenen Datei und jedem Befehl. Jeder Eintrag braucht zwei Schritte: Du genehmigst ihn, und dann erledigt **In die Datei schreiben** oder **Befehl ausführen** die Arbeit. Wenn nichts mehr zu entscheiden ist, gibt **Fortsetzen** die Ergebnisse an das Modell zurück.

Ein Lauf, der seine Runden oder Werkzeugaufrufe aufgebraucht hat, macht Pause. Die App sagt dir, wie viele **Fortsetzen** noch erlaubt, und du entscheidest, ob die Arbeit bis hierher es wert ist.

Du kannst die App schließen, während ein Lauf wartet. Wenn du sie wieder öffnest, steht die Aufgabe auf der Startseite unter **Wartet auf dich**.

Hast du es dir bei einer geschriebenen Änderung anders überlegt? **Diese Änderung rückgängig machen** bringt die Datei in den Zustand vor der Aufgabe zurück. Hat inzwischen jemand die Datei geändert, bleibt sie, wie sie ist.

## Autopilot: ohne Nachfrage bei jedem Schritt

Der Autopilot ist ein Schalter unter dem Nachrichtenfeld. Er ist aus, bis du ihn einschaltest und das Risiko annimmst. Solange er an ist, genehmigt die App jede vorgeschlagene Dateiänderung, jeden Befehl und jede Aktion eines MCP-Servers selbst und führt sie aus, ohne das zweite Fenster deines Systems, und gibt die Ergebnisse an das Modell zurück. Sie liest auch die Seiten, um die das Modell bittet.

Er wirkt nur in der Aufgabe, für die du ihn eingeschaltet hast, und nur, solange diese Aufgabe auf dem Bildschirm offen ist. Er schaltet sich aus, wenn eine Änderung oder ein Befehl fehlschlägt, wenn du einen Befehl anhältst, wenn ein Ergebnis unbekannt ist und wenn du die App schließt. Sind die Runden oder Werkzeugaufrufe aufgebraucht, wartet er auf dich.

Befehle sind nicht auf den Projektordner beschränkt. Nutze den Autopiloten nur in einem Projekt, dem du vertraust, und wenn deine Arbeit in Git oder in einer anderen Kopie gesichert ist.

## Was es kostet

Die App ist kostenlos. Mit deinem eigenen Schlüssel brauchst du kein Konto, und dein Anbieter berechnet dir die Tokens zu seinen eigenen Preisen. Viele Dateien zu lesen verbraucht viele Tokens, eine genaue Aufgabe ist also auch eine billigere.
