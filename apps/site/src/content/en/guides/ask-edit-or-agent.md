---
title: Choose between Ask, Edit, and Agent
description: What the model can see and propose in each mode, and which one fits your task.
---

Kloster AI Studio has three ways to work with a model. They differ in what the model can see and what it can propose. In all three, your files stay as they are until you decide otherwise.

## Ask: questions about code

Ask is a conversation. The model sees your messages and the files that you attach, and it answers with text. It cannot search your project, change a file, or propose a command.

Use it to:

- understand a function or an error message
- compare two ways to solve a problem
- get a second opinion on code that you wrote

You can attach up to four text files from the project, each up to 32 KB. The model gets a copy from the moment you attach them. If you edit the file later, attach it again. In Edit and Agent mode, an attachment is a pointer: the model gets the name and reads the file itself.

## Edit: one focused change

In Edit mode the model can also look around. It can list files, search, and read parts of files inside the project folder. Then it proposes changes, and it can propose a command such as a test run.

A run in this mode is short: up to ten rounds with the model and 40 tool calls. That suits work that you could describe in one sentence:

- "Add a loading state to the orders page."
- "Rename this option and update every place that uses it."

## Agent: work with several steps

Agent mode has the same tools and more room: up to 25 rounds and 100 tool calls. The model starts with a short plan, which you can read under **Details** in the conversation.

Use it when the model has to find something out before it can start:

- "Find out why this test fails on Windows and fix it."
- "Move the date helpers into one file and keep all imports working."

## Which one to choose

| You want to                                     | Mode  |
| ----------------------------------------------- | ----- |
| Understand something                            | Ask   |
| Change something, and you know where            | Edit  |
| Change something, and the model must look first | Agent |

If you are not sure, start with Ask. It uses the fewest tokens, and the answer often tells you how to write the task for the other two.

## What happens when you send

In Ask mode, the answer appears word by word and you can stop it at any time. A stopped or failed answer has a **Try again** button. An answer that reached its length limit says so and has a **Continue the answer** button.

In Edit and Agent mode, the run appears in the conversation. When it needs a decision, you see a list with every proposed file and command. Each one takes two steps: you approve it, and then **Write to file** or **Run command** does the work. When nothing is left to decide, **Continue** hands the results back to the model.

A run that uses up its rounds or tool calls pauses. The app tells you how many more **Continue** allows, and you decide whether the work so far is worth it.

You can close the app while a run is waiting. The next time you open it, Home lists the task under **Waiting for you**.

## What it costs

There is no Kloster account and no Kloster fee in version 0.1.0. You connect your own key, and your provider charges you for tokens at its own prices. Reading many files uses many tokens, so a precise task is also a cheaper one.
