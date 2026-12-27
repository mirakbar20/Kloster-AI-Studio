---
title: Download Kloster AI Studio
description: How to open the app the first time and what you need.
---

{{#unpublished}}
## Why there is no file yet

The installers work in our automatic tests on Windows, macOS, and Ubuntu, but the first version is not out. Until then, please do not trust a Kloster installer from any other website. You can [build the app from its source code](/guides/build-from-source/).

{{/unpublished}}
{{#published}}
## Open it the first time

The files come from the [releases of the project on GitHub]({{repository}}/releases/latest). Please do not use a Kloster installer from any other website.

{{#windows-unsigned}}
### Windows

Our installer has no paid signature yet, so Windows cannot tell who made it. It shows "Windows protected your PC". Check the file as described below, then choose **More info** and **Run anyway**.

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

Our app is not registered with Apple yet, so macOS does not open it at once.

1. Open the `.dmg` file and drag the app to the Applications folder.
2. Open the app once. macOS says that it cannot check it. Choose **Done**.
3. Open **System Settings** and then **Privacy & Security**. Scroll down and choose **Open Anyway**.

macOS asks only once.

{{/macos-unsigned}}
{{#linux}}
### Linux

On Ubuntu and Debian, open the `.deb` file with the app center, or install it in the terminal:

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

An AppImage is one file that you do not install. Allow it to run, then start it:

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

If it says that FUSE is missing, start it like this:

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

To keep a key, the app needs a running password service, such as GNOME Keyring.

{{/linux}}
## Check the file

Every release has a list of [SHA-256 checksums]({{repository}}/releases/latest/download/SHA256SUMS). If the checksum of your file is in the list, the file arrived as we published it. This command shows it:

| System  | Command                |
| ------- | ---------------------- |
| Windows | `Get-FileHash <file>`  |
| macOS   | `shasum -a 256 <file>` |
| Linux   | `sha256sum <file>`     |

## New versions

The app tells you when a new version is out and installs it when you press "Update and restart". Your tasks and settings stay. A `.deb` cannot update itself: install the new file over the old one.

{{/published}}
## What else you need

- A key from OpenAI, Anthropic, Google Gemini, or OpenRouter, or Ollama with a model on your computer, or a server that is compatible with the OpenAI API. [How to connect a provider](/guides/connect-an-ai-provider/)
- A project folder on your computer. The app does not open remote folders.

## What it costs

The app is free. With your own key, you need no account, and your AI provider charges you for what you use, at its own prices.
