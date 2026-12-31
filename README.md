<h1><a href="https://www.kloster-ai.com"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/cover-phone.png"><img src="docs/assets/readme/en/cover.png" width="100%" alt="Kloster AI Studio. Your code. Your rules."></picture></a></h1>

<p align="center">
  A desktop app for coding with AI.<br>
  It shows you every file change and every command before anything happens.
</p>

<p align="center">
  <a href="README.uz.md">Oʻzbekcha</a> ·
  <a href="README.ru.md">Русский</a> ·
  <b>English</b> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.pt.md">Português (Brasil)</a> ·
  <a href="README.tr.md">Türkçe</a> ·
  <a href="README.zh.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest"><b>Download</b></a> ·
  <a href="https://www.kloster-ai.com">Website</a> ·
  <a href="https://www.kloster-ai.com/guides/">Guides</a>
</p>

<a href="https://www.kloster-ai.com"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/app-phone.png"><img src="docs/assets/readme/en/app.png" width="100%" alt="The app window: the task on the left, the proposed change to a file on the right, with the buttons Approve change and Reject"></picture></a>

<h2><a name="what" href="#what"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/what-phone.png"><img src="docs/assets/readme/en/what.png" width="100%" alt="What it is"></picture></a></h2>

You open a folder with your code and write what you need: explain something, fix a bug, or build a new part. The AI
reads the project and proposes changes. You look at them and decide. Until you approve, your files stay as they were.

The app is free. It has no AI model of its own: you connect one with your own key, or use a model on your computer.

<h2><a name="modes" href="#modes"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/modes-phone.png"><img src="docs/assets/readme/en/modes.png" width="100%" alt="Three modes"></picture></a></h2>

<table>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/ask.svg" height="72" alt=""></td>
    <td><b>Ask</b><br>Questions about files you attach. Changes nothing.<br><i>“Why does this test fail on Windows?”</i></td>
  </tr>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/edit.svg" height="72" alt=""></td>
    <td><b>Edit</b><br>One clear change.<br><i>“Add a loading state to the orders page.”</i></td>
  </tr>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/agent.svg" height="72" alt=""></td>
    <td><b>Agent</b><br>Work in several steps, with a plan.<br><i>“Move the date helpers into one file and keep all imports working.”</i></td>
  </tr>
</table>

<h2><a name="download" href="#download"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/download-phone.png"><img src="docs/assets/readme/en/download.png" width="100%" alt="Download"></picture></a></h2>

<p>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-windows-x64-setup.exe"><img src="docs/assets/readme/windows.png" height="44" alt="Download for Windows 10 or 11"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-macos-arm64.dmg"><img src="docs/assets/readme/mac-apple.png" height="44" alt="Download for a Mac with an Apple chip"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-macos-x64.dmg"><img src="docs/assets/readme/mac-intel.png" height="44" alt="Download for a Mac with an Intel chip"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-linux-x64.deb"><img src="docs/assets/readme/deb.png" height="44" alt="Download for Ubuntu 24.04 or newer and Debian (.deb)"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-linux-x64.AppImage"><img src="docs/assets/readme/appimage.png" height="44" alt="Download for other Linux systems (AppImage)"></a>
</p>

Windows 10 or 11 · Mac with an Apple chip · Mac with an Intel chip · Ubuntu 24.04 or newer and Debian · other Linux systems.

The Mac needs macOS 13.3 or newer. The installers are not signed yet, so Windows and macOS show a warning at the first
start. The [download page](https://www.kloster-ai.com/download/) says what you will see and how to check the file.

<h2><a name="start" href="#start"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/start-phone.png"><img src="docs/assets/readme/en/start.png" width="100%" alt="How to start"></picture></a></h2>

1. **Choose a project folder.** The app works with the files inside it and does not upload the folder.
2. **Connect a model.** Paste a key from Claude, ChatGPT, or Gemini, sign in to OpenRouter, or use Ollama on your own
   computer without a key.
3. **Write the first task.** You will see every change first.

[How to connect a model, step by step](https://www.kloster-ai.com/guides/connect-an-ai-provider/)

<h2><a name="more" href="#more"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/more-phone.png"><img src="docs/assets/readme/en/more.png" width="100%" alt="What else it can do"></picture></a></h2>

- Run commands, such as tests, after you approve each one, and show their output.
- Show the Git branch and the changed files.
- Use your MCP servers and skills in Edit and Agent.
- Speak eleven languages. They are listed at the top of this page.
- Update itself when you ask it to (except the `.deb` version).

<h2><a name="data" href="#data"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/data-phone.png"><img src="docs/assets/readme/en/data.png" width="100%" alt="Your data"></picture></a></h2>

- **Stays on your computer:** the project, the chats, and the keys. Keys are kept in the password vault of the system.
- **Goes to the AI provider you chose:** your message, the files you attach, the parts of the project the model reads, and
  the output of commands you ran for it.
- There is no Kloster server in between, and there are no ads or trackers in the app.

[The full list](https://www.kloster-ai.com/guides/what-leaves-your-computer/)

<h2><a name="limits" href="#limits"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/limits-phone.png"><img src="docs/assets/readme/en/limits.png" width="100%" alt="Know before you use it"></picture></a></h2>

- This is an early version. Keep your project in Git or make a copy.
- A command that you approve is not isolated: it runs with your rights and can reach other folders and the network.
- **Autopilot** approves changes and commands without asking. It is off until you turn it on for a task.
- The chat database is encrypted from version 0.2.5. Without a password store on the computer, which happens on Linux, it is not. Keep the recovery file: without the key the history cannot be opened.
- Windows is tested most. On macOS and Linux, few people have used the app yet.

<h2><a name="help" href="#help"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/help-phone.png"><img src="docs/assets/readme/en/help.png" width="100%" alt="Help"></picture></a></h2>

Found a bug or have a question? Write to [klosteraistudio@gmail.com](mailto:klosteraistudio@gmail.com). For a security
problem, please follow [SECURITY.md](SECURITY.md).

<h2><a name="developers" href="#developers"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/developers-phone.png"><img src="docs/assets/readme/en/developers.png" width="100%" alt="For developers"></picture></a></h2>

Built with Tauri 2, Rust, React, and TypeScript. To start it from source, you need Node.js, pnpm, and Rust
([full guide](https://www.kloster-ai.com/guides/build-from-source/)):

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

- [Details for developers](docs/development.md): what is ready, tests, limits, security
- [Architecture](docs/architecture.md) · [Roadmap](docs/roadmap.md) · [Release notes](docs/releases/notes/)

<h2><a name="license" href="#license"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/en/license-phone.png"><img src="docs/assets/readme/en/license.png" width="100%" alt="License"></picture></a></h2>

Free to use, also for commercial work. The code is open to read, but it is not open source: publishing, selling, or
changing the app needs written permission. The full terms are in [LICENSE](LICENSE).
