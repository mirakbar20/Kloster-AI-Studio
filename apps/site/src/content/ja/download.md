---
title: Kloster AI Studio をダウンロード
description: アプリを初めて開く方法と、必要なもの。
---

{{#unpublished}}
## まだファイルがない理由

インストーラーは Windows、macOS、Ubuntu での自動テストで動いていますが、最初のバージョンはまだ公開されていません。それまでは、ほかのサイトにある Kloster のインストーラーを信用しないでください。[ソースコードからアプリをビルドする](/guides/build-from-source/)ことはできます。

{{/unpublished}}
{{#published}}
## 初めて開くとき

ファイルは [GitHub にあるプロジェクトのリリース]({{repository}}/releases/latest)から届きます。ほかのサイトにある Kloster のインストーラーは使わないでください。

{{#windows-unsigned}}
### Windows

インストーラーにはまだ有料の署名がないため、Windows は誰が作ったかを示せません。「Windows によって PC が保護されました」と表示されます。下の説明のとおりにファイルを確認してから、**詳細情報**、**実行** の順に選んでください。

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

このアプリはまだ Apple に登録されていないため、macOS はすぐには開きません。

1. `.dmg` ファイルを開き、アプリを「アプリケーション」フォルダにドラッグします。
2. アプリを一度開きます。macOS が確認できないと表示します。**完了** を選びます。
3. **システム設定** を開き、**プライバシーとセキュリティ** を選びます。下にスクロールして **このまま開く** を選びます。

macOS が尋ねるのは一度だけです。

{{/macos-unsigned}}
{{#linux}}
### Linux

Ubuntu と Debian では、`.deb` ファイルをアプリセンターで開くか、ターミナルでインストールします。

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

AppImage は、インストールせずに使う 1 つのファイルです。実行を許可してから起動します。

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

FUSE がないと表示されたら、次のように起動します。

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

キーを保管するには、GNOME Keyring のようなパスワードサービスが動いている必要があります。

{{/linux}}
## ファイルを確認する

どのリリースにも [SHA-256 チェックサム]({{repository}}/releases/latest/download/SHA256SUMS)の一覧があります。あなたのファイルのチェックサムが一覧にあれば、公開したとおりのファイルが届いています。次のコマンドで表示できます。

| システム | コマンド               |
| -------- | ---------------------- |
| Windows  | `Get-FileHash <file>`  |
| macOS    | `shasum -a 256 <file>` |
| Linux    | `sha256sum <file>`     |

## 新しいバージョン

新しいバージョンが出るとアプリが知らせ、「アップデートして再起動」を押すとインストールします。タスクと設定はそのまま残ります。`.deb` は自分でアップデートできないので、新しいファイルを古いものの上からインストールしてください。

{{/published}}
## ほかに必要なもの

- OpenAI、Anthropic、Google Gemini、OpenRouter のいずれかのキー。または、パソコンにモデルを入れた Ollama か、OpenAI の API と互換性のあるサーバー。[プロバイダーを接続する方法](/guides/connect-an-ai-provider/)
- パソコン上のプロジェクトフォルダ。アプリはリモートのフォルダを開きません。

## 費用

アプリは無料です。自分のキーを使えばアカウントは不要で、使った分は AI プロバイダーがそれぞれの料金で請求します。
