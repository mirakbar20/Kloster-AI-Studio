---
title: Mantenha senhas e chaves fora dos prompts de IA
description: Por onde os segredos entram em um prompt, como preparar um projeto para que isso não aconteça e o que fazer se um deles vazar.
---

Tudo o que você envia a um modelo de IA sai do seu computador. O provedor recebe e guarda pelo tempo que os termos dele dizem. Para a maior parte do código, tudo bem. Para uma senha, não, e segredos viajam dentro de prompts com mais frequência do que se imagina, quase sempre sem querer.

## Por onde eles entram

- **Arquivos anexados.** Você anexa um arquivo de configuração para perguntar sobre uma opção. A senha do banco de dados está quatro linhas abaixo.
- **Saída do terminal.** Você cola um erro. Acima do erro, a ferramenta imprimiu o ambiente inteiro dela.
- **Registros.** Registros de pedidos costumam ter tokens de sessão em cabeçalhos ou endereços da web.
- **Textos de conexão.** `postgres://app:hunter2@db.example.com/shop` parece um endereço, mas contém uma senha.
- **Testes e exemplos.** Alguém usou uma chave de verdade “só por enquanto”, dois anos atrás.

Um assistente que lê arquivos sozinho acrescenta mais um caminho: ele pode abrir um arquivo com segredos porque parecia relevante.

## Prepare o projeto para que seja difícil vazar

1. Guarde segredos em arquivos com nomes comuns, como `.env`, `*.pem` e `credentials.json`. As ferramentas conhecem esses nomes e podem pulá-los.
2. Coloque no Git um arquivo de exemplo sem valores reais. O `.env.example` mostra a pessoas e assistentes quais opções existem, então ninguém precisa abrir o verdadeiro.
3. No código, leia os segredos do ambiente. Assim, um arquivo de código sempre pode ser compartilhado com segurança.
4. Coloque os arquivos reais no `.gitignore` no primeiro dia, não depois do primeiro erro.

## Limpe o texto antes de colar

Leia uma vez de cima a baixo e procure sequências aleatórias longas, as palavras `key`, `token`, `secret` e `password` e tudo o que vem depois de dois-pontos em um endereço da web. Troque o valor, mas mantenha a forma:

```text
Authorization: Bearer [removed]
postgres://app:[removed]@db.example.com/shop
```

O modelo precisa da forma para ajudar você. Do valor, ele nunca precisa.

## Se um segredo saiu mesmo assim

Apagar a conversa não o traz de volta. Trate o segredo como público:

1. Crie um novo e comece a usá-lo.
2. Desative o antigo no serviço que o emitiu.
3. Olhe o registro de atividade desse serviço no período entre uma coisa e outra.
4. Descubra como ele entrou no prompt e feche esse caminho.

Faça nessa ordem. Procurar culpados pode esperar. A chave antiga não.

## Como isso funciona no Kloster

Arquivos que costumam ter segredos ficam escondidos na lista de arquivos e não podem ser vistos, anexados nem lidos pelo assistente. A lista cobre arquivos `.env`, chaves privadas, credenciais de serviços de nuvem e de gerenciadores de pacotes, bancos de senhas, estados do Terraform e cópias de segurança de tudo isso. Arquivos que terminam em `.example` continuam visíveis.

A saída dos comandos é verificada em busca de formatos comuns de token, e o que é encontrado é removido antes de o texto ser guardado ou enviado. Isso só pega formatos conhecidos. Uma senha que parece uma palavra comum passa, então o conselho de leitura acima continua valendo.

A sua própria chave de provedor fica no cofre de senhas do seu sistema operacional. O aplicativo nunca mais a mostra depois de guardada.
