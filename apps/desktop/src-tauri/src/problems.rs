//! A short list of what went wrong, kept on this computer for a report that the person may copy and
//! send. Nothing here is ever sent by the app. An entry holds only names from our own code: error
//! texts, paths, commands, questions, and answers never get in.

use crate::db::now_millis;
use crate::error::{CommandError, CommandResult};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::panic::PanicHookInfo;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard, OnceLock, TryLockError};

const FILE_NAME: &str = "problems.json";
const MAX_PROBLEMS: usize = 50;
const RETENTION_MS: i64 = 30 * 24 * 60 * 60 * 1_000;
const VERSION: &str = env!("CARGO_PKG_VERSION");

static NAME: LazyLock<Regex> = LazyLock::new(|| pattern(r"^[a-z][a-z_]{0,63}$"));
static ERROR_NAME: LazyLock<Regex> = LazyLock::new(|| pattern(r"^[A-Za-z]{1,40}$"));
static SCREEN_PLACE: LazyLock<Regex> =
    LazyLock::new(|| pattern(r"^(unknown|[A-Za-z0-9_-]{1,80}\.js:[0-9]{1,7}:[0-9]{1,7})$"));

static LIST: Mutex<()> = Mutex::new(());
static FOLDER: OnceLock<PathBuf> = OnceLock::new();

fn pattern(expression: &str) -> Regex {
    Regex::new(expression).expect("a valid pattern")
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ProblemKind {
    /// The host refused or failed a request of the interface.
    Command,
    /// The interface itself failed.
    Screen,
    /// The host stopped.
    Crash,
    /// The app could not start.
    Start,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Problem {
    last_at: i64,
    count: u32,
    version: String,
    kind: ProblemKind,
    place: String,
    code: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProblemReport {
    version: &'static str,
    system: String,
    architecture: &'static str,
    package: &'static str,
    web_view: Option<String>,
    problems: Vec<Problem>,
}

fn list_file(folder: &Path) -> PathBuf {
    folder.join(FILE_NAME)
}

fn lock_list() -> MutexGuard<'static, ()> {
    LIST.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// An unreadable list is worth nothing, so it counts as empty.
fn read_list(folder: &Path, now: i64) -> Vec<Problem> {
    std::fs::read(list_file(folder))
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Vec<Problem>>(&bytes).ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|problem| now.saturating_sub(problem.last_at) <= RETENTION_MS)
        .collect()
}

fn write_list(folder: &Path, problems: &[Problem]) -> CommandResult<()> {
    let draft = folder.join(format!("{FILE_NAME}.new"));
    std::fs::write(&draft, serde_json::to_vec_pretty(problems)?)?;
    std::fs::rename(&draft, list_file(folder))?;
    Ok(())
}

fn add_problem(
    folder: &Path,
    now: i64,
    kind: ProblemKind,
    place: &str,
    code: &str,
) -> CommandResult<()> {
    let mut problems = read_list(folder, now);
    let known = problems.iter().position(|problem| {
        problem.kind == kind
            && problem.place == place
            && problem.code == code
            && problem.version == VERSION
    });
    let count = known.map_or(0, |index| problems.remove(index).count);

    problems.push(Problem {
        last_at: now,
        count: count.saturating_add(1),
        version: VERSION.to_string(),
        kind,
        place: place.to_string(),
        code: code.to_string(),
    });
    let surplus = problems.len().saturating_sub(MAX_PROBLEMS);
    problems.drain(..surplus);
    write_list(folder, &problems)
}

/// The part of a source path that belongs to a package, without the folders of the computer that
/// built the app: they can hold the name of a person.
fn source_place(file: &str, line: u32) -> String {
    let path = file.replace('\\', "/");
    let short = if let Some((_, package)) = path.split_once("/registry/src/") {
        package.split_once('/').map_or(package, |(_, rest)| rest)
    } else if path.starts_with("src/") {
        &path
    } else {
        path.rsplit('/').next().unwrap_or("unknown")
    };
    format!("{short}:{line}")
}

/// Remembers where the app stopped. The text of the panic can hold a path or a value, so it stays out.
fn note_crash(info: &PanicHookInfo<'_>) {
    let Some(folder) = FOLDER.get() else {
        return;
    };
    let _guard = match LIST.try_lock() {
        Ok(guard) => guard,
        Err(TryLockError::Poisoned(poisoned)) => poisoned.into_inner(),
        // The thread that stopped may hold the list itself.
        Err(TryLockError::WouldBlock) => return,
    };
    let place = info.location().map_or_else(
        || "unknown".to_string(),
        |location| source_place(location.file(), location.line()),
    );
    let _ = add_problem(folder, now_millis(), ProblemKind::Crash, &place, "panic");
}

pub(crate) fn watch_for_crashes(folder: PathBuf) {
    let _ = FOLDER.set(folder);
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        note_crash(info);
        previous(info);
    }));
}

pub(crate) fn note_failed_start(error: &CommandError) {
    if let Some(folder) = FOLDER.get() {
        let _guard = lock_list();
        let _ = std::fs::create_dir_all(folder);
        let _ = add_problem(
            folder,
            now_millis(),
            ProblemKind::Start,
            "start",
            &error.code,
        );
    }
}

fn is_plain(kind: ProblemKind, place: &str, code: &str) -> bool {
    match kind {
        ProblemKind::Command => NAME.is_match(place) && NAME.is_match(code),
        ProblemKind::Screen => SCREEN_PLACE.is_match(place) && ERROR_NAME.is_match(code),
        ProblemKind::Crash | ProblemKind::Start => false,
    }
}

fn folder() -> CommandResult<&'static Path> {
    FOLDER
        .get()
        .map(PathBuf::as_path)
        .ok_or_else(|| CommandError::not_found("The data folder is not known yet."))
}

#[tauri::command]
pub fn record_problem(kind: ProblemKind, place: String, code: String) -> CommandResult<()> {
    if !is_plain(kind, &place, &code) {
        return Err(CommandError::new(
            "invalid_problem",
            "A problem is described with names from the app only.",
        ));
    }
    let _guard = lock_list();
    add_problem(folder()?, now_millis(), kind, &place, &code)
}

#[tauri::command]
pub fn get_problem_report() -> CommandResult<ProblemReport> {
    let _guard = lock_list();
    let mut problems = read_list(folder()?, now_millis());
    problems.reverse();

    Ok(ProblemReport {
        version: VERSION,
        system: os_info::get().to_string(),
        architecture: std::env::consts::ARCH,
        package: crate::updates::package_name(),
        web_view: tauri::webview_version().ok(),
        problems,
    })
}

#[tauri::command]
pub fn clear_problems() -> CommandResult<()> {
    let _guard = lock_list();
    write_list(folder()?, &[])
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    const DAY: i64 = 24 * 60 * 60 * 1_000;

    fn add(folder: &Path, now: i64, place: &str, code: &str) {
        add_problem(folder, now, ProblemKind::Command, place, code).expect("add");
    }

    #[test]
    fn counts_a_repeated_problem_once() {
        let folder = tempdir().expect("folder");
        add(folder.path(), 1, "list_chats", "database_error");
        add(folder.path(), 2, "read_file_preview", "not_found");
        add(folder.path(), 3, "list_chats", "database_error");

        let problems = read_list(folder.path(), 3);
        assert_eq!(problems.len(), 2);
        assert_eq!(problems[1].place, "list_chats");
        assert_eq!((problems[1].count, problems[1].last_at), (2, 3));
    }

    #[test]
    fn stays_short_and_forgets_after_a_month() {
        let folder = tempdir().expect("folder");
        for index in 0..60u8 {
            let letter = char::from(b'a' + index % 26);
            let place = format!("command_{letter}_{}", "x".repeat(usize::from(index / 26)));
            add(folder.path(), i64::from(index), &place, "io_error");
        }
        assert_eq!(read_list(folder.path(), 60).len(), MAX_PROBLEMS);
        assert!(read_list(folder.path(), 31 * DAY).is_empty());
    }

    #[test]
    fn an_unreadable_list_does_not_stop_the_next_entry() {
        let folder = tempdir().expect("folder");
        std::fs::write(list_file(folder.path()), b"{ not a list").expect("write");
        add(folder.path(), 1, "list_chats", "database_error");
        assert_eq!(read_list(folder.path(), 1).len(), 1);
    }

    #[test]
    fn takes_only_names_from_the_app() {
        for (kind, place, code) in [
            (ProblemKind::Command, "stream_completion", "rate_limited"),
            (ProblemKind::Command, "list_chats", "unknown"),
            (
                ProblemKind::Screen,
                "index-DV0bR_eo.js:12:3456",
                "TypeError",
            ),
            (ProblemKind::Screen, "unknown", "Error"),
        ] {
            assert!(is_plain(kind, place, code), "{place} {code}");
        }
        for (kind, place, code) in [
            (ProblemKind::Command, "/home/anna/shop", "io_error"),
            (ProblemKind::Command, "list_chats", "sk-ant-api03-abc"),
            (
                ProblemKind::Command,
                "list_chats",
                "File C:\\Users\\Anna is missing",
            ),
            (ProblemKind::Command, "", "io_error"),
            (ProblemKind::Command, "list_chats\nx", "io_error"),
            (
                ProblemKind::Screen,
                "https://a.example/index.js:1:2",
                "Error",
            ),
            (ProblemKind::Screen, "unknown", "Error: my secret"),
            (ProblemKind::Crash, "unknown", "Error"),
            (ProblemKind::Start, "start", "database_error"),
        ] {
            assert!(!is_plain(kind, place, code), "{place} {code}");
        }
    }

    #[test]
    fn a_crash_place_does_not_name_the_computer_that_built_the_app() {
        for (file, place) in [
            ("src/durable_agent.rs", "src/durable_agent.rs:7"),
            ("src\\ai\\openai.rs", "src/ai/openai.rs:7"),
            (
                "/home/anna/.cargo/registry/src/index.crates.io-1949/tauri-2.13.1/src/app.rs",
                "tauri-2.13.1/src/app.rs:7",
            ),
            (
                "C:\\Users\\Anna\\.cargo\\registry\\src\\index.crates.io-1949\\url-2.5.0\\src\\lib.rs",
                "url-2.5.0/src/lib.rs:7",
            ),
            ("/home/anna/kloster/src/lib.rs", "lib.rs:7"),
        ] {
            assert_eq!(source_place(file, 7), place);
        }
    }
}
