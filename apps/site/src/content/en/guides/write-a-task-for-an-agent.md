---
title: Write a task that an AI agent can finish
description: Four facts that every task needs, how small a task should be, and when to start over.
---

An agent that works in several steps can finish a surprising amount of work from one message. It can also spend all of its steps on the wrong thing. The difference is mostly in the message. You do not need special words, but four facts help every time.

## Say where, what, how you will check it, and what to leave alone

Compare these two tasks:

> Improve the login form.

> In `src/auth/login-form.ts`, show an error when the email is not valid or the password is empty. Use the `isEmail` helper that we already have. Do not change the network code. Run the tests in `src/auth` at the end.

The second one is longer, but it removes four guesses: which file, what "improve" means, whether to write a new helper, and when the work is finished.

- **Where.** Name the file or folder. If you do not know it, say so and ask for that first: "Find where the total is calculated and tell me before you change anything."
- **What.** Describe the result that a user or a test would see, not the code that you imagine.
- **How to check it.** Name a command, or describe a case: "An order with no items should show 0.00."
- **What to leave alone.** One line saves you from a diff that also renames your variables.

## Make it small enough to review

The right size is not what the agent can do. It is what you can read with attention. If you expect more than about five files or two hundred changed lines, split the task. Good places to cut:

1. First ask for a plan, with the files it would touch. Correct the plan, which is cheap.
2. Then move code without changing behavior.
3. Then change behavior.

A move and a behavior change in one diff are hard to review, because every line looks new.

## Give the reason

"Orders over 1,000 need a second confirmation, because support gets refund requests for typing mistakes" lets the model choose sensibly when it meets a case that you forgot. Without the reason, it follows the letter of the task and stops there.

## Put facts in the task, not in your head

The agent does not know that the staging server is slow, that `utils-old.ts` is about to be deleted, or that the design changed on Monday. If a new colleague would need to know it, write it down. Facts that are always true belong in a file in the project, so that you write them once.

## Continue or start over

In a long conversation, old messages take up space in what the model can read, and they pull it back towards the earlier task. Choose **New task** when the subject changes.

If a run goes wrong, do not argue with it for long. Reject the changes, add the missing fact to the first message, and send it again.

## How this works in Kloster

Agent mode has a limit for each run: up to 25 rounds with the model and up to 100 tool calls, such as reading or searching a file. Edit mode is smaller, with ten rounds and 40 tool calls. At the limit, the run pauses and you can let it continue. When a run needs you, it stops and waits. The changes and commands stay in the conversation, also after you close the app, and **Continue** picks up from there.

Each run starts from the message that you send with it and does not read the earlier conversation. So write every task so that it stands alone, also the second one in the same conversation.

The limits are on purpose. Every round costs tokens, and a task that does not fit is often a task that should have been two.
