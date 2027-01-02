# ADR-0035: The local database is encrypted

Status: Accepted. Closes the gap "Encryption at rest" of ADR-0012.

## Context

`kloster.db` holds chats, file snapshots, command output, and attached pictures in plain text. Disk
encryption protects a lost computer, but not a copy of the folder that leaves the machine, for example in a
backup. A lost key loses all history, so the person needs a way back.

## Decision

### SQLCipher with OpenSSL built from source

`rusqlite` uses `bundled-sqlcipher-vendored-openssl`. It is the one encrypted build that `libsqlite3-sys`
supports on Windows, macOS, and Linux alike. SQLCipher is under a BSD-style licence, OpenSSL 3 and later
under Apache-2.0; both notices are in `THIRD_PARTY_NOTICES.md`, which the installers carry. Building on Windows needs a Perl that writes Windows paths, such as Strawberry Perl; the
Perl of Git does not. Set `OPENSSL_SRC_PERL` when another Perl comes first in `PATH`.

Not used: SQLite3 Multiple Ciphers, which `libsqlite3-sys` cannot build, so linking it by hand could end up
with a system SQLite that does not encrypt; SQLCipher with libtomcrypt, which needs compiler flags kept
outside `Cargo.toml`.

### The key

32 random bytes, used as a raw key. It is kept in the password store of the system, service = the identifier
of the app, account `database-key`. It never goes to the renderer or a log. A new key is made only when no
encrypted database exists.

On macOS the key is saved and read with the system tool `/usr/bin/security`, not through the Keychain
library. The Keychain answers without a question only to the program that saved the item, and an app signed
ad hoc is a new program after every update, so each update asked for the password of the Mac and the window
did not open (found by the update test). The key is passed on the input of the tool, never as an argument.

### Turning a plain database into an encrypted one

`sqlcipher_export` writes `kloster.db.encrypting`. The tables are counted, the copy is checked and opened
again, synced, and then renamed over `kloster.db` in one step. An interrupted conversion leaves the plain
database complete; the next start removes the draft and starts over. The copy from before an update is
converted too and keeps its age. Unfinished drafts are removed.

### When something is missing

| Situation                                      | What happens                                           |
| ---------------------------------------------- | ------------------------------------------------------ |
| No password store, database new or plain       | The app works with a plain database and says so        |
| Conversion fails, for example on a full disk   | The same; the next start tries again                   |
| Encrypted database, password store unavailable | A message; the app closes; nothing changes             |
| Encrypted database, key missing or wrong       | Open a recovery file, start an empty history, or close |

"Start empty" renames the old database to `kloster-locked-<time>.db`. Nothing is deleted. The windows about
the key open before the page has loaded, so the interface language is also written to the file
`interface-language` in the data folder.

The app keeps working without a password store because it did before, and on Linux such a store is only
recommended. Refusing to start would take the app away from those people without protecting data that is
already on their disk. An encrypted database is never turned back into a plain one.

### Recovery file

Settings → Safety saves the key to a file that the person chooses in the window of the system. It is not
protected by a password: whoever has it and a copy of the database can read the history.

## Consequences

- Programs running as the same user can ask the password store for the key. This protects copies of the
  folder, not a computer that is already taken over.
- Old blocks of the plain database can stay on the disk until the system writes over them.
- An older version of the app cannot open the encrypted database. It reports an error and changes nothing.
- On macOS, any program of the same user can read the key with that tool without a question, as on Windows
  and Linux. Once releases are signed with a developer certificate, the key can move to the Keychain
  library again.
- The database cannot be checked with an ordinary SQLite client any more (ADR-0005, recovery). A copy of
  the folder opens on another computer only with the recovery file.
- Builds take longer, and the Windows installer grows by about 1 MB.
