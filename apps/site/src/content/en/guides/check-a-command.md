---
title: Check a command before an AI runs it
description: How to read a proposed terminal command, spot a program inside a program, and find hidden characters.
---

When an AI assistant wants to run a command, it asks for more than a file change does. A file change can be read line by line and undone. A command can reach your network, your other folders, and your accounts, and some of what it does cannot be taken back. Here is how to read one before you say yes.

## Read the program first, then the arguments

The first word tells you how much power you are handing over. Three groups are useful:

- **It only looks.** `git status`, `git diff`, and `git log` print information about the project.
- **It runs your project's code.** `pnpm test`, `cargo build`, and `npm run lint` are normal requests, but they run whatever the project's scripts contain. If you did not write those scripts, open `package.json` and read the script before you approve.
- **It reaches outside.** `curl`, `docker`, `aws`, `git push`, and anything that installs a package talks to other computers or changes the system.

A command from the last group needs a reason that you can say in one sentence. If the reason is "the assistant wanted it", that is not enough.

## Watch for a command inside a command

The dangerous part is often not the first word. `env`, `xargs`, `time`, and `sudo` start another program that is named later in the line. Options such as `-c` and `-e` pass a whole program as text:

```text
python3 -c "import urllib.request; ..."
```

Treat text after `-c` or `-e` as a script that you have to read in full. If it is long, ask for it as a file instead. A file can be reviewed as a diff and stays in your history.

## Look for characters that hide

Text can contain characters that you cannot see: line breaks that push the rest of a command out of view, long runs of spaces, zero-width characters, and marks that reverse the reading direction. They are a known trick for making a harmful command look harmless.

Two habits help. Paste nothing from a web page into a terminal without reading it in a plain text editor first. And be careful with any tool that shortens a command with "…" when it asks for your approval, because the end of the line is where the surprise would be.

## Check where it runs and when it stops

A command that is safe in your project can be a disaster one folder higher, so check the working folder. Then ask how the command ends. A development server never does, so it is a poor choice for an assistant that is waiting for a result. Ask for a test or a build instead.

## How this works in Kloster

The assistant can only propose a command. The app then does the following:

- It shows the program and every argument in full, one per line. Nothing is shortened. Hidden characters appear as visible marks such as `[U+200B]` or `[40 spaces]`.
- It gives a low, medium, or high risk label. Low is a short list of read-only commands. The label is advice, not protection.
- It refuses shells such as `bash` and `cmd` as direct programs, also when they are started through `env` or `xargs`.
- When you approve, your operating system shows a second dialog with the same command. The page inside the app cannot press that button for you. Only [Autopilot](/guides/ask-edit-or-agent/) skips this dialog and your approval, after you turn it on for a task and accept the risk.
- After approval, nothing has run yet. **Run command** starts it, and it stops after two minutes at the latest.

## What approval does not give you

Commands are **not sandboxed**. An approved command runs with your user account, so it can read files outside the project and use the network. The app removes most environment variables first, which keeps many tokens out of reach, but it does not build a wall around the program.

If you would not type the command yourself, reject it. If you need to run something that you do not trust, use a virtual machine or a container that holds nothing you care about.
