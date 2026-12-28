---
title: Revise uma mudança de código escrita por uma IA
description: Uma ordem para ler, cinco coisas para conferir e quando jogar a mudança fora e começar de novo.
---

Um assistente de código escreve quarenta linhas em poucos segundos. Ler direito leva alguns minutos, e é essa parte que decide se a mudança é boa. Este guia dá uma ordem de leitura, para você gastar esses minutos onde os erros são mais prováveis.

## Comece pela lista de arquivos, não pelo código

Antes de ler qualquer linha, veja quais arquivos mudaram e pergunte se você esperava cada um. Você pediu uma verificação em um formulário de login. Uma mudança no formulário é esperada. Uma mudança na configuração de compilação não é, mesmo que cada linha pareça em ordem.

Arquivos inesperados costumam significar uma destas três coisas:

- A tarefa não estava clara e o assistente a ampliou.
- O assistente encontrou um erro e mudou outra coisa para o erro sumir.
- O projeto tem um texto que mandou o assistente fazer algo que você não pediu.

Nos três casos, recuse primeiro esse arquivo e pergunte por que ele era necessário. O resto você pode aceitar depois.

## Leia as linhas removidas antes das adicionadas

Linhas adicionadas agradam fácil, porque se explicam sozinhas. É nas linhas removidas que um comportamento desaparece. Para cada linha removida, diga o que ela fazia e descubra onde isso acontece agora. Se não achar, você encontrou um erro ou uma faxina que ninguém pediu.

Olhe duas vezes para verificações removidas, tratamento de erros removido e testes removidos. Um teste apagado porque falhava é um dos jeitos mais comuns de uma mudança errada parecer pronta.

## Confira cinco coisas no código adicionado

1. **Limites.** O que acontece com um valor vazio, um valor muito longo e um valor ausente?
2. **Nomes que não existem.** Às vezes os modelos chamam uma função ou opção que soa certa, mas não existe. O seu editor ou o verificador de tipos as encontra mais rápido do que os seus olhos.
3. **Erros que somem.** Procure um bloco `catch` que devolve um valor normal ou um valor padrão que esconde uma falha.
4. **Novas dependências.** Cada uma é código de um estranho. Confira como o nome está escrito e se você precisava dela.
5. **Cópias.** Talvez o projeto já tenha uma função para isso. Peça ao assistente que procure.

## Deixe uma máquina conferir o que uma máquina consegue

Rode o verificador de tipos e os testes depois que uma mudança for gravada, e leia você mesmo as últimas linhas da saída. “Todos os testes passam” em uma mensagem é uma frase, não um resultado. Se o assistente adicionou um teste, quebre o código novo de propósito uma vez e confirme que o teste falha.

## Como isso funciona no Kloster

Nos modos Editar e Agente, cada arquivo mudado aparece como uma linha na conversa. Abra a linha para ver a diferença com os números das linhas. Em uma janela larga, a diferença fica ao lado da conversa. Partes longas sem mudanças ficam recolhidas, e ali está escrito quantas linhas estão escondidas.

Depois vêm dois passos separados, a menos que você tenha ligado o piloto automático para a tarefa:

1. **Aprovar mudança** registra a sua decisão. O arquivo no disco ainda é o antigo.
2. **Gravar no arquivo** muda o arquivo.

O segundo passo existe para você poder aprovar vários arquivos, pensar de novo e ainda parar. Antes de gravar, o aplicativo compara o arquivo com a versão de que a diferença foi feita. Se você ou outro programa editou o arquivo nesse meio-tempo, ele se recusa a gravar, e a sua própria edição não é sobrescrita.

Se você recusar uma mudança, diga o motivo quando pedir de novo. Uma nova execução nos modos Editar ou Agente parte só da sua nova mensagem, então repita a tarefa e acrescente o motivo: “A verificação do e-mail fica em `validate.ts`, já temos uma lá.”

## Quando parar de revisar e começar de novo

Se você pediu três correções e a diferença continua crescendo, recuse tudo. Reescreva a tarefa com o que aprendeu: o arquivo que ela deve tocar, a função que deve usar e o resultado que você quer ver. Um segundo começo costuma ser mais rápido do que um quarto conserto.
