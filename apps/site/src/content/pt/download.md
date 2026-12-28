---
title: Baixar o Kloster AI Studio
description: Como abrir o aplicativo pela primeira vez e do que você precisa.
---

{{#unpublished}}
## Por que ainda não há um arquivo

Os instaladores funcionam nos nossos testes automáticos no Windows, macOS e Ubuntu, mas a primeira versão ainda não saiu. Até lá, não confie em nenhum instalador do Kloster vindo de outro site. Você pode [compilar o aplicativo a partir do código-fonte](/guides/build-from-source/).

{{/unpublished}}
{{#published}}
## Abrir pela primeira vez

Os arquivos vêm das [versões do projeto no GitHub]({{repository}}/releases/latest). Por favor, não use um instalador do Kloster vindo de outro site.

{{#windows-unsigned}}
### Windows

Nosso instalador ainda não tem uma assinatura paga, então o Windows não consegue dizer quem o fez. Ele mostra “O Windows protegeu o computador”. Verifique o arquivo como explicado abaixo e escolha **Mais informações** e **Executar assim mesmo**.

{{/windows-unsigned}}
{{#macos-unsigned}}
### macOS

Nosso aplicativo ainda não está registrado na Apple, então o macOS não o abre de imediato.

1. Abra o arquivo `.dmg` e arraste o aplicativo para a pasta Aplicativos.
2. Abra o aplicativo uma vez. O macOS diz que não consegue verificá-lo. Escolha **OK**.
3. Abra os **Ajustes do Sistema** e depois **Privacidade e Segurança**. Role para baixo e escolha **Abrir Mesmo Assim**.

O macOS pergunta só uma vez.

{{/macos-unsigned}}
{{#linux}}
### Linux

No Ubuntu e no Debian, abra o arquivo `.deb` com a central de aplicativos ou instale pelo terminal:

```bash
sudo apt install ./Kloster-AI-Studio-linux-x64.deb
```

Um AppImage é um único arquivo que você não instala. Permita que ele rode e depois abra:

```bash
chmod +x Kloster-AI-Studio-linux-x64.AppImage
./Kloster-AI-Studio-linux-x64.AppImage
```

Se ele disser que falta o FUSE, abra assim:

```bash
./Kloster-AI-Studio-linux-x64.AppImage --appimage-extract-and-run
```

Para guardar uma chave, o aplicativo precisa de um serviço de senhas em funcionamento, como o GNOME Keyring.

{{/linux}}
## Verificar o arquivo

Cada versão tem uma lista de [somas de verificação SHA-256]({{repository}}/releases/latest/download/SHA256SUMS). Se a soma do seu arquivo está na lista, o arquivo chegou como nós o publicamos. Este comando mostra a soma:

| Sistema | Comando                |
| ------- | ---------------------- |
| Windows | `Get-FileHash <file>`  |
| macOS   | `shasum -a 256 <file>` |
| Linux   | `sha256sum <file>`     |

## Novas versões

O aplicativo avisa quando sai uma nova versão e a instala quando você clica em “Atualizar e reiniciar”. Suas tarefas e configurações ficam. Um `.deb` não consegue se atualizar sozinho: instale o novo arquivo por cima do antigo.

{{/published}}
## Do que mais você precisa

- Uma chave da OpenAI, da Anthropic, do Google Gemini ou do OpenRouter, ou o Ollama com um modelo no seu computador, ou um servidor compatível com a API da OpenAI. [Como conectar um provedor](/guides/connect-an-ai-provider/)
- Uma pasta de projeto no seu computador. O aplicativo não abre pastas remotas.

## Quanto custa

O aplicativo é gratuito. Com a sua própria chave você não precisa de conta, e o seu provedor de IA cobra o que você usa, pelos preços dele.
