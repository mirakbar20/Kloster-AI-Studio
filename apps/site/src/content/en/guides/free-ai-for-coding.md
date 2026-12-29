---
title: How to use AI for coding for free
description: Free models, a free API level, and models on your own computer. Their limits, what happens to your code, and which one to pick.
---

You can get real help with code without paying for a subscription. There are three honest ways to do it, and each has a price that is not money: a daily limit, your data, or the work of your own computer. This guide compares them, with the limits as they were in December 2026.

## Three ways that cost nothing

- **Free models in OpenRouter.** One account opens many models, and some of them are free, with a daily limit.
- **The free level of the Gemini API.** Google gives some of its models away within limits.
- **A model on your own computer.** No limit and no account, but you need enough memory.

A free account on a chat website is something else. It lets you talk to a model in the browser. It does not give you an API key, and a coding program needs a key to work with your files.

## Free models in OpenRouter

The names of free models end in `:free`. The [limits](https://openrouter.ai/docs/api-reference/limits) depend on whether you ever bought credits:

- An account that bought less than 10 credits gets 50 requests a day to free models.
- An account that bought 10 credits or more gets 1,000 requests a day. One credit is one US dollar.
- Both get at most 20 requests a minute.

Keep your balance above zero. With a negative balance, even free models can refuse to answer.

Look at the privacy settings before your first task. OpenRouter passes your text to the company that runs the model, and some companies may train on it. You can switch that off, separately for free and for paid models. Fewer free models may be left after that.

## The free level of Gemini

Google offers a [free level](https://aistudio.google.com/docs/pricing) for some models. The limits belong to your project, not to one key, and you can see them in [AI Studio](https://aistudio.google.com/rate-limit). The daily count starts again at midnight Pacific time.

Read two lines of the [terms](https://aistudio.google.com/docs/terms) first. You have to be 18 or older to use the API. And on the free level, Google uses what you send to improve its products, and people may read it. Google itself asks you not to send anything confidential there. On the paid level, it does not use your prompts for that.

## What a request is, and why 50 run out

One question in a chat is one request. An assistant that works in steps is different: it reads a file, searches, reads another file, and proposes a change. Every step is a request. A task with ten steps uses ten of your 50, so an afternoon of work can end after five tasks.

Four habits make a limit last longer:

1. Ask first, change later. One good question about the code saves many wrong steps.
2. Name the file. "Look in `src/cart.ts`" saves the search.
3. Give one task at a time, and say what the result should be.
4. Start a new task for a new subject. A long conversation is sent again with every step.

## Which one to pick

- **To try it today:** a free model in OpenRouter. It takes a few minutes and works on a weak computer.
- **For private code:** a model on your own computer. Read [how to run one](/guides/run-ai-coding-locally/).
- **For work every day:** a paid key with a monthly spending limit. You pay for what you use, and strong models make fewer mistakes than small free ones.

Free models come and go. If one disappears or answers slowly, choose another one from the list.

## How this works in Kloster

Kloster AI Studio is a free app for Windows, macOS, and Linux. It has no model of its own, so you connect one of the three above:

- For OpenRouter, choose **Sign in with OpenRouter**. Free models stand at the top of the list.
- For Gemini, paste your key.
- For Ollama, start it and choose **Find my models**. No key is needed.

Requests go straight from your computer to the company you chose, without a Kloster server in between. The steps are in [Connect an AI provider](/guides/connect-an-ai-provider/).
