use crate::error::{CommandError, CommandResult};
use crate::files::is_sensitive_relative_path;
use crate::path_guard::canonicalize_grant_root;
use crate::process::{ResolvedProgram, apply_safe_environment, resolve_program};
use serde::Serialize;
use std::io::Read;
use std::path::{Component, Path};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

const MAX_GIT_OUTPUT_BYTES: usize = 512 * 1024;
const GIT_TIMEOUT: Duration = Duration::from_secs(10);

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

    let output = run_git(
        &root,
        &[
            "--no-pager",
            "-c",
            "core.fsmonitor=false",
            "-c",
            "core.quotePath=false",
            "status",
            "--porcelain=v2",
            "--branch",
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

    let worktree = run_git(
        &root,
        &[
            "--no-pager",
            "-c",
            "core.fsmonitor=false",
            "diff",
            "--no-ext-diff",
            "--no-textconv",
            "--no-color",
            "--",
            path.trim(),
        ],
    )?;

    if !worktree.success {
        return Err(CommandError::new(
            "git_failed",
            format!(
                "Git diff failed: {}",
                worktree.stderr.lines().next().unwrap_or("unknown error")
            ),
        ));
    }

    let staged = run_git(
        &root,
        &[
            "--no-pager",
            "-c",
            "core.fsmonitor=false",
            "diff",
            "--cached",
            "--no-ext-diff",
            "--no-textconv",
            "--no-color",
            "--",
            path.trim(),
        ],
    )?;

    if !staged.success {
        return Err(CommandError::new(
            "git_failed",
            format!(
                "Git staged diff failed: {}",
                staged.stderr.lines().next().unwrap_or("unknown error")
            ),
        ));
    }

    Ok(GitDiff {
        path: path.trim().to_string(),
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
}
