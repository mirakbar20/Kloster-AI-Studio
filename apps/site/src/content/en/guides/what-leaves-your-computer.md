---
title: See what leaves your computer
description: Which data Kloster keeps on your computer, what it sends to your AI provider, and how to delete it.
---

Kloster AI Studio runs on your computer and stores its data there. Some data has to leave, because the model runs somewhere else. This page lists both sides, so that you can decide which projects to use it for.

## What stays on your computer

- **Your project files.** The app reads them from the folder you chose. It does not upload or copy the project.
- **Chats, runs, and command output.** They are kept in one database file, `kloster.db`, in your user profile. Attached pictures are in it too.
- **Your provider keys and the keys for MCP servers.** They are in the credential store of your operating system.
- **Your MCP servers and skills.** The list of servers and a copy of each skill are in the same database.
- **Your settings,** such as the language of the app.

- **A short list of problems.** When something fails, the app notes the time, its version, and a code, but no code from your project, no keys, and no messages. It keeps at most 50 entries for 30 days.
- **A copy of the database from before an update,** when the update changes the database. The app deletes it when it starts after 30 days.

{{#accounts-only}}You can make a Kloster account, but nothing in the app needs it. If you do, our server gets your email address and your IP address, and never your tasks, files, or keys.{{/accounts-only}}{{#no-accounts}}There is no Kloster account.{{/no-accounts}} The app sends no usage statistics and no crash reports. If you want help, open **Settings**, then **Help**. Under **Report a problem**, read the text, then copy it or choose **Write an email**, which puts it into your mail program. Nothing leaves until you send it.

## What goes to your provider

When you send a message, the app sends this to the provider you chose:

- in Ask mode, your message, the earlier messages of the conversation, and copies of the files that you attached
- in Edit and Agent mode, your message, the names of the files that you attached, the project's name, a list of its top-level files, and every part of a file that the model asked to read
- the results of your decisions: which changes were applied, and the output of commands that you or Autopilot ran
- in Edit and Agent mode, the names, descriptions, and tools of the MCP servers and skills that are turned on, the skills that the model reads, and the answers of the servers
- in Edit and Agent mode, notes that the model made for itself in earlier rounds of the same run. Most providers send them in a form that only they can read, and they expect them back. The app keeps them in its database until the run ends and then deletes them.
- the pictures that you attached, and the rules from `AGENTS.md` or `CLAUDE.md` in your project
- in Edit and Agent mode, the text of the pages on the web that you or Autopilot allowed

This data goes to the address in your provider settings. What happens to it after that is up to the provider. Read its terms for two things: how long prompts are stored, and whether they are used for training. The rules for API use are often different from the rules for the chat website of the same company. With an OpenRouter key, the data goes to OpenRouter and from there to the company that runs the model you chose.

## What MCP servers get

There are none until you add one in **Settings**, under **MCP servers**. The model can then ask for an action of the server, such as a search or a new issue. You see the server, the action, and all the data before anything is sent. Autopilot sends it without asking.

A server on the internet gets that data, the keys that you entered for it, and your IP address. A server on your computer is a program with all your user rights: it can read files and use the network on its own, and Kloster does not limit it. Add only servers that you trust, and remove the ones that you no longer use.

## What websites get

In Edit and Agent mode the model can ask to read a page on the web. You see the whole address before anything is sent. Autopilot opens it without asking. The site gets the address, your IP address, and the name and version of the app, but no cookies and no sign-ins. An address can carry words from your project, so read it to the end.

## What GitHub sees

An app from our installer asks GitHub whether there is a new version: when it opens, and every 12 hours. The request does not contain your version, your system, or anything about you. Like any web server, GitHub sees your IP address. If you press "Update and restart", the app downloads the new version from GitHub. It installs nothing on its own.

You can turn the search off in Settings, under Updates. A copy that you built from the source code never searches.

## What happens with links

A link in an answer opens in your browser, but only after you allow it. First your system shows the site and the whole address. Read it: a model could put a part of your project into the address, and the site would receive it.

## What is held back

Files that usually hold secrets are not shown to the model and cannot be attached. Known token formats are removed from command output. Both are safety nets with holes. [Keep passwords and keys out of AI prompts](/guides/keep-secrets-out-of-prompts/) explains what they miss.

## Where the database is

| System  | Folder                                            |
| ------- | ------------------------------------------------- |
| Windows | `%APPDATA%\ai.kloster.studio`                     |
| macOS   | `~/Library/Application Support/ai.kloster.studio` |
| Linux   | `~/.local/share/ai.kloster.studio`                |

**The database is encrypted** from version 0.2.5. Its key is kept in the password store of your system. You can save a recovery file in **Settings → Safety**: without it or the key, the history cannot be opened, for example after a new installation of the system. Keep that file apart and show it to nobody. Encryption does not stop other programs that run under your user account, because they can ask the password store too. On a computer without a password store, which happens on Linux, the database stays readable and **Settings → Safety** says so. Disk encryption, such as BitLocker or FileVault, is still worth switching on.

## Delete your data

- To delete one task with its messages, open it and choose the bin next to its title. If the app was updated in the last 30 days, the copy from before the update can still hold the task. It is the file `kloster-before-update.db` in the folder above, and you can delete it.
- To delete the list of problems, choose **Clear the list** in the settings, under **Help**.
- To delete everything, close the app and delete the folder above. Then remove the entries that start with `ai.kloster.studio` from your system's credential store.

Deleting local data does not delete what a provider has stored. Use the provider's own tools for that.

## Before you use it for work

Ask who owns the code and whether you may send parts of it to the provider that you want to use. Many companies have a list of allowed providers. If yours allows none, a model on your own computer is an option: with a local server, prompts do not leave the machine.
