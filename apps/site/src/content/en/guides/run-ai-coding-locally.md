---
title: Run an AI for coding on your own computer
description: What Ollama needs, which model fits your memory, why the context size matters, and what to expect from a small model.
---

A model on your own computer has no daily limit, costs nothing per request, and keeps your code at home. In return, your computer does the work, and the answers are weaker than those of the big paid models. This guide helps you choose a model that fits and avoid the most common mistake: a context that is too small.

## What you need

[Ollama](https://ollama.com/download) is a free program that downloads and runs models. What decides everything is memory. The whole model should fit into the memory of your graphics card. If it does not, a part of it runs on the processor. That works, but it is much slower.

The size of the download is a good first estimate. Add a few gigabytes for the text that the model has to keep in mind, and leave room for your editor and browser.

## Choose a model that can use tools

A coding assistant reads files and proposes changes through tools. A model that cannot use tools can only chat, so look for the `tools` mark on its page in the [Ollama library](https://ollama.com/search?c=tools). Some examples, with the sizes from December 2026:

- `qwen3:4b` is a 2.5 GB download. It fits almost everywhere and is good for short questions.
- `qwen3:8b` is 5.2 GB. It is a reasonable start for a card with 8 GB.
- `gpt-oss:20b` is 14 GB and needs a card with 16 GB or more to be quick.
- `qwen3-coder:30b` is 19 GB. It was made for code and wants 24 GB or more.

Names that end in `-cloud` do not run on your computer. Ollama runs them on its own servers, so your text leaves your computer.

## Start it and look at the split

```bash
ollama pull qwen3:8b
ollama run qwen3:8b
ollama ps
```

The first command downloads the model, and the second one opens a chat. While the model is loaded, run the third one in another terminal. The column `PROCESSOR` shows where the model works. `100% GPU` is what you want. If a large part is on the CPU, take a smaller model.

## The context: why it forgets your file

The context is everything that the model sees at once: your task, the files it read, and its own answers. On a card with less than 24 GB, Ollama starts with about 4,000 tokens. That is roughly one medium file. When the rest does not fit, the model does not complain. It just answers as if it had never seen the beginning.

[Ollama advises](https://docs.ollama.com/context-length) at least 64,000 tokens for coding tools. You can set the size in the settings of the Ollama app. A larger context needs more memory, so check the split again afterwards.

If your card is too small for that, give smaller tasks instead: one file, one change, and then a new task.

## What a small model does well

- Explain a function or an error message.
- Write a test for code that already works.
- Rename things and make simple changes in one file.
- Write a regular expression or a short script.

It does worse with a change across many files, with a rare library, and with long tasks of many steps. It also invents functions more often, so read [every change](/guides/review-an-ai-change/) and run your tests.

## Is it really private?

Ollama says that it does not see your prompts when a model runs on your computer. Two things can still send text out: a `-cloud` model, and a tool that you connect to your assistant, such as a web search. Without them, you can even pull out the network cable and go on working.

## How this works in Kloster

Start Ollama, choose it in Kloster AI Studio, and then **Find my models**. There is no key and no account.

The app sets the context itself. It starts at about 16,000 tokens and grows up to 131,000 when a task needs it, so you do not have to change anything in Ollama. When it grows, Ollama loads the model again, and that step takes longer. Models that Ollama runs on its own servers are not shown.

If you use LM Studio, choose **Other**. Its address is already in the list. More about both is in [Connect an AI provider](/guides/connect-an-ai-provider/).
