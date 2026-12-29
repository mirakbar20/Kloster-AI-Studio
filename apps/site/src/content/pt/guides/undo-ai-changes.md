---
title: Uma IA apagou ou estragou os meus arquivos. Como recupero?
description: Pare, olhe e recupere. Comandos do Git para arquivos apagados, commits perdidos e mudanças perdidas, e o que fazer sem o Git.
---

Um assistente apagou um arquivo, escreveu por cima do seu trabalho ou rodou um comando que zerou o projeto. Quase tudo isso pode ser desfeito se você agir com calma e na ordem certa. Comece pela primeira parte, mesmo com pressa.

## Pare antes de consertar

1. Pare o assistente. Não peça que ele conserte o que acabou de quebrar: cada passo novo pode escrever por cima de algo que ainda dava para salvar.
2. Não feche o editor. Um arquivo aberto ainda pode ter o texto antigo, e **Desfazer** pode trazê-lo de volta.
3. Copie a pasta inteira do projeto para outro lugar, com a pasta escondida `.git`. Agora você pode tentar sem medo.

Depois veja o que aconteceu:

```bash
git status
git diff
```

Se o Git responder que isto não é um repositório, vá para a parte sobre arquivos sem o Git.

## Um arquivo mudou ou foi apagado, e estava em um commit

Isto traz um arquivo de volta como estava no seu último commit:

```bash
git restore --source=HEAD --staged --worktree -- src/cart.ts
```

Também funciona quando o arquivo foi apagado. Cuidado: tudo o que mudou nesse arquivo desde o último commit se perde, até as suas próprias edições. Se quiser guardar uma parte, copie o arquivo antes.

Não comece com `git reset --hard` nem com `git clean`. O primeiro joga fora todas as mudanças que não estão em um commit. O segundo apaga arquivos que o Git não conhece, e o Git não consegue trazê-los de volta.

## Commits sumiram

Depois de um `git reset --hard` errado, os commits costumam ainda estar lá. O Git mantém um diário de onde você esteve:

```bash
git reflog
```

Ache a última linha boa, por exemplo `HEAD@{1}`, e dê um nome a ela:

```bash
git branch rescue "HEAD@{1}"
```

O seu estado antigo agora está no branch `rescue`. Nada mais mudou, então você pode olhar primeiro. O Git costuma guardar commits perdidos nesse diário por pelo menos 30 dias, mas só no computador em que foram feitos.

## Você adicionou o arquivo, mas não fez o commit

Se o arquivo passou uma vez por `git add`, o Git tem uma cópia sem nome:

```bash
git fsck --lost-found
```

Olhe na pasta `.git/lost-found/other`. Lá os arquivos têm números longos no lugar dos nomes, então procure dentro deles uma linha de que você se lembra.

## O arquivo nunca esteve no Git

- **O seu editor.** O VS Code guarda um histórico local: abra o arquivo, ou um novo com o mesmo nome, e veja **Timeline**. Os programas da JetBrains têm **Local History**.
- **A lixeira.** Olhe lá, mas um arquivo apagado por um comando geralmente não passa por ela.
- **Cópias de segurança.** O Histórico de Arquivos no Windows, o Time Machine no macOS ou as versões antigas da sua pasta na nuvem.
- **A conversa.** Se o assistente leu o arquivo, o texto ainda pode estar lá.

Se nada ajudar e o arquivo for importante, pare de usar esse disco e tente um programa de recuperação a partir de outro.

## Para a próxima vez não dar medo

1. Faça um commit antes de cada tarefa, mesmo com o trabalho pela metade.
2. Deixe o assistente trabalhar em um branch só dele.
3. Envie o seu trabalho com frequência para um repositório remoto. Uma pasta de projeto apagada leva junto o histórico do Git.
4. Aprove os comandos um de cada vez e [leia-os antes](/guides/check-a-command/). Comandos apagam arquivos com mais frequência do que edições.
5. Nunca dê a um assistente a senha de um banco de dados em produção.

## Como isso funciona no Kloster

No Kloster AI Studio, o assistente só propõe. Você vê a diferença, aprova e depois a grava no arquivo em um segundo passo. Se o arquivo mudou nesse meio-tempo, o aplicativo se recusa a gravar. Os comandos também esperam a sua aprovação.

Se você mudar de ideia depois de gravar, abra a mudança e escolha **Desfazer esta mudança**. O arquivo volta a ser como era antes da tarefa, mas só se ninguém o mudou desde então.

Há limites que você deve conhecer. Desfazer vale para os arquivos que o aplicativo gravou, não para o que um comando fez. Um comando aprovado roda com as suas permissões e pode apagar arquivos, então o Git continua sendo a sua rede de segurança. E no [piloto automático](/guides/ask-edit-or-agent/) o aplicativo não pergunta nada, então use-o só em um projeto em que tudo esteja em um commit.
