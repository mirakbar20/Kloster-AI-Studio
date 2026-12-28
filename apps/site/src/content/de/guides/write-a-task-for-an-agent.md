---
title: Eine Aufgabe schreiben, die ein KI-Agent zu Ende bringt
description: Vier Angaben, die jede Aufgabe braucht, wie klein sie sein sollte und wann du neu anfängst.
---

Ein Agent, der in mehreren Schritten arbeitet, schafft aus einer einzigen Nachricht erstaunlich viel. Er kann aber auch alle Schritte mit dem Falschen verbringen. Der Unterschied liegt meist in der Nachricht. Du brauchst keine besonderen Wörter, aber vier Angaben helfen jedes Mal.

## Sag, wo, was, wie du es prüfst und was unberührt bleibt

Vergleiche diese beiden Aufgaben:

> Verbessere das Anmeldeformular.

> Zeige in `src/auth/login-form.ts` einen Fehler, wenn die E-Mail ungültig oder das Passwort leer ist. Nutze die Hilfsfunktion `isEmail`, die wir schon haben. Ändere den Netzwerkcode nicht. Starte am Ende die Tests in `src/auth`.

Die zweite ist länger, nimmt aber viermal das Raten weg: welche Datei, was „verbessern“ heißt, ob eine neue Hilfsfunktion geschrieben werden soll und wann die Arbeit fertig ist.

- **Wo.** Nenn die Datei oder den Ordner. Wenn du es nicht weißt, sag das und bitte zuerst darum: „Finde, wo die Summe berechnet wird, und sag es mir, bevor du etwas änderst.“
- **Was.** Beschreib das Ergebnis, das ein Mensch oder ein Test sehen würde, und nicht den Code, den du dir vorstellst.
- **Wie du es prüfst.** Nenn einen Befehl oder beschreib einen Fall: „Eine Bestellung ohne Artikel soll 0,00 zeigen.“
- **Was unberührt bleibt.** Eine Zeile erspart dir eine Änderung, die nebenbei deine Variablen umbenennt.

## Mach sie klein genug zum Durchsehen

Die richtige Größe ist nicht das, was der Agent schafft. Sie ist das, was du aufmerksam lesen kannst. Erwartest du mehr als etwa fünf Dateien oder zweihundert geänderte Zeilen, teile die Aufgabe. Gute Stellen zum Teilen:

1. Bitte zuerst um einen Plan mit den Dateien, die er berühren würde. Korrigiere den Plan, das ist billig.
2. Verschieb dann Code, ohne das Verhalten zu ändern.
3. Ändere dann das Verhalten.

Verschieben und Verhalten in einer Änderung sind schwer durchzusehen, weil jede Zeile neu aussieht.

## Nenn den Grund

„Bestellungen über 1.000 brauchen eine zweite Bestätigung, weil der Support wegen Tippfehlern Erstattungsanfragen bekommt“ lässt das Modell sinnvoll wählen, wenn es auf einen Fall trifft, den du vergessen hast. Ohne den Grund folgt es dem Buchstaben der Aufgabe und bleibt dort stehen.

## Schreib Wissen in die Aufgabe, statt es im Kopf zu behalten

Der Agent weiß nicht, dass der Testserver langsam ist, dass `utils-old.ts` bald gelöscht wird oder dass sich das Design am Montag geändert hat. Was jemand Neues im Team wissen müsste, schreib auf. Was immer gilt, gehört in eine Datei im Projekt, dann schreibst du es nur einmal.

## Weitermachen oder neu anfangen

In einer langen Unterhaltung nehmen alte Nachrichten Platz in dem ein, was das Modell lesen kann, und ziehen es zur früheren Aufgabe zurück. Wähle **Neue Aufgabe**, wenn sich das Thema ändert.

Wenn ein Lauf schiefgeht, diskutiere nicht lange mit ihm. Lehne die Änderungen ab, ergänze die fehlende Angabe in der ersten Nachricht und schick sie noch einmal.

## So funktioniert es in Kloster

Der Modus Agent hat für jeden Lauf ein Limit: bis zu 25 Runden mit dem Modell und bis zu 100 Werkzeugaufrufe, etwa eine Datei lesen oder suchen. Der Modus Bearbeiten ist kleiner, mit zehn Runden und 40 Werkzeugaufrufen. Am Limit macht der Lauf Pause, und du kannst ihn weitermachen lassen. Wenn ein Lauf dich braucht, hält er an und wartet. Die Änderungen und Befehle bleiben in der Unterhaltung, auch nachdem du die App geschlossen hast, und **Fortsetzen** macht dort weiter.

Jeder Lauf beginnt mit der Nachricht, die du dazu sendest, und liest die frühere Unterhaltung nicht. Schreib also jede Aufgabe so, dass sie für sich allein steht, auch die zweite in derselben Unterhaltung.

Die Limits sind Absicht. Jede Runde kostet Tokens, und eine Aufgabe, die nicht hineinpasst, wäre oft besser zwei gewesen.
