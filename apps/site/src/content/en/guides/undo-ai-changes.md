---
title: An AI deleted or broke my files. How do I get them back?
description: Stop, look, and restore. Git commands for deleted files, lost commits, and lost changes, and what to do without Git.
---

An assistant deleted a file, wrote over your work, or ran a command that reset the project. Most of this can be undone if you act calmly and in the right order. Start with the first section, even if you are in a hurry.

## Stop before you repair

1. Stop the assistant. Do not ask it to fix what it just broke, because every new step can overwrite something that could still be saved.
2. Do not close your editor. An open file can still hold the old text, and **Undo** may bring it back.
3. Copy the whole project folder to another place, including the hidden `.git` folder. Now you can try things without fear.

Then look at what happened:

```bash
git status
git diff
```

If Git answers that this is not a repository, go to the section about files without Git.

## A file is changed or deleted, and you had committed it

This brings back one file as it was in your last commit:

```bash
git restore --source=HEAD --staged --worktree -- src/cart.ts
```

It also works when the file was deleted. Be careful: it throws away everything in that file since the last commit, your own edits too. If you want to keep a part, copy the file first.

Do not start with `git reset --hard` or `git clean`. The first one throws away all changes that were not committed. The second one deletes files that Git does not know, and Git cannot bring those back.

## Commits are gone

After a wrong `git reset --hard`, the commits are usually still there. Git keeps a diary of where you were:

```bash
git reflog
```

Find the last good line, for example `HEAD@{1}`, and give it a name:

```bash
git branch rescue "HEAD@{1}"
```

Your old state is now in the branch `rescue`. Nothing else has changed, so you can look at it first. Git normally keeps lost commits in this diary for at least 30 days, but only on the computer where they were made.

## You had added the file but not committed it

If the file went through `git add` once, Git has a copy without a name:

```bash
git fsck --lost-found
```

Look in the folder `.git/lost-found/other`. The files there have long numbers instead of names, so search in them for a line that you remember.

## The file was never in Git

- **Your editor.** VS Code keeps a local history: open the file, or a new one with the same name, and look at **Timeline**. JetBrains programs have **Local History**.
- **The bin.** Look there, but a file deleted by a command usually does not go through it.
- **Backups.** File History in Windows, Time Machine in macOS, or the older versions in your cloud folder.
- **The conversation.** If the assistant read the file, its text may still stand there.

If nothing helps and the file is important, stop using that disk, and try a recovery program from another one.

## Make the next time boring

1. Commit before every task, even unfinished work.
2. Let the assistant work in its own branch.
3. Send your work to a remote repository often. A deleted project folder takes its Git history with it.
4. Approve commands one at a time, and [read them first](/guides/check-a-command/). Deleting is done by commands more often than by edits.
5. Never give an assistant the password of a live database.

## How this works in Kloster

In Kloster AI Studio, the assistant only proposes. You see the diff, approve it, and then write it to the file in a second step. If the file changed in the meantime, the app refuses to write. Commands also wait for your approval.

If you change your mind after writing, open the change and choose **Undo this change**. The file goes back to how it was before the task, but only if nobody has changed it since.

There are limits that you should know. Undo covers the files that the app wrote, not what a command did. An approved command runs with your rights and can delete files, so Git is still your safety net. And in [Autopilot](/guides/ask-edit-or-agent/), the app does not ask you at all, so use it only in a project where everything is committed.
