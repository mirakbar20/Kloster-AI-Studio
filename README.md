<p align="center">
  <img src="apps/site/public/kloster-mark.svg" width="88" alt="">
</p>

<h1 align="center">Kloster AI Studio</h1>

<p align="center">
  A desktop app for coding with AI.<br>
  It shows you every file change and every command before anything happens.
</p>

<p align="center">
  <b>English</b> · <a href="README.ru.md">Русский</a>
</p>

<p align="center">
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest"><b>Download</b></a> ·
  <a href="https://www.kloster-ai.com">Website</a> ·
  <a href="https://www.kloster-ai.com/guides/">Guides</a>
</p>

![The app window: the task on the left, the proposed change to a file on the right, with the buttons Approve change and Reject](apps/site/public/images/en/app.webp)

## What it is

You open a folder with your code and write what you need: explain something, fix a bug, or build a new part. The AI
reads the project and proposes changes. You look at them and decide. Until you approve, your files stay as they were.

The app is free. It has no AI model of its own: you connect one with your own key, or use a model on your computer.

## Three modes

| Mode      | What it is for                                     | Example                                                             |
| --------- | -------------------------------------------------- | ------------------------------------------------------------------- |
| **Ask**   | Questions about files you attach. Changes nothing. | "Why does this test fail on Windows?"                               |
| **Edit**  | One clear change.                                  | "Add a loading state to the orders page."                           |
| **Agent** | Work in several steps, with a plan.                | "Move the date helpers into one file and keep all imports working." |

## Download

| System                        | File                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Windows 10 or 11              | [Installer (.exe)](https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-windows-x64-setup.exe) |
| Mac with an Apple chip        | [.dmg](https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-macos-arm64.dmg)                   |
| Mac with an Intel chip        | [.dmg](https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-macos-x64.dmg)                     |
| Ubuntu 24.04 or newer, Debian | [.deb](https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-linux-x64.deb)                     |
| Other Linux systems           | [AppImage](https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-linux-x64.AppImage)            |

The Mac needs macOS 13.3 or newer. The installers are not signed yet, so Windows and macOS show a warning at the first
start. The [download page](https://www.kloster-ai.com/download/) says what you will see and how to check the file.

## How to start

1. **Choose a project folder.** The app works with the files inside it and does not upload the folder.
2. **Connect a model.** Paste a key from Claude, ChatGPT, or Gemini, sign in to OpenRouter, or use Ollama on your own
   computer without a key.
3. **Write the first task.** You will see every change first.

[How to connect a model, step by step](https://www.kloster-ai.com/guides/connect-an-ai-provider/)

## What else it can do

- Run commands, such as tests, after you approve each one, and show their output.
- Show the Git branch and the changed files.
- Use your MCP servers and skills in Edit and Agent.
- Speak English, Russian, Uzbek, Spanish, Turkish, and Chinese.
- Update itself when you ask it to (except the `.deb` version).

## Your data

- **Stays on your computer:** the project, the chats, and the keys. Keys are kept in the password vault of the system.
- **Goes to the AI provider you chose:** your message, the files you attach, the parts of the project the model reads, and
  the output of commands you ran for it.
- There is no Kloster server in between, and there are no ads or trackers in the app.

[The full list](https://www.kloster-ai.com/guides/what-leaves-your-computer/)

## Know before you use it

- This is an early version. Keep your project in Git or make a copy.
- A command that you approve is not isolated: it runs with your rights and can reach other folders and the network.
- **Autopilot** approves changes and commands without asking. It is off until you turn it on for a task.
- The chat database on your computer is not encrypted.
- Windows is tested most. On macOS and Linux, few people have used the app yet.

## Help

Found a bug or have a question? Write to [klosteraistudio@gmail.com](mailto:klosteraistudio@gmail.com). For a security
problem, please follow [SECURITY.md](SECURITY.md).

## For developers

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

## License

Free to use, also for commercial work. The code is open to read, but it is not open source: publishing, selling, or
changing the app needs written permission. The full terms are in [LICENSE](LICENSE).
