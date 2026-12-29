---
title: Como usar IA para programar de graça
description: Modelos gratuitos, o nível gratuito do Gemini e modelos no seu computador. Os limites, o que acontece com o seu código e qual escolher.
---

A IA pode ajudar de verdade com código sem uma assinatura paga. Há três jeitos honestos de fazer isso, e cada um tem um preço que não é dinheiro: um limite diário, os seus dados ou o trabalho do seu próprio computador. Este guia compara os três, com os limites de dezembro de 2026.

## Três jeitos de não pagar

- **Modelos gratuitos no OpenRouter.** Uma conta abre muitos modelos, e alguns são gratuitos, com um limite diário.
- **O nível gratuito da API do Gemini.** O Google oferece de graça alguns dos seus modelos, dentro de certos limites.
- **Um modelo no seu próprio computador.** Sem limite e sem conta, mas é preciso ter memória suficiente.

Uma conta gratuita em um site de conversa é outra coisa. Nele você fala com um modelo no navegador, mas não recebe uma chave de API. E um programa que trabalha com os seus arquivos precisa dessa chave.

## Modelos gratuitos no OpenRouter

Os nomes dos modelos gratuitos terminam em `:free`. Os [limites](https://openrouter.ai/docs/api-reference/limits) dependem de você já ter comprado créditos:

- Uma conta que comprou menos de 10 créditos tem 50 pedidos por dia para modelos gratuitos.
- Uma conta que comprou 10 créditos ou mais tem 1.000 pedidos por dia. Um crédito vale um dólar americano.
- As duas têm no máximo 20 pedidos por minuto.

Mantenha o saldo acima de zero. Com saldo negativo, até os modelos gratuitos podem se recusar a responder.

Veja as configurações de privacidade antes da primeira tarefa. O OpenRouter passa o seu texto para a empresa que opera o modelo, e algumas empresas podem treinar com ele. Você pode desligar isso, separadamente para modelos gratuitos e pagos. Depois disso, podem sobrar menos modelos gratuitos.

## O nível gratuito do Gemini

O Google oferece um [nível gratuito](https://aistudio.google.com/docs/pricing) para alguns modelos. Os limites são do seu projeto, não de uma chave, e você os vê no [AI Studio](https://aistudio.google.com/rate-limit). A contagem do dia recomeça à meia-noite no horário do Pacífico.

Leia antes dois pontos dos [termos](https://aistudio.google.com/docs/terms). É preciso ter 18 anos ou mais para usar a API. E no nível gratuito, o Google usa o que você envia para melhorar os seus produtos, e pessoas podem ler esse conteúdo. O próprio Google pede que você não envie nada confidencial por ali. No nível pago, os seus prompts não são usados para isso.

## O que é um pedido e por que 50 acabam logo

Uma pergunta em uma conversa é um pedido. Um assistente que trabalha em passos é diferente: ele lê um arquivo, procura, lê outro arquivo e propõe uma mudança. Cada passo é um pedido. Uma tarefa de dez passos gasta dez dos seus 50, então uma tarde de trabalho pode acabar depois de cinco tarefas.

Quatro hábitos fazem o limite durar mais:

1. Pergunte primeiro, mude depois. Uma boa pergunta sobre o código evita muitos passos errados.
2. Diga o nome do arquivo. “Olhe em `src/cart.ts`” evita a busca.
3. Dê uma tarefa de cada vez e diga qual deve ser o resultado.
4. Comece uma tarefa nova para um assunto novo. Uma conversa longa é enviada de novo a cada passo.

## Qual escolher

- **Para experimentar hoje:** um modelo gratuito no OpenRouter. Leva alguns minutos e funciona em um computador fraco.
- **Para código privado:** um modelo no seu próprio computador. Leia [como rodar um](/guides/run-ai-coding-locally/).
- **Para o trabalho de todo dia:** uma chave paga com um limite de gastos por mês. Você paga o que usa, e modelos fortes erram menos do que os pequenos gratuitos.

Modelos gratuitos vêm e vão. Se um sumir ou responder devagar, escolha outro na lista.

## Como isso funciona no Kloster

O Kloster AI Studio é um aplicativo gratuito para Windows, macOS e Linux. Ele não tem um modelo próprio, então você conecta uma das três opções:

- Para o OpenRouter, escolha **Entrar com OpenRouter**. Os modelos gratuitos ficam no topo da lista.
- Para o Gemini, cole a sua chave.
- Para o Ollama, abra-o e escolha **Encontrar meus modelos**. Não é preciso chave.

Os pedidos vão direto do seu computador para a empresa que você escolheu, sem um servidor do Kloster no meio. Os passos estão no [guia para conectar um modelo](/guides/connect-an-ai-provider/).
