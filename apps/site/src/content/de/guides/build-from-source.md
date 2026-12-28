---
title: Kloster AI Studio aus dem Quellcode bauen
description: Die Werkzeuge für Windows, Linux und macOS, die vier Befehle und Lösungen für häufige Probleme.
---

{{#published}}
Die meisten brauchen diese Seite nicht: [Lade stattdessen das Installationsprogramm herunter](/download/). Bau die App selbst, wenn du den Code zuerst lesen oder ändern willst.

{{/published}}
{{#unpublished}}
Es gibt noch kein öffentliches Installationsprogramm. Bis es erscheint, kannst du die App selbst bauen.

{{/unpublished}}
Es braucht vier Befehle. Der erste Bau ist langsam, weil er den nativen Teil der App übersetzt.

## Was getestet wurde

| System            | Stand                                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| Windows 10 und 11 | Gebaut, installiert und benutzt                                                                                       |
| Ubuntu            | Von unseren automatischen Tests installiert, gestartet und entfernt                                                   |
| macOS             | Von unseren automatischen Tests installiert, gestartet und entfernt: macOS 15 mit Intel-Chip, macOS 26 mit Apple-Chip |

## Die Werkzeuge installieren

Das brauchst du auf jedem System:

- **Node.js** 20.19 oder neuer. Wir verwenden Version 24.
- **pnpm** 12. Führe `corepack enable` aus, oder `npm install -g pnpm@12`, wenn dein Node.js kein Corepack hat.
- **Rust**, die aktuelle stabile Version, von [rustup.rs](https://rustup.rs/).
- **Git**.

**Unter Windows** installierst du außerdem die Visual Studio Build Tools 2022 mit „Desktopentwicklung mit C++“ und ein aktuelles Windows SDK. Die WebView2-Laufzeit gehört schon zu Windows 11.

**Unter Ubuntu oder Debian** installierst du die Systembibliotheken:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

Für andere Systeme folge der [Liste der Voraussetzungen von Tauri](https://tauri.app/start/prerequisites/).

## Bauen und starten

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

Die App öffnet sich in einem eigenen Fenster. `pnpm dev` ohne `tauri` öffnet stattdessen eine Vorschau im Browser. Die Vorschau zeigt die Oberfläche, kann aber keine Projekte öffnen und keine Aufgaben senden.

## Ein Installationsprogramm für dich selbst

Das erstellt die Installationsprogramme für das System, auf dem du bist:

```bash
pnpm --filter @kloster/desktop tauri build
```

Du findest sie in `apps/desktop/src-tauri/target/release/bundle/`: eine Setup-Datei unter Windows, ein `.dmg` unter macOS, ein AppImage und ein `.deb` unter Linux. Windows zeigt eine SmartScreen-Warnung, wenn du die Setup-Datei startest, weil sie nicht signiert ist. Bei einer Datei, die du selbst gebaut hast, ist das normal. Klick dieselbe Warnung nicht weg bei einer Datei, die dir jemand anderes geschickt hat.

Eine selbst gebaute Kopie sucht nicht nach neuen Versionen. Um sie zu aktualisieren, hol dir den neuen Quellcode und bau noch einmal.

## Der erste Start

1. **Wähle einen Projektordner.** Nimm ein einzelnes Projekt und nicht deinen ganzen Benutzerordner. Die Dateiwerkzeuge kommen an alles darin und an nichts außerhalb.
2. **Verbinde ein Modell.** [Verbinde deinen eigenen KI-Anbieter](/guides/connect-an-ai-provider/) beschreibt die Schritte.
3. **Schreib deine erste Aufgabe.** Fang mit einer Frage im Modus Fragen an.

## Häufige Probleme

**„Port 1420 is already in use.“** Eine andere Kopie läuft noch. Schließ ihr Fenster oder beende ihren Prozess im Terminal.

**„link.exe not found“ unter Windows.** In den Build Tools fehlt der C++-Teil. Füge ihn im Visual Studio Installer hinzu und öffne ein neues Terminal.

**Unter Linux fehlt eine Bibliothek mit „webkit2gtk“.** Die Pakete oben sind nicht installiert, oder deine Distribution ist zu alt für Version 4.1.

**Die Festplatte ist voll.** Der Bauordner von Rust wächst auf mehrere Gigabyte. Du kannst `apps/desktop/src-tauri/target` jederzeit löschen. Der nächste Bau legt ihn wieder an.

**Die App startet und schließt sich sofort.** Es kann immer nur eine Kopie laufen. Such nach einem Fenster, das schon offen ist.

Wenn etwas anderes schiefgeht, [öffne ein Issue](https://github.com/mirakbar20/Kloster-AI-Studio/issues) mit deinem System, dem Befehl und den letzten Zeilen der Ausgabe. Entferne vorher persönliche Daten aus dem Text.
