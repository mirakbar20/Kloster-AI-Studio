---
title: Wie du KI kostenlos zum Programmieren nutzt
description: Kostenlose Modelle, die kostenlose Stufe von Gemini und Modelle auf deinem Computer. Ihre Limits, was mit deinem Code passiert und was du wählst.
---

Du bekommst echte Hilfe beim Code, ohne ein Abo zu bezahlen. Es gibt drei ehrliche Wege, und jeder hat einen Preis, der kein Geld ist: ein Tageslimit, deine Daten oder die Arbeit deines eigenen Computers. Diese Anleitung vergleicht sie mit den Limits vom Dezember 2026.

## Drei Wege, die nichts kosten

- **Kostenlose Modelle in OpenRouter.** Ein Konto öffnet viele Modelle, und einige davon sind kostenlos, mit einem Tageslimit.
- **Die kostenlose Stufe der Gemini-API.** Google gibt einige seiner Modelle in bestimmten Grenzen gratis ab.
- **Ein Modell auf deinem eigenen Computer.** Kein Limit und kein Konto, aber du brauchst genug Speicher.

Ein kostenloses Konto auf einer Chat-Website ist etwas anderes. Dort sprichst du im Browser mit einem Modell. Einen API-Schlüssel gibt es dir nicht, und ein Programm, das mit deinen Dateien arbeitet, braucht genau den.

## Kostenlose Modelle in OpenRouter

Die Namen kostenloser Modelle enden auf `:free`. Die [Limits](https://openrouter.ai/docs/api-reference/limits) hängen davon ab, ob du jemals Credits gekauft hast:

- Ein Konto, das weniger als 10 Credits gekauft hat, bekommt 50 Anfragen am Tag an kostenlose Modelle.
- Ein Konto, das 10 Credits oder mehr gekauft hat, bekommt 1000 Anfragen am Tag. Ein Credit ist ein US-Dollar.
- Für beide gelten höchstens 20 Anfragen pro Minute.

Halte dein Guthaben über null. Bei einem negativen Guthaben können sogar kostenlose Modelle die Antwort verweigern.

Sieh dir vor der ersten Aufgabe die Einstellungen zum Datenschutz an. OpenRouter gibt deinen Text an die Firma weiter, die das Modell betreibt, und manche Firmen können damit trainieren. Das lässt sich abschalten, getrennt für kostenlose und bezahlte Modelle. Danach bleiben vielleicht weniger kostenlose Modelle übrig.

## Die kostenlose Stufe von Gemini

Google bietet für einige Modelle eine [kostenlose Stufe](https://aistudio.google.com/docs/pricing) an. Die Limits gehören zu deinem Projekt, nicht zu einem Schlüssel, und du siehst sie in [AI Studio](https://aistudio.google.com/rate-limit). Die Tageszählung beginnt um Mitternacht nach pazifischer Zeit neu.

Lies vorher zwei Stellen in den [Bedingungen](https://aistudio.google.com/docs/terms). Du musst mindestens 18 Jahre alt sein, um die API zu nutzen. Und in der kostenlosen Stufe verwendet Google das, was du schickst, um seine Produkte zu verbessern, und Menschen können es lesen. Google selbst bittet dich, dort nichts Vertrauliches zu senden. In der bezahlten Stufe werden deine Prompts dafür nicht verwendet.

## Was eine Anfrage ist und warum 50 schnell weg sind

Eine Frage im Chat ist eine Anfrage. Ein Assistent, der in Schritten arbeitet, ist anders: Er liest eine Datei, sucht, liest noch eine Datei und schlägt eine Änderung vor. Jeder Schritt ist eine Anfrage. Eine Aufgabe mit zehn Schritten verbraucht zehn deiner 50, ein Nachmittag kann also nach fünf Aufgaben zu Ende sein.

Vier Gewohnheiten strecken das Limit:

1. Erst fragen, dann ändern. Eine gute Frage zum Code spart viele falsche Schritte.
2. Nenne die Datei. „Sieh in `src/cart.ts` nach“ spart die Suche.
3. Gib immer nur eine Aufgabe und sag, was herauskommen soll.
4. Beginne für ein neues Thema eine neue Aufgabe. Eine lange Unterhaltung wird bei jedem Schritt noch einmal geschickt.

## Was du wählst

- **Um es heute auszuprobieren:** ein kostenloses Modell in OpenRouter. Das dauert ein paar Minuten und geht auch auf einem schwachen Computer.
- **Für privaten Code:** ein Modell auf deinem eigenen Computer. Lies, [wie du es startest](/guides/run-ai-coding-locally/).
- **Für die tägliche Arbeit:** ein bezahlter Schlüssel mit einem monatlichen Ausgabenlimit. Du zahlst, was du verbrauchst, und starke Modelle machen weniger Fehler als kleine kostenlose.

Kostenlose Modelle kommen und gehen. Wenn eines verschwindet oder langsam antwortet, wähle ein anderes aus der Liste.

## So funktioniert es in Kloster

Kloster AI Studio ist eine kostenlose App für Windows, macOS und Linux. Sie hat kein eigenes Modell, du verbindest also einen der drei Wege:

- Für OpenRouter wähle **Mit OpenRouter anmelden**. Kostenlose Modelle stehen oben in der Liste.
- Für Gemini füge deinen Schlüssel ein.
- Für Ollama starte es und wähle **Meine Modelle finden**. Ein Schlüssel ist nicht nötig.

Anfragen gehen direkt von deinem Computer an die Firma, die du gewählt hast, ohne einen Kloster-Server dazwischen. Die Schritte stehen in [der Anleitung zum Verbinden](/guides/connect-an-ai-provider/).
