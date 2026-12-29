---
title: Rode uma IA para programar no seu próprio computador
description: O que o Ollama precisa, qual modelo cabe na sua memória, por que o tamanho do contexto importa e o que esperar de um modelo pequeno.
---

Um modelo no seu próprio computador não tem limite diário, não custa nada por pedido e deixa o seu código em casa. Em troca, quem trabalha é o seu computador, e as respostas são mais fracas do que as dos grandes modelos pagos. Este guia ajuda você a escolher um modelo que cabe e a evitar o erro mais comum: um contexto pequeno demais.

## Do que você precisa

O [Ollama](https://ollama.com/download) é um programa gratuito que baixa e roda modelos. Quem decide tudo é a memória. O modelo inteiro deveria caber na memória da sua placa de vídeo. Se não couber, uma parte roda no processador. Funciona, mas é muito mais lento.

O tamanho do download é uma boa primeira estimativa. Some alguns gigabytes para o texto que o modelo precisa guardar e deixe espaço para o editor e o navegador.

## Escolha um modelo que saiba usar ferramentas

Um assistente lê arquivos e propõe mudanças por meio de ferramentas. Um modelo que não sabe usá-las só conversa, então procure a marca `tools` na página dele na [biblioteca do Ollama](https://ollama.com/search?c=tools). Alguns exemplos, com os tamanhos de dezembro de 2026:

- `qwen3:4b` é um download de 2,5 GB. Cabe em quase qualquer lugar e serve para perguntas curtas.
- `qwen3:8b` tem 5,2 GB. É um começo razoável para uma placa de 8 GB.
- `gpt-oss:20b` tem 14 GB e precisa de uma placa de 16 GB ou mais para ser rápido.
- `qwen3-coder:30b` tem 19 GB. Foi feito para código e pede 24 GB ou mais.

Nomes que terminam em `-cloud` não rodam no seu computador. O Ollama os roda nos servidores dele, então o seu texto sai do seu computador.

## Abra o modelo e veja onde ele roda

```bash
ollama pull qwen3:8b
ollama run qwen3:8b
ollama ps
```

O primeiro comando baixa o modelo, e o segundo abre uma conversa. Enquanto o modelo estiver carregado, rode o terceiro em outro terminal. A coluna `PROCESSOR` mostra onde o modelo trabalha. O ideal é `100% GPU`. Se uma parte grande estiver na CPU, use um modelo menor.

## O contexto: por que ele esquece o seu arquivo

O contexto é tudo o que o modelo vê de uma vez: a sua tarefa, os arquivos que ele leu e as próprias respostas. Em uma placa com menos de 24 GB, o Ollama começa com cerca de 4.000 tokens. É mais ou menos um arquivo médio. Quando o resto não cabe, o modelo não reclama. Ele só responde como se nunca tivesse visto o começo.

[O Ollama recomenda](https://docs.ollama.com/context-length) pelo menos 64.000 tokens para ferramentas de programação. Você muda o tamanho nas configurações do aplicativo do Ollama. Um contexto maior precisa de mais memória, então veja de novo onde o modelo roda.

Se a sua placa for pequena demais para isso, dê tarefas menores: um arquivo, uma mudança e depois uma tarefa nova.

## O que um modelo pequeno faz bem

- Explicar uma função ou uma mensagem de erro.
- Escrever um teste para código que já funciona.
- Renomear coisas e fazer mudanças simples em um arquivo.
- Escrever uma expressão regular ou um script curto.

Ele vai pior em mudanças em muitos arquivos, em bibliotecas raras e em tarefas longas de muitos passos. Também inventa funções com mais frequência, então leia [cada mudança](/guides/review-an-ai-change/) e rode os seus testes.

## É privado de verdade?

O Ollama diz que não vê os seus prompts quando um modelo roda no seu computador. Duas coisas ainda podem mandar texto para fora: um modelo `-cloud` e uma ferramenta que você liga ao assistente, como uma busca na web. Sem elas, dá até para tirar o cabo de rede e continuar trabalhando.

## Como isso funciona no Kloster

Abra o Ollama, escolha-o no Kloster AI Studio e depois **Encontrar meus modelos**. Não há chave nem conta.

O aplicativo ajusta o contexto sozinho. Ele começa com cerca de 16.000 tokens e vai até 131.000 quando uma tarefa precisa, então você não tem que mudar nada no Ollama. Quando ele cresce, o Ollama carrega o modelo de novo, e esse passo demora mais. Os modelos que o Ollama roda nos servidores dele não aparecem.

Se você usa o LM Studio, escolha **Outro**. O endereço dele já está na lista. Há mais sobre os dois no [guia para conectar um modelo](/guides/connect-an-ai-provider/).
