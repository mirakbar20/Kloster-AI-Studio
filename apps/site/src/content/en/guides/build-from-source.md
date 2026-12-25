---
title: Build Kloster AI Studio from source
description: The tools you need on Windows, Linux, and macOS, the four commands, and fixes for common problems.
---

{{#published}}
Most people do not need this page: [download the installer](/download/) instead. Build the app yourself if you want to read or change the code first.

{{/published}}
{{#unpublished}}
There is no public installer yet. Until it is out, you can build the app yourself.

{{/unpublished}}
It takes four commands. The first build is slow, because it compiles the native part of the app.

## What has been tested

| System            | State                                                              |
| ----------------- | ------------------------------------------------------------------ |
| Windows 10 and 11 | Built, installed, and used                                         |
| Ubuntu            | Installed, started, and removed by our automatic tests             |
| macOS             | Installed, started, and removed by our automatic tests: macOS 15 with an Intel chip, macOS 26 with an Apple chip |

## Install the tools

You need these on every system:

- **Node.js** 20.19 or newer. We use version 24.
- **pnpm** 12. Run `corepack enable`, or `npm install -g pnpm@12` if your Node.js has no Corepack.
- **Rust**, the current stable version, from [rustup.rs](https://rustup.rs/).
- **Git**.

**On Windows**, also install the Visual Studio Build Tools 2022 with "Desktop development with C++" and a current Windows SDK. The WebView2 runtime is already part of Windows 11.

**On Ubuntu or Debian**, install the system libraries:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

For other systems, follow the [Tauri list of prerequisites](https://tauri.app/start/prerequisites/).

## Build and start

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

The app opens in its own window. `pnpm dev` without `tauri` opens a preview in the browser instead. The preview shows the interface, but it cannot open projects or send tasks.

## Make an installer for yourself

This creates the installers for the system that you are on:

```bash
pnpm --filter @kloster/desktop tauri build
```

You find them in `apps/desktop/src-tauri/target/release/bundle/`: a setup file on Windows, a `.dmg` on macOS, an AppImage and a `.deb` on Linux. Windows shows a SmartScreen warning when you run the setup file, because it is not signed. That is expected for a file that you built yourself. Do not click past the same warning for a file that somebody else sent you.

A copy that you built does not look for new versions. To update it, get the new source code and build again.

## First start

1. **Choose a project folder.** Pick one project, not your whole user folder. The file tools can reach everything inside it and nothing outside it.
2. **Connect a model.** [Connect your own AI provider](/guides/connect-an-ai-provider/) describes the steps.
3. **Write your first task.** Start with a question in Ask mode.

## Common problems

**"Port 1420 is already in use."** Another copy is still running. Close its window or end its terminal process.

**"link.exe not found" on Windows.** The C++ workload is missing from the Build Tools. Add it in the Visual Studio Installer and open a new terminal.

**A library with "webkit2gtk" is missing on Linux.** The packages above are not installed, or your distribution is too old to have version 4.1.

**The disk is full.** The Rust build folder grows to several gigabytes. You can delete `apps/desktop/src-tauri/target` at any time. The next build creates it again.

**The app starts and closes at once.** Only one copy can run at a time. Look for a window that is already open.

If something else goes wrong, [open an issue](https://github.com/mirakbar20/Kloster-AI-Studio/issues) with your system, the command, and the last lines of the output. Remove personal data from the text first.
