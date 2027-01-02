//! Telling a plain database from an encrypted one, and turning the first into the second.
//!
//! The encrypted database is written to a new file, checked, and only then put in place of the plain
//! one in one step. Whenever this stops before that step, the plain file is still complete.

use crate::database_key::DatabaseKey;
use crate::error::{CommandError, CommandResult};
use rusqlite::{Connection, ErrorCode};
use secrecy::ExposeSecret;
use std::ffi::OsString;
use std::io::Read;
use std::path::{Path, PathBuf};

const PLAIN_HEADER: &[u8] = b"SQLite format 3\0";
const DRAFT_SUFFIX: &str = ".encrypting";

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum FileKind {
    /// No file, or an empty one.
    Empty,
    Plain,
    /// Encrypted, or damaged. Only a key can tell.
    Unreadable,
}

pub(crate) fn file_kind(path: &Path) -> CommandResult<FileKind> {
    let file = match std::fs::File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(FileKind::Empty),
        Err(error) => return Err(error.into()),
    };
    let mut start = Vec::with_capacity(PLAIN_HEADER.len());
    file.take(PLAIN_HEADER.len() as u64)
        .read_to_end(&mut start)?;

    Ok(match start.as_slice() {
        [] => FileKind::Empty,
        PLAIN_HEADER => FileKind::Plain,
        _ => FileKind::Unreadable,
    })
}

/// Has to be the first thing done with a connection.
pub(crate) fn set_key(connection: &Connection, key: &DatabaseKey) -> CommandResult<()> {
    connection.pragma_update(None, "key", key.sql_value().expose_secret())?;
    Ok(())
}

/// `false` only when the key does not fit. Anything else, such as a locked file, is an error of its
/// own, so that it is never reported as a lost key.
pub(crate) fn opens_with(path: &Path, key: &DatabaseKey) -> CommandResult<bool> {
    let connection = Connection::open(path)?;
    set_key(&connection, key)?;
    connection.busy_timeout(std::time::Duration::from_secs(5))?;
    match connection.query_row("SELECT COUNT(*) FROM sqlite_master", [], |row| {
        row.get::<_, i64>(0)
    }) {
        Ok(_) => Ok(true),
        Err(rusqlite::Error::SqliteFailure(error, _)) if error.code == ErrorCode::NotADatabase => {
            Ok(false)
        }
        Err(error) => Err(error.into()),
    }
}

pub(crate) fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = OsString::from(path.as_os_str());
    name.push(suffix);
    PathBuf::from(name)
}

fn remove_if_there(path: &Path) -> CommandResult<()> {
    match std::fs::remove_file(path) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error.into()),
        _ => Ok(()),
    }
}

/// What an interrupted conversion leaves behind. It is encrypted and never the only copy.
pub(crate) fn remove_draft(path: &Path) -> CommandResult<()> {
    let draft = with_suffix(path, DRAFT_SUFFIX);
    remove_if_there(&with_suffix(&draft, "-journal"))?;
    remove_if_there(&draft)
}

fn row_counts(connection: &Connection) -> CommandResult<Vec<(String, i64)>> {
    let tables = connection
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")?
        .query_map([], |row| row.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    tables
        .into_iter()
        .map(|table| {
            let quoted = table.replace('"', "\"\"");
            let count =
                connection.query_row(&format!("SELECT COUNT(*) FROM \"{quoted}\""), [], |row| {
                    row.get(0)
                })?;
            Ok((table, count))
        })
        .collect()
}

/// Writes the encrypted copy and says how many rows every table of the plain database has.
fn write_encrypted_copy(
    path: &Path,
    draft: &Path,
    key: &DatabaseKey,
    newest_version: i64,
) -> CommandResult<Vec<(String, i64)>> {
    let plain = Connection::open(path)?;
    plain.busy_timeout(std::time::Duration::from_secs(5))?;
    let version: i64 = plain.pragma_query_value(None, "user_version", |row| row.get(0))?;
    // A newer version of the app wrote it. It is left exactly as it is.
    if version > newest_version {
        return Err(CommandError::new(
            "database_newer",
            "A newer version of Kloster made this database.",
        ));
    }

    plain.execute(
        "ATTACH DATABASE ?1 AS protected KEY ?2",
        [
            draft.to_string_lossy().as_ref(),
            key.sql_value().expose_secret(),
        ],
    )?;
    plain.query_row("SELECT sqlcipher_export('protected')", [], |_| Ok(()))?;
    plain.pragma_update(Some("protected"), "user_version", version)?;
    // Virtual tables of the copy are only seen by a connection opened after this.
    plain.execute_batch("DETACH DATABASE protected")?;
    let counts = row_counts(&plain)?;
    plain
        .close()
        .map_err(|(_, error)| CommandError::from(error))?;
    Ok(counts)
}

/// Opens the copy on its own, the way the app will.
fn check_copy(draft: &Path, key: &DatabaseKey, counts: &[(String, i64)]) -> CommandResult<()> {
    let copy = Connection::open(draft)?;
    set_key(&copy, key)?;
    let check: String = copy.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
    if check != "ok" || row_counts(&copy)? != counts {
        return Err(CommandError::new(
            "database_encrypt_failed",
            "The encrypted copy of the database is not complete.",
        ));
    }
    copy.close().map_err(|(_, error)| CommandError::from(error))
}

/// Puts an encrypted database in place of the plain one. On an error the plain one is untouched.
/// `prepare` makes the new file private before anything is written into it.
pub(crate) fn encrypt_in_place(
    path: &Path,
    key: &DatabaseKey,
    newest_version: i64,
    prepare: impl FnOnce(&Path) -> CommandResult<()>,
) -> CommandResult<()> {
    let draft = with_suffix(path, DRAFT_SUFFIX);
    let result = (|| {
        remove_draft(path)?;
        prepare(&draft)?;
        let modified = std::fs::metadata(path)?.modified()?;
        let counts = write_encrypted_copy(path, &draft, key, newest_version)?;
        check_copy(&draft, key, &counts)?;
        let written = std::fs::File::options().write(true).open(&draft)?;
        // The age of the copy from before an update decides when it is removed.
        written.set_modified(modified)?;
        written.sync_all()?;
        drop(written);
        // Reading the plain database has already applied any unfinished journal. One left over
        // would be applied to the encrypted file and damage it.
        for suffix in ["-journal", "-wal", "-shm"] {
            remove_if_there(&with_suffix(path, suffix))?;
        }
        std::fs::rename(&draft, path)?;
        Ok(())
    })();
    if result.is_err() {
        let _ = remove_draft(path);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plain_database(path: &Path) {
        let connection = Connection::open(path).expect("open");
        connection
            .execute_batch(
                "CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT);
                 INSERT INTO notes VALUES ('a', 'first'), ('b', 'second'), ('c', 'SECRET-WORDS');
                 DELETE FROM notes WHERE id = 'b';
                 CREATE VIRTUAL TABLE search USING fts5(body);
                 INSERT INTO search (rowid, body) SELECT rowid, body FROM notes;
                 PRAGMA user_version = 3;",
            )
            .expect("fill");
    }

    fn holds(path: &Path, text: &str) -> bool {
        std::fs::read(path)
            .expect("read")
            .windows(text.len())
            .any(|window| window == text.as_bytes())
    }

    #[test]
    fn everything_is_carried_over_and_nothing_stays_plain() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        plain_database(&path);
        assert_eq!(file_kind(&path).expect("kind"), FileKind::Plain);
        assert!(holds(&path, "SECRET-WORDS"));
        // Left by a conversion that was cut off.
        std::fs::write(with_suffix(&path, DRAFT_SUFFIX), "half").expect("draft");

        let key = DatabaseKey::generate().expect("key");
        encrypt_in_place(&path, &key, 3, |_| Ok(())).expect("encrypt");

        assert_eq!(file_kind(&path).expect("kind"), FileKind::Unreadable);
        assert!(!holds(&path, "SECRET-WORDS"));
        assert_eq!(
            std::fs::read_dir(directory.path()).expect("list").count(),
            1
        );
        assert!(opens_with(&path, &key).expect("open"));
        assert!(!opens_with(&path, &DatabaseKey::generate().expect("other")).expect("open"));

        let connection = Connection::open(&path).expect("open");
        set_key(&connection, &key).expect("key");
        let found: String = connection
            .query_row(
                "SELECT n.id FROM search s JOIN notes n ON n.rowid = s.rowid
                 WHERE search MATCH 'secret'",
                [],
                |row| row.get(0),
            )
            .expect("search keeps pointing at its row");
        assert_eq!(found, "c");
        let version: i64 = connection
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("version");
        assert_eq!(version, 3);
    }

    #[test]
    fn a_conversion_that_fails_leaves_the_plain_file_as_it_was() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        plain_database(&path);
        let before = std::fs::read(&path).expect("read");
        let key = DatabaseKey::generate().expect("key");

        let newer = encrypt_in_place(&path, &key, 2, |_| Ok(())).expect_err("newer");
        assert_eq!(newer.code, "database_newer");
        let full = encrypt_in_place(&path, &key, 3, |_| {
            Err(CommandError::new("io_error", "disk full"))
        });
        assert!(full.is_err());

        assert_eq!(std::fs::read(&path).expect("read"), before);
        assert_eq!(
            std::fs::read_dir(directory.path()).expect("list").count(),
            1
        );
    }
}
