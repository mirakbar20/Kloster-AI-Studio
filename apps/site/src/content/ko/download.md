---
title: Kloster AI Studio 다운로드
description: 앱을 처음 여는 방법과 필요한 것.
---

{{#unpublished}}
## 아직 파일이 없는 이유

설치 프로그램은 Windows, macOS, Ubuntu의 자동 테스트에서 잘 작동하지만, 첫 버전은 아직 나오지 않았습니다. 그때까지는 다른 사이트의 Kloster 설치 프로그램을 믿지 마십시오. [소스 코드로 앱을 빌드](/guides/build-from-source/)할 수는 있습니다.

{{/unpublished}}
{{#published}}
## 처음 열기

파일은 [GitHub에 있는 프로젝트 릴리스]({{repository}}/releases/latest)에서 옵니다. 다른 사이트의 Kloster 설치 프로그램은 쓰지 마십시오.

{{#windows-unsigned}}
### Windows

설치 프로그램에 아직 유료 서명이 없어서 Windows는 누가 만들었는지 알려 줄 수 없습니다. “Windows의 PC 보호”라는 창이 표시됩니다. 아래 설명대로 파일을 확인한 다음 **추가 정보**와 **실행**을 선택하십시오.

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

앱이 아직 Apple에 등록되지 않아서 macOS가 바로 열지 않습니다.

1. `.dmg` 파일을 열고 앱을 응용 프로그램 폴더로 끌어 놓습니다.
2. 앱을 한 번 엽니다. macOS가 확인할 수 없다고 알립니다. **완료**를 선택합니다.
3. **시스템 설정**을 열고 **개인정보 보호 및 보안**으로 갑니다. 아래로 스크롤해 **그래도 열기**를 선택합니다.

macOS는 한 번만 묻습니다.

{{/macos-unsigned}}
{{#linux}}
### Linux

Ubuntu와 Debian에서는 `.deb` 파일을 앱 센터로 열거나 터미널에서 설치합니다.

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

AppImage는 설치하지 않는 파일 하나입니다. 실행을 허용한 다음 시작합니다.

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

FUSE가 없다고 하면 이렇게 시작합니다.

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

키를 보관하려면 GNOME Keyring 같은 비밀번호 서비스가 실행 중이어야 합니다.

{{/linux}}
## 파일 확인하기

모든 릴리스에는 [SHA-256 체크섬]({{repository}}/releases/latest/download/SHA256SUMS) 목록이 있습니다. 받은 파일의 체크섬이 목록에 있으면 저희가 공개한 그대로 도착한 것입니다. 다음 명령으로 볼 수 있습니다.

| 시스템  | 명령                   |
| ------- | ---------------------- |
| Windows | `Get-FileHash <file>`  |
| macOS   | `shasum -a 256 <file>` |
| Linux   | `sha256sum <file>`     |

## 새 버전

새 버전이 나오면 앱이 알려 주고, ‘업데이트하고 다시 시작’을 누르면 설치합니다. 작업과 설정은 그대로 남습니다. `.deb`는 스스로 업데이트할 수 없으므로 새 파일을 이전 버전 위에 설치하십시오.

{{/published}}
## 더 필요한 것

- OpenAI, Anthropic, Google Gemini, OpenRouter 중 하나의 키, 또는 컴퓨터에 모델이 있는 Ollama, 또는 OpenAI API와 호환되는 서버. [제공자를 연결하는 방법](/guides/connect-an-ai-provider/)
- 컴퓨터에 있는 프로젝트 폴더. 앱은 원격 폴더를 열지 않습니다.

## 비용

앱은 무료입니다. 자신의 키를 쓰면 계정이 필요 없으며, 사용한 만큼 AI 제공자가 자체 요금으로 청구합니다.
