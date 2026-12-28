---
title: 下载 Kloster AI Studio
description: 第一次怎样打开应用，以及你需要什么。
---

{{#unpublished}}
## 为什么还没有文件

安装程序在我们的 Windows、macOS 和 Ubuntu 自动测试中可以使用，但第一个版本还没有发布。在那之前，请不要相信其他网站上的 Kloster 安装程序。你可以[用源代码构建应用](/guides/build-from-source/)。

{{/unpublished}}
{{#published}}
## 第一次打开

文件来自[项目在 GitHub 上的发布页面]({{repository}}/releases/latest)。请不要使用其他网站上的 Kloster 安装程序。

{{#windows-unsigned}}
### Windows

我们的安装程序还没有付费签名，所以 Windows 无法判断是谁制作的。它会显示“Windows 已保护你的电脑”。请先按下面的说明检查文件，然后选择**更多信息**，再选择**仍要运行**。

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

我们的应用还没有在 Apple 登记，所以 macOS 不会马上打开它。

1. 打开 `.dmg` 文件，把应用拖到“应用程序”文件夹。
2. 打开应用一次。macOS 会说无法检查它。请关闭这条提示，不要把应用移到废纸篓。
3. 打开**系统设置**，然后打开**隐私与安全性**。向下滚动，选择**仍要打开**。

macOS 只会问一次。

{{/macos-unsigned}}
{{#linux}}
### Linux

在 Ubuntu 和 Debian 上，用应用中心打开 `.deb` 文件，或者在终端里安装：

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

AppImage 是一个不需要安装的文件。先允许它运行，然后启动：

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

如果它说缺少 FUSE，请这样启动：

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

要保存密钥，应用需要一个正在运行的密码服务，例如 GNOME Keyring。

{{/linux}}
## 检查文件

每个版本都有一份 [SHA-256 校验和]({{repository}}/releases/latest/download/SHA256SUMS)列表。如果你的文件的校验和在列表里，说明文件和我们发布的一样。用这条命令可以查看：

| 系统    | 命令                   |
| ------- | ---------------------- |
| Windows | `Get-FileHash <文件>`  |
| macOS   | `shasum -a 256 <文件>` |
| Linux   | `sha256sum <文件>`     |

## 新版本

有新版本时，应用会告诉你；你按下“更新并重启”后，它就会安装。你的任务和设置会保留。`.deb` 不能自己更新：请把新文件直接安装在旧版本上。

{{/published}}
## 还需要什么

- OpenAI、Anthropic、Google Gemini 或 OpenRouter 的密钥；或者电脑上装有模型的 Ollama；或者兼容 OpenAI API 的服务器。[怎样连接服务商](/guides/connect-an-ai-provider/)
- 电脑上的一个项目文件夹。应用不能打开远程文件夹。

## 要多少钱

应用是免费的。用自己的密钥不需要账户，用了多少由你的 AI 服务商按它自己的价格收费。
