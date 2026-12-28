---
title: Choose between Ask, Edit, and Agent
description: What the model can see and propose in each mode, and which one fits your task.
---

Kloster AI Studio has three ways to work with a model. They differ in what the model can see and what it can propose. In all three, your files stay as they are until you decide otherwise, unless you turn on Autopilot.

## Ask: questions about code

Ask is a conversation. The model sees your messages and the files that you attach, and it answers with text. It cannot search your project, change a file, or propose a command.

Use it to:

- understand a function or an error message
- compare two ways to solve a problem
- get a second opinion on code that you wrote

You can attach up to four text files from the project, each up to 32 KB. The model gets a copy from the moment you attach them. If you edit the file later, attach it again. In Edit and Agent mode, an attachment is a pointer: the model gets the name and reads the file itself.

You can also attach a picture in PNG, JPEG, or WebP, up to 3 MB, or paste one with `Ctrl+V` (`Cmd+V` on a Mac). In all modes the model gets the picture itself. Not every model can see pictures. If the provider says that yours cannot, the app tells you.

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

## MCP servers and skills

In Edit and Agent mode you can give the model more to work with. Both are in **Settings** and empty at first.

- An **MCP server** offers extra tools, for example for a browser, a database, or GitHub. Each action waits for your approval like a command. Kloster cannot undo what a server did.
- A **skill** is an instruction for one kind of work, such as reviewing code. The model reads it when it fits the task. You can write one or add a folder with a `SKILL.md`.

## Pages on the web

In Edit and Agent mode the model can ask to read a public page, for example documentation. You see the whole address first and approve it like a command. The app then opens the page without your sign-ins and gives its text to the model. Addresses inside your own network are refused. The model cannot search the web on its own. For that, add an MCP server.

## Rules for your project

Write down how you want work to be done in a file called `AGENTS.md` or `CLAUDE.md` in the main folder of the project, for example how to run the tests. The app gives it to the model in all three modes. If both files exist, it uses `AGENTS.md`. The rules cannot remove your approval.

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

Did you change your mind about a change that was written? **Undo this change** brings the file back to how it was before the task. If someone changed the file since then, it stays as it is.

## Autopilot: without asking at every step

Autopilot is a switch below the message box. It is off until you turn it on and accept the risk. While it is on, the app approves and carries out every proposed file change, command, and action of an MCP server by itself, without the second dialog of your system, and hands the results back to the model. It also reads the pages that the model asks for.

It works only in the task that you turned it on for, and only while that task is open on the screen. It turns off when a change or a command fails, when you stop a command, when a result is unknown, and when you close the app. When the rounds or tool calls are used up, it waits for you.

Commands are not limited to the project folder. Use Autopilot only in a project that you trust, with your work saved in Git or in another copy.

## What it costs

The app is free. With your own key, you need no account, and your provider charges you for tokens at its own prices. Reading many files uses many tokens, so a precise task is also a cheaper one.
