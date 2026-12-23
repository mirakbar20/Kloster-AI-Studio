# ADR-0018: Work that goes on, a safe database, and problem reports

Status: Accepted — December 2026

## Context

Before 10–20 people test the app, no mistake may cost them their data or their work, and we need to
learn what fails for them. Three things stood in the way:

- An answer or a task belonged to the chat view. Opening Settings or another task stopped it, and a
  stopped Agent task cannot be continued. Text that was not sent yet was lost too.
- An update changes the database in place, without a copy. If the database could not be opened, the
  app closed without a word on Windows.
- The app sends no crash reports, and we promise that. So a person could only tell us "it does not
  work".

## Decision

**Work belongs to the app, not to a view.** `RunningWorkProvider` holds the running answer and the
running task above the views. One of them runs at a time, as before. Its task has a mark in the
sidebar, another task says that it has to wait, and the project it works in cannot be removed. Unsent
text is kept for each task in memory. It is not written to the disk.

**The database is copied before an update changes it.** `VACUUM INTO` writes
`kloster-before-update.db` next to the database, private to the user on macOS and Linux. Without the
copy there is no update. The first start after 30 days deletes it. A database from a newer version is
not opened. If the app cannot open its data, a system dialog in all three languages says so, says that
nothing was deleted, and names the folder and an error code.

**Problems are listed on the computer, and only the person sends them.**

- `problems.json` in the data folder keeps at most 50 entries for 30 days. An entry has a time, a
  count, the version, the kind (command, screen, crash, start), a place, and a code.
- Places and codes are names from our own code: a host command and its error code, a line in our
  bundle and the name of a JavaScript error, or a source line of a crash. Texts of errors stay out,
  because they can hold paths, code, or keys. Rust checks the form and refuses everything else.
- Settings and the crash screen show the whole report. The person can write what happened, copy it,
  and send it themselves. What they write is not stored. There is no button that sends, and the app
  opens no address.
- The report is in English, like all stored records, so that one person can read all of them.

## Consequences

- "The app sends no crash reports" stays true. The guides and the privacy policy name the new list and
  the copy of the database.
- A task that the person deletes after an update is still in the copy until the copy is deleted.
- We hear only from people who write. A small beta with a person to talk to needs no more.
- A crash inside a system library, or a computer that loses power, leaves no entry.

## Alternatives considered

- **A crash service such as Sentry:** more reports, but it sends data to one more company, needs
  consent and an account, and stack traces can hold paths and values.
- **A button that opens GitHub or an email with the text filled in:** one step less, but it needs a new
  permission, GitHub needs an account, and the text would travel in an address.
- **Keeping unsent text on the disk:** it would survive a crash, but people paste secrets by mistake,
  and the text would stay in a file they do not know about.
