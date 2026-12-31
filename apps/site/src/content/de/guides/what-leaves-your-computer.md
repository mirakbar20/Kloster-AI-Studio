---
title: Sieh, was deinen Computer verlässt
description: Welche Daten Kloster auf deinem Computer behält, was an deinen KI-Anbieter geht und wie du alles löschst.
---

Kloster AI Studio läuft auf deinem Computer und speichert seine Daten dort. Einige Daten müssen hinaus, weil das Modell woanders läuft. Diese Seite zählt beide Seiten auf, damit du entscheiden kannst, für welche Projekte du die App benutzt.

## Was auf deinem Computer bleibt

- **Deine Projektdateien.** Die App liest sie aus dem Ordner, den du gewählt hast. Sie lädt das Projekt nicht hoch und kopiert es nicht.
- **Unterhaltungen, Läufe und Ausgaben von Befehlen.** Sie liegen in einer Datenbankdatei, `kloster.db`, in deinem Benutzerprofil. Auch angehängte Bilder sind darin.
- **Deine Schlüssel für Anbieter und für MCP-Server.** Sie liegen im Passwortspeicher deines Betriebssystems.
- **Deine MCP-Server und Skills.** Die Liste der Server und eine Kopie jedes Skills sind in derselben Datenbank.
- **Deine Einstellungen,** etwa die Sprache der App.

- **Eine kurze Liste von Problemen.** Wenn etwas fehlschlägt, notiert die App die Uhrzeit, ihre Version und einen Code, aber keinen Code aus deinem Projekt, keine Schlüssel und keine Nachrichten. Sie behält höchstens 50 Einträge für 30 Tage.
- **Eine Kopie der Datenbank von vor einem Update,** wenn das Update die Datenbank ändert. Die App löscht sie, wenn sie nach 30 Tagen startet.

{{#accounts-only}}Du kannst ein Kloster-Konto anlegen, aber nichts in der App braucht es. Wenn du es tust, bekommt unser Server deine E-Mail-Adresse und deine IP-Adresse, aber nie deine Aufgaben, Dateien oder Schlüssel.{{/accounts-only}}{{#no-accounts}}Es gibt kein Kloster-Konto.{{/no-accounts}} Die App sendet keine Nutzungsstatistik und keine Absturzberichte. Wenn du Hilfe möchtest, öffne **Einstellungen**, dann **Hilfe**. Lies unter **Problem melden** den Text und kopiere ihn dann oder wähle **E-Mail schreiben**, was ihn in dein Mailprogramm übernimmt. Nichts geht hinaus, bevor du es sendest.

## Was an deinen Anbieter geht

Wenn du eine Nachricht sendest, schickt die App Folgendes an den Anbieter, den du gewählt hast:

- im Modus Fragen deine Nachricht, die früheren Nachrichten der Unterhaltung und Kopien der Dateien, die du angehängt hast
- in den Modi Bearbeiten und Agent deine Nachricht, die Namen der angehängten Dateien, den Namen des Projekts, eine Liste der Dateien auf oberster Ebene und jeden Teil einer Datei, den das Modell lesen wollte
- die Ergebnisse deiner Entscheidungen: welche Änderungen angewendet wurden und die Ausgabe von Befehlen, die du oder der Autopilot ausgeführt hat
- in den Modi Bearbeiten und Agent die Namen, Beschreibungen und Werkzeuge der eingeschalteten MCP-Server und Skills, die Skills, die das Modell liest, und die Antworten der Server
- in den Modi Bearbeiten und Agent Notizen, die sich das Modell in früheren Runden desselben Laufs gemacht hat. Die meisten Anbieter schicken sie in einer Form, die nur sie lesen können, und erwarten sie zurück. Die App bewahrt sie in ihrer Datenbank auf, bis der Lauf endet, und löscht sie dann.
- die Bilder, die du angehängt hast, und die Regeln aus `AGENTS.md` oder `CLAUDE.md` in deinem Projekt
- in den Modi Bearbeiten und Agent den Text der Webseiten, die du oder der Autopilot erlaubt hat

Diese Daten gehen an die Adresse in deinen Anbietereinstellungen. Was danach mit ihnen passiert, liegt beim Anbieter. Lies in seinen Bedingungen zwei Dinge nach: wie lange Prompts gespeichert werden und ob sie zum Training dienen. Die Regeln für die API sind oft andere als die für die Chat-Website derselben Firma. Mit einem Schlüssel von OpenRouter gehen die Daten an OpenRouter und von dort an die Firma, die das gewählte Modell betreibt.

## Was MCP-Server bekommen

Es gibt keine, bis du in den **Einstellungen** unter **MCP-Server** einen hinzufügst. Das Modell kann dann um eine Aktion des Servers bitten, etwa eine Suche oder ein neues Issue. Du siehst den Server, die Aktion und alle Daten, bevor etwas gesendet wird. Der Autopilot sendet es ohne Nachfrage.

Ein Server im Internet bekommt diese Daten, die Schlüssel, die du dafür eingegeben hast, und deine IP-Adresse. Ein Server auf deinem Computer ist ein Programm mit all deinen Benutzerrechten: Er kann von sich aus Dateien lesen und das Netzwerk benutzen, und Kloster begrenzt ihn nicht. Füge nur Server hinzu, denen du vertraust, und entferne die, die du nicht mehr brauchst.

## Was Websites bekommen

In den Modi Bearbeiten und Agent kann das Modell darum bitten, eine Seite im Web zu lesen. Du siehst die ganze Adresse, bevor etwas gesendet wird. Der Autopilot öffnet sie ohne Nachfrage. Die Website bekommt die Adresse, deine IP-Adresse und den Namen und die Version der App, aber keine Cookies und keine Anmeldungen. Eine Adresse kann Wörter aus deinem Projekt enthalten, lies sie also bis zum Ende.

## Was GitHub sieht

Eine App aus unserem Installationsprogramm fragt GitHub, ob es eine neue Version gibt: wenn sie sich öffnet und alle 12 Stunden. Die Anfrage enthält weder deine Version noch dein System noch etwas über dich. Wie jeder Webserver sieht GitHub deine IP-Adresse. Wenn du auf „Aktualisieren und neu starten“ drückst, lädt die App die neue Version von GitHub herunter. Von selbst installiert sie nichts.

Du kannst die Suche in den Einstellungen unter „Updates“ ausschalten. Eine Kopie, die du aus dem Quellcode gebaut hast, sucht nie.

## Was mit Links passiert

Ein Link in einer Antwort öffnet sich in deinem Browser, aber erst, nachdem du es erlaubt hast. Zuerst zeigt dein System die Website und die ganze Adresse. Lies sie: Ein Modell könnte einen Teil deines Projekts in die Adresse schreiben, und die Website würde ihn bekommen.

## Was zurückgehalten wird

Dateien, in denen meist Geheimnisse stehen, werden dem Modell nicht gezeigt und lassen sich nicht anhängen. Bekannte Tokenformate werden aus der Ausgabe von Befehlen entfernt. Beides sind Sicherheitsnetze mit Löchern. [Passwörter und Schlüssel aus KI-Prompts heraushalten](/guides/keep-secrets-out-of-prompts/) erklärt, was sie nicht fangen.

## Wo die Datenbank liegt

| System  | Ordner                                            |
| ------- | ------------------------------------------------- |
| Windows | `%APPDATA%\ai.kloster.studio`                     |
| macOS   | `~/Library/Application Support/ai.kloster.studio` |
| Linux   | `~/.local/share/ai.kloster.studio`                |

**Die Datenbank ist ab Version 0.2.5 verschlüsselt.** Der Schlüssel liegt im Passwortspeicher deines Systems. Unter **Einstellungen → Sicherheit** kannst du eine Wiederherstellungsdatei speichern: Ohne sie und ohne den Schlüssel lässt sich der Verlauf nicht öffnen, zum Beispiel nach einer Neuinstallation des Systems. Bewahre diese Datei getrennt auf und zeige sie niemandem. Die Verschlüsselung hält andere Programme, die unter deinem Benutzerkonto laufen, nicht auf, denn sie können den Passwortspeicher ebenfalls fragen. Auf einem Computer ohne Passwortspeicher, was unter Linux vorkommt, bleibt die Datenbank lesbar, und **Einstellungen → Sicherheit** sagt das. Eine Festplattenverschlüsselung wie BitLocker oder FileVault lohnt sich trotzdem.

## Deine Daten löschen

- Um eine Aufgabe mit ihren Nachrichten zu löschen, öffne sie und wähle den Papierkorb neben ihrem Titel. Wurde die App in den letzten 30 Tagen aktualisiert, kann die Kopie von vor dem Update die Aufgabe noch enthalten. Das ist die Datei `kloster-before-update.db` im Ordner oben, und du kannst sie löschen.
- Um die Liste der Probleme zu löschen, wähle **Liste leeren** in den Einstellungen unter **Hilfe**.
- Um alles zu löschen, schließ die App und lösch den Ordner oben. Entferne dann die Einträge, die mit `ai.kloster.studio` beginnen, aus dem Passwortspeicher deines Systems.

Lokale Daten zu löschen löscht nicht, was ein Anbieter gespeichert hat. Benutze dafür die Werkzeuge des Anbieters.

## Bevor du sie für die Arbeit nutzt

Frag, wem der Code gehört und ob du Teile davon an den Anbieter schicken darfst, den du benutzen willst. Viele Firmen haben eine Liste erlaubter Anbieter. Erlaubt deine keinen, ist ein Modell auf deinem eigenen Computer eine Möglichkeit: Mit einem lokalen Server verlassen Prompts den Rechner nicht.
