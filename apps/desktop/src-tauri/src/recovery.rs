//! What the person can do about the key of the encrypted history: save a recovery file, open the
//! history with it, or, when the key is gone, put the old history aside and start an empty one.
//! Nothing here deletes anything.

use crate::AppState;
use crate::database_encryption::{opens_with, with_suffix};
use crate::database_key::{DatabaseKey, KeyStore};
use crate::db::{COPY_FILE_NAME, Protection, now_millis};
use crate::error::{CommandError, CommandResult};
use crate::interface_language::current_language;
use secrecy::ExposeSecret;
use std::io::Read;
use std::path::{Path, PathBuf};

const RECOVERY_FILE_NAME: &str = "Kloster-recovery-key.txt";
const MAX_RECOVERY_FILE_BYTES: u64 = 4096;

pub(crate) enum Choice {
    UseFile(PathBuf),
    StartEmpty,
    Close,
}

pub(crate) trait Questions {
    fn ask(&mut self) -> Choice;
    fn say_wrong_file(&mut self);
}

fn key_from_file(path: &Path) -> Option<DatabaseKey> {
    let mut text = String::new();
    std::fs::File::open(path)
        .ok()?
        .take(MAX_RECOVERY_FILE_BYTES)
        .read_to_string(&mut text)
        .ok()?;
    DatabaseKey::from_recovery_text(&text)
}

/// The history that cannot be opened keeps its files under names of its own.
fn set_aside(database: &Path, now: i64) -> CommandResult<()> {
    let copy = database.with_file_name(COPY_FILE_NAME);
    for (file, name) in [
        (database, format!("kloster-locked-{now}.db")),
        (&copy, format!("kloster-locked-{now}-before-update.db")),
    ] {
        let target = database.with_file_name(name);
        // A journal belongs to the file next to it and moves with it.
        for suffix in ["-journal", ""] {
            let from = with_suffix(file, suffix);
            if from.exists() {
                std::fs::rename(from, with_suffix(&target, suffix))?;
            }
        }
    }
    Ok(())
}

/// Asks until there is something to open. `false` when the person closes the app instead.
pub(crate) fn recover(
    database: &Path,
    keys: &dyn KeyStore,
    questions: &mut dyn Questions,
) -> CommandResult<bool> {
    loop {
        match questions.ask() {
            Choice::Close => return Ok(false),
            Choice::StartEmpty => {
                set_aside(database, now_millis())?;
                return Ok(true);
            }
            Choice::UseFile(file) => match key_from_file(&file) {
                Some(key) if opens_with(database, &key)? => {
                    keys.save(&key)?;
                    return Ok(true);
                }
                _ => questions.say_wrong_file(),
            },
        }
    }
}

fn save_key_to(path: &Path, key: &DatabaseKey) -> std::io::Result<()> {
    let mut options = std::fs::File::options();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    std::io::Write::write_all(
        &mut options.open(path)?,
        key.recovery_text().expose_secret().as_bytes(),
    )
}

#[tauri::command]
pub(crate) fn get_history_protection(state: tauri::State<'_, AppState>) -> Protection {
    state.db.protection()
}

/// Says whether a file was written. The person picks the place in the window of the system, and the
/// key goes from here straight into the file.
#[tauri::command]
pub(crate) async fn save_recovery_file(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
) -> CommandResult<bool> {
    let key = state.db.key().cloned().ok_or_else(|| {
        CommandError::new("history_not_encrypted", "The history is not encrypted.")
    })?;
    let title = texts().save_title;
    let Some(path) = crate::native_dialog::pick_file_to_save(
        &window,
        title,
        RECOVERY_FILE_NAME,
        ("Text", "txt"),
    )
    .await?
    else {
        return Ok(false);
    };

    save_key_to(&path, &key).map_err(|_| {
        CommandError::new(
            "recovery_file_not_saved",
            "The recovery file could not be saved in this place.",
        )
    })?;
    Ok(true)
}

pub(crate) struct RecoveryTexts {
    pub(crate) save_title: &'static str,
    pub(crate) missing: &'static str,
    pub(crate) wrong: &'static str,
    pub(crate) unavailable: &'static str,
    pub(crate) choices: &'static str,
    pub(crate) use_file: &'static str,
    pub(crate) start_empty: &'static str,
    pub(crate) close: &'static str,
    pub(crate) pick_file: &'static str,
    pub(crate) wrong_file: &'static str,
}

mod translations;
pub(crate) fn texts() -> &'static RecoveryTexts {
    translations::texts(current_language())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database_key::testing::MemoryKeyStore;
    use crate::db::Database;

    struct Scripted {
        answers: Vec<Choice>,
        wrong_files: usize,
    }

    impl Questions for Scripted {
        fn ask(&mut self) -> Choice {
            self.answers.remove(0)
        }

        fn say_wrong_file(&mut self) {
            self.wrong_files += 1;
        }
    }

    fn database_with_key(folder: &Path, keys: &MemoryKeyStore) -> PathBuf {
        let path = folder.join("kloster.db");
        let database = Database::open_protected(&path, keys).expect("create");
        database
            .with_connection(|connection| crate::db::set_setting(connection, "note", "kept"))
            .expect("write");
        path
    }

    #[test]
    fn the_recovery_file_opens_the_history_again() {
        let directory = tempfile::tempdir().expect("temp dir");
        let original = MemoryKeyStore::default();
        let path = database_with_key(directory.path(), &original);
        let file = directory.path().join("recovery.txt");
        save_key_to(&file, &original.load().expect("store").expect("key")).expect("save");
        let wrong = directory.path().join("wrong.txt");
        save_key_to(&wrong, &DatabaseKey::generate().expect("key")).expect("save");

        let moved = MemoryKeyStore::default();
        let mut person = Scripted {
            answers: vec![
                Choice::UseFile(wrong),
                Choice::UseFile(directory.path().join("missing.txt")),
                Choice::UseFile(file),
            ],
            wrong_files: 0,
        };
        assert!(recover(&path, &moved, &mut person).expect("recover"));
        assert_eq!(person.wrong_files, 2);

        let database = Database::open_protected(&path, &moved).expect("open");
        let note = database
            .with_connection(|connection| crate::db::get_setting(connection, "note"))
            .expect("read");
        assert_eq!(note.as_deref(), Some("kept"));
    }

    #[test]
    fn starting_empty_keeps_the_old_files_and_closing_changes_nothing() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = database_with_key(directory.path(), &MemoryKeyStore::default());
        let before = std::fs::read(&path).expect("read");
        std::fs::write(directory.path().join(COPY_FILE_NAME), "old copy").expect("copy");
        let keys = MemoryKeyStore::default();

        let mut closes = Scripted {
            answers: vec![Choice::Close],
            wrong_files: 0,
        };
        assert!(!recover(&path, &keys, &mut closes).expect("close"));
        assert_eq!(std::fs::read(&path).expect("read"), before);

        let mut starts = Scripted {
            answers: vec![Choice::StartEmpty],
            wrong_files: 0,
        };
        assert!(recover(&path, &keys, &mut starts).expect("start"));
        Database::open_protected(&path, &keys).expect("an empty history");

        let kept = std::fs::read_dir(directory.path())
            .expect("list")
            .map(|entry| entry.expect("entry").path())
            .filter(|file| file.to_string_lossy().contains("kloster-locked-"))
            .map(|file| std::fs::read(file).expect("read"))
            .collect::<Vec<_>>();
        assert_eq!(kept.len(), 2);
        assert!(kept.contains(&before));
    }
}
