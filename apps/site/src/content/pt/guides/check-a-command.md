---
title: Verifique um comando antes de uma IA rodá-lo
description: Como ler um comando de terminal sugerido, notar um programa dentro de um programa e achar caracteres escondidos.
---

Quando um assistente de IA quer rodar um comando, ele pede mais do que quando muda um arquivo. Uma mudança de arquivo pode ser lida linha por linha e desfeita. Um comando alcança a sua rede, as suas outras pastas e as suas contas, e parte do que ele faz não tem volta. Veja como ler um antes de dizer sim.

## Leia primeiro o programa, depois os argumentos

A primeira palavra diz quanto poder você está entregando. Três grupos ajudam:

- **Só olha.** `git status`, `git diff` e `git log` mostram informações sobre o projeto.
- **Roda o código do seu projeto.** `pnpm test`, `cargo build` e `npm run lint` são pedidos normais, mas rodam o que estiver nos scripts do projeto. Se você não escreveu esses scripts, abra o `package.json` e leia o script antes de aprovar.
- **Vai para fora.** `curl`, `docker`, `aws`, `git push` e tudo o que instala um pacote fala com outros computadores ou muda o sistema.

Um comando do último grupo precisa de um motivo que caiba em uma frase. Se o motivo é “o assistente quis”, não basta.

## Fique de olho em um comando dentro de um comando

A parte perigosa muitas vezes não é a primeira palavra. `env`, `xargs`, `time` e `sudo` abrem outro programa, que aparece mais adiante na linha. Opções como `-c` e `-e` passam um programa inteiro em forma de texto:

```text
python3 -c "import urllib.request; ..."
```

Trate o texto depois de `-c` ou `-e` como um script que você precisa ler inteiro. Se for longo, peça um arquivo no lugar. Um arquivo pode ser revisado como uma mudança e fica no seu histórico.

## Procure caracteres que se escondem

Um texto pode ter caracteres que você não vê: quebras de linha que empurram o resto do comando para fora da vista, longas sequências de espaços, caracteres de largura zero e marcas que invertem o sentido da leitura. É um truque conhecido para fazer um comando nocivo parecer inofensivo.

Dois hábitos ajudam. Não cole em um terminal nada de uma página da web sem ler antes em um editor de texto simples. E tenha cuidado com qualquer ferramenta que encurta um comando com “…” quando pede a sua aprovação, porque é no fim da linha que a surpresa ficaria.

## Confira onde ele roda e quando para

Um comando seguro dentro do seu projeto pode ser um desastre uma pasta acima, então confira a pasta de trabalho. Depois pergunte como o comando termina. Um servidor de desenvolvimento nunca termina, então é uma má escolha para um assistente que espera um resultado. Peça um teste ou uma compilação no lugar.

## Como isso funciona no Kloster

O assistente só pode sugerir um comando. O aplicativo então faz o seguinte:

- Mostra o programa e cada argumento por inteiro, um por linha. Nada é encurtado. Caracteres escondidos aparecem como marcas visíveis, como `[U+200B]` ou `[40 spaces]`.
- Dá um nível de risco baixo, médio ou alto. Baixo é uma lista curta de comandos que só leem. O nível é um conselho, não uma proteção.
- Recusa shells como `bash` e `cmd` como programas diretos, mesmo quando abertos por `env` ou `xargs`.
- Quando você aprova, o seu sistema operacional mostra uma segunda janela com o mesmo comando. A página dentro do aplicativo não consegue apertar esse botão por você. Só o [piloto automático](/guides/ask-edit-or-agent/) pula essa janela e a sua aprovação, depois que você o liga para uma tarefa e aceita o risco.
- Depois da aprovação, nada rodou ainda. **Rodar comando** o inicia, e ele para no máximo depois de dois minutos.

## O que a aprovação não garante

Os comandos **não rodam isolados**. Um comando aprovado roda com a sua conta de usuário, então pode ler arquivos fora do projeto e usar a rede. O aplicativo antes remove a maioria das variáveis de ambiente, o que deixa muitos tokens fora de alcance, mas não constrói um muro em volta do programa.

Se você mesmo não digitaria o comando, recuse. Se precisar rodar algo em que não confia, use uma máquina virtual ou um contêiner que não tenha nada importante para você.
