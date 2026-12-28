---
title: 소스 코드로 Kloster AI Studio 빌드하기
description: Windows, Linux, macOS에 필요한 도구, 명령 네 개, 흔한 문제의 해결 방법.
---

{{#published}}
대부분의 사람에게는 이 페이지가 필요 없습니다. [설치 프로그램을 다운로드](/download/)하십시오. 코드를 먼저 읽거나 바꾸고 싶다면 앱을 직접 빌드하십시오.

{{/published}}
{{#unpublished}}
아직 공개된 설치 프로그램이 없습니다. 나올 때까지 앱을 직접 빌드할 수 있습니다.

{{/unpublished}}
명령 네 개면 됩니다. 첫 빌드는 앱의 네이티브 부분을 컴파일하므로 오래 걸립니다.

## 테스트한 환경

| 시스템          | 상태                                                                              |
| --------------- | --------------------------------------------------------------------------------- |
| Windows 10과 11 | 빌드하고 설치해서 사용함                                                          |
| Ubuntu          | 자동 테스트로 설치, 실행, 제거를 확인함                                           |
| macOS           | 자동 테스트로 설치, 실행, 제거를 확인함: Intel 칩의 macOS 15, Apple 칩의 macOS 26 |

## 도구 설치하기

모든 시스템에 다음이 필요합니다.

- **Node.js** 20.19 이상. 저희는 버전 24를 씁니다.
- **pnpm** 12. `corepack enable`을 실행하거나, Node.js에 Corepack이 없으면 `npm install -g pnpm@12`를 실행합니다.
- **Rust** 현재 안정 버전. [rustup.rs](https://rustup.rs/)에서 받습니다.
- **Git**.

**Windows**에서는 Visual Studio Build Tools 2022의 “C++를 사용한 데스크톱 개발”과 현재 Windows SDK도 설치합니다. WebView2 런타임은 Windows 11에 이미 들어 있습니다.

**Ubuntu나 Debian**에서는 시스템 라이브러리를 설치합니다.

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

다른 시스템에서는 [Tauri의 준비 사항 목록](https://tauri.app/start/prerequisites/)을 따르십시오.

## 빌드하고 시작하기

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

앱이 자체 창에서 열립니다. `tauri` 없이 `pnpm dev`를 실행하면 대신 브라우저에서 미리 보기가 열립니다. 미리 보기는 화면을 보여 주지만 프로젝트를 열거나 작업을 보낼 수는 없습니다.

## 직접 쓸 설치 프로그램 만들기

다음 명령은 지금 쓰는 시스템용 설치 프로그램을 만듭니다.

```bash
pnpm --filter @kloster/desktop tauri build
```

결과는 `apps/desktop/src-tauri/target/release/bundle/`에 있습니다. Windows에서는 설치 파일, macOS에서는 `.dmg`, Linux에서는 AppImage와 `.deb`입니다. 설치 파일에 서명이 없으므로 시작하면 Windows가 SmartScreen 경고를 표시합니다. 직접 빌드한 파일이라면 정상입니다. 다른 사람이 보낸 파일에서 같은 경고가 나오면 무시하지 마십시오.

직접 빌드한 앱은 새 버전을 확인하지 않습니다. 업데이트하려면 새 소스 코드를 받아 다시 빌드하십시오.

## 첫 시작

1. **프로젝트 폴더를 고릅니다.** 사용자 폴더 전체가 아니라 프로젝트 하나를 고르십시오. 파일 도구는 그 안의 모든 것에 닿을 수 있고 밖에는 닿을 수 없습니다.
2. **모델을 연결합니다.** 순서는 [내 AI 제공자 연결하기](/guides/connect-an-ai-provider/)에서 설명합니다.
3. **첫 작업을 씁니다.** 질문 모드에서 묻는 것부터 시작하십시오.

## 흔한 문제

**“Port 1420 is already in use.”** 다른 앱이 아직 실행 중입니다. 그 창을 닫거나 터미널에서 프로세스를 멈추십시오.

**Windows에서 “link.exe not found”.** Build Tools에 C++ 부분이 없습니다. Visual Studio Installer에서 추가하고 새 터미널을 여십시오.

**Linux에서 “webkit2gtk”가 들어간 라이브러리가 없음.** 위의 패키지를 설치하지 않았거나 배포판이 오래되어 버전 4.1이 없습니다.

**디스크가 가득 참.** Rust 빌드 폴더는 몇 기가바이트까지 커집니다. `apps/desktop/src-tauri/target`은 언제든지 삭제할 수 있습니다. 다음 빌드가 다시 만듭니다.

**앱이 시작하자마자 닫힘.** 한 번에 하나만 실행할 수 있습니다. 이미 열린 창이 있는지 찾아보십시오.

다른 문제가 생기면 시스템, 명령, 출력의 마지막 몇 줄과 함께 [이슈를 여십시오](https://github.com/mirakbar20/Kloster-AI-Studio/issues). 그 전에 글에서 개인정보를 지우십시오.
