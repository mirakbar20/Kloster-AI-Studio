<h1><a href="https://www.kloster-ai.com/zh/"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/cover-phone.png"><img src="docs/assets/readme/zh/cover.png" width="100%" alt="Kloster AI Studio. 你的代码。 你说了算。"></picture></a></h1>

<p align="center">
  一款和 AI 一起写代码的桌面应用。<br>
  在任何事情发生之前，它会先给你看每处文件更改和每条命令。
</p>

<p align="center">
  <a href="README.uz.md">Oʻzbekcha</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.md">English</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.pt.md">Português (Brasil)</a> ·
  <a href="README.tr.md">Türkçe</a> ·
  <b>简体中文</b> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest"><b>下载</b></a> ·
  <a href="https://www.kloster-ai.com/zh/">网站</a> ·
  <a href="https://www.kloster-ai.com/zh/guides/">指南</a>
</p>

<a href="https://www.kloster-ai.com/zh/"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/app-phone.png"><img src="docs/assets/readme/zh/app.png" width="100%" alt="应用窗口，任务是“检查登录表单”。login-form.ts 的建议更改删除了一行，增加了七行，下面是“批准更改”和“拒绝”按钮。"></picture></a>

<h2><a name="what" href="#what"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/what-phone.png"><img src="docs/assets/readme/zh/what.png" width="100%" alt="这是什么"></picture></a></h2>

打开放着代码的文件夹，写下你需要什么：解释一段代码、修复错误，或者做一个新部分。AI 读取项目并提出更改。你看过之后再决定。在你批准之前，文件保持原样。

应用是免费的。它没有自己的 AI 模型：你用自己的密钥连接一个，或者使用自己电脑上的模型。

<h2><a name="modes" href="#modes"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/modes-phone.png"><img src="docs/assets/readme/zh/modes.png" width="100%" alt="三种模式"></picture></a></h2>

<table>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/ask.svg" height="72" alt=""></td>
    <td><b>提问</b><br>针对你附加的文件提问。不会更改任何东西。<br><i>“这个测试为什么在 Windows 上失败？”</i></td>
  </tr>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/edit.svg" height="72" alt=""></td>
    <td><b>编辑</b><br>一处明确的更改。<br><i>“给订单页面加上加载状态。”</i></td>
  </tr>
  <tr>
    <td width="100" align="center"><img src="apps/desktop/public/brand/agent.svg" height="72" alt=""></td>
    <td><b>代理</b><br>按计划分几步完成的工作。<br><i>“把日期函数合并到一个文件里，不要弄坏导入。”</i></td>
  </tr>
</table>

<h2><a name="download" href="#download"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/download-phone.png"><img src="docs/assets/readme/zh/download.png" width="100%" alt="下载"></picture></a></h2>

<p>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-windows-x64-setup.exe"><img src="docs/assets/readme/windows.png" height="44" alt="下载 Windows 10 或 11 版"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-macos-arm64.dmg"><img src="docs/assets/readme/mac-apple.png" height="44" alt="下载 Apple 芯片 Mac 版"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-macos-x64.dmg"><img src="docs/assets/readme/mac-intel.png" height="44" alt="下载 Intel 芯片 Mac 版"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-linux-x64.deb"><img src="docs/assets/readme/deb.png" height="44" alt="下载 Ubuntu 24.04 或更高版本和 Debian 版（.deb）"></a>
  <a href="https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/Kloster-AI-Studio-linux-x64.AppImage"><img src="docs/assets/readme/appimage.png" height="44" alt="下载其他 Linux 系统版（AppImage）"></a>
</p>

Windows 10 或 11 · Apple 芯片 Mac · Intel 芯片 Mac · Ubuntu 24.04 或更高版本和 Debian · 其他 Linux 系统。

Mac 需要 macOS 13.3 或更高版本。安装程序还没有签名，所以 Windows 和 macOS 在第一次启动时会显示警告。[下载页面](https://www.kloster-ai.com/zh/download/)说明了你会看到什么，以及如何检查文件。

<h2><a name="start" href="#start"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/start-phone.png"><img src="docs/assets/readme/zh/start.png" width="100%" alt="如何开始"></picture></a></h2>

1. **选择项目文件夹。** 应用只处理里面的文件，不会上传文件夹。
2. **连接模型。** 粘贴 Claude、ChatGPT 或 Gemini 的密钥，登录 OpenRouter，或者在自己的电脑上使用 Ollama，不需要密钥。
3. **写下第一个任务。** 每处更改你都会先看到。

[一步一步连接模型](https://www.kloster-ai.com/zh/guides/connect-an-ai-provider/)

<h2><a name="more" href="#more"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/more-phone.png"><img src="docs/assets/readme/zh/more.png" width="100%" alt="还能做什么"></picture></a></h2>

- 在你逐条批准之后运行测试等命令，并显示输出。
- 显示 Git 分支和更改过的文件。
- 在编辑和代理模式下使用你的 MCP 服务器和技能。
- 支持十一种语言，包括中文。
- 在你要求时更新自己（`.deb` 版除外）。

<h2><a name="data" href="#data"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/data-phone.png"><img src="docs/assets/readme/zh/data.png" width="100%" alt="你的数据"></picture></a></h2>

- **留在你的电脑上：** 项目、对话和密钥。密钥保存在系统的密码库里。
- **发送给你选择的 AI 服务商：** 你的消息、附加的文件、模型读取的项目内容，以及你为它运行的命令的输出。
- 中间没有 Kloster 的服务器，应用里也没有广告和跟踪。

[完整列表](https://www.kloster-ai.com/zh/guides/what-leaves-your-computer/)

<h2><a name="limits" href="#limits"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/limits-phone.png"><img src="docs/assets/readme/zh/limits.png" width="100%" alt="使用前须知"></picture></a></h2>

- 这是早期版本。请把项目放在 Git 里，或者先做一份副本。
- 你批准的命令没有被隔离：它以你的权限运行，可以访问其他文件夹和网络。
- **自动驾驶**会不经询问就批准更改和命令。在你为某个任务开启之前，它是关闭的。
- 对话数据库从 0.2.5 版起是加密的。电脑上没有密码库时（Linux 上可能出现）则不加密。请保存恢复文件：没有密钥就无法打开历史记录。
- 测试最多的是 Windows。目前在 macOS 和 Linux 上用过这个应用的人还很少。

<h2><a name="help" href="#help"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/help-phone.png"><img src="docs/assets/readme/zh/help.png" width="100%" alt="帮助"></picture></a></h2>

发现错误或有问题？请写信到 [klosteraistudio@gmail.com](mailto:klosteraistudio@gmail.com)。安全问题请按照 [SECURITY.md](SECURITY.md) 的说明报告。

<h2><a name="developers" href="#developers"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/developers-phone.png"><img src="docs/assets/readme/zh/developers.png" width="100%" alt="开发者"></picture></a></h2>

使用 Tauri 2、Rust、React 和 TypeScript 构建。要从源代码启动，需要 Node.js、pnpm 和 Rust（[完整指南](https://www.kloster-ai.com/zh/guides/build-from-source/)）：

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

- [给开发者的详细说明](docs/development.md)（英文）：已完成的部分、测试、限制、安全
- [架构](docs/architecture.md) · [计划](docs/roadmap.md) · [各版本的新内容](docs/releases/notes/)

<h2><a name="license" href="#license"><picture><source media="(max-width: 600px)" srcset="docs/assets/readme/zh/license-phone.png"><img src="docs/assets/readme/zh/license.png" width="100%" alt="许可"></picture></a></h2>

可以免费使用，包括用于工作。代码可以阅读，但不是开源的：发布、出售或修改本应用需要书面许可。完整条款见 [LICENSE](LICENSE)。
