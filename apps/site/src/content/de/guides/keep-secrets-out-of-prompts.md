---
title: Passwörter und Schlüssel aus KI-Prompts heraushalten
description: Wo Geheimnisse in einen Prompt rutschen, wie du ein Projekt einrichtest, damit das nicht passiert, und was du tust, wenn doch eines draußen ist.
---

Alles, was du an ein KI-Modell sendest, verlässt deinen Computer. Der Anbieter bekommt es und speichert es so lange, wie seine Bedingungen sagen. Für den meisten Code ist das in Ordnung. Für ein Passwort nicht, und Geheimnisse landen öfter in Prompts, als man denkt, meist aus Versehen.

## Wo sie hineinrutschen

- **Angehängte Dateien.** Du hängst eine Konfigurationsdatei an, um nach einer Einstellung zu fragen. Vier Zeilen tiefer steht das Datenbankpasswort.
- **Terminalausgabe.** Du fügst einen Fehler ein. Über dem Fehler hat das Werkzeug seine ganze Umgebung ausgegeben.
- **Protokolle.** Anfrageprotokolle enthalten oft Sitzungstokens in Kopfzeilen oder Webadressen.
- **Verbindungsangaben.** `postgres://app:hunter2@db.example.com/shop` sieht wie eine Adresse aus, enthält aber ein Passwort.
- **Tests und Beispiele.** Jemand hat vor zwei Jahren „nur kurz“ einen echten Schlüssel benutzt.

Ein Assistent, der Dateien selbst liest, fügt einen weiteren Weg hinzu: Er öffnet vielleicht eine Datei mit Geheimnissen, weil sie wichtig aussah.

## Richte das Projekt so ein, dass kaum etwas durchrutscht

1. Bewahre Geheimnisse in Dateien mit üblichen Namen auf, etwa `.env`, `*.pem` und `credentials.json`. Werkzeuge kennen diese Namen und können sie überspringen.
2. Nimm eine Beispieldatei ohne echte Werte in Git auf. `.env.example` sagt Menschen und Assistenten, welche Einstellungen es gibt, sodass niemand die echte öffnen muss.
3. Lies Geheimnisse im Code aus der Umgebung. Dann kannst du eine Quelldatei immer unbesorgt teilen.
4. Trag die echten Dateien am ersten Tag in `.gitignore` ein und nicht erst nach dem ersten Fehler.

## Bereinige Text, bevor du ihn einfügst

Lies ihn einmal von oben bis unten und such nach langen zufälligen Zeichenfolgen, nach den Wörtern `key`, `token`, `secret` und `password` und nach allem, was in einer Webadresse hinter einem Doppelpunkt steht. Ersetze den Wert, aber behalte die Form:

```text
Authorization: Bearer [removed]
postgres://app:[removed]@db.example.com/shop
```

Das Modell braucht die Form, um dir zu helfen. Den Wert braucht es nie.

## Wenn doch ein Geheimnis hinausging

Die Unterhaltung zu löschen holt es nicht zurück. Behandle das Geheimnis als öffentlich:

1. Erstelle ein neues und verwende es.
2. Schalte das alte bei dem Dienst ab, der es ausgestellt hat.
3. Sieh dir das Aktivitätsprotokoll dieses Dienstes für die Zeit dazwischen an.
4. Finde heraus, wie es in den Prompt kam, und verschließe diesen Weg.

Halte diese Reihenfolge ein. Die Schuldfrage kann warten. Der alte Schlüssel nicht.

## So funktioniert es in Kloster

Dateien, in denen meist Geheimnisse stehen, sind in der Dateiliste ausgeblendet, und der Assistent kann sie weder lesen noch kannst du sie ansehen oder anhängen. Die Liste umfasst `.env`-Dateien, private Schlüssel, Zugangsdaten für Cloud-Dienste und Paketverwaltungen, Passwortdatenbanken, Terraform-Zustände und Sicherungskopien von all dem. Dateien, die auf `.example` enden, bleiben sichtbar.

Die Ausgabe von Befehlen wird nach üblichen Tokenformaten durchsucht, und Treffer werden entfernt, bevor der Text gespeichert oder gesendet wird. Das fängt nur bekannte Formate. Ein Passwort, das wie ein gewöhnliches Wort aussieht, kommt durch, der Rat zum Lesen oben gilt also weiter.

Dein eigener Schlüssel liegt im Passwortspeicher deines Betriebssystems. Nach dem Speichern zeigt die App ihn nie wieder an.
