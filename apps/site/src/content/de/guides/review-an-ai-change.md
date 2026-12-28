---
title: Eine Codeänderung durchsehen, die eine KI geschrieben hat
description: Eine Reihenfolge zum Lesen, fünf Dinge zum Prüfen und wann du die Änderung wegwirfst und neu anfängst.
---

Ein Programmierassistent schreibt vierzig Zeilen in ein paar Sekunden. Sie ordentlich zu lesen dauert ein paar Minuten, und dieser Teil entscheidet, ob die Änderung gut ist. Diese Anleitung gibt dir eine Reihenfolge zum Lesen, damit du diese Minuten dort verbringst, wo Fehler am wahrscheinlichsten sind.

## Fang mit der Dateiliste an, nicht mit dem Code

Bevor du eine Zeile liest, sieh nach, welche Dateien geändert wurden, und frag dich bei jeder, ob du sie erwartet hast. Du wolltest eine Prüfung in einem Anmeldeformular. Eine Änderung am Formular ist zu erwarten. Eine Änderung an der Baukonfiguration nicht, auch wenn jede Zeile darin ordentlich aussieht.

Unerwartete Dateien bedeuten meist eines von drei Dingen:

- Die Aufgabe war unklar, und der Assistent hat sie ausgeweitet.
- Der Assistent stieß auf einen Fehler und änderte etwas anderes, damit der Fehler verschwindet.
- Im Projekt steht Text, der dem Assistenten etwas aufgetragen hat, worum du nicht gebeten hast.

Lehne in allen drei Fällen zuerst diese Datei ab und frag, warum sie nötig war. Den Rest kannst du später annehmen.

## Lies entfernte Zeilen vor hinzugefügten

Hinzugefügte Zeilen gefallen leicht, weil sie sich selbst erklären. Bei entfernten Zeilen verschwindet Verhalten. Benenne bei jeder entfernten Zeile, was sie getan hat, und finde, wo das jetzt passiert. Findest du es nicht, hast du entweder einen Fehler gefunden oder ein Aufräumen, um das niemand gebeten hat.

Sieh bei entfernten Prüfungen, entfernter Fehlerbehandlung und entfernten Tests zweimal hin. Ein Test, der gelöscht wurde, weil er fehlschlug, ist eine der häufigsten Arten, wie eine falsche Änderung fertig aussieht.

## Prüfe fünf Dinge im neuen Code

1. **Ränder.** Was passiert bei einem leeren Wert, einem sehr langen Wert und einem fehlenden Wert?
2. **Namen, die es nicht gibt.** Modelle rufen manchmal eine Funktion oder Option auf, die richtig klingt, aber nicht existiert. Dein Editor oder deine Typprüfung findet sie schneller als deine Augen.
3. **Fehler, die verschwinden.** Such nach einem `catch`-Block, der einen normalen Wert zurückgibt, oder nach einem Standardwert, der einen Fehlschlag verdeckt.
4. **Neue Abhängigkeiten.** Jede ist Code von Fremden. Prüfe, wie der Name geschrieben ist und ob du sie gebraucht hast.
5. **Kopien.** Vielleicht hat das Projekt dafür schon eine Hilfsfunktion. Bitte den Assistenten, danach zu suchen.

## Lass eine Maschine prüfen, was eine Maschine prüfen kann

Starte die Typprüfung und die Tests, nachdem eine Änderung geschrieben ist, und lies die letzten Zeilen der Ausgabe selbst. „Alle Tests bestehen“ in einer Nachricht ist ein Satz und kein Ergebnis. Wenn der Assistent einen Test hinzugefügt hat, mach den neuen Code einmal absichtlich kaputt und stell sicher, dass der Test fehlschlägt.

## So funktioniert es in Kloster

In den Modi Bearbeiten und Agent erscheint jede geänderte Datei als Zeile in der Unterhaltung. Öffne die Zeile, um den Unterschied mit Zeilennummern zu sehen. In einem breiten Fenster steht er neben der Unterhaltung. Lange unveränderte Teile sind eingeklappt, und dort steht, wie viele Zeilen verborgen sind.

Danach kommen zwei getrennte Schritte, außer du hast für die Aufgabe den Autopiloten eingeschaltet:

1. **Änderung genehmigen** hält deine Entscheidung fest. Die Datei auf der Festplatte ist noch die alte.
2. **In die Datei schreiben** ändert die Datei.

Den zweiten Schritt gibt es, damit du mehrere Dateien genehmigen, noch einmal nachdenken und immer noch aufhören kannst. Vor dem Schreiben vergleicht die App die Datei mit der Version, aus der der Unterschied gemacht wurde. Hast du oder ein anderes Programm die Datei inzwischen bearbeitet, schreibt sie nicht, und deine eigene Bearbeitung wird nicht überschrieben.

Wenn du eine Änderung ablehnst, sag beim nächsten Mal, warum. Ein neuer Lauf im Modus Bearbeiten oder Agent geht nur von deiner neuen Nachricht aus. Wiederhole also die Aufgabe und nenne den Grund: „Die E-Mail-Prüfung gehört in `validate.ts`, dort haben wir schon eine.“

## Wann du aufhörst zu prüfen und neu anfängst

Wenn du um drei Korrekturen gebeten hast und die Änderung immer größer wird, lehne alles ab. Schreib die Aufgabe neu mit dem, was du gelernt hast: welche Datei sie berühren soll, welche Hilfsfunktion sie nutzen soll und welches Ergebnis du sehen willst. Ein zweiter Anfang ist oft schneller als eine vierte Reparatur.
