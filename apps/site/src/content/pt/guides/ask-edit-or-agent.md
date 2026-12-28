---
title: Escolha entre Perguntar, Editar e Agente
description: O que o modelo pode ver e sugerir em cada modo, e qual deles combina com a sua tarefa.
---

O Kloster AI Studio tem três jeitos de trabalhar com um modelo. Eles se diferenciam no que o modelo pode ver e no que ele pode sugerir. Nos três, os seus arquivos ficam como estão até você decidir o contrário, a não ser que você ligue o piloto automático.

## Perguntar: perguntas sobre o código

Perguntar é uma conversa. O modelo vê as suas mensagens e os arquivos que você anexa, e responde com texto. Ele não pode procurar no projeto, mudar um arquivo nem sugerir um comando.

Use para:

- entender uma função ou uma mensagem de erro
- comparar dois jeitos de resolver um problema
- ter uma segunda opinião sobre um código que você escreveu

Você pode anexar até quatro arquivos de texto do projeto, cada um com até 32 KB. O modelo recebe uma cópia feita no momento em que você anexa. Se mudar o arquivo depois, anexe de novo. Nos modos Editar e Agente, um anexo é uma indicação: o modelo recebe o nome e lê o arquivo por conta própria.

Você também pode anexar uma imagem em PNG, JPEG ou WebP de até 3 MB, ou colar uma com `Ctrl+V` (`Cmd+V` no Mac). Em todos os modos, o modelo recebe a própria imagem. Nem todo modelo consegue ver imagens. Se o provedor disser que o seu não consegue, o aplicativo avisa.

## Editar: uma mudança pontual

No modo Editar, o modelo também pode olhar em volta. Ele pode listar arquivos, procurar e ler partes de arquivos na pasta do projeto. Depois ele propõe mudanças, e pode sugerir um comando, como rodar os testes.

Uma execução neste modo é curta: até dez rodadas com o modelo e 40 chamadas de ferramentas. Isso combina com um trabalho que você descreveria em uma frase:

- “Adicione um estado de carregamento à página de pedidos.”
- “Renomeie esta opção e atualize todos os lugares que a usam.”

## Agente: trabalho em vários passos

O modo Agente tem as mesmas ferramentas e mais espaço: até 25 rodadas e 100 chamadas de ferramentas. O modelo começa com um plano curto, que você pode ler em **Detalhes** na conversa.

Use quando o modelo precisa descobrir algo antes de começar:

- “Descubra por que este teste falha no Windows e corrija.”
- “Mova as funções de data para um só arquivo sem quebrar as importações.”

## Servidores MCP e habilidades

Nos modos Editar e Agente, você pode dar mais recursos ao modelo. Os dois ficam nas **Configurações** e começam vazios.

- Um **servidor MCP** oferece ferramentas extras, por exemplo para um navegador, um banco de dados ou o GitHub. Cada ação espera a sua aprovação, como um comando. O Kloster não consegue desfazer o que um servidor fez.
- Uma **habilidade** é uma instrução para um tipo de trabalho, como revisar código. O modelo a lê quando ela combina com a tarefa. Você pode escrever uma ou adicionar uma pasta com um `SKILL.md`.

## Páginas da web

Nos modos Editar e Agente, o modelo pode pedir para ler uma página pública, por exemplo uma documentação. Você vê primeiro o endereço inteiro e o aprova como um comando. O aplicativo então abre a página sem os seus logins e passa o texto dela ao modelo. Endereços da sua própria rede são recusados. O modelo não consegue pesquisar na web sozinho. Para isso, adicione um servidor MCP.

## Regras para o seu projeto

Escreva como você quer que o trabalho seja feito em um arquivo chamado `AGENTS.md` ou `CLAUDE.md` na pasta principal do projeto, por exemplo como rodar os testes. O aplicativo o passa ao modelo nos três modos. Se os dois arquivos existirem, ele usa o `AGENTS.md`. As regras não podem tirar a sua aprovação.

## Qual escolher

| Você quer                                          | Modo      |
| -------------------------------------------------- | --------- |
| Entender algo                                      | Perguntar |
| Mudar algo, e sabe onde                            | Editar    |
| Mudar algo, e o modelo precisa investigar primeiro | Agente    |

Se estiver em dúvida, comece por Perguntar. É o que gasta menos tokens, e a resposta muitas vezes ajuda a escrever a tarefa para os outros dois.

## O que acontece quando você envia

No modo Perguntar, a resposta aparece palavra por palavra, e você pode pará-la quando quiser. Uma resposta parada ou com falha tem um botão **Tentar de novo**. Uma resposta que chegou ao tamanho máximo avisa isso e tem um botão **Continuar a resposta**.

Nos modos Editar e Agente, a execução aparece na conversa. Quando ela precisa de uma decisão, você vê uma lista com cada arquivo e cada comando propostos. Cada um exige dois passos: você aprova, e então **Gravar no arquivo** ou **Rodar comando** faz o trabalho. Quando não há mais nada a decidir, **Continuar** devolve os resultados ao modelo.

Uma execução que gastou todas as rodadas ou chamadas de ferramentas faz uma pausa. O aplicativo diz quantas mais **Continuar** permite, e você decide se o trabalho até ali vale a pena.

Você pode fechar o aplicativo enquanto uma execução espera. Quando abrir de novo, o Início mostra a tarefa em **Esperando por você**.

Mudou de ideia sobre uma mudança já gravada? **Desfazer esta mudança** deixa o arquivo como estava antes da tarefa. Se alguém mudou o arquivo desde então, ele fica como está.

## Piloto automático: sem perguntar a cada passo

O piloto automático é um botão embaixo do campo de mensagem. Ele fica desligado até você ligar e aceitar o risco. Enquanto está ligado, o aplicativo aprova e executa por conta própria cada mudança de arquivo, comando e ação de servidor MCP propostos, sem a segunda janela do seu sistema, e devolve os resultados ao modelo. Ele também lê as páginas que o modelo pede.

Ele só funciona na tarefa para a qual você o ligou, e só enquanto essa tarefa está aberta na tela. Ele se desliga quando uma mudança ou um comando falha, quando você para um comando, quando um resultado é desconhecido e quando você fecha o aplicativo. Quando as rodadas ou as chamadas de ferramentas acabam, ele espera por você.

Os comandos não ficam limitados à pasta do projeto. Use o piloto automático só em um projeto em que você confia e com o seu trabalho salvo no Git ou em outra cópia.

## Quanto custa

O aplicativo é gratuito. Com a sua própria chave você não precisa de conta, e o seu provedor cobra os tokens pelos preços dele. Ler muitos arquivos gasta muitos tokens, então uma tarefa precisa também é uma tarefa mais barata.
