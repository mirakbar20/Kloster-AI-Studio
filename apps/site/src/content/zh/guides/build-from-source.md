---
title: 用源代码构建 Kloster AI Studio
description: 在 Windows、Linux 和 macOS 上需要的工具、四条命令，以及常见问题的解决办法。
---

{{#published}}
大多数人不需要这一页：请直接[下载安装程序](/download/)。如果你想先阅读或修改代码，再自己构建应用。

{{/published}}
{{#unpublished}}
目前还没有公开的安装程序。在它发布之前，你可以自己构建应用。

{{/unpublished}}
只需要四条命令。第一次构建比较慢，因为要编译应用的原生部分。

## 哪些已经测试过

| 系统            | 状态                                                                  |
| --------------- | --------------------------------------------------------------------- |
| Windows 10 和 11 | 已构建、安装和使用                                                   |
| Ubuntu          | 由我们的自动测试安装、启动和卸载                                      |
| macOS           | 由我们的自动测试安装、启动和卸载：Intel 芯片的 macOS 15，Apple 芯片的 macOS 26 |

## 安装工具

每个系统都需要：

- **Node.js** 20.19 或更高版本。我们使用 24 版。
- **pnpm** 12。运行 `corepack enable`；如果你的 Node.js 没有 Corepack，请运行 `npm install -g pnpm@12`。
- **Rust** 当前稳定版，从 [rustup.rs](https://rustup.rs/) 获取。
- **Git**。

**在 Windows 上**，还需要安装 Visual Studio Build Tools 2022，选择“使用 C++ 的桌面开发”，以及当前的 Windows SDK。Windows 11 已经自带 WebView2。

**在 Ubuntu 或 Debian 上**，请安装系统库：

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

其他系统请参照 [Tauri 的必备条件列表](https://tauri.app/start/prerequisites/)。

## 构建并启动

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

应用会在自己的窗口中打开。不带 `tauri` 的 `pnpm dev` 会在浏览器里打开预览。预览只显示界面，不能打开项目或发送任务。

## 为自己制作安装程序

这条命令会为你当前使用的系统创建安装程序：

```bash
pnpm --filter @kloster/desktop tauri build
```

它们在 `apps/desktop/src-tauri/target/release/bundle/` 里：Windows 上是安装文件，macOS 上是 `.dmg`，Linux 上是 AppImage 和 `.deb`。运行安装文件时，Windows 会显示 SmartScreen 警告，因为它没有签名。对于你自己构建的文件，这是正常的。如果是别人发给你的文件出现同样的警告，请不要跳过。

你自己构建的版本不会检查新版本。要更新，请获取新的源代码并重新构建。

## 第一次启动

1. **选择项目文件夹**：选择一个项目，不要选择整个用户文件夹。文件工具可以访问里面的一切，但访问不到外面的任何东西。
2. **连接模型**：[连接你自己的 AI 服务商](/guides/connect-an-ai-provider/)说明了步骤。
3. **写下第一个任务**：从“提问”模式里的一个问题开始。

## 常见问题

**“Port 1420 is already in use.”** 另一个副本还在运行。请关闭它的窗口，或结束它的终端进程。

**Windows 上出现“link.exe not found”**：Build Tools 缺少 C++ 组件。请在 Visual Studio Installer 中添加，然后打开新的终端。

**Linux 上缺少名称含有“webkit2gtk”的库**：上面的软件包没有安装，或者你的发行版太旧，没有 4.1 版。

**磁盘已满**：Rust 的构建文件夹会增长到好几 GB。你可以随时删除 `apps/desktop/src-tauri/target`。下次构建会重新创建它。

**应用启动后马上关闭**：一次只能运行一个副本。请找一找是否已经有打开的窗口。

如果出现其他问题，请[提交 issue](https://github.com/mirakbar20/Kloster-AI-Studio/issues)，写明你的系统、命令和输出的最后几行。请先从文字中删除个人数据。
