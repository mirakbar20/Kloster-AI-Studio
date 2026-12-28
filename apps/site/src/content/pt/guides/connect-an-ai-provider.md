---
title: Conecte o seu próprio provedor de IA
description: Adicione uma chave da OpenAI, Anthropic, Gemini ou OpenRouter, ou use um modelo no seu próprio computador.
---

O Kloster AI Studio não vem com um modelo. Você conecta um provedor com a sua própria chave, e o aplicativo fala com ele direto do seu computador. Não há um servidor do Kloster no meio.

## Do que você precisa

Uma destas coisas:

- uma chave para a API da **OpenAI**, da **Anthropic** ou do **Google Gemini**
- uma chave do **OpenRouter**, um serviço que passa os seus pedidos a modelos de muitas empresas
- o **Ollama**, um programa gratuito que roda modelos no seu próprio computador, sem chave
- o endereço de um servidor **compatível com a API da OpenAI**, com ou sem chave

Uma chave de API não é a mesma coisa que a assinatura de um site de chat. Você a cria no console de desenvolvedor do provedor, e o uso é cobrado à parte. Defina lá um limite mensal de gastos antes de começar. É a proteção mais simples contra surpresas.

Crie a chave em uma destas páginas e copie na hora, porque a maioria dos provedores mostra a chave só uma vez:

- [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys) para o Claude
- [platform.openai.com/api-keys](https://platform.openai.com/api-keys) para os modelos por trás do ChatGPT
- [aistudio.google.com/apikey](https://aistudio.google.com/apikey) para o Gemini
- [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) para o OpenRouter

## Adicione a chave

Na primeira vez, o aplicativo pede uma pasta de projeto e depois a chave. Mais tarde, você faz o mesmo nas configurações:

1. Abra **Configurações** e encontre **Modelos e chaves**.
2. Cole a chave do seu provedor e escolha **Conectar**. O aplicativo pede ao provedor a lista de modelos dele. Se isso funcionar, a chave funciona.
3. Abra **Modelos** logo abaixo para enviar uma pergunta de teste a um modelo.
4. Escolha o modelo no campo de mensagem, no Início ou em uma tarefa.

A lista de modelos vem do provedor, então modelos novos aparecem sem uma atualização do aplicativo. Um modelo da lista ainda pode recusar um recurso. Se um modelo não aceita ferramentas, os modos Editar e Agente passam para um formato mais simples.

## Uma chave para muitos modelos

Escolha OpenRouter e depois **Entrar com OpenRouter**. O seu navegador abre, você permite o acesso lá, e o aplicativo guarda a chave sozinho. Você também pode colar uma chave.

Com o OpenRouter, você paga uma só empresa e escolhe entre centenas de modelos. No aplicativo, a lista é organizada por empresa, e os modelos gratuitos ficam no topo.

Alguns modelos podem pensar por mais ou menos tempo. Para eles, um menu com níveis de baixo a máximo aparece ao lado do modelo. Um nível mais alto ajuda em tarefas difíceis, mas a resposta demora mais e custa mais.

- Os modelos gratuitos têm um limite diário. Em dezembro de 2026, eram 50 pedidos por dia para uma conta que não comprou créditos. Uma tarefa no modo Agente faz um pedido a cada passo, então uma tarefa longa pode gastar o limite.
- O seu código vai para o OpenRouter e de lá para a empresa que opera o modelo. É uma empresa a mais do que com a sua própria chave da Anthropic, da OpenAI ou do Google. Leia as regras das duas, principalmente nos modelos gratuitos.

## Modelos no seu próprio computador

O [Ollama](https://ollama.com/download) roda modelos no seu computador. Abra-o, baixe um modelo que saiba usar ferramentas e depois escolha Ollama no aplicativo e **Encontrar meus modelos**. Não há chave nem nada a pagar, e os seus prompts não saem do computador. Os modelos que o Ollama roda nos servidores dele não aparecem.

Espere menos do que dos modelos grandes. Um modelo pequeno erra mais, uma tarefa pode levar minutos, e uma tarefa longa precisa de mais memória.

## Onde a chave fica

A chave vai para o cofre de senhas do seu sistema operacional: o Gerenciador de Credenciais no Windows, as Chaves no macOS e o Secret Service no Linux. Ela não é escrita no banco de dados, nas configurações nem nos registros do aplicativo. Depois de guardar, o aplicativo não consegue mais mostrá-la. Para trocá-la, cole uma nova.

No Linux, um serviço de senhas como o GNOME Keyring precisa estar funcionando. Sem ele, o aplicativo não consegue guardar uma chave e avisa você.

## Use o seu próprio servidor

Escolha **Outro**. Para DeepSeek, Qwen, Kimi, GLM, Grok, Mistral, Groq e LM Studio, o endereço já está pronto na lista. Para qualquer outro servidor compatível com a API da OpenAI, digite você mesmo. Só um servidor desse tipo pode estar conectado por vez. As regras para o endereço são rígidas de propósito:

- `http` simples é aceito para este computador, por exemplo `http://localhost:1234/v1`.
- Para outro computador da sua rede privada, `http` simples só funciona sem chave.
- Todo o resto precisa de `https`.
- Se você mudar o endereço do servidor, a chave guardada é removida. Uma chave pertence ao servidor para o qual você a digitou, então é preciso colá-la de novo.

Com um modelo no seu próprio computador, os seus prompts não saem dele.

## Se não funcionar

**O teste diz que a chave não é aceita.** Veja se falta um caractere no começo ou no fim e se a chave é do provedor que você escolheu. Alguns provedores também pedem uma forma de pagamento antes que uma chave nova funcione.

**A lista de modelos está vazia.** O seu servidor talvez não ofereça uma. Procure na documentação dele o endereço dos modelos.

**Ontem funcionava.** Veja primeiro o seu uso e o seu limite de gastos no console do provedor.

**A conexão falha no trabalho.** A rede de uma empresa pode bloquear o endereço. O aplicativo não segue redirecionamentos, então uma página de login da rede também parece uma conexão com falha.
