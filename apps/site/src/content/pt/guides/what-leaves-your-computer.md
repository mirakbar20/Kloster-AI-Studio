---
title: Veja o que sai do seu computador
description: Quais dados o Kloster guarda no seu computador, o que ele envia ao seu provedor de IA e como apagar tudo.
---

O Kloster AI Studio roda no seu computador e guarda os dados dele ali. Alguns dados precisam sair, porque o modelo roda em outro lugar. Esta página lista os dois lados, para você decidir em quais projetos usá-lo.

## O que fica no seu computador

- **Os arquivos do seu projeto.** O aplicativo os lê da pasta que você escolheu. Ele não envia nem copia o projeto.
- **Conversas, execuções e saída dos comandos.** Ficam em um arquivo de banco de dados, `kloster.db`, no seu perfil de usuário. As imagens anexadas também ficam nele.
- **As chaves dos provedores e as chaves dos servidores MCP.** Ficam no cofre de senhas do seu sistema operacional.
- **Os seus servidores MCP e habilidades.** A lista de servidores e uma cópia de cada habilidade ficam no mesmo banco de dados.
- **As suas configurações,** como o idioma do aplicativo.

- **Uma lista curta de problemas.** Quando algo falha, o aplicativo anota a hora, a versão dele e um código, mas nenhum código do seu projeto, nenhuma chave e nenhuma mensagem. Ele guarda até 50 registros por 30 dias.
- **Uma cópia do banco de dados de antes de uma atualização,** quando a atualização muda o banco. O aplicativo a apaga quando abre depois de 30 dias.

{{#accounts-only}}Você pode criar uma conta Kloster, mas nada no aplicativo precisa dela. Se criar, o nosso servidor recebe o seu endereço de e-mail e o seu endereço IP, e nunca as suas tarefas, arquivos ou chaves.{{/accounts-only}}{{#no-accounts}}Não existe conta do Kloster.{{/no-accounts}} O aplicativo não envia estatísticas de uso nem relatórios de falhas. Se quiser ajuda, abra **Configurações**, depois **Ajuda**. Em **Relatar um problema**, leia o texto e então copie ou escolha **Escrever um e-mail**, que o coloca no seu programa de e-mail. Nada sai antes de você enviar.

## O que vai para o seu provedor

Quando você envia uma mensagem, o aplicativo manda isto ao provedor que você escolheu:

- no modo Perguntar, a sua mensagem, as mensagens anteriores da conversa e cópias dos arquivos que você anexou
- nos modos Editar e Agente, a sua mensagem, os nomes dos arquivos anexados, o nome do projeto, uma lista dos arquivos do primeiro nível e cada parte de um arquivo que o modelo pediu para ler
- os resultados das suas decisões: quais mudanças foram aplicadas e a saída dos comandos que você ou o piloto automático rodou
- nos modos Editar e Agente, os nomes, as descrições e as ferramentas dos servidores MCP e das habilidades ligados, as habilidades que o modelo lê e as respostas dos servidores
- nos modos Editar e Agente, anotações que o modelo fez para si mesmo em rodadas anteriores da mesma execução. A maioria dos provedores as envia em uma forma que só eles conseguem ler e espera recebê-las de volta. O aplicativo as guarda no banco de dados até a execução terminar e depois as apaga.
- as imagens que você anexou e as regras do `AGENTS.md` ou do `CLAUDE.md` do seu projeto
- nos modos Editar e Agente, o texto das páginas da web que você ou o piloto automático permitiu

Esses dados vão para o endereço das suas configurações de provedor. O que acontece com eles depois é com o provedor. Procure duas coisas nos termos dele: por quanto tempo os prompts são guardados e se são usados para treinamento. As regras da API costumam ser diferentes das do site de chat da mesma empresa. Com uma chave do OpenRouter, os dados vão para o OpenRouter e de lá para a empresa que opera o modelo escolhido.

## O que os servidores MCP recebem

Não há nenhum até você adicionar um nas **Configurações**, em **Servidores MCP**. O modelo pode então pedir uma ação do servidor, como uma pesquisa ou uma nova issue. Você vê o servidor, a ação e todos os dados antes de qualquer envio. O piloto automático envia sem perguntar.

Um servidor na internet recebe esses dados, as chaves que você digitou para ele e o seu endereço IP. Um servidor no seu computador é um programa com todos os seus direitos de usuário: ele pode ler arquivos e usar a rede por conta própria, e o Kloster não o limita. Adicione só servidores em que você confia e remova os que não usa mais.

## O que os sites recebem

Nos modos Editar e Agente, o modelo pode pedir para ler uma página da web. Você vê o endereço inteiro antes de qualquer envio. O piloto automático a abre sem perguntar. O site recebe o endereço, o seu endereço IP e o nome e a versão do aplicativo, mas nenhum cookie e nenhum login. Um endereço pode levar palavras do seu projeto, então leia até o fim.

## O que o GitHub vê

Um aplicativo instalado com o nosso instalador pergunta ao GitHub se há uma nova versão: quando abre e a cada 12 horas. O pedido não leva a sua versão, o seu sistema nem nada sobre você. Como qualquer servidor web, o GitHub vê o seu endereço IP. Se você clicar em “Atualizar e reiniciar”, o aplicativo baixa a nova versão do GitHub. Ele não instala nada sozinho.

Você pode desligar a verificação nas Configurações, em “Atualizações”. Uma cópia que você compilou a partir do código-fonte nunca verifica.

## O que acontece com os links

Um link em uma resposta abre no seu navegador, mas só depois que você permite. Primeiro, o seu sistema mostra o site e o endereço inteiro. Leia: um modelo poderia colocar uma parte do seu projeto no endereço, e o site a receberia.

## O que fica retido

Arquivos que costumam ter segredos não são mostrados ao modelo e não podem ser anexados. Formatos conhecidos de token são removidos da saída dos comandos. As duas coisas são redes de segurança com furos. [Mantenha senhas e chaves fora dos prompts de IA](/guides/keep-secrets-out-of-prompts/) explica o que elas não pegam.

## Onde fica o banco de dados

| Sistema | Pasta                                             |
| ------- | ------------------------------------------------- |
| Windows | `%APPDATA%\ai.kloster.studio`                     |
| macOS   | `~/Library/Application Support/ai.kloster.studio` |
| Linux   | `~/.local/share/ai.kloster.studio`                |

**O banco de dados é criptografado** a partir da versão 0.2.5. A chave fica no cofre de senhas do seu sistema. Em **Configurações → Segurança** você pode salvar um arquivo de recuperação: sem ele e sem a chave não é possível abrir o histórico, por exemplo depois de reinstalar o sistema. Guarde esse arquivo separado e não o mostre a ninguém. A criptografia não impede outros programas que rodam no seu usuário, porque eles também podem consultar o cofre de senhas. Em um computador sem cofre de senhas, o que acontece no Linux, o banco continua legível, e **Configurações → Segurança** avisa. Ainda vale a pena ligar a criptografia de disco, como o BitLocker ou o FileVault.

## Apague os seus dados

- Para apagar uma tarefa com as mensagens dela, abra-a e escolha a lixeira ao lado do título. Se o aplicativo foi atualizado nos últimos 30 dias, a cópia de antes da atualização ainda pode ter a tarefa. É o arquivo `kloster-before-update.db` na pasta acima, e você pode apagá-lo.
- Para apagar a lista de problemas, escolha **Limpar a lista** nas configurações, em **Ajuda**.
- Para apagar tudo, feche o aplicativo e apague a pasta acima. Depois remova do cofre de senhas do seu sistema as entradas que começam com `ai.kloster.studio`.

Apagar os dados locais não apaga o que um provedor guardou. Para isso, use as ferramentas do provedor.

## Antes de usar no trabalho

Pergunte de quem é o código e se você pode enviar partes dele ao provedor que quer usar. Muitas empresas têm uma lista de provedores permitidos. Se a sua não permite nenhum, um modelo no seu próprio computador é uma opção: com um servidor local, os prompts não saem da máquina.
