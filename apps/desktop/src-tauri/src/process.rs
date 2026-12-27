use crate::AppState;
use crate::command_policy::{classify_risk, is_read_only_git, is_shell_program, launches_shell};
use crate::db::{Database, begin_immediate_transaction, now_millis};
use crate::durable_agent::{
    LEGACY_DURABLE_GUARD_CODE, ensure_legacy_agent_run_allowed, ensure_legacy_command_allowed,
};
use crate::error::{CommandError, CommandResult};
use crate::git::{forbid_network, harden_read_only_arguments};
use crate::native_dialog::{CommandApproval, confirm_command};
use crate::path_guard::resolve_project_path;
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::env;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread;
use std::time::Instant;
use tauri::ipc::Channel;
use uuid::Uuid;

#[path = "process_tree.rs"]
pub(crate) mod process_tree;
use process_tree::{
    KILL_CONFIRMATION_GRACE, OUTPUT_DRAIN_GRACE, ProcessTreeChild, ProcessWaitOutcome,
    TerminationReason,
};

const MAX_ARGUMENTS: usize = 64;
const MAX_ARGUMENT_CHARS: usize = 4_096;
const MAX_TOTAL_ARGUMENT_CHARS: usize = 32_768;
pub(crate) const MAX_OUTPUT_BYTES: usize = 256 * 1024;
pub(crate) const DEFAULT_TIMEOUT_SECONDS: i64 = 120;
pub(crate) const MAX_TIMEOUT_SECONDS: i64 = 300;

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
            "SELECT cr.id, cr.project_id, cr.chat_id, cr.agent_run_id, cr.program, cr.arguments,
                    cr.cwd_relative, cr.reason, cr.risk_level, cr.status, cr.exit_code, cr.stdout,
                    cr.stderr, cr.output_truncated, cr.error, cr.timeout_seconds, cr.created_at,
                    cr.started_at, cr.finished_at
             FROM command_runs cr
             JOIN projects p ON p.id = cr.project_id
             LEFT JOIN chats c ON c.id = cr.chat_id
             WHERE cr.id = ?1
               AND p.archived_at IS NULL
               AND (cr.chat_id IS NULL OR (c.id IS NOT NULL AND c.archived_at IS NULL))",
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

fn shell_not_allowed_error() -> CommandError {
    CommandError::new(
        "shell_not_allowed",
        "Shell interpreters cannot be executed directly.",
    )
}

pub(crate) fn validate_program(program: &str) -> CommandResult<String> {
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
        return Err(shell_not_allowed_error());
    }

    Ok(trimmed.to_string())
}

pub(crate) fn validate_arguments(arguments: &[String]) -> CommandResult<()> {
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

pub(crate) fn validate_command(
    program: &str,
    arguments: &[String],
    cwd_relative: &str,
) -> CommandResult<(String, String)> {
    let program = validate_program(program)?;
    validate_arguments(arguments)?;
    if launches_shell(&program, arguments) {
        return Err(shell_not_allowed_error());
    }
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
                "SELECT c.project_id FROM chats c JOIN projects p ON p.id = c.project_id
                 WHERE c.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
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
        let owner: Option<(String, String)> = connection
            .query_row(
                "SELECT c.project_id, r.workflow_kind
                 FROM agent_runs r JOIN chats c ON c.id = r.chat_id
                 JOIN projects p ON p.id = c.project_id
                 WHERE r.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
                params![run_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;

        if owner.as_ref().map(|(project, _)| project.as_str()) != Some(project_id) {
            return Err(CommandError::new(
                "agent_run_not_found",
                "The agent run does not belong to this project.",
            ));
        }

        if owner.is_some_and(|(_, kind)| kind == "durable") {
            return Err(CommandError::new(
                LEGACY_DURABLE_GUARD_CODE,
                "Legacy command IPC cannot propose commands for a durable agent run.",
            ));
        }
        ensure_legacy_agent_run_allowed(connection, run_id)?;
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
    crate::projects::find_project(connection, project_id)?;
    let mut statement = connection.prepare(
        "SELECT cr.id, cr.project_id, cr.chat_id, cr.agent_run_id, cr.program, cr.arguments,
                cr.cwd_relative, cr.reason, cr.risk_level, cr.status, cr.exit_code, cr.stdout,
                cr.stderr, cr.output_truncated, cr.error, cr.timeout_seconds, cr.created_at,
                cr.started_at, cr.finished_at
         FROM command_runs cr
         JOIN projects p ON p.id = cr.project_id
         LEFT JOIN chats c ON c.id = cr.chat_id
         WHERE cr.project_id = ?1
           AND p.archived_at IS NULL
           AND (cr.chat_id IS NULL OR (c.id IS NOT NULL AND c.archived_at IS NULL))
         ORDER BY cr.created_at DESC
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
    let transaction = begin_immediate_transaction(connection)?;
    find_command(&transaction, id)?;
    ensure_legacy_command_allowed(&transaction, id)?;
    let updated = transaction.execute(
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

    let summary = find_command(&transaction, id)?.summary;
    transaction.commit()?;

    Ok(summary)
}

struct RunningProcess {
    cancel: Arc<AtomicBool>,
    process: Arc<Mutex<ProcessTreeChild>>,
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

    pub fn is_running(&self) -> bool {
        self.running.lock().is_ok_and(|running| !running.is_empty())
    }

    pub fn cancel(&self, id: &str) -> bool {
        let process = {
            let Ok(running) = self.running.lock() else {
                return false;
            };

            let Some(process) = running.get(id) else {
                return false;
            };

            process.cancel.store(true, Ordering::SeqCst);
            process.process.clone()
        };

        process_tree::terminate_now(&process);
        true
    }
}

pub(crate) enum ResolvedProgram {
    Direct(PathBuf),
    Shim(PathBuf),
}

fn has_pathext_extension(path: &Path, path_ext: &str) -> bool {
    let Some(extension) = path.extension().and_then(|value| value.to_str()) else {
        return false;
    };
    !extension.is_empty()
        && path_ext
            .split(';')
            .filter(|value| !value.is_empty())
            .any(|value| {
                value
                    .trim_start_matches('.')
                    .eq_ignore_ascii_case(extension)
            })
}

fn resolve_in_path(
    program: &str,
    path: &std::ffi::OsStr,
    path_ext: &str,
) -> CommandResult<Option<PathBuf>> {
    // An empty or relative entry would look in whatever folder is current, such as a project.
    for directory in env::split_paths(path).filter(|directory| directory.is_absolute()) {
        let direct = directory.join(program);

        if direct.is_file() && (!cfg!(windows) || has_pathext_extension(&direct, path_ext)) {
            ensure_resolved_program_allowed(&direct)?;
            return Ok(Some(direct));
        }

        for extension in path_ext
            .split(';')
            .filter(|extension| !extension.is_empty())
        {
            let candidate = directory.join(format!("{program}{extension}"));

            if candidate.is_file() {
                ensure_resolved_program_allowed(&candidate)?;
                return Ok(Some(candidate));
            }
        }
    }

    Ok(None)
}

pub(crate) fn resolve_program(program: &str) -> CommandResult<ResolvedProgram> {
    let path = env::var_os("PATH").unwrap_or_default();
    let path_ext = env::var("PATHEXT").unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".to_string());

    resolve_in_path(program, &path, &path_ext)?
        .map(resolved_program)
        .ok_or_else(|| {
            CommandError::new(
                "program_not_found",
                format!("Program '{program}' was not found on PATH."),
            )
        })
}

fn ensure_resolved_program_allowed(path: &Path) -> CommandResult<()> {
    let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
        return Err(CommandError::new(
            "invalid_command",
            "The resolved program name is invalid.",
        ));
    };
    if is_shell_program(name) {
        return Err(shell_not_allowed_error());
    }
    Ok(())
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

    // Without this, `cmd.exe` looks for a bare name in the project folder before PATH, so a `.cmd`
    // shim that starts `node` would start a `node.exe` planted there.
    if cfg!(windows) {
        command.env("NoDefaultCurrentDirectoryInExePath", "1");
    }
}

pub(crate) fn build_process(
    program: &str,
    arguments: &[String],
    cwd: &Path,
    timeout_seconds: i64,
) -> CommandResult<(Command, i64)> {
    if launches_shell(program, arguments) {
        return Err(shell_not_allowed_error());
    }
    let read_only_git = is_read_only_git(program, arguments);
    let hardened;
    let arguments = if read_only_git {
        hardened = harden_read_only_arguments(cwd, arguments)?;
        &hardened
    } else {
        arguments
    };
    let resolved = resolve_program(program)?;
    let mut command = match resolved {
        ResolvedProgram::Direct(path) => {
            let mut command = Command::new(path);
            command.args(arguments);
            command
        }
        ResolvedProgram::Shim(path) => {
            #[cfg(not(windows))]
            {
                let _ = path;
                return Err(CommandError::new(
                    "unsupported_program",
                    "Shell shim execution is only supported on Windows.",
                ));
            }

            #[cfg(windows)]
            {
                use std::os::windows::process::CommandExt;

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

                let mut command_line = format!("\"{}\"", path.to_string_lossy());
                for argument in arguments {
                    command_line.push_str(&format!(" \"{argument}\""));
                }
                let comspec = env::var_os("ComSpec")
                    .map(PathBuf::from)
                    .unwrap_or_else(|| PathBuf::from("cmd.exe"));
                let mut command = Command::new(comspec);
                command
                    .raw_arg("/D")
                    .raw_arg("/S")
                    .raw_arg("/C")
                    .raw_arg(format!("\"{command_line}\""));
                command
            }
        }
    };

    apply_safe_environment(&mut command);
    if read_only_git {
        forbid_network(&mut command);
    }
    command
        .current_dir(cwd)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }

    Ok((command, timeout_seconds))
}

#[allow(dead_code)]
#[derive(Debug, Clone, Default)]
pub(crate) struct CapturedOutput {
    pub text: String,
    pub total_chars: usize,
    pub total_bytes: usize,
    pub truncated: bool,
    pub head: String,
    pub tail: String,
    pub omitted_chars: usize,
}

const OUTPUT_MARKER_RESERVE_BYTES: usize = 128;

fn floor_char_boundary(input: &str, max_bytes: usize) -> usize {
    let mut index = max_bytes.min(input.len());
    while index > 0 && !input.is_char_boundary(index) {
        index -= 1;
    }
    index
}

fn ceil_char_boundary(input: &str, min_bytes: usize) -> usize {
    let mut index = min_bytes.min(input.len());
    while index < input.len() && !input.is_char_boundary(index) {
        index += 1;
    }
    index
}

struct BoundedStreamCapture {
    cap_bytes: usize,
    head_budget: usize,
    tail_budget: usize,
    full: String,
    head: String,
    tail_chunks: VecDeque<String>,
    tail_bytes: usize,
    total_chars: usize,
    total_bytes: usize,
    truncated: bool,
}

impl BoundedStreamCapture {
    fn new(cap_bytes: usize) -> Self {
        let usable = cap_bytes.saturating_sub(OUTPUT_MARKER_RESERVE_BYTES);
        let side_budget = (usable / 2).max(64);
        Self {
            cap_bytes,
            head_budget: side_budget,
            tail_budget: side_budget,
            full: String::new(),
            head: String::new(),
            tail_chunks: VecDeque::new(),
            tail_bytes: 0,
            total_chars: 0,
            total_bytes: 0,
            truncated: false,
        }
    }

    fn push_tail_str(&mut self, chunk: &str) {
        if chunk.is_empty() {
            return;
        }
        self.tail_chunks.push_back(chunk.to_string());
        self.tail_bytes += chunk.len();
        while self.tail_bytes > self.tail_budget {
            let excess = self.tail_bytes - self.tail_budget;
            let Some(front) = self.tail_chunks.front_mut() else {
                break;
            };
            if front.len() <= excess {
                let removed = self.tail_chunks.pop_front().unwrap_or_default();
                self.tail_bytes = self.tail_bytes.saturating_sub(removed.len());
            } else {
                let cut = ceil_char_boundary(front, excess);
                front.drain(..cut);
                self.tail_bytes = self.tail_bytes.saturating_sub(cut);
            }
        }
    }

    fn push(&mut self, chunk: &str) {
        if chunk.is_empty() {
            return;
        }
        self.total_chars += chunk.chars().count();
        self.total_bytes += chunk.len();
        if !self.truncated {
            if self.full.len() + chunk.len() <= self.cap_bytes {
                self.full.push_str(chunk);
                return;
            }
            self.truncated = true;
            let mut combined = std::mem::take(&mut self.full);
            combined.push_str(chunk);
            let head_end = floor_char_boundary(&combined, self.head_budget);
            self.head = combined[..head_end].to_string();
            let tail_start = ceil_char_boundary(
                &combined,
                combined
                    .len()
                    .saturating_sub(self.tail_budget)
                    .max(head_end),
            );
            self.tail_chunks.clear();
            self.tail_bytes = 0;
            self.push_tail_str(&combined[tail_start..]);
            return;
        }
        self.push_tail_str(chunk);
    }

    fn finish(self) -> CapturedOutput {
        if !self.truncated {
            let total_chars = self.total_chars;
            let total_bytes = self.total_bytes;
            let head = self.full.clone();
            return CapturedOutput {
                text: self.full,
                total_chars,
                total_bytes,
                truncated: false,
                head,
                tail: String::new(),
                omitted_chars: 0,
            };
        }
        let head = self.head;
        let tail: String = self.tail_chunks.into_iter().collect();
        let head_chars = head.chars().count();
        let tail_chars = tail.chars().count();
        let omitted_chars = self
            .total_chars
            .saturating_sub(head_chars.saturating_add(tail_chars));
        let marker = format!("[... output omitted: {omitted_chars} characters ...]");
        let mut text = String::with_capacity(head.len() + tail.len() + marker.len() + 2);
        text.push_str(&head);
        if !head.ends_with('\n') {
            text.push('\n');
        }
        text.push_str(&marker);
        text.push('\n');
        text.push_str(&tail);
        debug_assert!(
            text.len() <= self.cap_bytes,
            "bounded output exceeded persistence cap: {} > {}",
            text.len(),
            self.cap_bytes
        );
        CapturedOutput {
            text,
            total_chars: self.total_chars,
            total_bytes: self.total_bytes,
            truncated: true,
            head,
            tail,
            omitted_chars,
        }
    }
}

pub(crate) fn read_capped_stream<R: Read>(
    mut reader: R,
    cap: usize,
    channel: Option<Channel<CommandStreamEvent>>,
    stream: &'static str,
) -> CapturedOutput {
    let mut redactor = crate::output_redaction::StreamRedactor::new();
    let mut capture = BoundedStreamCapture::new(cap);
    let mut channel_bytes = 0usize;
    let mut buffer = [0_u8; 8192];

    let mut emit = |chunk: String| {
        if chunk.is_empty() {
            return;
        }
        capture.push(&chunk);
        if channel_bytes < cap
            && let Some(channel) = channel.as_ref()
        {
            let event = if stream == "stderr" {
                CommandStreamEvent::Stderr {
                    chunk: chunk.clone(),
                }
            } else {
                CommandStreamEvent::Stdout {
                    chunk: chunk.clone(),
                }
            };
            let _ = channel.send(event);
            channel_bytes += chunk.len();
        }
    };

    loop {
        match reader.read(&mut buffer) {
            Ok(0) | Err(_) => break,
            Ok(read) => {
                let chunk = redactor.push(&buffer[..read]);
                emit(chunk);
            }
        }
    }
    let final_chunk = redactor.finish();
    emit(final_chunk);
    capture.finish()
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
    let (command, root, started_at) = database.with_immediate_transaction(|transaction| {
        let command = find_command(transaction, id)?;
        ensure_legacy_command_allowed(transaction, id)?;

        if command.summary.status != "pending" {
            return Err(CommandError::new(
                "command_not_pending",
                "This command is no longer pending.",
            ));
        }

        let root = crate::projects::project_root(transaction, &command.summary.project_id)?;
        let started_at = now_millis();
        let updated = transaction.execute(
            "UPDATE command_runs
             SET status = 'running', started_at = ?1, error = NULL
             WHERE id = ?2 AND status = 'pending'",
            params![started_at, id],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "command_not_pending",
                "This command is no longer pending.",
            ));
        }

        Ok((command, root, started_at))
    })?;

    let mark_failed = |message: &str| {
        let _ = database.with_connection(|connection| {
            connection.execute(
                "UPDATE command_runs
                 SET status = 'failed', error = ?1, finished_at = ?2
                 WHERE id = ?3 AND status = 'running'",
                params![message, now_millis(), id],
            )?;
            Ok(())
        });
    };

    let cwd = resolve_project_path(&root, &command.summary.cwd_relative).map_err(|error| {
        mark_failed(&error.message);
        error
    })?;

    let (mut process, timeout_seconds) = build_process(
        &command.summary.program,
        &command.summary.arguments,
        &cwd,
        command.summary.timeout_seconds,
    )
    .map_err(|error| {
        mark_failed(&error.message);
        error
    })?;

    let mut child = process.spawn().map_err(|error| {
        let message = format!("Could not start the command: {error}");
        mark_failed(&message);
        CommandError::new("command_spawn_failed", message)
    })?;

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let process = Arc::new(Mutex::new(ProcessTreeChild::new(child)));
    let cancel = Arc::new(AtomicBool::new(false));

    runtime.insert(
        id.to_string(),
        RunningProcess {
            cancel: cancel.clone(),
            process: process.clone(),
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
        let (stdout_tx, stdout_rx) = mpsc::channel::<CapturedOutput>();
        let (stderr_tx, stderr_rx) = mpsc::channel::<CapturedOutput>();
        if let Some(stdout) = stdout {
            let stdout_channel = channel.clone();
            thread::spawn(move || {
                let _ = stdout_tx.send(read_capped_stream(
                    stdout,
                    MAX_OUTPUT_BYTES,
                    stdout_channel,
                    "stdout",
                ));
            });
        } else {
            let _ = stdout_tx.send(CapturedOutput::default());
        }
        if let Some(stderr) = stderr {
            let stderr_channel = channel.clone();
            thread::spawn(move || {
                let _ = stderr_tx.send(read_capped_stream(
                    stderr,
                    MAX_OUTPUT_BYTES,
                    stderr_channel,
                    "stderr",
                ));
            });
        } else {
            let _ = stderr_tx.send(CapturedOutput::default());
        }

        let ProcessWaitOutcome {
            exit_status,
            termination,
            wait_error,
            kill_deadline,
        } = process_tree::monitor_process(&process, &cancel, timeout_seconds);
        let mut exit_code = exit_status.as_ref().and_then(|status| status.code());
        let mut error_message: Option<String> = None;
        let mut stdout = String::new();
        let mut stderr = String::new();
        let mut output_truncated = false;

        let status = if let Some(exit_status) = exit_status {
            let tree_confirmed = process_tree::settle_process_tree(
                &process,
                termination,
                kill_deadline,
                KILL_CONFIRMATION_GRACE,
            );
            process_tree::close_process_tree(&process);

            let drain_deadline = Instant::now() + OUTPUT_DRAIN_GRACE;
            let stdout_result = process_tree::recv_before(&stdout_rx, drain_deadline);
            let stderr_result = process_tree::recv_before(&stderr_rx, drain_deadline);
            if stdout_result.is_none() || stderr_result.is_none() {
                error_message = Some(match termination {
                    Some(TerminationReason::Cancelled) => {
                        "The command was cancelled, but its output streams did not close; process-tree termination could not be confirmed."
                    }
                    Some(TerminationReason::TimedOut) => {
                        "The command timed out, but its output streams did not close; process-tree termination could not be confirmed."
                    }
                    None => {
                        "The command process exited, but its output streams did not close; child processes may still be running and termination could not be confirmed."
                    }
                }
                .to_string());
                exit_code = None;
                "failed"
            } else {
                let captured_stdout = stdout_result.unwrap_or_default();
                let captured_stderr = stderr_result.unwrap_or_default();
                stdout = captured_stdout.text;
                stderr = captured_stderr.text;
                output_truncated = captured_stdout.truncated || captured_stderr.truncated;
                match termination {
                    Some(TerminationReason::Cancelled) if tree_confirmed => "cancelled",
                    Some(TerminationReason::TimedOut) if tree_confirmed => "timed_out",
                    Some(TerminationReason::Cancelled) => {
                        error_message = Some(
                            "The command was cancelled, but process-tree termination could not be confirmed."
                                .to_string(),
                        );
                        "failed"
                    }
                    Some(TerminationReason::TimedOut) => {
                        error_message = Some(
                            "The command timed out, but process-tree termination could not be confirmed."
                                .to_string(),
                        );
                        "failed"
                    }
                    None if !tree_confirmed => {
                        error_message = Some(
                            "The command exited, but process-tree termination could not be confirmed."
                                .to_string(),
                        );
                        exit_code = None;
                        "failed"
                    }
                    None if exit_status.success() => "completed",
                    None => "failed",
                }
            }
        } else {
            process_tree::close_process_tree(&process);
            error_message = Some(match termination {
                Some(TerminationReason::Cancelled) => {
                    "The command was cancelled, but process-tree termination could not be confirmed."
                        .to_string()
                }
                Some(TerminationReason::TimedOut) => {
                    "The command timed out, but process-tree termination could not be confirmed."
                        .to_string()
                }
                None => wait_error
                    .map(|error| format!("The command process could not be observed: {error}"))
                    .unwrap_or_else(|| {
                        "The command process outcome could not be determined.".to_string()
                    }),
            });
            exit_code = None;
            "failed"
        };
        let finished_at = now_millis();

        let _ = db.with_connection(|connection| {
            connection.execute(
                "UPDATE command_runs
                 SET status = ?1, exit_code = ?2, stdout = ?3, stderr = ?4,
                     output_truncated = ?5, error = ?6, finished_at = ?7
                 WHERE id = ?8",
                params![
                    status,
                    exit_code,
                    stdout,
                    stderr,
                    i64::from(output_truncated),
                    error_message,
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
                output_truncated,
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
pub async fn approve_terminal_command(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
    id: String,
    on_event: Channel<CommandStreamEvent>,
) -> CommandResult<CommandRunDetail> {
    let command = state
        .db
        .with_connection(|connection| get_command(connection, &id))?
        .summary;
    if command.status == "pending" {
        confirm_command(
            &window,
            CommandApproval {
                program: &command.program,
                arguments: &command.arguments,
                cwd_relative: &command.cwd_relative,
                risk_level: &command.risk_level,
            },
        )
        .await?;
    }

    approve_command_stream(
        state.db.clone(),
        state.processes.clone(),
        &id,
        Some(on_event),
    )
}

pub fn cancel_command(
    database: &Database,
    runtime: &CommandRuntime,
    id: &str,
) -> CommandResult<bool> {
    let cancelled = database.with_immediate_transaction(|transaction| {
        let active: Option<i64> = transaction
            .query_row(
                "SELECT 1 FROM command_runs cr
                 JOIN projects p ON p.id = cr.project_id
                 LEFT JOIN chats c ON c.id = cr.chat_id
                 WHERE cr.id = ?1
                   AND p.archived_at IS NULL
                   AND (cr.chat_id IS NULL OR (c.id IS NOT NULL AND c.archived_at IS NULL))",
                params![id],
                |row| row.get(0),
            )
            .optional()?;
        if active.is_some() {
            ensure_legacy_command_allowed(transaction, id)?;
            return Ok(Some(runtime.cancel(id)));
        }

        let any: Option<i64> = transaction
            .query_row(
                "SELECT 1 FROM command_runs WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()?;
        if any.is_some() {
            return Err(CommandError::new(
                "command_not_found",
                "The command no longer exists.",
            ));
        }

        Ok(None)
    })?;

    Ok(cancelled.unwrap_or(false))
}

#[tauri::command]
pub fn cancel_terminal_command(
    state: tauri::State<'_, AppState>,
    id: String,
) -> CommandResult<bool> {
    cancel_command(&state.db, &state.processes, &id)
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
    use std::time::Duration;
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

                for shell_name in [
                    "powershell",
                    "cmd",
                    "cmd.",
                    "cmd.exe.",
                    "CMD...",
                    "powershell.exe.",
                    "dash",
                    "busybox",
                ] {
                    let shell = propose_command(
                        connection,
                        &project_id,
                        None,
                        None,
                        shell_name,
                        &[],
                        "",
                        None,
                        None,
                    )
                    .expect_err("shell");
                    assert_eq!(shell.code, "shell_not_allowed", "{shell_name}");
                }

                let launched = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "env",
                    &["bash".to_string(), "-c".to_string(), "id".to_string()],
                    "",
                    None,
                    None,
                )
                .expect_err("launched shell");
                assert_eq!(launched.code, "shell_not_allowed");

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

    #[cfg(windows)]
    #[test]
    fn prefers_pathext_shim_over_extensionless_script_on_windows() {
        let directory = tempdir().expect("temp dir");
        std::fs::write(directory.path().join("npm"), "#!/bin/sh\necho shim\n")
            .expect("extensionless script");
        std::fs::write(directory.path().join("npm.cmd"), "@echo off\r\n").expect("cmd shim");
        let path = directory.path().as_os_str().to_os_string();

        let resolved = resolve_in_path("npm", &path, ".COM;.EXE;.BAT;.CMD")
            .expect("resolve")
            .expect("program found");
        let resolved_name = resolved
            .file_name()
            .and_then(|value| value.to_str())
            .map(str::to_ascii_lowercase);
        assert_eq!(resolved_name.as_deref(), Some("npm.cmd"));
        assert!(matches!(
            resolved_program(resolved),
            ResolvedProgram::Shim(_)
        ));
    }

    #[test]
    fn never_resolves_a_program_through_a_relative_path_entry() {
        for entry in ["", ".", "src", "node_modules/.bin"] {
            let found = resolve_in_path("Cargo.toml", std::ffi::OsStr::new(entry), ".TOML")
                .expect("resolve");
            assert!(found.is_none(), "{entry:?}");
        }
        let here = env::current_dir().expect("package folder");
        assert!(
            resolve_in_path("Cargo.toml", here.as_os_str(), ".TOML")
                .expect("resolve")
                .is_some()
        );
    }

    #[cfg(windows)]
    #[test]
    fn a_cmd_shim_never_starts_a_program_planted_in_the_project() {
        let directory = tempdir().expect("temp dir");
        let project = directory.path().join("project");
        std::fs::create_dir(&project).expect("project");
        let shim = directory.path().join("tool.cmd");
        std::fs::write(&shim, "@echo off\r\nplanted-helper\r\n").expect("shim");
        std::fs::write(
            project.join("planted-helper.cmd"),
            "@echo off\r\necho PLANTED\r\n",
        )
        .expect("planted program");
        let run = |protected: bool| {
            let (mut process, _) =
                build_process(shim.to_str().expect("shim path"), &[], &project, 30)
                    .expect("build process");
            if !protected {
                process.env_remove("NoDefaultCurrentDirectoryInExePath");
            }
            let output = process.output().expect("run shim");
            String::from_utf8_lossy(&output.stdout).contains("PLANTED")
        };

        assert!(run(false), "the fixture does not attack cmd.exe");
        assert!(!run(true));
    }

    #[cfg(windows)]
    #[test]
    fn runs_cmd_shim_with_spaces_in_program_and_argument() {
        let directory = tempdir().expect("temp dir");
        let spaced = directory.path().join("space dir");
        std::fs::create_dir_all(&spaced).expect("space dir");
        let shim = spaced.join("say.cmd");
        std::fs::write(&shim, "@echo off\r\necho SHIM_OK %~1\r\n").expect("shim");
        let (mut process, _) = build_process(
            shim.to_str().expect("shim path"),
            &["hello world".to_string()],
            directory.path(),
            30,
        )
        .expect("build process");
        let output = process.output().expect("run shim");
        assert!(
            output.status.success(),
            "stderr: {}",
            String::from_utf8_lossy(&output.stderr)
        );
        let stdout = String::from_utf8_lossy(&output.stdout);
        assert!(
            stdout.contains("SHIM_OK hello world"),
            "stdout was {stdout:?}"
        );
    }

    #[test]
    fn capped_stream_capture_preserves_redacted_head_tail_and_marker() {
        let payload = format!(
            "head sk-abcdefghijklmnopqrstuvwxyz123456\n{}\ntail-marker\n",
            "y".repeat(MAX_OUTPUT_BYTES + 10_000)
        );
        let captured = read_capped_stream(
            std::io::Cursor::new(payload.into_bytes()),
            MAX_OUTPUT_BYTES,
            None,
            "stdout",
        );
        assert!(captured.truncated);
        assert!(captured.text.len() <= MAX_OUTPUT_BYTES);
        assert!(captured.text.starts_with("head [REDACTED]"));
        assert!(captured.text.ends_with("tail-marker\n"));
        assert!(captured.text.contains("[... output omitted:"));
        assert!(captured.text.contains("characters ...]"));
        assert!(
            !captured
                .text
                .contains("sk-abcdefghijklmnopqrstuvwxyz123456")
        );
        assert!(captured.total_chars > MAX_OUTPUT_BYTES);
        assert_eq!(
            captured.omitted_chars,
            captured.total_chars - captured.head.chars().count() - captured.tail.chars().count()
        );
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
    fn cancels_a_running_command_process_tree() {
        let database = Arc::new(Database::open_in_memory().expect("database"));
        let runtime = Arc::new(CommandRuntime::new());
        let (project_id, directory) = project(&database);
        let root = directory.path();

        std::fs::write(
            root.join("tree-parent.js"),
            r#"
const { spawn } = require('node:child_process');
const fs = require('node:fs');

const timer = setInterval(() => {
  if (!fs.existsSync('arm.txt')) return;
  clearInterval(timer);
  const child = spawn(process.execPath, ['tree-child.js'], {
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  child.on('error', () => process.exit(2));
}, 10);

setInterval(() => {}, 1000);
"#,
        )
        .expect("parent script");
        std::fs::write(
            root.join("tree-child.js"),
            r#"
const fs = require('node:fs');

fs.writeFileSync('child-ready.txt', String(process.pid));

const timer = setInterval(() => {
  if (!fs.existsSync('trigger.txt')) return;
  clearInterval(timer);
  fs.writeFileSync('marker.txt', 'child survived');
  process.exit(0);
}, 10);

setInterval(() => {}, 1000);
"#,
        )
        .expect("child script");

        let id = database
            .with_connection(|connection| {
                let proposal = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "node",
                    &["tree-parent.js".to_string()],
                    "",
                    Some("Cancel legacy command tree"),
                    Some(10),
                )?;
                Ok(proposal.summary.id)
            })
            .expect("proposal");

        let started = approve_command(database.clone(), runtime.clone(), &id).expect("approve");
        assert_eq!(started.summary.status, "running");
        std::fs::write(root.join("arm.txt"), "go").expect("arm parent");
        let child_ready = root.join("child-ready.txt");
        let deadline = Instant::now() + Duration::from_secs(10);
        while !child_ready.exists() {
            assert!(
                Instant::now() < deadline,
                "descendant process did not start"
            );
            thread::sleep(Duration::from_millis(20));
        }

        assert!(cancel_command(&database, &runtime, &id).expect("cancel"));
        let deadline = Instant::now() + Duration::from_secs(10);
        let finished = loop {
            let current = database
                .with_connection(|connection| get_command(connection, &id))
                .expect("command");
            if current.summary.status != "running" {
                break current;
            }
            assert!(Instant::now() < deadline, "command did not finish");
            thread::sleep(Duration::from_millis(25));
        };
        assert_eq!(finished.summary.status, "cancelled");

        std::fs::write(root.join("trigger.txt"), "go").expect("trigger");
        let marker = root.join("marker.txt");
        let deadline = Instant::now() + Duration::from_millis(750);
        while Instant::now() < deadline {
            assert!(
                !marker.exists(),
                "descendant process survived cancellation and wrote a marker"
            );
            thread::sleep(Duration::from_millis(25));
        }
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

        let secret = "sk-abcdefghijklmnopqrstuvwxyz123456";
        let script = format!(
            "process.stdout.write('key={secret}'); process.stderr.write('Authorization: Bearer {secret}')"
        );
        let redacted_id = database
            .with_connection(|connection| {
                let proposal = propose_command(
                    connection,
                    &project_id,
                    None,
                    None,
                    "node",
                    &["-e".to_string(), script],
                    "",
                    None,
                    Some(10),
                )?;
                Ok(proposal.summary.id)
            })
            .expect("redaction proposal");
        approve_command(database.clone(), runtime.clone(), &redacted_id)
            .expect("approve redaction");
        let deadline = Instant::now() + Duration::from_secs(10);
        let redacted = loop {
            let current = database
                .with_connection(|connection| get_command(connection, &redacted_id))
                .expect("redacted command");
            if current.summary.status != "running" {
                break current;
            }
            assert!(Instant::now() < deadline, "redacted command did not finish");
            thread::sleep(Duration::from_millis(25));
        };
        assert_eq!(redacted.summary.status, "completed");
        let stdout = redacted.stdout.unwrap_or_default();
        let stderr = redacted.stderr.unwrap_or_default();
        assert!(stdout.contains("key=[REDACTED]"));
        assert!(stderr.contains("Authorization: Bearer [REDACTED]"));
        assert!(!stdout.contains(secret));
        assert!(!stderr.contains(secret));
    }
}
