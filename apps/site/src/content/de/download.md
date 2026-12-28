---
title: Kloster AI Studio herunterladen
description: Wie du die App das erste Mal öffnest und was du brauchst.
---

{{#unpublished}}
## Warum es noch keine Datei gibt

Die Installationsprogramme laufen in unseren automatischen Tests unter Windows, macOS und Ubuntu, aber die erste Version ist noch nicht erschienen. Bis dahin vertraue bitte keinem Kloster-Installationsprogramm von einer anderen Website. Du kannst [die App aus dem Quellcode bauen](/guides/build-from-source/).

{{/unpublished}}
{{#published}}
## Das erste Mal öffnen

Die Dateien kommen von den [Veröffentlichungen des Projekts auf GitHub]({{repository}}/releases/latest). Bitte benutze kein Kloster-Installationsprogramm von einer anderen Website.

{{#windows-unsigned}}
### Windows

Unser Installationsprogramm hat noch keine bezahlte Signatur, deshalb kann Windows nicht sagen, wer es gemacht hat. Es zeigt „Der Computer wurde durch Windows geschützt“. Prüfe die Datei wie unten beschrieben und wähle dann **Weitere Informationen** und **Trotzdem ausführen**.

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

Unsere App ist noch nicht bei Apple registriert, deshalb öffnet macOS sie nicht sofort.

1. Öffne die `.dmg`-Datei und zieh die App in den Ordner „Programme“.
2. Öffne die App einmal. macOS sagt, dass es sie nicht prüfen kann. Wähle **Fertig**.
3. Öffne die **Systemeinstellungen** und dann **Datenschutz & Sicherheit**. Scrolle nach unten und wähle **Dennoch öffnen**.

macOS fragt nur einmal.

{{/macos-unsigned}}
{{#linux}}
### Linux

Unter Ubuntu und Debian öffnest du die `.deb`-Datei mit dem App-Center oder installierst sie im Terminal:

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

Ein AppImage ist eine einzelne Datei, die du nicht installierst. Erlaube ihr zu laufen und starte sie dann:

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

Wenn es meldet, dass FUSE fehlt, starte es so:

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

Um einen Schlüssel aufzubewahren, braucht die App einen laufenden Passwortdienst, etwa GNOME Keyring.

{{/linux}}
## Die Datei prüfen

Zu jeder Veröffentlichung gehört eine Liste mit [SHA-256-Prüfsummen]({{repository}}/releases/latest/download/SHA256SUMS). Steht die Prüfsumme deiner Datei in der Liste, ist die Datei so angekommen, wie wir sie veröffentlicht haben. Dieser Befehl zeigt sie:

| System  | Befehl                 |
| ------- | ---------------------- |
| Windows | `Get-FileHash <file>`  |
| macOS   | `shasum -a 256 <file>` |
| Linux   | `sha256sum <file>`     |

## Neue Versionen

Die App sagt dir, wenn eine neue Version da ist, und installiert sie, wenn du auf „Aktualisieren und neu starten“ drückst. Deine Aufgaben und Einstellungen bleiben. Ein `.deb` kann sich nicht selbst aktualisieren: Installiere die neue Datei über die alte.

{{/published}}
## Was du sonst brauchst

- Einen Schlüssel von OpenAI, Anthropic, Google Gemini oder OpenRouter, oder Ollama mit einem Modell auf deinem Computer, oder einen Server, der mit der OpenAI-API kompatibel ist. [So verbindest du einen Anbieter](/guides/connect-an-ai-provider/)
- Einen Projektordner auf deinem Computer. Die App öffnet keine entfernten Ordner.

## Was es kostet

Die App ist kostenlos. Mit deinem eigenen Schlüssel brauchst du kein Konto, und dein KI-Anbieter berechnet dir deinen Verbrauch zu seinen eigenen Preisen.
