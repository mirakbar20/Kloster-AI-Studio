---
title: Einen Befehl prüfen, bevor eine KI ihn ausführt
description: Wie du einen vorgeschlagenen Terminalbefehl liest, ein Programm im Programm erkennst und versteckte Zeichen findest.
---

Wenn ein KI-Assistent einen Befehl ausführen will, verlangt er mehr als bei einer Dateiänderung. Eine Dateiänderung lässt sich Zeile für Zeile lesen und rückgängig machen. Ein Befehl kommt an dein Netzwerk, deine anderen Ordner und deine Konten, und manches, was er tut, lässt sich nicht zurücknehmen. So liest du einen, bevor du Ja sagst.

## Lies zuerst das Programm, dann die Argumente

Das erste Wort sagt dir, wie viel Macht du abgibst. Drei Gruppen helfen dabei:

- **Er schaut nur.** `git status`, `git diff` und `git log` zeigen Informationen über das Projekt.
- **Er führt den Code deines Projekts aus.** `pnpm test`, `cargo build` und `npm run lint` sind normale Wünsche, aber sie führen aus, was in den Skripten des Projekts steht. Wenn du diese Skripte nicht geschrieben hast, öffne `package.json` und lies das Skript, bevor du zustimmst.
- **Er greift nach draußen.** `curl`, `docker`, `aws`, `git push` und alles, was ein Paket installiert, spricht mit anderen Computern oder verändert das System.

Ein Befehl aus der letzten Gruppe braucht einen Grund, den du in einem Satz sagen kannst. „Der Assistent wollte es“ reicht nicht.

## Achte auf einen Befehl im Befehl

Der gefährliche Teil ist oft nicht das erste Wort. `env`, `xargs`, `time` und `sudo` starten ein anderes Programm, das weiter hinten in der Zeile steht. Optionen wie `-c` und `-e` übergeben ein ganzes Programm als Text:

```text
python3 -c "import urllib.request; ..."
```

Behandle Text nach `-c` oder `-e` als Skript, das du ganz lesen musst. Ist es lang, bitte stattdessen um eine Datei. Eine Datei kannst du als Änderung durchsehen, und sie bleibt in deinem Verlauf.

## Such nach Zeichen, die sich verstecken

Text kann Zeichen enthalten, die du nicht siehst: Zeilenumbrüche, die den Rest eines Befehls aus dem Blick schieben, lange Reihen von Leerzeichen, Zeichen ohne Breite und Zeichen, die die Leserichtung umdrehen. Damit lässt man einen schädlichen Befehl harmlos aussehen, das ist ein bekannter Trick.

Zwei Gewohnheiten helfen. Füge nichts von einer Webseite in ein Terminal ein, ohne es vorher in einem einfachen Texteditor zu lesen. Und sei vorsichtig bei jedem Werkzeug, das einen Befehl mit „…“ abkürzt, wenn es um deine Zustimmung bittet, denn die Überraschung steckt am Ende der Zeile.

## Prüfe, wo er läuft und wann er aufhört

Ein Befehl, der in deinem Projekt sicher ist, kann einen Ordner höher eine Katastrophe sein. Prüfe also den Arbeitsordner. Frag dann, wie der Befehl endet. Ein Entwicklungsserver endet nie, er ist also eine schlechte Wahl für einen Assistenten, der auf ein Ergebnis wartet. Bitte stattdessen um einen Test oder einen Bau.

## So funktioniert es in Kloster

Der Assistent kann einen Befehl nur vorschlagen. Die App tut dann Folgendes:

- Sie zeigt das Programm und jedes Argument vollständig, eins pro Zeile. Nichts wird gekürzt. Versteckte Zeichen erscheinen als sichtbare Marken wie `[U+200B]` oder `[40 spaces]`.
- Sie vergibt ein geringes, mittleres oder hohes Risiko. Gering ist eine kurze Liste von Befehlen, die nur lesen. Die Einstufung ist ein Rat und kein Schutz.
- Sie lehnt Shells wie `bash` und `cmd` als direkte Programme ab, auch wenn sie über `env` oder `xargs` gestartet werden.
- Wenn du zustimmst, zeigt dein Betriebssystem ein zweites Fenster mit demselben Befehl. Die Seite in der App kann diesen Knopf nicht für dich drücken. Nur der [Autopilot](/guides/ask-edit-or-agent/) überspringt dieses Fenster und deine Zustimmung, nachdem du ihn für eine Aufgabe eingeschaltet und das Risiko angenommen hast.
- Nach der Zustimmung ist noch nichts gelaufen. **Befehl ausführen** startet ihn, und er hört spätestens nach zwei Minuten auf.

## Was die Zustimmung dir nicht gibt

Befehle laufen **nicht abgeschottet**. Ein genehmigter Befehl läuft mit deinem Benutzerkonto, er kann also Dateien außerhalb des Projekts lesen und das Netzwerk benutzen. Die App entfernt vorher die meisten Umgebungsvariablen, wodurch viele Tokens außer Reichweite bleiben, aber sie baut keine Mauer um das Programm.

Wenn du den Befehl nicht selbst eintippen würdest, lehne ihn ab. Wenn du etwas ausführen musst, dem du nicht vertraust, nimm eine virtuelle Maschine oder einen Container, in dem nichts liegt, was dir wichtig ist.
