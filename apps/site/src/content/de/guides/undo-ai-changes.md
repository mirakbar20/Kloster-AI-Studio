---
title: Eine KI hat meine Dateien gelöscht oder zerstört. Wie bekomme ich sie zurück?
description: Anhalten, nachsehen, wiederherstellen. Git-Befehle für gelöschte Dateien, verlorene Commits und Änderungen, und was ohne Git hilft.
---

Ein Assistent hat eine Datei gelöscht, deine Arbeit überschrieben oder einen Befehl ausgeführt, der das Projekt zurückgesetzt hat. Das meiste davon lässt sich rückgängig machen, wenn du ruhig und in der richtigen Reihenfolge vorgehst. Beginne mit dem ersten Abschnitt, auch wenn du es eilig hast.

## Erst anhalten, dann reparieren

1. Halte den Assistenten an. Bitte ihn nicht, das zu reparieren, was er gerade zerstört hat: Jeder neue Schritt kann etwas überschreiben, das noch zu retten war.
2. Schließ deinen Editor nicht. In einer offenen Datei kann noch der alte Text stehen, und **Rückgängig** holt ihn vielleicht zurück.
3. Kopiere den ganzen Projektordner an einen anderen Ort, auch den versteckten Ordner `.git`. Jetzt kannst du ohne Angst probieren.

Dann sieh nach, was passiert ist:

```bash
git status
git diff
```

Wenn Git antwortet, dass das kein Repository ist, geh zum Abschnitt über Dateien ohne Git.

## Eine Datei ist geändert oder gelöscht, und sie war im Commit

Das holt eine Datei so zurück, wie sie in deinem letzten Commit war:

```bash
git restore --source=HEAD --staged --worktree -- src/cart.ts
```

Es funktioniert auch, wenn die Datei gelöscht wurde. Vorsicht: Alles, was sich in dieser Datei seit dem letzten Commit geändert hat, geht verloren, auch deine eigenen Änderungen. Willst du einen Teil behalten, kopiere die Datei vorher.

Fang nicht mit `git reset --hard` oder `git clean` an. Der erste Befehl wirft alle Änderungen weg, die in keinem Commit sind. Der zweite löscht Dateien, die Git nicht kennt, und Git kann sie nicht zurückholen.

## Commits sind weg

Nach einem falschen `git reset --hard` sind die Commits meistens noch da. Git führt ein Tagebuch darüber, wo du warst:

```bash
git reflog
```

Such die letzte gute Zeile, zum Beispiel `HEAD@{1}`, und gib ihr einen Namen:

```bash
git branch rescue "HEAD@{1}"
```

Dein alter Stand liegt jetzt im Branch `rescue`. Sonst hat sich nichts geändert, du kannst also erst einmal nachsehen. Git behält verlorene Commits in diesem Tagebuch normalerweise mindestens 30 Tage, aber nur auf dem Computer, auf dem sie entstanden sind.

## Du hattest die Datei hinzugefügt, aber keinen Commit gemacht

Wenn die Datei einmal durch `git add` gegangen ist, hat Git eine Kopie ohne Namen:

```bash
git fsck --lost-found
```

Sieh im Ordner `.git/lost-found/other` nach. Die Dateien haben dort lange Nummern statt Namen, also such in ihnen nach einer Zeile, an die du dich erinnerst.

## Die Datei war nie in Git

- **Dein Editor.** VS Code führt einen lokalen Verlauf: Öffne die Datei oder eine neue mit demselben Namen und sieh unter **Timeline** nach. Programme von JetBrains haben **Local History**.
- **Der Papierkorb.** Sieh dort nach, aber eine Datei, die ein Befehl gelöscht hat, landet meistens nicht darin.
- **Sicherungen.** Der Dateiversionsverlauf in Windows, Time Machine in macOS oder die älteren Versionen in deinem Cloud-Ordner.
- **Die Unterhaltung.** Wenn der Assistent die Datei gelesen hat, steht ihr Text vielleicht noch dort.

Wenn nichts hilft und die Datei wichtig ist, benutze diese Festplatte nicht weiter und versuch es mit einem Rettungsprogramm von einer anderen aus.

## Damit das nächste Mal langweilig wird

1. Mach vor jeder Aufgabe einen Commit, auch bei unfertiger Arbeit.
2. Lass den Assistenten in einem eigenen Branch arbeiten.
3. Schick deine Arbeit oft an ein entferntes Repository. Ein gelöschter Projektordner nimmt seinen Git-Verlauf mit.
4. Genehmige Befehle einzeln und [lies sie vorher](/guides/check-a-command/). Befehle löschen öfter Dateien als Bearbeitungen.
5. Gib einem Assistenten niemals das Passwort einer echten Datenbank im Betrieb.

## So funktioniert es in Kloster

In Kloster AI Studio schlägt der Assistent nur vor. Du siehst den Unterschied, genehmigst ihn und schreibst ihn in einem zweiten Schritt in die Datei. Hat sich die Datei inzwischen geändert, schreibt die App nicht. Auch Befehle warten auf deine Genehmigung.

Wenn du es dir nach dem Schreiben anders überlegst, öffne die Änderung und wähle **Diese Änderung rückgängig machen**. Die Datei wird wieder so, wie sie vor der Aufgabe war, aber nur, wenn sie seitdem niemand geändert hat.

Es gibt Grenzen, die du kennen solltest. Rückgängig machen lässt sich, was die App in Dateien geschrieben hat, nicht das, was ein Befehl getan hat. Ein genehmigter Befehl läuft mit deinen Rechten und kann Dateien löschen, dein Sicherheitsnetz bleibt also Git. Und mit dem [Autopiloten](/guides/ask-edit-or-agent/) fragt dich die App gar nicht. Benutze ihn nur in einem Projekt, in dem alles im Commit ist.
