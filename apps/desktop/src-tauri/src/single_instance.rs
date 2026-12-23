use crate::error::{CommandError, CommandResult};
use std::fs::{File, OpenOptions, TryLockError};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const LOCK_FILE_NAME: &str = "kloster-ai-studio.instance.lock";
const LOCK_PATH_ENV: &str = "KLOSTER_INSTANCE_LOCK_PATH";
#[cfg(windows)]
const WINDOW_TITLE: &str = "Kloster AI Studio";
// The chosen language is not known yet at this point, so the message has all three.
const ALREADY_RUNNING_MESSAGE: &str = "Kloster allaqachon ochiq. Uning oynasiga oʻting.\n\n\
Kloster уже открыт. Перейдите в его окно.\n\n\
Kloster is already open. Go to its window.";

pub(crate) struct InstanceLock {
    _file: File,
    path: PathBuf,
}

impl InstanceLock {
    #[cfg_attr(not(test), allow(dead_code))]
    pub(crate) fn path(&self) -> &Path {
        &self.path
    }
}

static HELD_LOCK: Mutex<Option<InstanceLock>> = Mutex::new(None);

/// Keeps the lock until the process ends or `release_application_lock` is called.
pub(crate) fn hold_application_lock(lock: InstanceLock) {
    *HELD_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(lock);
}

/// Lets the next process start. Only for a restart that is already on its way.
pub(crate) fn release_application_lock() {
    HELD_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .take();
}

pub(crate) enum InstanceLockOutcome {
    Acquired(InstanceLock),
    AlreadyRunning,
}

pub(crate) fn acquire_application_lock() -> CommandResult<InstanceLockOutcome> {
    acquire_lock_at(&application_lock_path())
}

pub(crate) fn application_lock_path() -> PathBuf {
    match std::env::var_os(LOCK_PATH_ENV) {
        Some(value) if !value.is_empty() => PathBuf::from(value),
        _ => std::env::temp_dir().join(LOCK_FILE_NAME),
    }
}

pub(crate) fn acquire_lock_at(path: &Path) -> CommandResult<InstanceLockOutcome> {
    if let Some(parent) = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
    {
        std::fs::create_dir_all(parent).map_err(|error| {
            CommandError::new(
                "instance_lock_failed",
                format!(
                    "Could not prepare the single-instance lock directory {}: {error}",
                    parent.display()
                ),
            )
        })?;
    }

    let file = OpenOptions::new()
        .create(true)
        .read(true)
        .write(true)
        .open(path)
        .map_err(|error| {
            CommandError::new(
                "instance_lock_failed",
                format!(
                    "Could not open the single-instance lock file {}: {error}",
                    path.display()
                ),
            )
        })?;

    match file.try_lock() {
        Ok(()) => Ok(InstanceLockOutcome::Acquired(InstanceLock {
            _file: file,
            path: path.to_path_buf(),
        })),
        Err(TryLockError::WouldBlock) => Ok(InstanceLockOutcome::AlreadyRunning),
        Err(TryLockError::Error(error)) => Err(CommandError::new(
            "instance_lock_failed",
            format!(
                "Could not acquire the single-instance lock file {}: {error}",
                path.display()
            ),
        )),
    }
}

pub(crate) fn report_already_running() {
    show_native_message(ALREADY_RUNNING_MESSAGE, false);
}

pub(crate) fn report_lock_error(error: &CommandError) {
    show_native_message(&error.message, true);
}

#[cfg(windows)]
fn show_native_message(message: &str, is_error: bool) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        MB_ICONERROR, MB_ICONINFORMATION, MB_OK, MessageBoxW,
    };

    let message = wide_string(message);
    let caption = wide_string(WINDOW_TITLE);
    let style = MB_OK
        | if is_error {
            MB_ICONERROR
        } else {
            MB_ICONINFORMATION
        };

    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            message.as_ptr(),
            caption.as_ptr(),
            style,
        );
    }
}

#[cfg(windows)]
fn wide_string(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(not(windows))]
fn show_native_message(message: &str, _is_error: bool) {
    eprintln!("{message}");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::OsStr;
    use std::io::{BufRead, BufReader, Write};
    use std::process::{Command, Stdio};
    use tempfile::tempdir;

    static ENV_LOCK: Mutex<()> = Mutex::new(());
    const CHILD_LOCK_ENV: &str = "KLOSTER_TEST_CHILD_INSTANCE_LOCK_PATH";
    const CHILD_READY_MARKER: &str = "KLOSTER_INSTANCE_LOCK_READY";

    struct EnvVarGuard {
        key: &'static str,
        previous: Option<std::ffi::OsString>,
    }

    impl EnvVarGuard {
        fn set(key: &'static str, value: &OsStr) -> Self {
            let previous = std::env::var_os(key);
            unsafe { std::env::set_var(key, value) };
            Self { key, previous }
        }

        fn remove(key: &'static str) -> Self {
            let previous = std::env::var_os(key);
            unsafe { std::env::remove_var(key) };
            Self { key, previous }
        }
    }

    impl Drop for EnvVarGuard {
        fn drop(&mut self) {
            unsafe {
                match &self.previous {
                    Some(value) => std::env::set_var(self.key, value),
                    None => std::env::remove_var(self.key),
                }
            }
        }
    }

    fn temp_lock_path() -> (tempfile::TempDir, PathBuf) {
        let dir = tempdir().expect("temp dir");
        let path = dir.path().join(LOCK_FILE_NAME);
        (dir, path)
    }

    fn acquire_or_panic(path: &Path) -> InstanceLock {
        match acquire_lock_at(path).expect("acquire lock") {
            InstanceLockOutcome::Acquired(lock) => lock,
            InstanceLockOutcome::AlreadyRunning => panic!("expected lock to be acquired"),
        }
    }

    #[test]
    fn a_released_lock_lets_the_next_process_start() {
        let (_dir, path) = temp_lock_path();
        hold_application_lock(acquire_or_panic(&path));
        assert!(matches!(
            acquire_lock_at(&path),
            Ok(InstanceLockOutcome::AlreadyRunning)
        ));
        release_application_lock();
        assert!(matches!(
            acquire_lock_at(&path),
            Ok(InstanceLockOutcome::Acquired(_))
        ));
    }

    #[test]
    fn first_lock_is_acquired_and_persisted() {
        let (_dir, path) = temp_lock_path();
        let lock = acquire_or_panic(&path);
        assert_eq!(lock.path(), path);
        assert!(path.exists());
    }

    #[test]
    fn second_lock_same_path_reports_already_running_until_drop() {
        let (_dir, path) = temp_lock_path();
        let first = acquire_or_panic(&path);

        assert!(matches!(
            acquire_lock_at(&path).expect("probe second lock"),
            InstanceLockOutcome::AlreadyRunning
        ));

        drop(first);
        assert!(path.exists(), "lock file must persist after release");

        let second = acquire_or_panic(&path);
        assert_eq!(second.path(), path);
        assert!(path.exists());
    }

    #[test]
    fn env_override_controls_lock_path() {
        let _guard = ENV_LOCK.lock().expect("env lock");
        let (_dir, path) = temp_lock_path();
        let _env = EnvVarGuard::set(LOCK_PATH_ENV, path.as_os_str());

        assert_eq!(application_lock_path(), path);
        let lock = match acquire_application_lock().expect("acquire via env path") {
            InstanceLockOutcome::Acquired(lock) => lock,
            InstanceLockOutcome::AlreadyRunning => panic!("expected env path lock"),
        };
        assert_eq!(lock.path(), path);
        drop(lock);
        assert!(path.exists());
    }

    #[test]
    fn empty_or_missing_override_uses_temp_dir_default() {
        let _guard = ENV_LOCK.lock().expect("env lock");
        let default_path = std::env::temp_dir().join(LOCK_FILE_NAME);

        {
            let _env = EnvVarGuard::remove(LOCK_PATH_ENV);
            assert_eq!(application_lock_path(), default_path);
        }

        {
            let _env = EnvVarGuard::set(LOCK_PATH_ENV, OsStr::new(""));
            assert_eq!(application_lock_path(), default_path);
        }
    }

    #[test]
    fn child_process_lock_holder() {
        let Some(path) = std::env::var_os(CHILD_LOCK_ENV).map(PathBuf::from) else {
            return;
        };

        let _lock = acquire_or_panic(&path);
        println!("{CHILD_READY_MARKER}");
        std::io::stdout().flush().expect("flush stdout");

        let mut release = String::new();
        std::io::stdin()
            .read_line(&mut release)
            .expect("read release");
    }

    #[test]
    fn lock_contends_across_processes_and_releases_on_exit() {
        let (_dir, path) = temp_lock_path();
        let exe = std::env::current_exe().expect("current test executable");
        let mut child = Command::new(exe)
            .args([
                "--exact",
                "single_instance::tests::child_process_lock_holder",
                "--nocapture",
            ])
            .env(CHILD_LOCK_ENV, &path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .spawn()
            .expect("spawn child lock holder");

        let stdout = child.stdout.take().expect("child stdout");
        let mut stdout = BufReader::new(stdout);
        let mut line = String::new();
        loop {
            line.clear();
            let read = stdout.read_line(&mut line).expect("read child output");
            if read == 0 {
                let status = child.wait().expect("wait for child");
                panic!("child exited before signaling readiness: {status}");
            }
            if line.contains(CHILD_READY_MARKER) {
                break;
            }
        }

        assert!(matches!(
            acquire_lock_at(&path).expect("probe child-held lock"),
            InstanceLockOutcome::AlreadyRunning
        ));

        let mut stdin = child.stdin.take().expect("child stdin");
        writeln!(stdin, "release").expect("release child");
        drop(stdin);
        let status = child.wait().expect("wait for child");
        assert!(status.success(), "child lock holder failed: {status}");
        assert!(path.exists(), "lock file must persist after child exit");

        let _lock = acquire_or_panic(&path);
    }
}
