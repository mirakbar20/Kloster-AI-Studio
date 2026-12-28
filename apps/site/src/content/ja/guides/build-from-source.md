---
title: Kloster AI Studio をソースコードからビルドする
description: Windows、Linux、macOS で必要なツール、4 つのコマンド、よくある問題の解決方法。
---

{{#published}}
ほとんどの人にこのページは必要ありません。[代わりにインストーラーをダウンロード](/download/)してください。先にコードを読みたい、または変更したい場合は、自分でアプリをビルドしてください。

{{/published}}
{{#unpublished}}
公開されたインストーラーはまだありません。公開されるまでは、自分でアプリをビルドできます。

{{/unpublished}}
必要なコマンドは 4 つです。最初のビルドは、アプリのネイティブ部分をコンパイルするため時間がかかります。

## テスト済みの環境

| システム         | 状況                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------- |
| Windows 10 と 11 | ビルド、インストール、使用を確認                                                             |
| Ubuntu           | 自動テストでインストール、起動、削除を確認                                                   |
| macOS            | 自動テストでインストール、起動、削除を確認: Intel チップの macOS 15、Apple チップの macOS 26 |

## ツールをインストールする

どのシステムでも、次のものが必要です。

- **Node.js** 20.19 以降。私たちはバージョン 24 を使っています。
- **pnpm** 12。`corepack enable` を実行します。Node.js に Corepack がない場合は `npm install -g pnpm@12` を実行します。
- **Rust** の現在の安定版。[rustup.rs](https://rustup.rs/) から入手します。
- **Git**。

**Windows** では、Visual Studio Build Tools 2022 の「C++ によるデスクトップ開発」と、現在の Windows SDK もインストールします。WebView2 ランタイムは Windows 11 に含まれています。

**Ubuntu または Debian** では、システムのライブラリをインストールします。

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

ほかのシステムでは、[Tauri の必要なものの一覧](https://tauri.app/start/prerequisites/)に従ってください。

## ビルドして起動する

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

アプリが専用のウィンドウで開きます。`tauri` を付けずに `pnpm dev` を実行すると、代わりにブラウザでプレビューが開きます。プレビューでは画面を見られますが、プロジェクトを開くことやタスクを送ることはできません。

## 自分用のインストーラーを作る

次のコマンドで、今使っているシステム用のインストーラーができます。

```bash
pnpm --filter @kloster/desktop tauri build
```

できたファイルは `apps/desktop/src-tauri/target/release/bundle/` にあります。Windows ではセットアップファイル、macOS では `.dmg`、Linux では AppImage と `.deb` です。セットアップファイルは署名されていないため、開くと Windows が SmartScreen の警告を表示します。自分でビルドしたファイルなら、これは普通のことです。ほかの人から送られたファイルで同じ警告が出たときは、無視しないでください。

自分でビルドしたものは、新しいバージョンを確認しません。アップデートするには、新しいソースコードを取得してもう一度ビルドします。

## 最初の起動

1. **プロジェクトフォルダを選びます。** ユーザーフォルダ全体ではなく、1 つのプロジェクトを選んでください。ファイルのツールは、その中のすべてに届き、外には届きません。
2. **モデルを接続します。** 手順は[自分の AI プロバイダーを接続する](/guides/connect-an-ai-provider/)で説明しています。
3. **最初のタスクを書きます。** 質問モードでの質問から始めてください。

## よくある問題

**「Port 1420 is already in use.」** 別のアプリがまだ動いています。そのウィンドウを閉じるか、ターミナルでプロセスを止めてください。

**Windows で「link.exe not found」。** Build Tools に C++ の部分がありません。Visual Studio Installer で追加し、新しいターミナルを開いてください。

**Linux で「webkit2gtk」を含むライブラリがない。** 上のパッケージがインストールされていないか、ディストリビューションが古くてバージョン 4.1 がありません。

**ディスクがいっぱい。** Rust のビルドフォルダは数ギガバイトになります。`apps/desktop/src-tauri/target` はいつでも削除できます。次のビルドで作り直されます。

**アプリが起動してすぐ閉じる。** 同時に動かせるのは 1 つだけです。すでに開いているウィンドウを探してください。

ほかの問題が起きたら、システム、コマンド、出力の最後の数行を添えて [Issue を開いて](https://github.com/mirakbar20/Kloster-AI-Studio/issues)ください。その前に、文章から個人情報を取り除いてください。
