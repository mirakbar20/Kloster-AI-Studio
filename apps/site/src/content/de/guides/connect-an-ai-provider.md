---
title: Verbinde deinen eigenen KI-Anbieter
description: Füge einen Schlüssel für OpenAI, Anthropic, Gemini oder OpenRouter hinzu oder nutze ein Modell auf deinem eigenen Computer.
---

Kloster AI Studio bringt kein Modell mit. Du verbindest einen Anbieter mit deinem eigenen Schlüssel, und die App spricht direkt von deinem Computer aus mit ihm. Dazwischen steht kein Server von Kloster.

## Was du brauchst

Eines davon:

- einen Schlüssel für die API von **OpenAI**, **Anthropic** oder **Google Gemini**
- einen Schlüssel für **OpenRouter**, einen Dienst, der deine Anfragen an Modelle vieler Firmen weitergibt
- **Ollama**, ein kostenloses Programm, das Modelle auf deinem eigenen Computer ausführt, ohne Schlüssel
- die Adresse eines Servers, der **mit der OpenAI-API kompatibel** ist, mit oder ohne Schlüssel

Ein API-Schlüssel ist nicht dasselbe wie ein Abo für eine Chat-Website. Du erstellst ihn in der Entwicklerkonsole des Anbieters, und der Verbrauch wird getrennt abgerechnet. Setze dort ein monatliches Ausgabenlimit, bevor du anfängst. Das ist der einfachste Schutz vor Überraschungen.

Erstelle den Schlüssel auf einer dieser Seiten und kopiere ihn sofort, denn die meisten Anbieter zeigen ihn nur einmal:

- [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys) für Claude
- [platform.openai.com/api-keys](https://platform.openai.com/api-keys) für die Modelle hinter ChatGPT
- [aistudio.google.com/apikey](https://aistudio.google.com/apikey) für Gemini
- [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) für OpenRouter

## Den Schlüssel hinzufügen

Wenn du die App zum ersten Mal startest, fragt sie nach einem Projektordner und dann nach dem Schlüssel. Später machst du dasselbe in den Einstellungen:

1. Öffne **Einstellungen** und such **Modelle und Schlüssel**.
2. Füge den Schlüssel deines Anbieters ein und wähle **Verbinden**. Die App fragt den Anbieter nach seiner Modellliste. Klappt das, funktioniert der Schlüssel.
3. Öffne darunter **Modelle**, um einem Modell eine Testfrage zu schicken.
4. Wähle das Modell im Nachrichtenfeld, auf der Startseite oder in einer Aufgabe.

Die Modellliste kommt vom Anbieter, neue Modelle erscheinen also ohne Update der App. Ein Modell aus der Liste kann eine Funktion trotzdem verweigern. Wenn ein Modell keine Werkzeuge annimmt, weichen die Modi Bearbeiten und Agent auf ein einfacheres Format aus.

## Ein Schlüssel für viele Modelle

Wähle OpenRouter und dann **Mit OpenRouter anmelden**. Dein Browser öffnet sich, du erlaubst dort den Zugriff, und die App speichert den Schlüssel selbst. Du kannst auch einen Schlüssel einfügen.

Mit OpenRouter bezahlst du eine Firma und wählst aus Hunderten von Modellen. In der App ist die Liste nach Firmen sortiert, und die kostenlosen Modelle stehen oben.

Manche Modelle können kürzer oder länger nachdenken. Bei ihnen erscheint neben dem Modell ein Menü mit Stufen von niedrig bis maximal. Eine höhere Stufe hilft bei schweren Aufgaben, aber die Antwort dauert länger und kostet mehr.

- Kostenlose Modelle haben ein Tageslimit. Im Dezember 2026 waren es 50 Anfragen am Tag für ein Konto, das keine Credits gekauft hat. Eine Agent-Aufgabe schickt für jeden Schritt eine Anfrage, eine längere Aufgabe kann das Limit also aufbrauchen.
- Dein Code geht an OpenRouter und von dort an die Firma, die das Modell betreibt. Das ist eine Firma mehr als mit einem eigenen Schlüssel von Anthropic, OpenAI oder Google. Lies die Regeln beider, vor allem bei kostenlosen Modellen.

## Modelle auf deinem eigenen Computer

[Ollama](https://ollama.com/download) führt Modelle auf deinem Computer aus. Starte es, lade ein Modell herunter, das Werkzeuge benutzen kann, und wähle dann in der App Ollama und **Meine Modelle finden**. Es gibt keinen Schlüssel und nichts zu bezahlen, und deine Prompts verlassen den Computer nicht. Modelle, die Ollama auf eigenen Servern ausführt, werden nicht angezeigt.

Erwarte weniger als von den großen Modellen. Ein kleines Modell macht mehr Fehler, eine Aufgabe kann Minuten dauern, und eine lange Aufgabe braucht mehr Arbeitsspeicher.

## Wo der Schlüssel liegt

Der Schlüssel kommt in den Passwortspeicher deines Betriebssystems: die Anmeldeinformationsverwaltung unter Windows, den Schlüsselbund unter macOS und den Secret Service unter Linux. Er wird nicht in die Datenbank, die Einstellungen oder die Protokolle der App geschrieben. Nach dem Speichern kann die App ihn dir nicht mehr zeigen. Um ihn zu ändern, füge einen neuen ein.

Unter Linux muss ein Passwortdienst wie GNOME Keyring laufen. Ohne ihn kann die App keinen Schlüssel aufbewahren und sagt es dir.

## Deinen eigenen Server benutzen

Wähle **Anderer**. Für DeepSeek, Qwen, Kimi, GLM, Grok, Mistral, Groq und LM Studio steht die Adresse schon in der Liste. Bei jedem anderen Server, der mit der OpenAI-API kompatibel ist, gibst du sie selbst ein. Es kann immer nur ein solcher Server verbunden sein. Die Regeln für die Adresse sind mit Absicht streng:

- Einfaches `http` wird für diesen Computer angenommen, zum Beispiel `http://localhost:1234/v1`.
- Für einen anderen Computer in deinem privaten Netzwerk geht einfaches `http` nur ohne Schlüssel.
- Alles andere braucht `https`.
- Wenn du die Serveradresse änderst, wird der gespeicherte Schlüssel entfernt. Ein Schlüssel gehört zu dem Server, für den du ihn eingegeben hast, du musst ihn also neu einfügen.

Mit einem Modell auf deinem eigenen Computer verlassen deine Prompts ihn nicht.

## Wenn es nicht klappt

**Der Test sagt, dass der Schlüssel nicht angenommen wird.** Prüfe, ob am Anfang oder Ende ein Zeichen fehlt und ob der Schlüssel zu dem Anbieter gehört, den du gewählt hast. Manche Anbieter verlangen auch eine Zahlungsmethode, bevor ein neuer Schlüssel funktioniert.

**Die Modellliste ist leer.** Dein Server bietet vielleicht keine Liste an. Such in seiner Dokumentation nach der Adresse für Modelle.

**Gestern ging es noch.** Sieh dir zuerst deinen Verbrauch und dein Ausgabenlimit in der Konsole des Anbieters an.

**Bei der Arbeit klappt die Verbindung nicht.** Ein Firmennetzwerk blockiert vielleicht die Adresse. Die App folgt keinen Weiterleitungen, eine Anmeldeseite des Netzwerks sieht also auch wie eine fehlgeschlagene Verbindung aus.
