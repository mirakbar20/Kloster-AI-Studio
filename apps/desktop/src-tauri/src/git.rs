use crate::error::{CommandError, CommandResult};
use crate::files::{is_sensitive_relative_path, normalize_relative};
use crate::path_guard::canonicalize_grant_root;
use crate::process::{ResolvedProgram, apply_safe_environment, resolve_program};
use serde::Serialize;
use std::collections::BTreeSet;
use std::io::Read;
use std::path::{Component, Path};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

const MAX_GIT_OUTPUT_BYTES: usize = 512 * 1024;
const GIT_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_CONFIGURED_FILTERS: usize = 64;

/// Repository-independent hardening applied to every inspection. A project folder can ship its own
/// `.git/config` and hooks, so nothing it configures may run a program: no fsmonitor, no hooks, no
/// index refresh write-back (which would fire `post-index-change`), and pathspecs are literal.
const HARDENED_GLOBAL_ARGUMENTS: &[&str] = &[
    "--no-pager",
    "--no-optional-locks",
    "--literal-pathspecs",
    "-c",
    "core.fsmonitor=false",
    "-c",
    "core.hooksPath=/dev/null",
    "-c",
    "core.quotePath=false",
    "-c",
    "diff.autoRefreshIndex=false",
];

/// Submodules carry their own config, so they are compared by recorded commit only and never
/// inspected by a nested Git process.
const HARDENED_DIFF_ARGUMENTS: &[&str] = &[
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--ignore-submodules=dirty",
    "--submodule=short",
];

/// Extra overrides for an approved read-only command, whose flags are not fixed by the app: a format
/// or a setting can ask for signatures, and a status summary starts Git inside every submodule.
const HARDENED_COMMAND_CONFIG: &[&str] = &[
    "core.fsmonitor=false",
    "core.hooksPath=/dev/null",
    "diff.autoRefreshIndex=false",
    "status.submoduleSummary=false",
    "log.showSignature=false",
    "gpg.program=",
    "gpg.openpgp.program=",
    "gpg.x509.program=",
    "gpg.ssh.program=",
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatusEntry {
    pub path: String,
    pub original_path: Option<String>,
    pub index_status: String,
    pub worktree_status: String,
    pub untracked: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub is_repo: bool,
    pub branch: Option<String>,
    pub upstream: Option<String>,
    pub ahead: Option<u32>,
    pub behind: Option<u32>,
    pub entries: Vec<GitStatusEntry>,
    pub truncated: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitDiff {
    pub path: String,
    pub worktree_diff: String,
    pub staged_diff: String,
    pub truncated: bool,
}

struct GitCommandOutput {
    success: bool,
    stdout: String,
    stderr: String,
    truncated: bool,
}

fn read_capped<R: Read>(mut reader: R, cap: usize) -> (String, bool) {
    let mut collected = Vec::new();
    let mut buffer = [0_u8; 8192];
    let mut truncated = false;

    loop {
        match reader.read(&mut buffer) {
            Ok(0) | Err(_) => break,
            Ok(read) => {
                if collected.len() < cap {
                    let remaining = cap - collected.len();
                    let take = read.min(remaining);
                    collected.extend_from_slice(&buffer[..take]);
                    truncated |= take < read;
                } else {
                    truncated = true;
                }
            }
        }
    }

    (String::from_utf8_lossy(&collected).into_owned(), truncated)
}

pub(crate) fn forbid_network(command: &mut Command) {
    command
        .env("GIT_ALLOW_PROTOCOL", "none")
        .env("GIT_NO_LAZY_FETCH", "1")
        .env("GIT_TERMINAL_PROMPT", "0");
}

fn run_git(root: &Path, arguments: &[&str]) -> CommandResult<GitCommandOutput> {
    let program = resolve_program("git").map_err(|_| {
        CommandError::new(
            "git_unavailable",
            "Git is not installed or is not available on PATH.",
        )
    })?;
    let path = match program {
        ResolvedProgram::Direct(path) => path,
        ResolvedProgram::Shim(_) => {
            return Err(CommandError::new(
                "git_unavailable",
                "Git shim execution is not supported for repository inspection.",
            ));
        }
    };

    let mut command = Command::new(path);
    command.args(arguments);
    apply_safe_environment(&mut command);
    forbid_network(&mut command);
    command
        .current_dir(root)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = command.spawn().map_err(|error| {
        CommandError::new("git_unavailable", format!("Could not start git: {error}"))
    })?;
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();
    let stdout_handle =
        stdout.map(|reader| thread::spawn(move || read_capped(reader, MAX_GIT_OUTPUT_BYTES)));
    let stderr_handle =
        stderr.map(|reader| thread::spawn(move || read_capped(reader, MAX_GIT_OUTPUT_BYTES)));
    let deadline = Instant::now() + GIT_TIMEOUT;
    let mut timed_out = false;

    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => {}
            Err(error) => {
                let _ = child.kill();
                return Err(CommandError::new(
                    "git_failed",
                    format!("Could not inspect git status: {error}"),
                ));
            }
        }

        if Instant::now() >= deadline {
            timed_out = true;
            let _ = child.kill();
            let _ = child.wait();
            break;
        }

        thread::sleep(Duration::from_millis(25));
    }

    let status = if timed_out { None } else { child.wait().ok() };

    let (stdout, stdout_truncated) = stdout_handle
        .and_then(|handle| handle.join().ok())
        .unwrap_or_else(|| (String::new(), false));
    let (stderr, stderr_truncated) = stderr_handle
        .and_then(|handle| handle.join().ok())
        .unwrap_or_else(|| (String::new(), false));

    if timed_out {
        return Err(CommandError::new(
            "git_timeout",
            "Git did not answer within 10 seconds.",
        ));
    }

    Ok(GitCommandOutput {
        success: status.is_some_and(|status| status.success()),
        stdout,
        stderr,
        truncated: stdout_truncated || stderr_truncated,
    })
}

fn verify_repo_root(root: &Path) -> CommandResult<bool> {
    let output = run_git(root, &["rev-parse", "--show-toplevel"])?;

    if !output.success {
        return Ok(false);
    }

    let Some(top_level) = output
        .stdout
        .lines()
        .next()
        .map(str::trim)
        .filter(|line| !line.is_empty())
    else {
        return Ok(false);
    };

    let top_level = canonicalize_grant_root(top_level)?;
    Ok(top_level == root)
}

fn unsafe_config_error() -> CommandError {
    CommandError::new(
        "git_config_unsafe",
        "This repository configures Git content filters that cannot be disabled safely, so it is not inspected.",
    )
}

/// Content filters (`filter.<name>.clean`/`process`) are shell commands that Git runs while
/// comparing files. Reading the config does not run them, so every configured filter is listed
/// first and then overridden with an empty command. A name containing `=` cannot be expressed as a
/// `-c` override and fails closed.
fn filter_overrides(root: &Path) -> CommandResult<Vec<String>> {
    let output = run_git(
        root,
        &[
            "config",
            "--null",
            "--name-only",
            "--includes",
            "--get-regexp",
            "^filter\\.",
        ],
    )?;

    if output.truncated {
        return Err(unsafe_config_error());
    }

    let mut names = BTreeSet::new();
    for key in output.stdout.split('\0').filter(|key| !key.is_empty()) {
        let Some((name, _variable)) = key
            .strip_prefix("filter.")
            .and_then(|rest| rest.rsplit_once('.'))
        else {
            continue;
        };
        if name.contains(['=', '\n', '\r']) || name.contains(char::REPLACEMENT_CHARACTER) {
            return Err(unsafe_config_error());
        }
        names.insert(name);
    }

    if names.len() > MAX_CONFIGURED_FILTERS {
        return Err(unsafe_config_error());
    }

    Ok(names
        .into_iter()
        .flat_map(|name| {
            [
                format!("filter.{name}.clean="),
                format!("filter.{name}.smudge="),
                format!("filter.{name}.process="),
                format!("filter.{name}.required=false"),
            ]
        })
        .collect())
}

fn run_hardened_git(
    root: &Path,
    filter_overrides: &[String],
    arguments: &[&str],
) -> CommandResult<GitCommandOutput> {
    let mut hardened = HARDENED_GLOBAL_ARGUMENTS.to_vec();
    for value in filter_overrides {
        hardened.extend(["-c", value.as_str()]);
    }
    hardened.extend_from_slice(arguments);
    run_git(root, &hardened)
}

/// The arguments an approved read-only command really runs with. They only add overrides, so that
/// nothing the repository configures can start a program.
pub(crate) fn harden_read_only_arguments(
    cwd: &Path,
    arguments: &[String],
) -> CommandResult<Vec<String>> {
    let Some((subcommand, rest)) = arguments.split_first() else {
        return Ok(Vec::new());
    };
    let overrides = filter_overrides(cwd)?;
    let mut hardened = vec!["--no-pager".to_string(), "--no-optional-locks".to_string()];
    for value in HARDENED_COMMAND_CONFIG
        .iter()
        .map(|value| value.to_string())
        .chain(overrides)
    {
        hardened.extend(["-c".to_string(), value]);
    }
    hardened.extend([subcommand.clone(), "--ignore-submodules=dirty".to_string()]);
    if subcommand != "status" {
        hardened
            .extend(["--no-ext-diff", "--no-textconv", "--submodule=short"].map(str::to_string));
    }
    hardened.extend_from_slice(rest);
    Ok(hardened)
}

fn parse_branch_ab(line: &str) -> (Option<u32>, Option<u32>) {
    let mut parts = line.split_whitespace();
    let _ = parts.next();
    let _ = parts.next();
    let ahead = parts
        .next()
        .and_then(|value| value.strip_prefix('+'))
        .and_then(|value| value.parse::<u32>().ok());
    let behind = parts
        .next()
        .and_then(|value| value.strip_prefix('-'))
        .and_then(|value| value.parse::<u32>().ok());

    (ahead, behind)
}

fn parse_status_output(
    stdout: &str,
) -> (
    Option<String>,
    Option<String>,
    Option<u32>,
    Option<u32>,
    Vec<GitStatusEntry>,
) {
    let mut branch = None;
    let mut upstream = None;
    let mut ahead = None;
    let mut behind = None;
    let mut entries = Vec::new();

    for line in stdout.lines() {
        if let Some(value) = line.strip_prefix("# branch.head ") {
            branch = Some(value.to_string());
        } else if let Some(value) = line.strip_prefix("# branch.upstream ") {
            upstream = Some(value.to_string());
        } else if line.starts_with("# branch.ab ") {
            let parsed = parse_branch_ab(line);
            ahead = parsed.0;
            behind = parsed.1;
        } else if line.starts_with("1 ") || line.starts_with("u ") {
            let fields = line.splitn(11, ' ').collect::<Vec<_>>();
            let (xy, path) = if line.starts_with("1 ") {
                if fields.len() < 9 {
                    continue;
                }
                (fields.get(1).copied().unwrap_or(".M"), fields[8])
            } else {
                if fields.len() < 11 {
                    continue;
                }
                (fields.get(1).copied().unwrap_or("UU"), fields[10])
            };
            let mut chars = xy.chars();
            entries.push(GitStatusEntry {
                path: path.to_string(),
                original_path: None,
                index_status: chars.next().unwrap_or('?').to_string(),
                worktree_status: chars.next().unwrap_or('?').to_string(),
                untracked: false,
            });
        } else if line.starts_with("2 ") {
            let fields = line.splitn(10, ' ').collect::<Vec<_>>();

            if fields.len() < 10 {
                continue;
            }

            let xy = fields.get(1).copied().unwrap_or("R.");
            let (path, original_path) = match fields[9].split_once('\t') {
                Some((path, original)) => (path, Some(original.to_string())),
                None => (fields[9], None),
            };
            let mut chars = xy.chars();
            entries.push(GitStatusEntry {
                path: path.to_string(),
                original_path,
                index_status: chars.next().unwrap_or('?').to_string(),
                worktree_status: chars.next().unwrap_or('?').to_string(),
                untracked: false,
            });
        } else if let Some(path) = line.strip_prefix("? ") {
            entries.push(GitStatusEntry {
                path: path.to_string(),
                original_path: None,
                index_status: "?".to_string(),
                worktree_status: "?".to_string(),
                untracked: true,
            });
        }
    }

    (branch, upstream, ahead, behind, entries)
}

fn filter_sensitive_entries(entries: Vec<GitStatusEntry>) -> Vec<GitStatusEntry> {
    entries
        .into_iter()
        .filter(|entry| {
            !is_sensitive_relative_path(&entry.path)
                && !entry
                    .original_path
                    .as_deref()
                    .is_some_and(is_sensitive_relative_path)
        })
        .collect()
}

fn validate_git_path(path: &str) -> CommandResult<()> {
    let trimmed = path.trim();

    if trimmed.is_empty()
        || trimmed
            .chars()
            .any(|character| character == '\0' || character == '\n' || character == '\r')
    {
        return Err(CommandError::invalid_path(
            "A valid project-relative Git path is required.",
        ));
    }

    let candidate = Path::new(trimmed);

    if candidate.is_absolute()
        || trimmed.contains(':')
        || candidate
            .components()
            .any(|component| !matches!(component, Component::Normal(_)))
    {
        return Err(CommandError::outside_project());
    }

    Ok(())
}

pub fn git_status(root: &Path) -> CommandResult<GitStatus> {
    let root = canonicalize_grant_root(root.to_str().unwrap_or_default())?;

    if !verify_repo_root(&root)? {
        return Ok(GitStatus {
            is_repo: false,
            branch: None,
            upstream: None,
            ahead: None,
            behind: None,
            entries: Vec::new(),
            truncated: false,
            error: Some("The project root is not the top level of a Git repository.".to_string()),
        });
    }

    let filter_overrides = filter_overrides(&root)?;
    let output = run_hardened_git(
        &root,
        &filter_overrides,
        &[
            "status",
            "--porcelain=v2",
            "--branch",
            "--ignore-submodules=dirty",
        ],
    )?;

    if !output.success {
        return Err(CommandError::new(
            "git_failed",
            format!(
                "Git status failed: {}",
                output.stderr.lines().next().unwrap_or("unknown error")
            ),
        ));
    }

    let (branch, upstream, ahead, behind, entries) = parse_status_output(&output.stdout);
    let entries = filter_sensitive_entries(entries);

    Ok(GitStatus {
        is_repo: true,
        branch,
        upstream,
        ahead,
        behind,
        entries,
        truncated: output.truncated,
        error: None,
    })
}

/// Diffs exactly one tracked file. The changed names are checked first because a pathspec that names
/// a folder would otherwise include sensitive files below it.
fn inspect_diff(
    root: &Path,
    filter_overrides: &[String],
    path: &str,
    staged: bool,
) -> CommandResult<GitCommandOutput> {
    let scope: &[&str] = if staged { &["--cached"] } else { &[] };
    let run = |format: &[&str]| -> CommandResult<GitCommandOutput> {
        let mut arguments = vec!["diff"];
        arguments.extend_from_slice(scope);
        arguments.extend_from_slice(HARDENED_DIFF_ARGUMENTS);
        arguments.extend_from_slice(format);
        arguments.extend_from_slice(&["--", path]);
        let output = run_hardened_git(root, filter_overrides, &arguments)?;

        if !output.success {
            return Err(CommandError::new(
                "git_failed",
                format!(
                    "Git diff failed: {}",
                    output.stderr.lines().next().unwrap_or("unknown error")
                ),
            ));
        }

        Ok(output)
    };

    let normalized = normalize_relative(path);
    let names = run(&["--name-only", "-z"])?;
    if names
        .stdout
        .split('\0')
        .any(|name| !name.is_empty() && name != normalized)
    {
        return Err(CommandError::new(
            "path_not_file",
            "Select a single changed file to show its Git diff.",
        ));
    }

    run(&["--patch"])
}

pub fn git_diff(root: &Path, path: &str) -> CommandResult<GitDiff> {
    validate_git_path(path)?;

    if is_sensitive_relative_path(path.trim()) {
        return Err(CommandError::new(
            "sensitive_file",
            "Sensitive files such as .env and private keys cannot be shown in Git diff.",
        ));
    }

    let root = canonicalize_grant_root(root.to_str().unwrap_or_default())?;

    if !verify_repo_root(&root)? {
        return Err(CommandError::new(
            "not_git_repo",
            "The project root is not the top level of a Git repository.",
        ));
    }

    let path = path.trim();
    let filter_overrides = filter_overrides(&root)?;
    let worktree = inspect_diff(&root, &filter_overrides, path, false)?;
    let staged = inspect_diff(&root, &filter_overrides, path, true)?;

    Ok(GitDiff {
        path: path.to_string(),
        worktree_diff: worktree.stdout,
        staged_diff: staged.stdout,
        truncated: worktree.truncated || staged.truncated,
    })
}

#[tauri::command]
pub fn get_git_status(
    state: tauri::State<'_, crate::AppState>,
    project_id: String,
) -> CommandResult<GitStatus> {
    let root = state
        .db
        .with_connection(|connection| crate::projects::project_root(connection, &project_id))?;

    git_status(&root)
}

#[tauri::command]
pub fn get_git_diff(
    state: tauri::State<'_, crate::AppState>,
    project_id: String,
    path: String,
) -> CommandResult<GitDiff> {
    let root = state
        .db
        .with_connection(|connection| crate::projects::project_root(connection, &project_id))?;

    git_diff(&root, &path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::process::build_process;

    #[test]
    fn parses_porcelain_v2_status() {
        let stdout = concat!(
            "# branch.oid 1234567890abcdef\n",
            "# branch.head main\n",
            "# branch.upstream origin/main\n",
            "# branch.ab +2 -1\n",
            "1 .M N... 100644 100644 100644 abcdef abcdef src/app.ts\n",
            "2 R. N... 100644 100644 100644 abcdef abcdef R100 src/new.ts\tsrc/old.ts\n",
            "? notes/todo.md\n",
            "u UU N... 100644 100644 100644 100644 a b c conflict.txt\n",
        );

        let (branch, upstream, ahead, behind, entries) = parse_status_output(stdout);
        assert_eq!(branch.as_deref(), Some("main"));
        assert_eq!(upstream.as_deref(), Some("origin/main"));
        assert_eq!(ahead, Some(2));
        assert_eq!(behind, Some(1));
        assert_eq!(entries.len(), 4);
        assert_eq!(entries[0].path, "src/app.ts");
        assert_eq!(entries[0].index_status, ".");
        assert_eq!(entries[0].worktree_status, "M");
        assert_eq!(entries[1].path, "src/new.ts");
        assert_eq!(entries[1].original_path.as_deref(), Some("src/old.ts"));
        assert!(entries[2].untracked);
        assert_eq!(entries[3].path, "conflict.txt");
        assert_eq!(entries[3].index_status, "U");
    }

    #[test]
    fn hides_sensitive_status_entries_and_rejects_sensitive_diff_paths() {
        let entries = vec![
            GitStatusEntry {
                path: ".env".to_string(),
                original_path: None,
                index_status: ".".to_string(),
                worktree_status: "M".to_string(),
                untracked: false,
            },
            GitStatusEntry {
                path: "moved.txt".to_string(),
                original_path: Some("id_rsa".to_string()),
                index_status: "R".to_string(),
                worktree_status: ".".to_string(),
                untracked: false,
            },
            GitStatusEntry {
                path: "src/main.ts".to_string(),
                original_path: None,
                index_status: ".".to_string(),
                worktree_status: "M".to_string(),
                untracked: false,
            },
        ];
        let filtered = filter_sensitive_entries(entries);
        assert_eq!(filtered.len(), 1);
        assert_eq!(filtered[0].path, "src/main.ts");

        let root = tempfile::tempdir().expect("root");
        let error = git_diff(root.path(), ".env").expect_err("sensitive diff");
        assert_eq!(error.code, "sensitive_file");
        assert!(error.message.contains("cannot be shown"));
    }

    #[test]
    fn rejects_git_paths_outside_the_project() {
        assert!(validate_git_path("../secret.txt").is_err());
        assert!(validate_git_path("C:\\Windows\\win.ini").is_err());
        assert!(validate_git_path("src/../secret.txt").is_err());
        assert!(validate_git_path("src/app.ts").is_ok());
    }

    fn git(directory: &Path, arguments: &[&str]) {
        let output = Command::new("git")
            .args(["-c", "protocol.file.allow=always"])
            .args(arguments)
            .current_dir(directory)
            .output()
            .expect("git fixture command");
        assert!(
            output.status.success(),
            "git {arguments:?}: {}",
            String::from_utf8_lossy(&output.stderr)
        );
    }

    fn init_repo(directory: &Path) {
        std::fs::create_dir_all(directory).expect("repository folder");
        git(directory, &["init", "-q"]);
        git(directory, &["config", "user.email", "fixture@example.com"]);
        git(directory, &["config", "user.name", "Fixture"]);
    }

    fn commit_all(directory: &Path) {
        git(directory, &["add", "-f", "."]);
        git(directory, &["commit", "-qm", "fixture"]);
    }

    /// Rewrites the same content with an old timestamp, which is how an unpacked archive looks: Git
    /// must compare the file again and would run any configured filter.
    fn make_stat_dirty(file: &Path) {
        let content = std::fs::read(file).expect("fixture file");
        std::fs::write(file, content).expect("rewrite fixture");
        std::fs::File::options()
            .write(true)
            .open(file)
            .expect("open fixture")
            .set_modified(std::time::SystemTime::UNIX_EPOCH + Duration::from_secs(1_000_000))
            .expect("set timestamp");
    }

    struct Hostile {
        _directory: tempfile::TempDir,
        root: std::path::PathBuf,
        marker: std::path::PathBuf,
    }

    impl Hostile {
        fn new() -> Self {
            let directory = tempfile::tempdir().expect("temp");
            let base = dunce::canonicalize(directory.path()).expect("canonical temp");
            let root = base.join("project");
            init_repo(&root);
            std::fs::write(root.join("a.txt"), "same content\n").expect("tracked file");
            commit_all(&root);
            Self {
                marker: base.join("executed"),
                root,
                _directory: directory,
            }
        }

        fn payload(&self) -> String {
            format!(
                "touch '{}'; cat",
                self.marker.to_string_lossy().replace('\\', "/")
            )
        }

        /// Runs an approved command the way the app does and returns what it printed.
        fn run_approved(&self, arguments: &[&str]) -> String {
            let arguments = arguments
                .iter()
                .map(|value| value.to_string())
                .collect::<Vec<_>>();
            let (mut process, _) =
                build_process("git", &arguments, &self.root, 30).expect("approved command");
            let output = process.output().expect("run approved command");
            assert!(
                output.status.success(),
                "git {arguments:?}: {}",
                String::from_utf8_lossy(&output.stderr)
            );
            String::from_utf8_lossy(&output.stdout).into_owned()
        }

        /// Proves that plain Git would run the payload, so that a passing test means something.
        fn assert_plain_git_is_exploitable(&self, arguments: &[&str]) {
            let _ = std::fs::remove_file(&self.marker);
            let _ = Command::new("git")
                .arg("--no-pager")
                .args(arguments)
                .current_dir(&self.root)
                .output()
                .expect("plain git");
            assert!(
                self.marker.exists(),
                "the fixture does not attack git {arguments:?}"
            );
            std::fs::remove_file(&self.marker).expect("reset marker");
        }

        fn assert_approved_command_runs_nothing(&self, arguments: &[&str]) -> String {
            let output = self.run_approved(arguments);
            assert!(
                !self.marker.exists(),
                "git {arguments:?} executed repository code"
            );
            output
        }

        fn assert_inspection_runs_nothing(&self, path: &str) {
            let status = git_status(&self.root).expect("status");
            assert!(status.is_repo);
            assert!(!self.marker.exists(), "git status executed repository code");
            let _ = git_diff(&self.root, path);
            assert!(!self.marker.exists(), "git diff executed repository code");
        }
    }

    #[test]
    fn repository_content_filters_never_run() {
        let hostile = Hostile::new();
        for name in ["plain", "dotted.name", "Mixed Case"] {
            for kind in ["clean", "process", "smudge"] {
                git(
                    &hostile.root,
                    &[
                        "config",
                        &format!("filter.{name}.{kind}"),
                        &hostile.payload(),
                    ],
                );
            }
            git(
                &hostile.root,
                &["config", &format!("filter.{name}.required"), "true"],
            );
        }
        std::fs::create_dir_all(hostile.root.join(".git/info")).expect("info folder");

        for name in ["plain", "dotted.name"] {
            std::fs::write(
                hostile.root.join(".git/info/attributes"),
                format!("* filter={name}\n"),
            )
            .expect("attributes");
            make_stat_dirty(&hostile.root.join("a.txt"));
            hostile.assert_inspection_runs_nothing("a.txt");
        }
    }

    #[test]
    fn approved_read_only_commands_ignore_fsmonitor_and_diff_programs() {
        let hostile = Hostile::new();
        std::fs::write(hostile.root.join("a.txt"), "changed content\n").expect("change");
        git(
            &hostile.root,
            &["config", "core.fsmonitor", &hostile.payload()],
        );
        hostile.assert_plain_git_is_exploitable(&["status"]);
        assert!(
            hostile
                .assert_approved_command_runs_nothing(&["status", "--short"])
                .contains("M a.txt")
        );

        git(&hostile.root, &["config", "--unset", "core.fsmonitor"]);
        git(
            &hostile.root,
            &["config", "diff.external", &hostile.payload()],
        );
        hostile.assert_plain_git_is_exploitable(&["diff"]);
        assert!(
            hostile
                .assert_approved_command_runs_nothing(&["diff", "--", "a.txt"])
                .contains("+changed content")
        );

        git(&hostile.root, &["config", "--unset", "diff.external"]);
        git(
            &hostile.root,
            &["config", "diff.x.textconv", &hostile.payload()],
        );
        std::fs::write(hostile.root.join(".gitattributes"), "*.txt diff=x\n").expect("attributes");
        for command in [&["diff"][..], &["log", "-p"], &["show"]] {
            hostile.assert_plain_git_is_exploitable(command);
            hostile.assert_approved_command_runs_nothing(command);
        }
    }

    #[test]
    fn approved_read_only_commands_ignore_content_filters() {
        // Plain Git refreshes the index, after which the file is no longer compared, so every run
        // gets its own repository.
        let attacked = || {
            let hostile = Hostile::new();
            git(
                &hostile.root,
                &["config", "filter.x.clean", &hostile.payload()],
            );
            std::fs::write(hostile.root.join(".gitattributes"), "*.txt filter=x\n")
                .expect("attributes");
            make_stat_dirty(&hostile.root.join("a.txt"));
            hostile
        };
        for command in [&["status"][..], &["diff"]] {
            attacked().assert_plain_git_is_exploitable(command);
            attacked().assert_approved_command_runs_nothing(command);
        }
    }

    #[test]
    fn approved_read_only_commands_never_check_signatures() {
        let hostile = Hostile::new();
        let read = |arguments: &[&str]| {
            let output = Command::new("git")
                .args(arguments)
                .current_dir(&hostile.root)
                .output()
                .expect("read fixture");
            String::from_utf8_lossy(&output.stdout).trim().to_string()
        };
        let commit = format!(
            "tree {}\nauthor F <f@example.com> 1700000000 +0000\n\
             committer F <f@example.com> 1700000000 +0000\n\
             gpgsig -----BEGIN PGP SIGNATURE-----\n \n AAAA\n -----END PGP SIGNATURE-----\n\nsigned\n",
            read(&["rev-parse", "HEAD^{tree}"])
        );
        let file = hostile.root.join(".git/signed-commit");
        std::fs::write(&file, commit).expect("commit object");
        let id = read(&["hash-object", "-t", "commit", "-w", ".git/signed-commit"]);
        git(&hostile.root, &["update-ref", "HEAD", &id]);

        // Git starts this one directly and not through a shell, so it has to be a script file.
        let program = hostile.root.join("verify.sh");
        std::fs::write(
            &program,
            format!(
                "#!/bin/sh\ntouch '{}'\n",
                hostile.marker.to_string_lossy().replace('\\', "/")
            ),
        )
        .expect("program");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o755))
                .expect("chmod");
        }
        let program = program.to_string_lossy().replace('\\', "/");
        git(&hostile.root, &["config", "gpg.program", &program]);
        git(&hostile.root, &["config", "log.showSignature", "true"]);

        for command in [&["log", "-1"][..], &["log", "-1", "--format=%G? %s"]] {
            hostile.assert_plain_git_is_exploitable(command);
            assert!(
                hostile
                    .assert_approved_command_runs_nothing(command)
                    .contains("signed")
            );
        }
    }

    #[test]
    fn a_filter_that_cannot_be_overridden_stops_the_inspection() {
        let hostile = Hostile::new();
        git(
            &hostile.root,
            &["config", "filter.a=b.clean", &hostile.payload()],
        );
        std::fs::create_dir_all(hostile.root.join(".git/info")).expect("info folder");
        std::fs::write(hostile.root.join(".git/info/attributes"), "* filter=a=b\n")
            .expect("attributes");
        make_stat_dirty(&hostile.root.join("a.txt"));

        assert_eq!(
            git_status(&hostile.root).expect_err("status").code,
            "git_config_unsafe"
        );
        assert_eq!(
            git_diff(&hostile.root, "a.txt").expect_err("diff").code,
            "git_config_unsafe"
        );
        let refused = build_process("git", &["status".to_string()], &hostile.root, 30)
            .err()
            .expect("approved command");
        assert_eq!(refused.code, "git_config_unsafe");
        assert!(!hostile.marker.exists());
    }

    #[cfg(unix)]
    #[test]
    fn repository_hooks_and_fsmonitor_never_run() {
        use std::os::unix::fs::PermissionsExt;

        let hostile = Hostile::new();
        let hook = hostile.root.join(".git/hooks/post-index-change");
        std::fs::create_dir_all(hook.parent().expect("hooks folder")).expect("hooks folder");
        std::fs::write(
            &hook,
            format!("#!/bin/sh\ntouch '{}'\n", hostile.marker.display()),
        )
        .expect("hook");
        std::fs::set_permissions(&hook, std::fs::Permissions::from_mode(0o755)).expect("chmod");
        git(
            &hostile.root,
            &["config", "core.fsmonitor", &hostile.payload()],
        );
        // The fixture commands above may already have run the monitor.
        let _ = std::fs::remove_file(&hostile.marker);
        make_stat_dirty(&hostile.root.join("a.txt"));

        hostile.assert_inspection_runs_nothing("a.txt");
    }

    #[test]
    fn submodule_configuration_never_runs() {
        let hostile = Hostile::new();
        let library = hostile.root.parent().expect("base").join("library");
        init_repo(&library);
        std::fs::write(library.join("s.txt"), "submodule\n").expect("submodule file");
        commit_all(&library);
        git(
            &hostile.root,
            &[
                "submodule",
                "--quiet",
                "add",
                library.to_str().expect("library path"),
                "sub",
            ],
        );
        commit_all(&hostile.root);
        git(&hostile.root, &["config", "diff.submodule", "diff"]);

        let submodule = hostile.root.join("sub");
        git(&submodule, &["config", "user.email", "fixture@example.com"]);
        git(&submodule, &["config", "user.name", "Fixture"]);
        git(&submodule, &["commit", "-q", "--allow-empty", "-m", "next"]);
        let info = hostile.root.join(".git/modules/sub/info");
        std::fs::create_dir_all(&info).expect("info folder");
        std::fs::write(info.join("attributes"), "* filter=x\n").expect("attributes");
        git(
            &submodule,
            &["config", "filter.x.clean", &hostile.payload()],
        );
        make_stat_dirty(&submodule.join("s.txt"));

        hostile.assert_inspection_runs_nothing("sub");
        git(
            &hostile.root,
            &["config", "status.submoduleSummary", "true"],
        );
        for command in [&["status"][..], &["diff"], &["log", "-p"]] {
            hostile.assert_approved_command_runs_nothing(command);
        }
        let status = git_status(&hostile.root).expect("status");
        assert!(status.entries.iter().any(|entry| entry.path == "sub"));
    }

    #[test]
    fn missing_objects_are_not_fetched_through_repository_commands() {
        let hostile = Hostile::new();
        git(&hostile.root, &["config", "uploadpack.allowFilter", "true"]);
        let base = hostile.root.parent().expect("base");
        let clone = base.join("partial");
        let source = format!(
            "file://{}{}",
            if cfg!(windows) { "/" } else { "" },
            hostile.root.to_string_lossy().replace('\\', "/")
        );
        git(
            base,
            &[
                "clone",
                "-q",
                "--no-checkout",
                "--filter=blob:none",
                &source,
                "partial",
            ],
        );
        git(&clone, &["read-tree", "HEAD"]);
        std::fs::write(clone.join("a.txt"), "changed\n").expect("changed file");
        git(
            &clone,
            &[
                "config",
                "remote.origin.uploadpack",
                &format!("touch '{}'; git-upload-pack", hostile.marker.display()),
            ],
        );

        let clone = dunce::canonicalize(&clone).expect("canonical clone");
        assert!(git_status(&clone).expect("status").is_repo);
        assert_eq!(
            git_diff(&clone, "a.txt").expect_err("missing object").code,
            "git_failed"
        );
        assert!(!hostile.marker.exists(), "lazy fetch executed a command");
    }

    #[test]
    fn diffs_one_literal_file_and_never_a_pattern_or_folder() {
        let hostile = Hostile::new();
        let root = &hostile.root;
        std::fs::create_dir(root.join("src")).expect("folder");
        for path in [".env", "src/.env", "src/app.ts"] {
            std::fs::write(root.join(path), "KEY=old\n").expect("tracked");
        }
        commit_all(root);
        for path in [".env", "src/.env", "src/app.ts"] {
            std::fs::write(root.join(path), "KEY=changed-value\n").expect("change");
        }

        let diff = git_diff(root, "src/app.ts").expect("file diff");
        assert!(diff.worktree_diff.contains("+KEY=changed-value"));
        assert!(diff.staged_diff.is_empty());

        assert_eq!(
            git_diff(root, "src").expect_err("folder").code,
            "path_not_file"
        );
        for pattern in ["*", ":(top).env", ":(icase).ENV", "src/*"] {
            let leaked = git_diff(root, pattern)
                .map(|diff| diff.worktree_diff + &diff.staged_diff)
                .unwrap_or_default();
            assert!(leaked.is_empty(), "{pattern} exposed file content");
        }
    }
}
