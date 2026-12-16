use crate::AppState;
use crate::db::{Database, now_millis};
use crate::error::{CommandError, CommandResult};
use crate::path_guard::resolve_project_path;
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use std::collections::HashMap;
use std::env;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::ipc::Channel;
use uuid::Uuid;

const MAX_ARGUMENTS: usize = 64;
const MAX_ARGUMENT_CHARS: usize = 4_096;
const MAX_TOTAL_ARGUMENT_CHARS: usize = 32_768;
const MAX_OUTPUT_BYTES: usize = 256 * 1024;
const DEFAULT_TIMEOUT_SECONDS: i64 = 120;
const MAX_TIMEOUT_SECONDS: i64 = 300;

const SHELL_PROGRAMS: &[&str] = &[
    "cmd",
    "cmd.exe",
    "powershell",
    "powershell.exe",
    "pwsh",
    "pwsh.exe",
    "sh",
    "bash",
    "zsh",
    "fish",
    "cscript",
    "wscript",
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandRunSummary {
    pub id: String,
    pub project_id: String,
    pub chat_id: Option<String>,
    pub agent_run_id: Option<String>,
    pub program: String,
    pub arguments: Vec<String>,
    pub cwd_relative: String,
    pub reason: Option<String>,
    pub risk_level: String,
    pub status: String,
    pub exit_code: Option<i32>,
    pub error: Option<String>,
    pub output_truncated: bool,
    pub timeout_seconds: i64,
    pub created_at: i64,
    pub started_at: Option<i64>,
    pub finished_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum CommandStreamEvent {
    Started {
        id: String,
        #[serde(rename = "startedAt")]
        started_at: i64,
    },
    Stdout {
        chunk: String,
    },
    Stderr {
        chunk: String,
    },
    Finished {
        id: String,
        status: String,
        #[serde(rename = "exitCode")]
        exit_code: Option<i32>,
        #[serde(rename = "outputTruncated")]
        output_truncated: bool,
    },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandRunDetail {
    pub summary: CommandRunSummary,
    pub stdout: Option<String>,
    pub stderr: Option<String>,
}

struct StoredCommand {
    summary: CommandRunSummary,
    stdout: Option<String>,
    stderr: Option<String>,
}

fn row_to_command(row: &rusqlite::Row<'_>) -> rusqlite::Result<StoredCommand> {
    let arguments: String = row.get(5)?;
    let output_truncated: i64 = row.get(13)?;

    Ok(StoredCommand {
        summary: CommandRunSummary {
            id: row.get(0)?,
            project_id: row.get(1)?,
            chat_id: row.get(2)?,
            agent_run_id: row.get(3)?,
            program: row.get(4)?,
            arguments: serde_json::from_str(&arguments).unwrap_or_default(),
            cwd_relative: row.get(6)?,
            reason: row.get(7)?,
            risk_level: row.get(8)?,
            status: row.get(9)?,
            exit_code: row.get(10)?,
            error: row.get(14)?,
            output_truncated: output_truncated != 0,
            timeout_seconds: row.get(15)?,
            created_at: row.get(16)?,
            started_at: row.get(17)?,
            finished_at: row.get(18)?,
        },
        stdout: row.get(11)?,
        stderr: row.get(12)?,
    })
}

fn find_command(connection: &Connection, id: &str) -> CommandResult<StoredCommand> {
    connection
        .query_row(
            "SELECT id, project_id, chat_id, agent_run_id, program, arguments, cwd_relative,
                    reason, risk_level, status, exit_code, stdout, stderr, output_truncated,
                    error, timeout_seconds, created_at, started_at, finished_at
             FROM command_runs WHERE id = ?1",
            params![id],
            row_to_command,
        )
        .optional()?
        .ok_or_else(|| CommandError::new("command_not_found", "The command no longer exists."))
}

fn detail(command: StoredCommand) -> CommandRunDetail {
    CommandRunDetail {
        summary: command.summary,
        stdout: command.stdout,
        stderr: command.stderr,
    }
}

fn is_shell_program(program: &str) -> bool {
    SHELL_PROGRAMS.contains(&program.to_lowercase().as_str())
}

fn validate_program(program: &str) -> CommandResult<String> {
    let trimmed = program.trim();

    if trimmed.is_empty() || trimmed.chars().count() > 100 {
        return Err(CommandError::new(
            "invalid_command",
            "A command program name is required.",
        ));
    }

    if trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains(':') {
        return Err(CommandError::new(
            "invalid_command",
            "Program paths are not allowed; use a program on PATH.",
        ));
    }

    if !trimmed
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || matches!(character, '.' | '_' | '-'))
    {
        return Err(CommandError::new(
            "invalid_command",
            "The program name contains unsupported characters.",
        ));
    }

    if is_shell_program(trimmed) {
        return Err(CommandError::new(
            "shell_not_allowed",
            "Shell interpreters cannot be executed directly.",
        ));
    }

    Ok(trimmed.to_string())
}

fn validate_arguments(arguments: &[String]) -> CommandResult<()> {
    if arguments.len() > MAX_ARGUMENTS {
        return Err(CommandError::new(
            "invalid_command",
            "Too many command arguments.",
        ));
    }

    let mut total = 0usize;

    for argument in arguments {
        total += argument.chars().count();

        if argument.chars().count() > MAX_ARGUMENT_CHARS
            || argument.chars().any(|character| character == '\0')
        {
            return Err(CommandError::new(
                "invalid_command",
                "A command argument is invalid or too long.",
            ));
        }
    }

    if total > MAX_TOTAL_ARGUMENT_CHARS {
        return Err(CommandError::new(
            "invalid_command",
            "The command arguments exceed the size limit.",
        ));
    }

    Ok(())
}

fn classify_risk(program: &str, arguments: &[String]) -> &'static str {
    let program = program.to_lowercase();
    let args = arguments.join(" ").to_lowercase();
    let git = program == "git";

    let high = [
        "sudo",
        "runas",
        "sc",
        "reg",
        "net",
        "systemctl",
        "service",
        "rm",
        "rmdir",
        "del",
        "erase",
        "format",
        "mkfs",
        "shutdown",
        "reboot",
        "taskkill",
        "kill",
        "curl",
        "wget",
        "ssh",
        "scp",
        "sftp",
        "ftp",
        "telnet",
        "nc",
        "ncat",
        "rsync",
    ]
    .contains(&program.as_str())
        || ([
            "npm", "pnpm", "yarn", "pip", "pip3", "cargo", "go", "dotnet", "brew", "choco",
            "winget", "apt", "apt-get",
        ]
        .contains(&program.as_str())
            && args.split_whitespace().any(|word| {
                ["install", "add", "update", "upgrade", "remove", "uninstall"].contains(&word)
            }))
        || (git
            && [
                "reset --hard",
                "clean -fd",
                "clean -fdx",
                "push --force",
                "push -f",
            ]
            .iter()
            .any(|needle| args.contains(needle)))
        || (git
            && ["clone", "fetch", "pull", "push", "remote"]
                .iter()
                .any(|needle| args.starts_with(needle)));

    if high {
        return "high";
    }

    let low = (git
        && ["status", "diff", "log", "show"]
            .iter()
            .any(|needle| args.starts_with(needle)))
        || args.contains("--version");

    if low {
        return "low";
    }

    "medium"
}

fn validate_command(
    program: &str,
    arguments: &[String],
    cwd_relative: &str,
) -> CommandResult<(String, String)> {
    let program = validate_program(program)?;
    validate_arguments(arguments)?;
    let cwd = cwd_relative.trim();

    if cwd.contains("..") {
        return Err(CommandError::outside_project());
    }

    Ok((program, cwd.to_string()))
}

fn validate_association(
    connection: &Connection,
    project_id: &str,
    chat_id: Option<&str>,
    agent_run_id: Option<&str>,
) -> CommandResult<()> {
    if let Some(chat_id) = chat_id {
        let owner: Option<String> = connection
            .query_row(
                "SELECT project_id FROM chats WHERE id = ?1",
                params![chat_id],
                |row| row.get(0),
            )
            .optional()?;

        if owner.as_deref() != Some(project_id) {
            return Err(CommandError::new(
                "chat_not_found",
                "The chat does not belong to this project.",
            ));
        }
    }

    if let Some(run_id) = agent_run_id {
        let owner: Option<String> = connection
            .query_row(
                "SELECT c.project_id FROM agent_runs r JOIN chats c ON c.id = r.chat_id WHERE r.id = ?1",
                params![run_id],
                |row| row.get(0),
            )
            .optional()?;

        if owner.as_deref() != Some(project_id) {
            return Err(CommandError::new(
                "agent_run_not_found",
                "The agent run does not belong to this project.",
            ));
        }
    }

    Ok(())
}

pub fn interrupt_stale_commands(connection: &Connection) -> CommandResult<()> {
    connection.execute(
        "UPDATE command_runs
         SET status = 'failed', error = 'Interrupted by app restart', finished_at = ?1
         WHERE status = 'running'",
        params![now_millis()],
    )?;

    Ok(())
}

pub fn propose_command(
    connection: &Connection,
    project_id: &str,
    chat_id: Option<&str>,
    agent_run_id: Option<&str>,
    program: &str,
    arguments: &[String],
    cwd_relative: &str,
    reason: Option<&str>,
    timeout_seconds: Option<i64>,
) -> CommandResult<CommandRunDetail> {
    validate_association(connection, project_id, chat_id, agent_run_id)?;
    let (program, cwd_relative) = validate_command(program, arguments, cwd_relative)?;
    let root = crate::projects::project_root(connection, project_id)?;
    let canonical_root =
        crate::path_guard::canonicalize_grant_root(root.to_str().unwrap_or_default())?;
    let cwd = resolve_project_path(&canonical_root, &cwd_relative)?;

    if !cwd.is_dir() {
        return Err(CommandError::new(
            "path_not_directory",
            "The command working directory is not a folder.",
        ));
    }

    let reason = reason.map(str::trim).filter(|value| !value.is_empty());

    if reason.is_some_and(|value| value.chars().count() > 2_000) {
        return Err(CommandError::new(
            "invalid_command",
            "The command reason is too long.",
        ));
    }

    let risk = classify_risk(&program, arguments);
    let timeout = timeout_seconds
        .unwrap_or(DEFAULT_TIMEOUT_SECONDS)
        .clamp(1, MAX_TIMEOUT_SECONDS);
    let id = Uuid::new_v4().to_string();
    let now = now_millis();
    let args_json = serde_json::to_string(arguments)
        .map_err(|_| CommandError::new("internal_error", "Could not store command arguments."))?;

    connection.execute(
        "INSERT INTO command_runs (
            id, project_id, chat_id, agent_run_id, program, arguments, cwd_relative, reason,
            risk_level, status, exit_code, stdout, stderr, error, output_truncated,
            timeout_seconds, created_at, started_at, finished_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'pending', NULL, NULL, NULL, NULL,
                   0, ?10, ?11, NULL, NULL)",
        params![
            id,
            project_id,
            chat_id,
            agent_run_id,
            program,
            args_json,
            cwd_relative,
            reason,
            risk,
            timeout,
            now
        ],
    )?;

    Ok(detail(find_command(connection, &id)?))
}

pub fn list_commands(
    connection: &Connection,
    project_id: &str,
) -> CommandResult<Vec<CommandRunSummary>> {
    let mut statement = connection.prepare(
        "SELECT id, project_id, chat_id, agent_run_id, program, arguments, cwd_relative,
                reason, risk_level, status, exit_code, stdout, stderr, output_truncated,
                error, timeout_seconds, created_at, started_at, finished_at
         FROM command_runs
         WHERE project_id = ?1
         ORDER BY created_at DESC
         LIMIT 100",
    )?;
    let runs = statement
        .query_map(params![project_id], row_to_command)?
        .map(|row| row.map(|stored| stored.summary))
        .collect::<Result<Vec<_>, _>>()?;

    Ok(runs)
}

pub fn get_command(connection: &Connection, id: &str) -> CommandResult<CommandRunDetail> {
    Ok(detail(find_command(connection, id)?))
}

pub fn reject_command(connection: &Connection, id: &str) -> CommandResult<CommandRunSummary> {
    let updated = connection.execute(
        "UPDATE command_runs
         SET status = 'rejected', finished_at = ?1
         WHERE id = ?2 AND status = 'pending'",
        params![now_millis(), id],
    )?;

    if updated == 0 {
        return Err(CommandError::new(
            "command_not_pending",
            "This command is no longer pending.",
        ));
    }

    Ok(find_command(connection, id)?.summary)
}

struct RunningProcess {
    cancel: Arc<AtomicBool>,
    child: Arc<Mutex<Child>>,
}

pub struct CommandRuntime {
    running: Mutex<HashMap<String, RunningProcess>>,
}

impl CommandRuntime {
    pub fn new() -> Self {
        Self {
            running: Mutex::new(HashMap::new()),
        }
    }

    fn insert(&self, id: String, process: RunningProcess) {
        if let Ok(mut running) = self.running.lock() {
            running.insert(id, process);
        }
    }

    fn remove(&self, id: &str) {
        if let Ok(mut running) = self.running.lock() {
            running.remove(id);
        }
    }

    pub fn cancel(&self, id: &str) -> bool {
        let Ok(running) = self.running.lock() else {
            return false;
        };

        let Some(process) = running.get(id) else {
            return false;
        };

        process.cancel.store(true, Ordering::SeqCst);

        if let Ok(mut child) = process.child.lock() {
            let _ = child.kill();
        }

        true
    }
}

pub(crate) enum ResolvedProgram {
    Direct(PathBuf),
    Shim(PathBuf),
}

pub(crate) fn resolve_program(program: &str) -> CommandResult<ResolvedProgram> {
    let path = env::var_os("PATH").unwrap_or_default();
    let path_ext = env::var("PATHEXT").unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".to_string());

    for directory in env::split_paths(&path) {
        let direct = directory.join(program);

        if direct.is_file() {
            return Ok(resolved_program(direct));
        }

        for extension in path_ext
            .split(';')
            .filter(|extension| !extension.is_empty())
        {
            let candidate = directory.join(format!("{program}{extension}"));

            if candidate.is_file() {
                return Ok(resolved_program(candidate));
            }
        }
    }

    Err(CommandError::new(
        "program_not_found",
        format!("Program '{program}' was not found on PATH."),
    ))
}

fn resolved_program(path: PathBuf) -> ResolvedProgram {
    let extension = path
        .extension()
        .map(|extension| extension.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    if extension == "cmd" || extension == "bat" {
        ResolvedProgram::Shim(path)
    } else {
        ResolvedProgram::Direct(path)
    }
}

pub(crate) fn apply_safe_environment(command: &mut Command) {
    let allowed = [
        "PATH",
        "PATHEXT",
        "SystemRoot",
        "SYSTEMROOT",
        "WINDIR",
        "ComSpec",
        "COMSPEC",
        "TEMP",
        "TMP",
        "USERPROFILE",
        "HOMEDRIVE",
        "HOMEPATH",
        "APPDATA",
        "LOCALAPPDATA",
        "PROGRAMDATA",
        "PROGRAMFILES",
        "PROGRAMFILES(X86)",
        "OS",
        "PROCESSOR_ARCHITECTURE",
        "NUMBER_OF_PROCESSORS",
        "HOME",
        "TMPDIR",
        "LANG",
        "LC_ALL",
        "USER",
        "LOGNAME",
        "XDG_CACHE_HOME",
        "XDG_CONFIG_HOME",
        "RUSTUP_HOME",
        "CARGO_HOME",
        "RUSTUP_TOOLCHAIN",
        "PNPM_HOME",
        "NPM_CONFIG_PREFIX",
    ];

    command.env_clear();

    for key in allowed {
        if let Some(value) = env::var_os(key) {
            command.env(key, value);
        }
    }
}

fn build_process(
    program: &str,
    arguments: &[String],
    cwd: &Path,
    timeout_seconds: i64,
) -> CommandResult<(Command, i64)> {
    let resolved = resolve_program(program)?;
    let mut command = match resolved {
        ResolvedProgram::Direct(path) => {
            let mut command = Command::new(path);
            command.args(arguments);
            command
        }
        ResolvedProgram::Shim(path) => {
            if cfg!(not(windows)) {
                return Err(CommandError::new(
                    "unsupported_program",
                    "Shell shim execution is only supported on Windows.",
                ));
            }

            for argument in arguments {
                if argument.chars().any(|character| {
                    matches!(
                        character,
                        '"' | '%' | '&' | '|' | '<' | '>' | '^' | '(' | ')' | '\r' | '\n'
                    )
                }) {
                    return Err(CommandError::new(
                        "unsafe_argument",
                        "Arguments for shell shims contain unsupported characters.",
                    ));
                }
            }

            let mut parts = vec![format!("\"{}\"", path.to_string_lossy())];
            parts.extend(arguments.iter().map(|argument| format!("\"{argument}\"")));
            let command_line = parts.join(" ");
            let comspec = env::var_os("ComSpec")
                .map(PathBuf::from)
                .unwrap_or_else(|| PathBuf::from("cmd.exe"));
            let mut command = Command::new(comspec);
            command.args(["/D", "/S", "/C", &command_line]);
            command
        }
    };

    apply_safe_environment(&mut command);
    command
        .current_dir(cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    Ok((command, timeout_seconds))
}

fn read_capped_stream<R: Read>(
    mut reader: R,
    cap: usize,
    channel: Option<Channel<CommandStreamEvent>>,
    stream: &'static str,
) -> (String, bool) {
    let mut collected = Vec::new();
    let mut buffer = [0_u8; 8192];
    let mut truncated = false;

    loop {
        match reader.read(&mut buffer) {
            Ok(0) | Err(_) => break,
            Ok(read) => {
                let mut streamed = 0usize;

                if collected.len() < cap {
                    let remaining = cap - collected.len();
                    let take = read.min(remaining);
                    collected.extend_from_slice(&buffer[..take]);
                    truncated |= take < read;
                    streamed = take;
                } else {
                    truncated = true;
                }

                if streamed > 0 {
                    if let Some(channel) = channel.as_ref() {
                        let chunk = String::from_utf8_lossy(&buffer[..streamed]).into_owned();
                        let event = if stream == "stderr" {
                            CommandStreamEvent::Stderr { chunk }
                        } else {
                            CommandStreamEvent::Stdout { chunk }
                        };
                        let _ = channel.send(event);
                    }
                }
            }
        }
    }

    (String::from_utf8_lossy(&collected).into_owned(), truncated)
}

#[cfg(test)]
pub fn approve_command(
    database: Arc<Database>,
    runtime: Arc<CommandRuntime>,
    id: &str,
) -> CommandResult<CommandRunDetail> {
    approve_command_stream(database, runtime, id, None)
}

pub fn approve_command_stream(
    database: Arc<Database>,
    runtime: Arc<CommandRuntime>,
    id: &str,
    channel: Option<Channel<CommandStreamEvent>>,
) -> CommandResult<CommandRunDetail> {
    let command = database.with_connection(|connection| find_command(connection, id))?;

    if command.summary.status != "pending" {
        return Err(CommandError::new(
            "command_not_pending",
            "This command is no longer pending.",
        ));
    }

    let root = database.with_connection(|connection| {
        crate::projects::project_root(connection, &command.summary.project_id)
    })?;
    let cwd = resolve_project_path(&root, &command.summary.cwd_relative)?;

    let (mut process, timeout_seconds) = build_process(
        &command.summary.program,
        &command.summary.arguments,
        &cwd,
        command.summary.timeout_seconds,
    )?;

    let mut child = process.spawn().map_err(|error| {
        let message = format!("Could not start the command: {error}");
        let _ = database.with_connection(|connection| {
            connection.execute(
                "UPDATE command_runs
                 SET status = 'failed', error = ?1, finished_at = ?2
                 WHERE id = ?3",
                params![message, now_millis(), id],
            )?;
            Ok(())
        });
        CommandError::new("command_spawn_failed", message)
    })?;

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let child = Arc::new(Mutex::new(child));
    let cancel = Arc::new(AtomicBool::new(false));
    let started_at = now_millis();

    database.with_connection(|connection| {
        connection.execute(
            "UPDATE command_runs SET status = 'running', started_at = ?1, error = NULL WHERE id = ?2",
            params![started_at, id],
        )?;
        Ok(())
    })?;

    runtime.insert(
        id.to_string(),
        RunningProcess {
            cancel: cancel.clone(),
            child: child.clone(),
        },
    );

    if let Some(channel) = channel.as_ref() {
        let _ = channel.send(CommandStreamEvent::Started {
            id: id.to_string(),
            started_at,
        });
    }

    let id = id.to_string();
    let lookup_id = id.clone();
    let db = database.clone();
    let runtime = runtime.clone();

    thread::spawn(move || {
        let stdout_channel = channel.clone();
        let stderr_channel = channel.clone();
        let stdout_handle = stdout.map(|stdout| {
            thread::spawn(move || {
                read_capped_stream(stdout, MAX_OUTPUT_BYTES, stdout_channel, "stdout")
            })
        });
        let stderr_handle = stderr.map(|stderr| {
            thread::spawn(move || {
                read_capped_stream(stderr, MAX_OUTPUT_BYTES, stderr_channel, "stderr")
            })
        });
        let deadline = Instant::now() + Duration::from_secs(timeout_seconds.max(1) as u64);
        let mut cancelled = false;
        let mut timed_out = false;
        let mut exit_status = None;

        loop {
            if cancel.load(Ordering::SeqCst) {
                cancelled = true;
                if let Ok(mut child) = child.lock() {
                    let _ = child.kill();
                }
                break;
            }

            if let Ok(mut child) = child.lock() {
                match child.try_wait() {
                    Ok(Some(status)) => {
                        exit_status = Some(status);
                        break;
                    }
                    Ok(None) => {}
                    Err(_) => break,
                }
            }

            if Instant::now() >= deadline {
                timed_out = true;
                if let Ok(mut child) = child.lock() {
                    let _ = child.kill();
                }
                break;
            }

            thread::sleep(Duration::from_millis(50));
        }

        if exit_status.is_none() {
            if let Ok(mut child) = child.lock() {
                exit_status = child.wait().ok();
            }
        }

        let (stdout, stdout_truncated) = stdout_handle
            .and_then(|handle| handle.join().ok())
            .unwrap_or_else(|| (String::new(), false));
        let (stderr, stderr_truncated) = stderr_handle
            .and_then(|handle| handle.join().ok())
            .unwrap_or_else(|| (String::new(), false));
        let exit_code = exit_status.and_then(|status| status.code());
        let status = if cancelled {
            "cancelled"
        } else if timed_out {
            "timed_out"
        } else if exit_status.is_some_and(|status| status.success()) {
            "completed"
        } else {
            "failed"
        };
        let finished_at = now_millis();

        let _ = db.with_connection(|connection| {
            connection.execute(
                "UPDATE command_runs
                 SET status = ?1, exit_code = ?2, stdout = ?3, stderr = ?4,
                     output_truncated = ?5, error = NULL, finished_at = ?6
                 WHERE id = ?7",
                params![
                    status,
                    exit_code,
                    stdout,
                    stderr,
                    i64::from(stdout_truncated || stderr_truncated),
                    finished_at,
                    id
                ],
            )?;
            Ok(())
        });

        if let Some(channel) = channel.as_ref() {
            let _ = channel.send(CommandStreamEvent::Finished {
                id: id.clone(),
                status: status.to_string(),
                exit_code,
                output_truncated: stdout_truncated || stderr_truncated,
            });
        }

        runtime.remove(&id);
    });

    get_command_from_db(&database, &lookup_id)
}

fn get_command_from_db(database: &Database, id: &str) -> CommandResult<CommandRunDetail> {
    database.with_connection(|connection| get_command(connection, id))
}

#[tauri::command]
pub fn propose_terminal_command(
    state: tauri::State<'_, AppState>,
    project_id: String,
    chat_id: Option<String>,
    agent_run_id: Option<String>,
    program: String,
    arguments: Vec<String>,
    cwd_relative: Option<String>,
    reason: Option<String>,
    timeout_seconds: Option<i64>,
) -> CommandResult<CommandRunDetail> {
    state.db.with_connection(|connection| {
        propose_command(
            connection,
            &project_id,
            chat_id.as_deref(),
            agent_run_id.as_deref(),
            &program,
            &arguments,
            cwd_relative.as_deref().unwrap_or(""),
            reason.as_deref(),
            timeout_seconds,
        )
    })
}

#[tauri::command]
pub fn approve_terminal_command(
    state: tauri::State<'_, AppState>,
    id: String,
    on_event: Channel<CommandStreamEvent>,
) -> CommandResult<CommandRunDetail> {
    approve_command_stream(
        state.db.clone(),
        state.processes.clone(),
        &id,
        Some(on_event),
    )
}

#[tauri::command]
pub fn cancel_terminal_command(
    state: tauri::State<'_, AppState>,
    id: String,
) -> CommandResult<bool> {
    Ok(state.processes.cancel(&id))
}

#[tauri::command]
pub fn reject_terminal_command(
    state: tauri::State<'_, AppState>,
    id: String,
) -> CommandResult<CommandRunSummary> {
    state
        .db
        .with_connection(|connection| reject_command(connection, &id))
}

#[tauri::command]
pub fn list_terminal_commands(
    state: tauri::State<'_, AppState>,
    project_id: String,
) -> CommandResult<Vec<CommandRunSummary>> {
    state
        .db
        .with_connection(|connection| list_commands(connection, &project_id))
}

#[tauri::command]
pub fn get_terminal_command(
    state: tauri::State<'_, AppState>,
    id: String,
) -> CommandResult<CommandRunDetail> {
    state
        .db
        .with_connection(|connection| get_command(connection, &id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;
    use crate::projects::create_project;
    use tempfile::tempdir;

    fn project(database: &Arc<Database>) -> (String, tempfile::TempDir) {
        let directory = tempdir().expect("temp dir");
        let root = crate::path_guard::canonicalize_grant_root(
            directory.path().to_str().expect("root path"),
        )
        .expect("canonical root");
        let project_id = database
            .with_connection(|connection| {
                create_project(connection, "Command demo", root.to_string_lossy().as_ref())
            })
            .expect("project")
            .id;

        (project_id, directory)
    }

    #[test]
    fn proposes_rejects_and_classifies_commands() {
        let database = Arc::new(Database::open_in_memory().expect("database"));
        let (project_id, _directory) = project(&database);

        database
            .with_connection(|connection| {
                let proposal = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "git",
                    &["status".to_string(), "--short".to_string()],
                    "",
                    Some("Check working tree"),
                    None,
                )?;

                assert_eq!(proposal.summary.risk_level, "low");
                assert_eq!(proposal.summary.status, "pending");

                let install = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "npm",
                    &["install".to_string()],
                    "",
                    None,
                    None,
                )?;
                assert_eq!(install.summary.risk_level, "high");

                let rejected = reject_command(connection, &proposal.summary.id)?;
                assert_eq!(rejected.status, "rejected");

                let shell = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "powershell",
                    &[],
                    "",
                    None,
                    None,
                )
                .expect_err("shell");
                assert_eq!(shell.code, "shell_not_allowed");

                let path = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "..\\evil",
                    &[],
                    "",
                    None,
                    None,
                )
                .expect_err("path");
                assert_eq!(path.code, "invalid_command");

                Ok(())
            })
            .expect("command repository");
    }

    #[test]
    fn rejects_command_working_directories_outside_the_project() {
        let database = Arc::new(Database::open_in_memory().expect("database"));
        let (project_id, _directory) = project(&database);

        database
            .with_connection(|connection| {
                let error = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "git",
                    &["status".to_string()],
                    "..",
                    None,
                    None,
                )
                .expect_err("cwd escape");
                assert_eq!(error.code, "path_outside_project");

                let proposal = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "git",
                    &["status".to_string()],
                    "",
                    None,
                    None,
                )?;
                reject_command(connection, &proposal.summary.id)?;

                let error = reject_command(connection, &proposal.summary.id).expect_err("resolved");
                assert_eq!(error.code, "command_not_pending");

                Ok(())
            })
            .expect("command repository");
    }

    #[test]
    fn executes_an_approved_command_and_captures_output() {
        let database = Arc::new(Database::open_in_memory().expect("database"));
        let runtime = Arc::new(CommandRuntime::new());
        let (project_id, _directory) = project(&database);

        let id = database
            .with_connection(|connection| {
                let proposal = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "rustc",
                    &["--version".to_string()],
                    "",
                    None,
                    Some(10),
                )?;
                Ok(proposal.summary.id)
            })
            .expect("proposal");

        let started = approve_command(database.clone(), runtime.clone(), &id).expect("approve");
        assert!(matches!(
            started.summary.status.as_str(),
            "running" | "completed"
        ));

        let deadline = Instant::now() + Duration::from_secs(10);
        let finished = loop {
            let current = database
                .with_connection(|connection| get_command(connection, &id))
                .expect("command");

            if current.summary.status != "running" {
                break current;
            }

            if Instant::now() >= deadline {
                panic!("command did not finish");
            }

            thread::sleep(Duration::from_millis(50));
        };

        assert_eq!(finished.summary.status, "completed");
        assert!(finished.stdout.unwrap_or_default().contains("rustc"));
        assert_eq!(finished.summary.exit_code, Some(0));
    }
}
