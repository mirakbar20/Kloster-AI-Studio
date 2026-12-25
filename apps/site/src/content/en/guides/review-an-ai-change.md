---
title: Review a code change that an AI wrote
description: An order to read in, five things to check, and when to throw the change away and start again.
---

A coding assistant can write forty lines in a few seconds. Reading them properly takes a few minutes, and that is the part that decides whether the change is good. This guide gives you an order to read in, so that you spend those minutes where mistakes are most likely.

## Start with the list of files, not the code

Before you read any line, look at which files changed and ask if you expected each one. You asked for a check on a login form. A change to the form is expected. A change to the build configuration is not, even if every line in it looks tidy.

Unexpected files usually mean one of three things:

- The task was unclear and the assistant widened it.
- The assistant met an error and changed something else to make the error go away.
- The project contains text that told the assistant to do something you did not ask for.

In all three cases, reject that file first and ask why it was needed. You can accept the rest later.

## Read removed lines before added lines

Added lines are easy to like, because they explain themselves. Removed lines are where behavior disappears. For each removed line, name what it did and find where that now happens. If you cannot find it, you have found either a bug or a cleanup that nobody asked for.

Look twice at removed checks, removed error handling, and removed tests. A test that was deleted because it failed is one of the most common ways for a wrong change to look finished.

## Check five things in the added code

1. **Edges.** What happens with an empty value, a very long value, and a missing value?
2. **Names that do not exist.** Models sometimes call a function or option that sounds right but is not there. Your editor or type checker finds these faster than your eyes do.
3. **Errors that vanish.** Look for a `catch` block that returns a normal value, or a default that hides a failure.
4. **New dependencies.** Each one is code from a stranger. Check the spelling of the name and whether you needed it.
5. **Copies.** The project may already have a helper for this. Ask the assistant to search for it.

## Let a machine check what a machine can check

Run the type checker and the tests after a change is written, and read the last lines of the output yourself. "All tests pass" in a chat message is a sentence, not a result. If the assistant added a test, break the new code on purpose once and make sure that the test fails.

## How this works in Kloster

In Edit and Agent mode, each changed file appears as a row in the conversation. Open the row to see the diff with line numbers. In a wide window, the diff stands next to the conversation. Long unchanged parts are folded, and the fold tells you how many lines it hides.

Two separate steps follow, unless you turned on Autopilot for the task:

1. **Approve change** records your decision. The file on disk is still the old one.
2. **Write to file** changes the file.

The second step exists so that you can approve several files, think again, and still stop. Before it writes, the app compares the file with the version that the diff was made from. If you or another program edited the file in between, it refuses to write, so your own edit is not overwritten.

If you reject a change, say why when you ask again. A new run in Edit or Agent mode starts from your new message only, so repeat the task and add the reason: "The email check belongs in `validate.ts`, we already have one there."

## When to stop reviewing and start again

If you have asked for three corrections and the diff keeps growing, reject everything. Write the task again with what you learned: the file it should touch, the helper it should use, and the result you want to see. A second start is often faster than a fourth repair.
