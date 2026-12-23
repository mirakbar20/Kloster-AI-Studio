---
title: Keep passwords and keys out of AI prompts
description: Where secrets slip into a prompt, how to set up a project so they do not, and what to do if one got out.
---

Everything that you send to an AI model leaves your computer. The provider receives it and stores it for as long as its terms say. That is fine for most code. It is not fine for a password, and secrets travel in prompts more often than people expect, usually by accident.

## Where they slip in

- **Attached files.** You attach a config file to ask about one setting. The database password is four lines lower.
- **Terminal output.** You paste an error. Above the error, the tool printed its whole environment.
- **Logs.** Request logs often contain session tokens in headers or web addresses.
- **Connection strings.** `postgres://app:hunter2@db.example.com/shop` looks like an address, but it contains a password.
- **Tests and examples.** Someone used a real key "just for now" two years ago.

An assistant that reads files by itself adds one more way: it may open a file with secrets because the file looked relevant.

## Set up the project so that it is hard to leak

1. Keep secrets in files with standard names, such as `.env`, `*.pem`, and `credentials.json`. Tools know these names and can skip them.
2. Commit an example file without real values. `.env.example` tells people and assistants which settings exist, so nobody needs to open the real one.
3. Read secrets from the environment in code. Then a source file is always safe to share.
4. Add the real files to `.gitignore` on the first day, not after the first mistake.

## Clean text before you paste it

Read it from top to bottom once and look for long random strings, the words `key`, `token`, `secret`, and `password`, and anything after a colon in a web address. Replace the value but keep the shape:

```text
Authorization: Bearer [removed]
postgres://app:[removed]@db.example.com/shop
```

The model needs the shape to help you. It never needs the value.

## If a secret did leave

Deleting the chat does not take it back. Treat the secret as public:

1. Create a new one and put it into use.
2. Switch the old one off at the service that issued it.
3. Look at that service's activity log for the time in between.
4. Find out how it got into the prompt, and close that way.

Do these in this order. Finding out who is at fault can wait. The old key cannot.

## How this works in Kloster

Files that usually hold secrets are hidden from the file tree and cannot be previewed, attached, or read by the assistant. The list covers `.env` files, private keys, cloud and package manager credentials, password databases, Terraform state, and backup copies of all of these. Files that end in `.example` stay visible.

Command output is searched for common token formats, and matches are removed before the text is saved or sent. This catches known formats only. A password that looks like an ordinary word will pass, so the reading advice above still applies.

Your own provider key is kept in the credential store of your operating system. The app never shows it again after you save it.
