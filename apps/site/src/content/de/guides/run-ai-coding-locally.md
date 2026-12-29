---
title: Eine KI zum Programmieren auf dem eigenen Computer
description: Was Ollama braucht, welches Modell in deinen Speicher passt, warum die Größe des Kontexts zählt und was ein kleines Modell kann.
---

Ein Modell auf deinem eigenen Computer hat kein Tageslimit, kostet nichts pro Anfrage und lässt deinen Code zu Hause. Dafür arbeitet dein Computer, und die Antworten sind schwächer als die der großen bezahlten Modelle. Diese Anleitung hilft dir, ein passendes Modell zu wählen und den häufigsten Fehler zu vermeiden: einen zu kleinen Kontext.

## Was du brauchst

[Ollama](https://ollama.com/download) ist ein kostenloses Programm, das Modelle herunterlädt und ausführt. Alles entscheidet der Speicher. Das ganze Modell sollte in den Speicher deiner Grafikkarte passen. Wenn nicht, läuft ein Teil auf dem Prozessor. Das geht, ist aber viel langsamer.

Die Größe des Downloads ist eine gute erste Schätzung. Rechne ein paar Gigabyte für den Text dazu, den das Modell sich merken muss, und lass Platz für Editor und Browser.

## Wähle ein Modell, das Werkzeuge benutzen kann

Ein Assistent liest Dateien und schlägt Änderungen über Werkzeuge vor. Ein Modell ohne Werkzeuge kann nur reden, also achte auf das Zeichen `tools` auf seiner Seite in der [Ollama-Bibliothek](https://ollama.com/search?c=tools). Einige Beispiele mit den Größen vom Dezember 2026:

- `qwen3:4b` ist ein Download von 2,5 GB. Es passt fast überall und taugt für kurze Fragen.
- `qwen3:8b` hat 5,2 GB. Es ist ein vernünftiger Anfang für eine Karte mit 8 GB.
- `gpt-oss:20b` hat 14 GB und braucht eine Karte mit 16 GB oder mehr, um schnell zu sein.
- `qwen3-coder:30b` hat 19 GB. Es ist für Code gemacht und will 24 GB oder mehr.

Namen, die auf `-cloud` enden, laufen nicht auf deinem Computer. Ollama führt sie auf eigenen Servern aus, dein Text verlässt also den Computer.

## Starte es und sieh nach, wo es läuft

```bash
ollama pull qwen3:8b
ollama run qwen3:8b
ollama ps
```

Der erste Befehl lädt das Modell herunter, der zweite öffnet einen Chat. Solange das Modell geladen ist, führe den dritten in einem anderen Terminal aus. Die Spalte `PROCESSOR` zeigt, wo das Modell arbeitet. Gut ist `100% GPU`. Wenn ein großer Teil auf der CPU liegt, nimm ein kleineres Modell.

## Der Kontext: warum es deine Datei vergisst

Der Kontext ist alles, was das Modell gleichzeitig sieht: deine Aufgabe, die gelesenen Dateien und seine eigenen Antworten. Auf einer Karte mit weniger als 24 GB beginnt Ollama mit etwa 4000 Token. Das ist ungefähr eine mittelgroße Datei. Wenn der Rest nicht passt, beschwert sich das Modell nicht. Es antwortet einfach so, als hätte es den Anfang nie gesehen.

[Ollama empfiehlt](https://docs.ollama.com/context-length) für Programmierwerkzeuge mindestens 64.000 Token. Die Größe stellst du in den Einstellungen der Ollama-App ein. Ein größerer Kontext braucht mehr Speicher, also sieh danach noch einmal nach, wo das Modell läuft.

Wenn deine Karte dafür zu klein ist, gib kleinere Aufgaben: eine Datei, eine Änderung, dann eine neue Aufgabe.

## Was ein kleines Modell gut kann

- Eine Funktion oder eine Fehlermeldung erklären.
- Einen Test für Code schreiben, der schon funktioniert.
- Dinge umbenennen und einfache Änderungen in einer Datei machen.
- Einen regulären Ausdruck oder ein kurzes Skript schreiben.

Schlechter ist es bei Änderungen in vielen Dateien, bei seltenen Bibliotheken und bei langen Aufgaben mit vielen Schritten. Es erfindet auch öfter Funktionen, also lies [jede Änderung](/guides/review-an-ai-change/) und lass deine Tests laufen.

## Ist das wirklich privat?

Ollama sagt, dass es deine Prompts nicht sieht, wenn ein Modell auf deinem Computer läuft. Zwei Dinge können trotzdem Text hinausschicken: ein `-cloud`-Modell und ein Werkzeug, das du mit deinem Assistenten verbindest, zum Beispiel eine Websuche. Ohne sie kannst du sogar das Netzwerkkabel ziehen und weiterarbeiten.

## So funktioniert es in Kloster

Starte Ollama, wähle es in Kloster AI Studio und dann **Meine Modelle finden**. Es gibt keinen Schlüssel und kein Konto.

Den Kontext stellt die App selbst ein. Sie beginnt mit etwa 16.000 Token und geht bis 131.000, wenn eine Aufgabe das braucht, du musst in Ollama also nichts ändern. Wenn er wächst, lädt Ollama das Modell neu, und dieser Schritt dauert länger. Modelle, die Ollama auf eigenen Servern ausführt, werden nicht angezeigt.

Wenn du LM Studio benutzt, wähle **Anderer**. Die Adresse steht schon in der Liste. Mehr über beide steht in [der Anleitung zum Verbinden](/guides/connect-an-ai-provider/).
