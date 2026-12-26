---
title: Connect your own AI provider
description: Add a key for OpenAI, Anthropic, Gemini, or OpenRouter, or use a model on your own computer.
---

Kloster AI Studio does not come with a model. You connect a provider with your own key, and the app talks to that provider directly from your computer. There is no Kloster server in between.

## What you need

One of these:

- a key for the **OpenAI**, **Anthropic**, or **Google Gemini** API
- a key for **OpenRouter**, a service that passes your requests on to models of many companies
- **Ollama**, a free program that runs models on your own computer, without a key
- the address of a server that is **compatible with the OpenAI API**, with or without a key

An API key is not the same as a subscription to a chat website. You create it in the provider's developer console, and usage is billed separately. Set a monthly spending limit there before you start. It is the simplest protection against surprises.

Create the key on one of these pages, and copy it at once, because most providers show it only one time:

- [platform.claude.com/settings/keys](https://platform.claude.com/settings/keys) for Claude
- [platform.openai.com/api-keys](https://platform.openai.com/api-keys) for the models behind ChatGPT
- [aistudio.google.com/apikey](https://aistudio.google.com/apikey) for Gemini
- [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) for OpenRouter

## Add the key

The first time you start the app, it asks for a project folder and then for the key. Later, you do the same in the settings:

1. Open **Settings** and find **Models and keys**.
2. Paste the key for your provider and choose **Connect**. The app asks the provider for its list of models. If that works, the key works.
3. Open **Models** below it to send a test question to one model.
4. Choose the model in the message box, on Home or in a task.

The model list comes from the provider, so new models appear without an update of the app. A model on the list can still refuse a feature. If a model does not accept tools, Edit and Agent mode fall back to a simpler format.

## One key for many models

Choose OpenRouter and then **Sign in with OpenRouter**. Your browser opens, you allow access there, and the app saves the key by itself. You can also paste a key.

With OpenRouter, you pay one company and choose among hundreds of models. In the app, the list is sorted by company, and the free models are at the top.

Some models can think for a shorter or a longer time. For them, a menu with levels from low to maximum appears next to the model. A higher level helps with hard tasks, but the answer takes longer and costs more.

- Free models have a daily limit. In December 2026, it was 50 requests a day for an account that has not bought credits. An agent task sends a request for every step, so a longer task can use up the limit.
- Your code goes to OpenRouter and from there to the company that runs the model. That is one more company than with a key of your own from Anthropic, OpenAI, or Google. Read the rules of both, above all for free models.

## Models on your own computer

[Ollama](https://ollama.com/download) runs models on your computer. Start it, download a model that can use tools, then choose Ollama in the app and **Find my models**. There is no key and nothing to pay, and your prompts do not leave the computer. Models that Ollama runs on its own servers are not shown.

Expect less than from the large models. A small model makes more mistakes, a task can take minutes, and a long task needs more memory.

## Where the key is kept

The key goes to the credential store of your operating system: Credential Manager on Windows, Keychain on macOS, and Secret Service on Linux. It is not written to the app's database, its settings, or its logs. After you save it, the app cannot show it to you again. To change it, paste a new one.

On Linux, a password service such as GNOME Keyring has to run. Without it, the app cannot keep a key and tells you so.

## Use your own server

Choose **Other**. For DeepSeek, Qwen, Kimi, GLM, Grok, Mistral, Groq, and LM Studio, the address is ready in the list. For any other server that is compatible with the OpenAI API, enter it yourself. One such server can be connected at a time. The rules for the address are strict on purpose:

- Plain `http` is accepted for this computer, for example `http://localhost:1234/v1`.
- For another computer in your private network, plain `http` works only without a key.
- Everything else needs `https`.
- If you change the server address, the saved key is removed. A key belongs to the server that you entered it for, so you have to paste it again.

With a model on your own computer, your prompts do not leave it.

## If it does not work

**The test says that the key is not accepted.** Check for a missing character at the start or end, and check that the key belongs to the provider you chose. Some providers also need a payment method before a new key works.

**The list of models is empty.** Your server may not offer a list. Look in its documentation for the models address.

**It worked yesterday.** Look at your usage and your spending limit in the provider's console first.

**The connection fails at work.** A company network may block the address. The app does not follow redirects, so a sign-in page of the network also looks like a failed connection.
