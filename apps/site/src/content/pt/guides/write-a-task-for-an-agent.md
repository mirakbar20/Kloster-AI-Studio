---
title: Escreva uma tarefa que um agente de IA consiga terminar
description: Quatro informações que toda tarefa precisa, de que tamanho ela deve ser e quando começar de novo.
---

Um agente que trabalha em vários passos consegue fazer um trabalho surpreendente a partir de uma só mensagem. Também pode gastar todos os passos na coisa errada. A diferença está quase sempre na mensagem. Você não precisa de palavras especiais, mas quatro informações ajudam sempre.

## Diga onde, o quê, como conferir e o que deixar em paz

Compare estas duas tarefas:

> Melhore o formulário de login.

> Em `src/auth/login-form.ts`, mostre um erro quando o e-mail for inválido ou a senha estiver vazia. Use a função `isEmail` que já temos. Não mude o código de rede. Rode os testes em `src/auth` no fim.

A segunda é mais longa, mas elimina quatro palpites: qual arquivo, o que quer dizer “melhorar”, se é para escrever uma função nova e quando o trabalho está pronto.

- **Onde.** Diga o arquivo ou a pasta. Se não souber, diga isso e peça primeiro: “Descubra onde o total é calculado e me conte antes de mudar qualquer coisa.”
- **O quê.** Descreva o resultado que uma pessoa ou um teste veria, não o código que você imagina.
- **Como conferir.** Diga um comando ou descreva um caso: “Um pedido sem itens deve mostrar 0,00.”
- **O que deixar em paz.** Uma linha poupa você de uma mudança que também renomeia as suas variáveis.

## Mantenha pequena o bastante para revisar

O tamanho certo não é o que o agente consegue fazer. É o que você consegue ler com atenção. Se espera mais de uns cinco arquivos ou duzentas linhas mudadas, divida a tarefa. Bons lugares para dividir:

1. Peça primeiro um plano, com os arquivos que ele mexeria. Corrija o plano, isso custa pouco.
2. Depois mova código sem mudar o comportamento.
3. Depois mude o comportamento.

Mover código e mudar comportamento na mesma mudança é difícil de revisar, porque cada linha parece nova.

## Dê o motivo

“Pedidos acima de 1.000 precisam de uma segunda confirmação, porque o suporte recebe pedidos de reembolso por erros de digitação” permite que o modelo escolha bem quando encontra um caso que você esqueceu. Sem o motivo, ele segue a tarefa ao pé da letra e para por aí.

## Ponha os fatos na tarefa, não na sua cabeça

O agente não sabe que o servidor de testes é lento, que o `utils-old.ts` vai ser apagado em breve ou que o design mudou na segunda-feira. Se uma pessoa nova na equipe precisaria saber, escreva. Fatos que valem sempre devem ficar em um arquivo do projeto, para você escrever só uma vez.

## Continuar ou começar de novo

Em uma conversa longa, as mensagens antigas ocupam espaço no que o modelo consegue ler e o puxam de volta para a tarefa anterior. Escolha **Nova tarefa** quando o assunto mudar.

Se uma execução der errado, não discuta muito com ela. Recuse as mudanças, acrescente à primeira mensagem o que faltava e envie de novo.

## Como isso funciona no Kloster

O modo Agente tem um limite para cada execução: até 25 rodadas com o modelo e até 100 chamadas de ferramentas, como ler um arquivo ou pesquisar. O modo Editar é menor, com dez rodadas e 40 chamadas de ferramentas. No limite, a execução faz uma pausa, e você pode deixá-la continuar. Quando uma execução precisa de você, ela para e espera. As mudanças e os comandos ficam na conversa, mesmo depois de fechar o aplicativo, e **Continuar** retoma dali.

Cada execução começa pela mensagem que você envia com ela e não lê a conversa anterior. Então escreva cada tarefa de modo que ela se explique sozinha, até a segunda na mesma conversa.

Os limites são de propósito. Cada rodada custa tokens, e uma tarefa que não cabe muitas vezes deveria ter sido duas.
