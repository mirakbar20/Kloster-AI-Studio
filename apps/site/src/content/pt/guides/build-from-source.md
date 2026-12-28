---
title: Compile o Kloster AI Studio a partir do código-fonte
description: As ferramentas necessárias no Windows, Linux e macOS, os quatro comandos e soluções para problemas comuns.
---

{{#published}}
A maioria das pessoas não precisa desta página: [baixe o instalador](/download/). Compile o aplicativo por conta própria se quiser ler ou mudar o código antes.

{{/published}}
{{#unpublished}}
Ainda não há um instalador público. Até ele sair, você pode compilar o aplicativo por conta própria.

{{/unpublished}}
São quatro comandos. A primeira compilação é lenta, porque compila a parte nativa do aplicativo.

## O que foi testado

| Sistema         | Situação                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------- |
| Windows 10 e 11 | Compilado, instalado e usado                                                                                   |
| Ubuntu          | Instalado, aberto e removido pelos nossos testes automáticos                                                   |
| macOS           | Instalado, aberto e removido pelos nossos testes automáticos: macOS 15 com chip Intel, macOS 26 com chip Apple |

## Instale as ferramentas

Você precisa disto em qualquer sistema:

- **Node.js** 20.19 ou mais novo. Nós usamos a versão 24.
- **pnpm** 12. Rode `corepack enable`, ou `npm install -g pnpm@12` se o seu Node.js não tiver o Corepack.
- **Rust**, a versão estável atual, de [rustup.rs](https://rustup.rs/).
- **Git**.

**No Windows**, instale também o Visual Studio Build Tools 2022 com “Desenvolvimento para desktop com C++” e um Windows SDK atual. O WebView2 Runtime já faz parte do Windows 11.

**No Ubuntu ou no Debian**, instale as bibliotecas do sistema:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libdbus-1-dev
```

Para outros sistemas, siga a [lista de pré-requisitos do Tauri](https://tauri.app/start/prerequisites/).

## Compile e abra

```bash
git clone https://github.com/mirakbar20/Kloster-AI-Studio.git
cd Kloster-AI-Studio
pnpm install
pnpm tauri dev
```

O aplicativo abre na própria janela. `pnpm dev` sem `tauri` abre uma prévia no navegador. A prévia mostra a interface, mas não consegue abrir projetos nem enviar tarefas.

## Faça um instalador para você

Isto cria os instaladores para o sistema que você está usando:

```bash
pnpm --filter @kloster/desktop tauri build
```

Eles ficam em `apps/desktop/src-tauri/target/release/bundle/`: um arquivo de instalação no Windows, um `.dmg` no macOS, um AppImage e um `.deb` no Linux. O Windows mostra um aviso do SmartScreen quando você abre o arquivo de instalação, porque ele não é assinado. Isso é normal em um arquivo que você mesmo compilou. Não ignore o mesmo aviso em um arquivo que outra pessoa enviou.

Uma cópia que você compilou não procura novas versões. Para atualizá-la, pegue o código-fonte novo e compile de novo.

## Primeira vez

1. **Escolha uma pasta de projeto.** Escolha um só projeto, não a sua pasta de usuário inteira. As ferramentas de arquivos alcançam tudo dentro dela e nada fora dela.
2. **Conecte um modelo.** [Conecte o seu próprio provedor de IA](/guides/connect-an-ai-provider/) descreve os passos.
3. **Escreva a sua primeira tarefa.** Comece com uma pergunta no modo Perguntar.

## Problemas comuns

**“Port 1420 is already in use.”** Outra cópia ainda está rodando. Feche a janela dela ou encerre o processo no terminal.

**“link.exe not found” no Windows.** Falta a parte de C++ no Build Tools. Adicione-a no Visual Studio Installer e abra um novo terminal.

**Falta uma biblioteca com “webkit2gtk” no Linux.** Os pacotes acima não estão instalados, ou a sua distribuição é antiga demais para ter a versão 4.1.

**O disco está cheio.** A pasta de compilação do Rust chega a vários gigabytes. Você pode apagar `apps/desktop/src-tauri/target` quando quiser. A próxima compilação a cria de novo.

**O aplicativo abre e fecha na hora.** Só uma cópia pode rodar por vez. Procure uma janela que já esteja aberta.

Se outra coisa der errado, [abra uma issue](https://github.com/mirakbar20/Kloster-AI-Studio/issues) com o seu sistema, o comando e as últimas linhas da saída. Antes, tire os dados pessoais do texto.
