use crate::AppState;
use crate::error::{CommandError, CommandResult};
use crate::images::{Image, MAX_IMAGE_BYTES};
use crate::path_guard::resolve_project_path;
use serde::Serialize;
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom};
use std::path::{Component, Path, PathBuf};

const DEFAULT_PREVIEW_BYTES: u64 = 256 * 1024;
const MAX_PREVIEW_BYTES: u64 = 1024 * 1024;
const MAX_DIRECTORY_ENTRIES: usize = 1000;
const MAX_TREE_DEPTH: usize = 3;
const MAX_READ_FILE_BYTES: u64 = 8 * 1024 * 1024;
const MAX_RANGE_LINE_COUNT: usize = 2000;
const MAX_RANGE_CONTENT_CHARS: usize = 12_000;
const MAX_SEARCH_FILE_BYTES: u64 = 256 * 1024;
const SEARCH_SCAN_LIMIT: usize = 4000;
const SEARCH_ENTRY_LIMIT: usize = 20_000;
const SEARCH_TOTAL_BYTES_LIMIT: u64 = 16 * 1024 * 1024;
const SEARCH_MAX_DEPTH: usize = 32;
const MAX_PROJECT_TOP_LEVEL_SCAN: usize = 10_000;
const MAX_PROJECT_TOP_LEVEL_ENTRIES: usize = 50;
const MAX_GITIGNORE_BYTES: u64 = 256 * 1024;

const EXCLUDED_DIRECTORIES: &[&str] = &[
    "node_modules",
    ".git",
    "target",
    "dist",
    "build",
    "out",
    ".next",
    ".venv",
    "venv",
    "__pycache__",
    "coverage",
    ".turbo",
    ".cache",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum FileKind {
    File,
    Directory,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub relative_path: String,
    pub kind: FileKind,
    pub size: Option<u64>,
    pub is_symlink: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirectoryListing {
    pub relative_path: String,
    pub entries: Vec<FileEntry>,
    pub truncated: bool,
    #[serde(default)]
    pub inaccessible: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FilePreview {
    pub relative_path: String,
    pub content: Option<String>,
    pub is_binary: bool,
    pub is_truncated: bool,
    pub size: u64,
}

/// Folders whose whole content is treated as credentials or repository internals. They stay blocked
/// even when the granted project root itself sits inside one.
const SENSITIVE_DIRECTORIES: &[&str] = &[
    ".git", ".hg", ".svn", ".ssh", ".aws", ".azure", ".gnupg", ".kube", ".docker",
];

const SENSITIVE_FILE_NAMES: &[&str] = &[
    ".npmrc",
    ".yarnrc",
    ".yarnrc.yml",
    ".netrc",
    "_netrc",
    ".git-credentials",
    ".pypirc",
    ".pgpass",
    "pgpass.conf",
    ".my.cnf",
    ".mylogin.cnf",
    ".htpasswd",
    ".htdigest",
    ".vault-token",
    ".dockercfg",
    ".s3cfg",
    ".boto",
    ".terraformrc",
    "terraform.rc",
    "kubeconfig",
    "wp-config.php",
    "application_default_credentials.json",
    "credentials.json",
    "credentials.toml",
    "credentials.yml",
    "credentials.yaml",
    "credentials.tfrc.json",
    "secrets.json",
    "secrets.toml",
    "secrets.yml",
    "secrets.yaml",
    "id_rsa",
    "id_dsa",
    "id_ecdsa",
    "id_ecdsa_sk",
    "id_ed25519",
    "id_ed25519_sk",
    "id_xmss",
];

const SENSITIVE_SUFFIXES: &[&str] = &[
    ".env",
    ".pem",
    ".key",
    ".ppk",
    ".p8",
    ".p12",
    ".pfx",
    ".jks",
    ".keystore",
    ".kdb",
    ".kdbx",
    ".ovpn",
    ".kubeconfig",
    ".tfstate",
    ".tfvars",
    ".tfvars.json",
];

const BACKUP_SUFFIXES: &[&str] = &[
    "~", ".bak", ".backup", ".old", ".orig", ".save", ".swp", ".swo",
];

/// Windows resolves `GIT~1` to `.git` and `ENV~1.LOC` to `.env.local`, so a generated short name can
/// hide any protected name.
fn is_windows_short_name(name: &str) -> bool {
    let (stem, extension) = name.split_once('.').unwrap_or((name, ""));
    let Some((prefix, number)) = stem.rsplit_once('~') else {
        return false;
    };

    (1..=6).contains(&prefix.chars().count())
        && (1..=4).contains(&number.len())
        && number.bytes().all(|byte| byte.is_ascii_digit())
        && extension.chars().count() <= 3
        && !extension.contains('.')
}

fn matches_sensitive_name(name: &str) -> bool {
    SENSITIVE_DIRECTORIES.contains(&name)
        || SENSITIVE_FILE_NAMES.contains(&name)
        || SENSITIVE_SUFFIXES
            .iter()
            .any(|suffix| name.ends_with(suffix))
        || (name.starts_with(".env") && !name.ends_with(".example"))
        // `RECOVERY_FILE_NAME`, also with what a second copy gets, such as ` (1)`.
        || name.starts_with("kloster-recovery-key")
        || (name.ends_with(".json")
            && (name.contains("service-account")
                || name.contains("service_account")
                || name.contains("serviceaccount")
                || name.contains("firebase-adminsdk")
                || name.starts_with("client_secret")))
}

/// Mirrored by `src/lib/sensitive-files.ts`; `src/lib/sensitive-file-cases.json` keeps both in step.
pub(crate) fn is_sensitive_file(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    // Windows drops trailing dots and spaces and treats `name:stream` as the same file.
    let base = lower.split(':').next().unwrap_or(&lower);
    let mut base = base.trim_end_matches([' ', '.']);

    if is_windows_short_name(base) {
        return true;
    }

    loop {
        if matches_sensitive_name(base) {
            return true;
        }

        let Some(stripped) = BACKUP_SUFFIXES
            .iter()
            .find_map(|suffix| base.strip_suffix(suffix))
            .filter(|stripped| !stripped.is_empty())
        else {
            return false;
        };

        // Vim swap files prepend a dot: `.id_rsa.swp` belongs to `id_rsa`.
        if let Some(original) = stripped.strip_prefix('.') {
            if matches_sensitive_name(original) {
                return true;
            }
        }
        base = stripped;
    }
}

pub(crate) fn is_sensitive_component(name: &str) -> bool {
    is_sensitive_file(name)
}

fn path_has_sensitive_component(path: &Path) -> bool {
    path.components().any(|component| match component {
        Component::Normal(segment) => is_sensitive_component(&segment.to_string_lossy()),
        _ => false,
    })
}

/// Checks a resolved path against its granted root. File-name rules apply below the root only, so a
/// parent folder that happens to look like a file name does not block the whole project.
pub(crate) fn is_sensitive_path(root: &Path, path: &Path) -> bool {
    let canonical_root = dunce::canonicalize(root).unwrap_or_else(|_| root.to_path_buf());
    let Ok(relative) = path.strip_prefix(&canonical_root) else {
        return true;
    };

    path_has_sensitive_component(relative)
        || canonical_root
            .components()
            .any(|component| match component {
                Component::Normal(segment) => {
                    let name = segment.to_string_lossy().to_ascii_lowercase();
                    SENSITIVE_DIRECTORIES.contains(&name.as_str())
                }
                _ => false,
            })
}

pub(crate) fn is_sensitive_relative_path(relative: &str) -> bool {
    path_has_sensitive_component(Path::new(relative))
}

fn sensitive_file_error(action: &str) -> CommandError {
    CommandError::new(
        "sensitive_file",
        format!("Sensitive files such as .env and private keys cannot be {action}."),
    )
}

fn is_excluded_directory(name: &str) -> bool {
    EXCLUDED_DIRECTORIES
        .iter()
        .any(|excluded| excluded.eq_ignore_ascii_case(name))
}

pub(crate) fn normalize_relative(relative: &str) -> String {
    Path::new(relative)
        .components()
        .filter_map(|component| match component {
            Component::Normal(segment) => Some(segment.to_string_lossy().into_owned()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("/")
}

fn join_relative(parent: &str, name: &str) -> String {
    if parent.is_empty() {
        name.to_string()
    } else {
        format!("{parent}/{name}")
    }
}

pub fn read_directory(root: &Path, relative: &str) -> CommandResult<DirectoryListing> {
    let canonical_root = dunce::canonicalize(root).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;
    let directory = resolve_project_path(&canonical_root, relative)?;

    if !directory.is_dir() {
        return Err(CommandError::new(
            "path_not_directory",
            "The requested path is not a folder.",
        ));
    }

    if is_sensitive_relative_path(relative) || is_sensitive_path(&canonical_root, &directory) {
        return Err(sensitive_file_error("listed"));
    }

    let normalized = normalize_relative(relative);
    let mut entries = Vec::new();
    let mut truncated = false;

    for entry in std::fs::read_dir(&directory)? {
        let Ok(entry) = entry else {
            continue;
        };

        let name = entry.file_name().to_string_lossy().into_owned();
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        let is_symlink = file_type.is_symlink();

        if is_sensitive_component(&name) {
            continue;
        }

        if is_symlink {
            match dunce::canonicalize(entry.path()) {
                Ok(resolved) if !is_sensitive_path(&canonical_root, &resolved) => {}
                _ => continue,
            }
        }

        let metadata = match std::fs::metadata(entry.path()) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };

        let kind = if metadata.is_dir() {
            FileKind::Directory
        } else if metadata.is_file() {
            FileKind::File
        } else {
            continue;
        };

        if kind == FileKind::Directory && is_excluded_directory(&name) {
            continue;
        }

        entries.push(FileEntry {
            relative_path: join_relative(&normalized, &name),
            name,
            kind,
            size: (kind == FileKind::File).then_some(metadata.len()),
            is_symlink,
        });
    }

    entries.sort_by(|left, right| {
        let left_directory = left.kind == FileKind::Directory;
        let right_directory = right.kind == FileKind::Directory;

        right_directory
            .cmp(&left_directory)
            .then_with(|| left.name.to_lowercase().cmp(&right.name.to_lowercase()))
            .then_with(|| left.name.cmp(&right.name))
    });
    if entries.len() > MAX_DIRECTORY_ENTRIES {
        entries.truncate(MAX_DIRECTORY_ENTRIES);
        truncated = true;
    }

    Ok(DirectoryListing {
        relative_path: normalized,
        entries,
        truncated,
        inaccessible: false,
    })
}

struct TreeEntryCandidate {
    entry: FileEntry,
}

struct TreeWalkState {
    entries: Vec<FileEntry>,
    max_entries: usize,
    truncated: bool,
    inaccessible: bool,
    finished: bool,
}

fn compare_tree_candidates(
    left: &TreeEntryCandidate,
    right: &TreeEntryCandidate,
) -> std::cmp::Ordering {
    let left_directory = left.entry.kind == FileKind::Directory;
    let right_directory = right.entry.kind == FileKind::Directory;

    right_directory
        .cmp(&left_directory)
        .then_with(|| {
            left.entry
                .name
                .to_lowercase()
                .cmp(&right.entry.name.to_lowercase())
        })
        .then_with(|| left.entry.name.cmp(&right.entry.name))
}

fn collect_tree_candidates(
    canonical_root: &Path,
    directory: &Path,
    relative_parent: &str,
) -> std::io::Result<Vec<TreeEntryCandidate>> {
    let mut candidates = Vec::new();

    for entry in std::fs::read_dir(directory)? {
        let Ok(entry) = entry else {
            continue;
        };
        let name = entry.file_name().to_string_lossy().into_owned();

        if is_sensitive_component(&name) {
            continue;
        }

        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        let is_symlink = file_type.is_symlink();

        if is_symlink {
            match dunce::canonicalize(entry.path()) {
                Ok(resolved) if !is_sensitive_path(canonical_root, &resolved) => {}
                _ => continue,
            }
        }

        let metadata = match std::fs::metadata(entry.path()) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        let kind = if metadata.is_dir() {
            FileKind::Directory
        } else if metadata.is_file() {
            FileKind::File
        } else {
            continue;
        };

        if kind == FileKind::Directory && is_excluded_directory(&name) {
            continue;
        }

        candidates.push(TreeEntryCandidate {
            entry: FileEntry {
                relative_path: join_relative(relative_parent, &name),
                name,
                kind,
                size: (kind == FileKind::File).then_some(metadata.len()),
                is_symlink,
            },
        });
    }

    candidates.sort_by(compare_tree_candidates);
    Ok(candidates)
}

fn walk_tree_directory(
    canonical_root: &Path,
    directory: &Path,
    relative_parent: &str,
    depth_left: usize,
    state: &mut TreeWalkState,
) {
    let candidates = match collect_tree_candidates(canonical_root, directory, relative_parent) {
        Ok(candidates) => candidates,
        Err(_) => {
            state.inaccessible = true;
            return;
        }
    };

    for candidate in candidates {
        if state.finished {
            return;
        }
        if state.entries.len() >= state.max_entries {
            state.truncated = true;
            state.finished = true;
            return;
        }

        let entry = candidate.entry;
        let is_directory = entry.kind == FileKind::Directory;
        let should_descend = is_directory && !entry.is_symlink && depth_left > 1;
        let child_directory = should_descend.then(|| directory.join(&entry.name));
        let child_relative = entry.relative_path.clone();
        state.entries.push(entry);

        if let Some(child_directory) = child_directory {
            walk_tree_directory(
                canonical_root,
                &child_directory,
                &child_relative,
                depth_left - 1,
                state,
            );
        }
    }
}

pub fn list_directory_tree(
    root: &Path,
    relative: &str,
    depth: usize,
    max_entries: usize,
) -> CommandResult<DirectoryListing> {
    let canonical_root = dunce::canonicalize(root).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;
    let directory = resolve_project_path(&canonical_root, relative)?;

    if !directory.is_dir() {
        return Err(CommandError::new(
            "path_not_directory",
            "The requested path is not a folder.",
        ));
    }

    if is_sensitive_relative_path(relative) || is_sensitive_path(&canonical_root, &directory) {
        return Err(sensitive_file_error("listed"));
    }

    let normalized = normalize_relative(relative);
    let depth = depth.clamp(1, MAX_TREE_DEPTH);
    let root_candidates = collect_tree_candidates(&canonical_root, &directory, &normalized)
        .map_err(CommandError::from)?;
    let mut state = TreeWalkState {
        entries: Vec::new(),
        max_entries,
        truncated: false,
        inaccessible: false,
        finished: false,
    };

    for candidate in root_candidates {
        if state.finished {
            break;
        }
        if state.entries.len() >= state.max_entries {
            state.truncated = true;
            state.finished = true;
            break;
        }

        let entry = candidate.entry;
        let is_directory = entry.kind == FileKind::Directory;
        let should_descend = is_directory && !entry.is_symlink && depth > 1;
        let child_directory = should_descend.then(|| directory.join(&entry.name));
        let child_relative = entry.relative_path.clone();
        state.entries.push(entry);

        if let Some(child_directory) = child_directory {
            walk_tree_directory(
                &canonical_root,
                &child_directory,
                &child_relative,
                depth - 1,
                &mut state,
            );
        }
    }

    Ok(DirectoryListing {
        relative_path: normalized,
        entries: state.entries,
        truncated: state.truncated,
        inaccessible: state.inaccessible,
    })
}

fn read_preview_at(
    path: &Path,
    relative: &str,
    max_bytes: Option<u64>,
) -> CommandResult<FilePreview> {
    let metadata = std::fs::metadata(path)?;

    if !metadata.is_file() {
        return Err(CommandError::new(
            "path_not_file",
            "The requested path is not a file.",
        ));
    }

    let limit = max_bytes
        .unwrap_or(DEFAULT_PREVIEW_BYTES)
        .clamp(1, MAX_PREVIEW_BYTES);

    let mut file = std::fs::File::open(path)?;
    let mut buffer = Vec::new();
    file.by_ref().take(limit + 1).read_to_end(&mut buffer)?;

    let is_truncated = buffer.len() as u64 > limit;

    if is_truncated {
        buffer.truncate(limit as usize);
    }

    let is_binary = buffer.iter().take(8192).any(|byte| *byte == 0);
    let content = if is_binary {
        None
    } else {
        Some(String::from_utf8_lossy(&buffer).into_owned())
    };

    Ok(FilePreview {
        relative_path: normalize_relative(relative),
        content,
        is_binary,
        is_truncated,
        size: metadata.len(),
    })
}

pub fn preview_file(
    root: &Path,
    relative: &str,
    max_bytes: Option<u64>,
) -> CommandResult<FilePreview> {
    if relative.trim().is_empty() {
        return Err(CommandError::new(
            "path_not_file",
            "Select a file to preview.",
        ));
    }

    let path = resolve_project_path(root, relative)?;

    if is_sensitive_relative_path(relative) || is_sensitive_path(root, &path) {
        return Err(sensitive_file_error("previewed"));
    }

    read_preview_at(&path, relative, max_bytes)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileRangeRead {
    pub path: String,
    pub start_line: usize,
    pub end_line: usize,
    pub total_lines: usize,
    pub content: String,
    pub truncated: bool,
    pub truncated_by: Option<String>,
    pub next_start_line: Option<usize>,
    pub line_truncated: bool,
    pub size_bytes: u64,
}

pub fn read_file_range(
    root: &Path,
    relative: &str,
    start_line: usize,
    line_count: usize,
) -> CommandResult<FileRangeRead> {
    if start_line == 0 || line_count == 0 || line_count > MAX_RANGE_LINE_COUNT {
        return Err(CommandError::new(
            "invalid_range",
            "The requested line range is outside the supported bounds.",
        ));
    }

    if relative.trim().is_empty() {
        return Err(CommandError::new("path_not_file", "Select a file to read."));
    }

    let path = resolve_project_path(root, relative)?;

    if is_sensitive_relative_path(relative) || is_sensitive_path(root, &path) {
        return Err(sensitive_file_error("read"));
    }

    let metadata = std::fs::metadata(&path)?;

    if !metadata.is_file() {
        return Err(CommandError::new(
            "path_not_file",
            "The requested path is not a file.",
        ));
    }

    let size_bytes = metadata.len();

    if size_bytes > MAX_READ_FILE_BYTES {
        return Err(CommandError::new(
            "file_too_large",
            "The file exceeds the 8 MiB read limit.",
        ));
    }

    let mut file = std::fs::File::open(&path)?;
    let mut probe = [0_u8; 8192];
    let mut probe_len = 0;

    while probe_len < probe.len() {
        let read = file.read(&mut probe[probe_len..])?;
        if read == 0 {
            break;
        }
        probe_len += read;
    }

    if probe[..probe_len].contains(&0) {
        return Err(CommandError::new(
            "binary_file",
            "Binary files cannot be read as text.",
        ));
    }

    file.seek(SeekFrom::Start(0))?;
    let mut reader = BufReader::new(file).take(MAX_READ_FILE_BYTES + 1);
    let mut line_buffer = Vec::new();
    let mut total_lines = 0_usize;
    let mut bytes_read = 0_u64;
    let mut content = String::new();
    let mut content_chars = 0_usize;
    let mut selected_lines = 0_usize;
    let mut end_line = 0_usize;
    let mut line_truncated = false;
    let mut truncated_by_char_limit = false;
    let mut next_start_line: Option<usize> = None;
    let requested_end = start_line.saturating_add(line_count - 1);

    loop {
        line_buffer.clear();
        let read = reader.read_until(b'\n', &mut line_buffer)?;

        if read == 0 {
            break;
        }

        bytes_read = bytes_read.saturating_add(read as u64);

        if bytes_read > MAX_READ_FILE_BYTES {
            return Err(CommandError::new(
                "file_too_large",
                "The file exceeds the 8 MiB read limit.",
            ));
        }

        total_lines += 1;

        let raw = std::str::from_utf8(&line_buffer)
            .map_err(|_| CommandError::new("invalid_utf8", "The file is not valid UTF-8 text."))?;
        let text = raw.strip_suffix('\n').unwrap_or(raw);
        let text = text.strip_suffix('\r').unwrap_or(text);

        if truncated_by_char_limit || selected_lines >= line_count || total_lines < start_line {
            continue;
        }

        let rendered = format!("{total_lines}: {text}");
        let rendered_chars = rendered.chars().count();
        let separator_chars = usize::from(selected_lines > 0);
        let needed = rendered_chars.saturating_add(separator_chars);

        if content_chars.saturating_add(needed) > MAX_RANGE_CONTENT_CHARS {
            if selected_lines == 0 && content.is_empty() {
                let prefix = rendered
                    .chars()
                    .take(MAX_RANGE_CONTENT_CHARS)
                    .collect::<String>();
                content_chars = prefix.chars().count();
                content = prefix;
                end_line = total_lines;
                selected_lines = 1;
                line_truncated = true;
                truncated_by_char_limit = true;
                next_start_line = Some(total_lines + 1);
            } else {
                truncated_by_char_limit = true;
                next_start_line = Some(total_lines);
            }
            continue;
        }

        if selected_lines > 0 {
            content.push('\n');
            content_chars += 1;
        }
        content.push_str(&rendered);
        content_chars += rendered_chars;
        selected_lines += 1;
        end_line = total_lines;
    }

    if total_lines == 0 {
        return Ok(FileRangeRead {
            path: normalize_relative(relative),
            start_line: 1,
            end_line: 0,
            total_lines: 0,
            content: String::new(),
            truncated: false,
            truncated_by: None,
            next_start_line: None,
            line_truncated: false,
            size_bytes,
        });
    }

    if start_line > total_lines {
        return Err(CommandError::new(
            "invalid_range",
            "The requested start line is past the end of the file.",
        ));
    }

    let (truncated, truncated_by) = if truncated_by_char_limit {
        (true, Some("char_limit".to_string()))
    } else if selected_lines == line_count && total_lines > requested_end {
        next_start_line = Some(requested_end + 1);
        (true, Some("line_count".to_string()))
    } else {
        next_start_line = None;
        (false, None)
    };

    Ok(FileRangeRead {
        path: normalize_relative(relative),
        start_line,
        end_line,
        total_lines,
        content,
        truncated,
        truncated_by,
        next_start_line,
        line_truncated,
        size_bytes,
    })
}

/// The real place of a file that the person picked, and its path inside the project.
fn picked_file(root: &Path, absolute: &str) -> CommandResult<(PathBuf, String)> {
    let absolute_path = Path::new(absolute);

    if !absolute_path.is_absolute() {
        return Err(CommandError::invalid_path(
            "Attachment paths must be absolute.",
        ));
    }

    let canonical_root = dunce::canonicalize(root).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;
    let candidate = dunce::canonicalize(absolute_path)
        .map_err(|_| CommandError::new("path_not_found", "The selected file does not exist."))?;

    if !candidate.starts_with(&canonical_root) {
        return Err(CommandError::outside_project());
    }

    let relative = candidate
        .strip_prefix(&canonical_root)
        .map_err(|_| CommandError::outside_project())?;
    let relative = relative
        .components()
        .filter_map(|component| match component {
            Component::Normal(segment) => Some(segment.to_string_lossy().into_owned()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("/");

    if relative.is_empty() {
        return Err(CommandError::new(
            "path_not_file",
            "Select a file to attach.",
        ));
    }

    if is_sensitive_path(&canonical_root, &candidate) || is_sensitive_relative_path(&relative) {
        return Err(sensitive_file_error("attached to messages"));
    }

    Ok((candidate, relative))
}

pub fn read_attachment(
    root: &Path,
    absolute: &str,
    max_bytes: Option<u64>,
) -> CommandResult<FilePreview> {
    let (path, relative) = picked_file(root, absolute)?;
    read_preview_at(&path, &relative, max_bytes)
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectImage {
    pub relative_path: String,
    pub size: u64,
    pub image: Image,
}

pub fn read_image(root: &Path, absolute: &str) -> CommandResult<ProjectImage> {
    let (path, relative_path) = picked_file(root, absolute)?;
    let mut bytes = Vec::new();
    std::fs::File::open(path)?
        .take(MAX_IMAGE_BYTES as u64 + 1)
        .read_to_end(&mut bytes)?;

    Ok(ProjectImage {
        relative_path,
        size: bytes.len() as u64,
        image: Image::from_bytes(&bytes)?,
    })
}

#[tauri::command]
pub fn read_project_image(
    state: tauri::State<'_, AppState>,
    project_id: String,
    path: String,
) -> CommandResult<ProjectImage> {
    let root = state
        .db
        .with_connection(|connection| crate::projects::project_root(connection, &project_id))?;

    read_image(&root, &path)
}

/// The files in which teams keep working rules for assistants. The first one that is there counts,
/// because many projects keep the second one only as a pointer to the first.
const RULE_FILES: [&str; 2] = ["AGENTS.md", "CLAUDE.md"];
const MAX_RULE_BYTES: u64 = 64 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectRules {
    pub file: String,
    pub text: String,
    pub truncated: bool,
}

pub fn read_rules(root: &Path) -> CommandResult<Option<ProjectRules>> {
    for file in RULE_FILES {
        // A file that is missing, leads out of the project, or cannot be read gives no rules.
        let Ok(preview) = preview_file(root, file, Some(MAX_RULE_BYTES)) else {
            continue;
        };
        let text = preview.content.unwrap_or_default();

        if !text.trim().is_empty() {
            return Ok(Some(ProjectRules {
                file: file.to_string(),
                text,
                truncated: preview.is_truncated,
            }));
        }
    }

    Ok(None)
}

#[tauri::command]
pub fn read_project_rules(
    state: tauri::State<'_, AppState>,
    project_id: String,
) -> CommandResult<Option<ProjectRules>> {
    let root = state
        .db
        .with_connection(|connection| crate::projects::project_root(connection, &project_id))?;

    read_rules(&root)
}

#[tauri::command]
pub fn list_directory(
    state: tauri::State<'_, AppState>,
    project_id: String,
    relative_path: Option<String>,
) -> CommandResult<DirectoryListing> {
    let root = state
        .db
        .with_connection(|connection| crate::projects::project_root(connection, &project_id))?;

    read_directory(&root, relative_path.as_deref().unwrap_or(""))
}

#[tauri::command]
pub fn read_file_preview(
    state: tauri::State<'_, AppState>,
    project_id: String,
    relative_path: String,
    max_bytes: Option<u64>,
) -> CommandResult<FilePreview> {
    let root = state
        .db
        .with_connection(|connection| crate::projects::project_root(connection, &project_id))?;

    preview_file(&root, &relative_path, max_bytes)
}

#[tauri::command]
pub fn read_project_attachment(
    state: tauri::State<'_, AppState>,
    project_id: String,
    path: String,
    max_bytes: Option<u64>,
) -> CommandResult<FilePreview> {
    let root = state
        .db
        .with_connection(|connection| crate::projects::project_root(connection, &project_id))?;

    read_attachment(&root, &path, max_bytes.or(Some(64 * 1024)))
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileSearchHit {
    pub relative_path: String,
    pub kind: String,
    pub snippet: Option<String>,
    pub line: Option<usize>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectInfoSummary {
    pub name: String,
    pub root_path: String,
    pub top_level_entries: Vec<String>,
    pub has_readme: bool,
    pub has_git: bool,
    pub has_package_json: bool,
    pub has_cargo_toml: bool,
    pub has_pyproject: bool,
    pub top_level_truncated: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchOptions {
    pub path: Option<String>,
    pub glob: Option<String>,
    pub case_sensitive: bool,
    pub limit: usize,
}

impl Default for SearchOptions {
    fn default() -> Self {
        Self {
            path: None,
            glob: None,
            case_sensitive: false,
            limit: 20,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResults {
    pub hits: Vec<FileSearchHit>,
    pub truncated: bool,
    pub results_truncated: bool,
    pub scan_truncated: bool,
    pub visited_files: usize,
    pub scan_limit: usize,
}

fn search_snippet(content: &str, query: &str, case_sensitive: bool) -> String {
    let collapsed = content.split_whitespace().collect::<Vec<_>>().join(" ");
    let match_char = if case_sensitive {
        collapsed
            .find(query)
            .map(|byte_index| collapsed[..byte_index].chars().count())
    } else {
        let lower = collapsed.to_lowercase();
        lower
            .find(&query.to_lowercase())
            .map(|byte_index| lower[..byte_index].chars().count())
    }
    .unwrap_or(0);
    let characters = collapsed.chars().collect::<Vec<_>>();
    let match_char = match_char.min(characters.len());
    let start = match_char
        .saturating_sub(60)
        .min(characters.len().saturating_sub(160));
    let end = (start + 160).min(characters.len());
    let mut snippet = characters[start..end].iter().collect::<String>();

    if start > 0 {
        snippet.insert(0, '…');
    }
    if end < characters.len() {
        snippet.push('…');
    }

    snippet
}

fn glob_segment_matches(pattern: &str, text: &str, case_sensitive: bool) -> bool {
    let pattern_chars = if case_sensitive {
        pattern.chars().collect::<Vec<_>>()
    } else {
        pattern.to_lowercase().chars().collect::<Vec<_>>()
    };
    let text_chars = if case_sensitive {
        text.chars().collect::<Vec<_>>()
    } else {
        text.to_lowercase().chars().collect::<Vec<_>>()
    };
    let text_len = text_chars.len();
    let mut previous = vec![false; text_len + 1];
    let mut current = vec![false; text_len + 1];
    previous[0] = true;

    for pattern_char in pattern_chars {
        current.fill(false);
        if pattern_char == '*' {
            current[0] = previous[0];
            for index in 1..=text_len {
                current[index] = previous[index] || current[index - 1];
            }
        } else {
            for index in 1..=text_len {
                current[index] = previous[index - 1]
                    && (pattern_char == '?' || pattern_char == text_chars[index - 1]);
            }
        }
        std::mem::swap(&mut previous, &mut current);
    }

    previous[text_len]
}

fn glob_segments_match(
    pattern_segments: &[&str],
    path_segments: &[&str],
    case_sensitive: bool,
) -> bool {
    let mut dp = vec![vec![false; path_segments.len() + 1]; pattern_segments.len() + 1];
    dp[0][0] = true;

    for pattern_index in 1..=pattern_segments.len() {
        let pattern_segment = pattern_segments[pattern_index - 1];
        if pattern_segment == "**" {
            dp[pattern_index][0] = dp[pattern_index - 1][0];
            for path_index in 1..=path_segments.len() {
                dp[pattern_index][path_index] =
                    dp[pattern_index - 1][path_index] || dp[pattern_index][path_index - 1];
            }
        } else {
            for path_index in 1..=path_segments.len() {
                dp[pattern_index][path_index] = dp[pattern_index - 1][path_index - 1]
                    && glob_segment_matches(
                        pattern_segment,
                        path_segments[path_index - 1],
                        case_sensitive,
                    );
            }
        }
    }

    dp[pattern_segments.len()][path_segments.len()]
}

fn glob_path_matches(pattern: &str, path: &str, case_sensitive: bool) -> bool {
    let normalized_pattern = pattern.trim().replace('\\', "/");
    let normalized_pattern = normalized_pattern
        .strip_prefix('/')
        .unwrap_or(&normalized_pattern);
    let normalized_pattern = normalized_pattern
        .strip_suffix('/')
        .unwrap_or(normalized_pattern);
    let normalized_path = path.replace('\\', "/");
    let normalized_path = normalized_path.trim_matches('/');
    let pattern_segments = normalized_pattern
        .split('/')
        .filter(|segment| !segment.is_empty())
        .collect::<Vec<_>>();

    if pattern_segments.is_empty() {
        return true;
    }

    let path_segments = normalized_path
        .split('/')
        .filter(|segment| !segment.is_empty())
        .collect::<Vec<_>>();

    glob_segments_match(&pattern_segments, &path_segments, case_sensitive)
}

fn glob_matches(pattern: &str, path: &str, case_sensitive: bool) -> bool {
    let normalized_pattern = pattern.trim().replace('\\', "/");
    let normalized_pattern = normalized_pattern
        .strip_prefix('/')
        .unwrap_or(&normalized_pattern);
    let normalized_pattern = normalized_pattern
        .strip_suffix('/')
        .unwrap_or(normalized_pattern);

    if normalized_pattern.is_empty() {
        return true;
    }

    if !normalized_pattern.contains('/') {
        let name = path.rsplit('/').next().unwrap_or(path);
        return glob_segment_matches(normalized_pattern, name, case_sensitive);
    }

    glob_path_matches(normalized_pattern, path, case_sensitive)
}

struct GitignorePattern {
    pattern: String,
    dir_only: bool,
    path_relative: bool,
}

struct GitignoreMatcher {
    patterns: Vec<GitignorePattern>,
}

impl GitignoreMatcher {
    fn load(canonical_root: &Path) -> Self {
        let path = canonical_root.join(".gitignore");
        let usable = std::fs::metadata(&path)
            .is_ok_and(|metadata| metadata.is_file() && metadata.len() <= MAX_GITIGNORE_BYTES);
        if !usable {
            return Self {
                patterns: Vec::new(),
            };
        }
        let bytes = match std::fs::read(&path) {
            Ok(bytes) if bytes.len() as u64 <= MAX_GITIGNORE_BYTES => bytes,
            _ => {
                return Self {
                    patterns: Vec::new(),
                };
            }
        };
        let text = String::from_utf8_lossy(&bytes);
        let mut patterns = Vec::new();

        for raw_line in text.lines() {
            let line = raw_line.trim();

            if line.is_empty() || line.starts_with('#') || line.starts_with('!') {
                continue;
            }

            let dir_only = line.ends_with('/');
            let mut pattern = if dir_only {
                line.trim_end_matches('/')
            } else {
                line
            };
            let anchored = pattern.starts_with('/');

            if anchored {
                pattern = pattern.trim_start_matches('/');
            }

            if pattern.is_empty() {
                continue;
            }

            patterns.push(GitignorePattern {
                pattern: pattern.to_string(),
                dir_only,
                path_relative: anchored || pattern.contains('/'),
            });
        }

        Self { patterns }
    }

    fn is_ignored(&self, relative: &str, name: &str, is_directory: bool) -> bool {
        self.patterns.iter().any(|entry| {
            if entry.dir_only && !is_directory {
                return false;
            }

            if entry.path_relative {
                glob_path_matches(&entry.pattern, relative, true)
            } else {
                glob_segment_matches(&entry.pattern, name, true)
            }
        })
    }
}

struct CandidateFile {
    path: PathBuf,
    relative: String,
}

struct SearchCandidateState {
    files: Vec<CandidateFile>,
    visited_files: usize,
    scanned_entries: usize,
    scan_truncated: bool,
    scan_limit: usize,
    stop: bool,
}

fn collect_search_candidates(
    directory: &Path,
    relative_parent: &str,
    depth: usize,
    gitignore: &GitignoreMatcher,
    glob: Option<&str>,
    case_sensitive: bool,
    state: &mut SearchCandidateState,
) {
    if state.stop {
        return;
    }
    if depth > SEARCH_MAX_DEPTH {
        state.scan_truncated = true;
        state.stop = true;
        return;
    }

    let Ok(read_dir) = std::fs::read_dir(directory) else {
        return;
    };
    let mut entries = Vec::new();

    for entry in read_dir.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();

        if is_sensitive_component(&name) {
            continue;
        }

        let Ok(file_type) = entry.file_type() else {
            continue;
        };

        if file_type.is_symlink() {
            continue;
        }

        entries.push((name, entry, file_type));
    }

    entries.sort_by(|left, right| left.0.cmp(&right.0));

    for (name, entry, file_type) in entries {
        if state.stop {
            return;
        }
        state.scanned_entries += 1;
        if state.scanned_entries > SEARCH_ENTRY_LIMIT {
            state.scan_truncated = true;
            state.stop = true;
            return;
        }

        let relative = join_relative(relative_parent, &name);

        if file_type.is_dir() {
            if is_excluded_directory(&name) || gitignore.is_ignored(&relative, &name, true) {
                continue;
            }
            collect_search_candidates(
                &entry.path(),
                &relative,
                depth + 1,
                gitignore,
                glob,
                case_sensitive,
                state,
            );
        } else if file_type.is_file() {
            if gitignore.is_ignored(&relative, &name, false) {
                continue;
            }
            if let Some(glob) = glob {
                if !glob_matches(glob, &relative, case_sensitive) {
                    continue;
                }
            }
            if state.visited_files >= state.scan_limit {
                state.scan_truncated = true;
                state.stop = true;
                return;
            }
            state.visited_files += 1;
            state.files.push(CandidateFile {
                path: entry.path(),
                relative,
            });
        }
    }
}

fn search_files_with_scan_limit(
    root: &Path,
    query: &str,
    options: SearchOptions,
    scan_limit: usize,
) -> CommandResult<SearchResults> {
    let needle = query.trim();

    if needle.is_empty() || needle.chars().count() > 100 {
        return Err(CommandError::new(
            "invalid_search",
            "Search queries must be between 1 and 100 characters.",
        ));
    }

    let limit = options.limit.clamp(1, 50);
    let canonical_root = dunce::canonicalize(root).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;
    let scope_input = options.path.as_deref().unwrap_or("");
    let directory = resolve_project_path(&canonical_root, scope_input)?;

    if is_sensitive_relative_path(scope_input) || is_sensitive_path(&canonical_root, &directory) {
        return Err(sensitive_file_error("searched"));
    }

    if !directory.is_dir() {
        return Err(CommandError::new(
            "path_not_directory",
            "The requested search path is not a folder.",
        ));
    }

    let scope_relative = directory
        .strip_prefix(&canonical_root)
        .map(|relative| {
            relative
                .components()
                .filter_map(|component| match component {
                    Component::Normal(segment) => Some(segment.to_string_lossy().into_owned()),
                    _ => None,
                })
                .collect::<Vec<_>>()
                .join("/")
        })
        .unwrap_or_default();
    let gitignore = GitignoreMatcher::load(&canonical_root);
    let glob = options
        .glob
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let mut candidates = SearchCandidateState {
        files: Vec::new(),
        visited_files: 0,
        scanned_entries: 0,
        scan_truncated: false,
        scan_limit,
        stop: false,
    };

    collect_search_candidates(
        &directory,
        &scope_relative,
        0,
        &gitignore,
        glob,
        options.case_sensitive,
        &mut candidates,
    );
    candidates
        .files
        .sort_by(|left, right| left.relative.cmp(&right.relative));

    let needle_lower = needle.to_lowercase();
    let mut hits = Vec::new();
    let mut results_truncated = false;
    let mut scanned_bytes = 0_u64;
    let mut scan_truncated = candidates.scan_truncated;

    for candidate in candidates.files {
        let path_matched = if options.case_sensitive {
            candidate.relative.contains(needle)
        } else {
            candidate.relative.to_lowercase().contains(&needle_lower)
        };

        if path_matched {
            hits.push(FileSearchHit {
                relative_path: candidate.relative.clone(),
                kind: "path".to_string(),
                snippet: None,
                line: None,
            });

            if hits.len() > limit {
                results_truncated = true;
                break;
            }
        }

        let metadata = match std::fs::metadata(&candidate.path) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };

        if !metadata.is_file() || metadata.len() > MAX_SEARCH_FILE_BYTES {
            continue;
        }
        if scanned_bytes.saturating_add(metadata.len()) > SEARCH_TOTAL_BYTES_LIMIT {
            scan_truncated = true;
            break;
        }
        scanned_bytes = scanned_bytes.saturating_add(metadata.len());

        let bytes = match std::fs::read(&candidate.path) {
            Ok(bytes) if bytes.len() as u64 <= MAX_SEARCH_FILE_BYTES => bytes,
            _ => continue,
        };

        if bytes.iter().take(8192).any(|byte| *byte == 0) {
            continue;
        }

        let content = String::from_utf8_lossy(&bytes);

        for (index, line) in content.lines().enumerate() {
            let matched = if options.case_sensitive {
                line.contains(needle)
            } else {
                line.to_lowercase().contains(&needle_lower)
            };

            if matched {
                hits.push(FileSearchHit {
                    relative_path: candidate.relative.clone(),
                    kind: "content".to_string(),
                    snippet: Some(search_snippet(line, needle, options.case_sensitive)),
                    line: Some(index + 1),
                });

                if hits.len() > limit {
                    results_truncated = true;
                    break;
                }
            }
        }

        if results_truncated {
            break;
        }
    }

    if results_truncated {
        hits.truncate(limit);
    }

    hits.sort_by(|left, right| {
        left.relative_path
            .cmp(&right.relative_path)
            .then_with(|| left.line.cmp(&right.line))
    });

    Ok(SearchResults {
        hits,
        truncated: results_truncated || scan_truncated,
        results_truncated,
        scan_truncated,
        visited_files: candidates.visited_files,
        scan_limit,
    })
}

pub fn search_files_detailed(
    root: &Path,
    query: &str,
    options: SearchOptions,
) -> CommandResult<SearchResults> {
    search_files_with_scan_limit(root, query, options, SEARCH_SCAN_LIMIT)
}

pub fn search_files(root: &Path, query: &str, limit: usize) -> CommandResult<Vec<FileSearchHit>> {
    let results = search_files_detailed(
        root,
        query,
        SearchOptions {
            path: None,
            glob: None,
            case_sensitive: false,
            limit,
        },
    )?;

    Ok(results.hits)
}

pub fn summarize_project(root: &Path, name: &str) -> CommandResult<ProjectInfoSummary> {
    let canonical_root = dunce::canonicalize(root).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;
    let mut entries = Vec::new();
    let mut has_readme = false;
    let mut has_git = false;
    let mut has_package_json = false;
    let mut has_cargo_toml = false;
    let mut has_pyproject = false;
    let mut top_level_truncated = false;
    let mut scanned = 0_usize;

    if let Ok(directory) = std::fs::read_dir(&canonical_root) {
        for entry in directory.flatten() {
            if scanned >= MAX_PROJECT_TOP_LEVEL_SCAN {
                top_level_truncated = true;
                break;
            }
            scanned += 1;

            let entry_name = entry.file_name().to_string_lossy().into_owned();
            let lower = entry_name.to_lowercase();
            has_readme |= lower.starts_with("readme");
            has_git |= lower == ".git";
            has_package_json |= lower == "package.json";
            has_cargo_toml |= lower == "cargo.toml";
            has_pyproject |= lower == "pyproject.toml";

            if is_sensitive_component(&entry_name) {
                continue;
            }

            let suffix = if entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false) {
                "/"
            } else {
                ""
            };
            entries.push(format!("{entry_name}{suffix}"));
        }
    }

    entries.sort();
    if entries.len() > MAX_PROJECT_TOP_LEVEL_ENTRIES {
        entries.truncate(MAX_PROJECT_TOP_LEVEL_ENTRIES);
        top_level_truncated = true;
    }

    Ok(ProjectInfoSummary {
        name: name.to_string(),
        root_path: canonical_root.to_string_lossy().into_owned(),
        top_level_entries: entries,
        has_readme,
        has_git,
        has_package_json,
        has_cargo_toml,
        has_pyproject,
        top_level_truncated,
    })
}

#[tauri::command]
pub fn search_project_files(
    state: tauri::State<'_, AppState>,
    project_id: String,
    query: String,
    limit: Option<usize>,
) -> CommandResult<Vec<FileSearchHit>> {
    let root = state
        .db
        .with_connection(|connection| crate::projects::project_root(connection, &project_id))?;

    search_files(&root, &query, limit.unwrap_or(20))
}

#[tauri::command]
pub fn get_project_info(
    state: tauri::State<'_, AppState>,
    project_id: String,
) -> CommandResult<ProjectInfoSummary> {
    let (name, root) = state.db.with_connection(|connection| {
        let project = crate::projects::find_project(connection, &project_id)?;
        Ok((project.name, std::path::PathBuf::from(project.root_path)))
    })?;

    summarize_project(&root, &name)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    fn create_project_tree() -> tempfile::TempDir {
        let root = tempdir().expect("root");
        fs::create_dir_all(root.path().join("src")).expect("src dir");
        fs::create_dir_all(root.path().join("node_modules/pkg")).expect("node_modules");
        fs::create_dir_all(root.path().join(".git")).expect(".git");
        fs::write(root.path().join("src/main.ts"), "export {};").expect("src file");
        fs::write(root.path().join("node_modules/pkg/index.js"), "ignored").expect("vendor file");
        fs::write(root.path().join(".git/config"), "ignored").expect("git file");
        fs::write(root.path().join("zeta.txt"), "z").expect("zeta");
        fs::write(root.path().join("Alpha.txt"), "a").expect("alpha");

        root
    }

    #[test]
    fn reads_a_picture_only_from_inside_the_project() {
        let root = create_project_tree();
        let picture = root.path().join("logo.png");
        fs::write(&picture, b"\x89PNG\r\n\x1a\nrest").expect("picture");
        let read = read_image(root.path(), &picture.to_string_lossy()).expect("image");
        assert_eq!(read.relative_path, "logo.png");
        assert_eq!(read.image.media_type, "image/png");

        let outside = tempfile::tempdir().expect("outside");
        let other = outside.path().join("logo.png");
        fs::copy(&picture, &other).expect("copy");
        assert_eq!(
            read_image(root.path(), &other.to_string_lossy())
                .unwrap_err()
                .code,
            "path_outside_project"
        );
    }

    #[test]
    fn reads_the_rules_of_a_project_from_the_first_file_that_has_some() {
        let root = create_project_tree();
        assert_eq!(read_rules(root.path()).expect("no rules"), None);

        fs::write(root.path().join("CLAUDE.md"), "Use tabs.").expect("claude");
        let rules = read_rules(root.path()).expect("rules").expect("some");
        assert_eq!(
            (rules.file.as_str(), rules.text.as_str()),
            ("CLAUDE.md", "Use tabs.")
        );

        fs::write(root.path().join("AGENTS.md"), " \n").expect("empty agents");
        assert_eq!(
            read_rules(root.path()).expect("rules").expect("some").file,
            "CLAUDE.md"
        );

        fs::write(root.path().join("AGENTS.md"), "a".repeat(70 * 1024)).expect("agents");
        let rules = read_rules(root.path()).expect("rules").expect("some");
        assert_eq!(rules.file, "AGENTS.md");
        assert_eq!(rules.text.len(), 64 * 1024);
        assert!(rules.truncated);
    }

    #[test]
    fn lists_directories_first_and_excludes_noise() {
        let root = create_project_tree();
        let listing = read_directory(root.path(), "").expect("listing");

        let names = listing
            .entries
            .iter()
            .map(|entry| entry.name.as_str())
            .collect::<Vec<_>>();
        assert_eq!(names, vec!["src", "Alpha.txt", "zeta.txt"]);
        assert_eq!(listing.entries[0].kind, FileKind::Directory);
        assert_eq!(listing.entries[1].kind, FileKind::File);
        assert_eq!(listing.entries[1].relative_path, "Alpha.txt");
        assert!(!listing.truncated);
    }

    #[test]
    fn lists_nested_directories() {
        let root = create_project_tree();
        let listing = read_directory(root.path(), "src").expect("listing");

        assert_eq!(listing.relative_path, "src");
        assert_eq!(listing.entries.len(), 1);
        assert_eq!(listing.entries[0].relative_path, "src/main.ts");
    }

    #[test]
    fn searches_file_paths_and_contents_read_only() {
        let root = create_project_tree();

        let path_hits = search_files(root.path(), "zeta", 10).expect("path search");
        assert_eq!(path_hits.len(), 1);
        assert_eq!(path_hits[0].relative_path, "zeta.txt");
        assert_eq!(path_hits[0].kind, "path");

        let content_hits = search_files(root.path(), "export", 10).expect("content search");
        assert_eq!(content_hits.len(), 1);
        assert_eq!(content_hits[0].relative_path, "src/main.ts");
        assert_eq!(content_hits[0].kind, "content");
        assert!(
            content_hits[0]
                .snippet
                .as_deref()
                .is_some_and(|snippet| snippet.contains("export"))
        );

        let excluded = search_files(root.path(), "ignored", 10).expect("excluded search");
        assert!(excluded.is_empty());

        fs::write(root.path().join(".env"), "SUPERSECRET=1").expect("secret fixture");
        let secrets = search_files(root.path(), "SUPERSECRET", 10).expect("secret search");
        assert!(secrets.is_empty());

        let invalid = search_files(root.path(), "  ", 10).expect_err("empty");
        assert_eq!(invalid.code, "invalid_search");
    }

    #[test]
    fn summarizes_project_metadata() {
        let root = create_project_tree();
        let info = summarize_project(root.path(), "Demo").expect("project info");

        assert_eq!(info.name, "Demo");
        assert!(info.has_git);
        assert!(info.top_level_entries.iter().any(|entry| entry == "src/"));
        assert!(!info.has_package_json);
        assert!(!info.has_cargo_toml);
    }

    #[test]
    fn hides_and_rejects_sensitive_files_but_allows_env_example() {
        let root = create_project_tree();
        let sensitive_names = [
            ".env",
            ".env.local",
            ".env.production",
            ".ENV.LOCAL",
            "private.pem",
            "PRIVATE.PEM",
            "server.key",
            "cert.p12",
            "cert.pfx",
            "id_rsa",
            "id_ed25519",
        ];

        for name in sensitive_names {
            fs::write(root.path().join(name), "sensitive-fixture-content").expect("secret fixture");
        }
        fs::write(root.path().join(".env.example"), "EXAMPLE_VALUE=1").expect("example fixture");

        let listing = read_directory(root.path(), "").expect("listing");
        let listed = listing
            .entries
            .iter()
            .map(|entry| entry.name.as_str())
            .collect::<Vec<_>>();
        assert!(listed.contains(&".env.example"));
        for name in sensitive_names {
            assert!(!listed.contains(&name), "{name} must be hidden from tree");
        }

        for name in sensitive_names {
            let preview = preview_file(root.path(), name, None).expect_err("preview must fail");
            assert_eq!(preview.code, "sensitive_file");
            assert!(preview.message.contains("cannot be previewed"));
            assert!(!preview.message.contains("sensitive-fixture-content"));

            let absolute = root.path().join(name);
            let attachment =
                read_attachment(root.path(), absolute.to_str().expect("fixture path"), None)
                    .expect_err("attachment must fail");
            assert_eq!(attachment.code, "sensitive_file");
            assert!(attachment.message.contains("attached to messages"));
            assert!(!attachment.message.contains("sensitive-fixture-content"));
        }

        let example = preview_file(root.path(), ".env.example", None).expect("example allowed");
        assert_eq!(example.content.as_deref(), Some("EXAMPLE_VALUE=1"));
        let example_attachment = read_attachment(
            root.path(),
            root.path()
                .join(".env.example")
                .to_str()
                .expect("example path"),
            None,
        )
        .expect("example attachment allowed");
        assert_eq!(example_attachment.relative_path, ".env.example");
        let ordinary = read_attachment(
            root.path(),
            root.path()
                .join("src/main.ts")
                .to_str()
                .expect("ordinary path"),
            None,
        )
        .expect("ordinary attachment allowed");
        assert_eq!(ordinary.relative_path, "src/main.ts");
    }

    #[test]
    fn blocks_symlinks_aliasing_sensitive_files() {
        let root = tempdir().expect("root");
        fs::write(root.path().join(".env"), "sensitive-fixture-content").expect("secret fixture");
        let link = root.path().join("safe-alias.txt");

        #[cfg(unix)]
        let link_result = std::os::unix::fs::symlink(root.path().join(".env"), &link);
        #[cfg(windows)]
        let link_result = std::os::windows::fs::symlink_file(root.path().join(".env"), &link);
        #[cfg(not(any(unix, windows)))]
        let link_result: std::io::Result<()> = Err(std::io::Error::other("unsupported platform"));

        if link_result.is_err() {
            eprintln!("skipping sensitive symlink test: symlinks are unavailable");
            return;
        }

        let listing = read_directory(root.path(), "").expect("listing");
        assert!(
            listing
                .entries
                .iter()
                .all(|entry| entry.name != "safe-alias.txt")
        );

        let preview = preview_file(root.path(), "safe-alias.txt", None).expect_err("alias preview");
        assert_eq!(preview.code, "sensitive_file");
        assert!(!preview.message.contains("sensitive-fixture-content"));

        let attachment = read_attachment(root.path(), link.to_str().expect("alias path"), None)
            .expect_err("alias attachment");
        assert_eq!(attachment.code, "sensitive_file");
        assert!(!attachment.message.contains("sensitive-fixture-content"));
    }

    #[test]
    fn reads_attachments_only_inside_the_project() {
        let root = create_project_tree();
        let inside = root.path().join("src/main.ts");
        let preview = read_attachment(
            root.path(),
            inside.to_str().expect("inside path"),
            Some(64 * 1024),
        )
        .expect("attachment");

        assert_eq!(preview.relative_path, "src/main.ts");
        assert_eq!(preview.content.as_deref(), Some("export {};"));

        let outside = tempdir().expect("outside");
        fs::write(outside.path().join("secret.txt"), "secret").expect("outside file");
        let rejected = read_attachment(
            root.path(),
            outside
                .path()
                .join("secret.txt")
                .to_str()
                .expect("outside path"),
            None,
        )
        .expect_err("outside attachment");
        assert_eq!(rejected.code, "path_outside_project");

        let directory = read_attachment(
            root.path(),
            root.path().join("src").to_str().expect("directory path"),
            None,
        )
        .expect_err("directory attachment");
        assert_eq!(directory.code, "path_not_file");
    }

    #[test]
    fn previews_utf8_files() {
        let root = create_project_tree();
        let preview = preview_file(root.path(), "src/main.ts", None).expect("preview");

        assert_eq!(preview.relative_path, "src/main.ts");
        assert_eq!(preview.content.as_deref(), Some("export {};"));
        assert!(!preview.is_binary);
        assert!(!preview.is_truncated);
        assert_eq!(preview.size, 10);
    }

    #[test]
    fn truncates_large_previews() {
        let root = tempdir().expect("root");
        fs::write(root.path().join("large.txt"), "abcdefghij").expect("write");

        let preview = preview_file(root.path(), "large.txt", Some(4)).expect("preview");
        assert_eq!(preview.content.as_deref(), Some("abcd"));
        assert!(preview.is_truncated);
        assert_eq!(preview.size, 10);
    }

    #[test]
    fn flags_binary_files() {
        let root = tempdir().expect("root");
        fs::write(root.path().join("image.bin"), [0_u8, 1, 2, 3]).expect("write");

        let preview = preview_file(root.path(), "image.bin", None).expect("preview");
        assert!(preview.is_binary);
        assert_eq!(preview.content, None);
    }

    #[test]
    fn rejects_listing_when_the_granted_root_is_gone() {
        let root = tempdir().expect("root");
        let root_path = root.path().to_path_buf();
        fs::remove_dir_all(&root_path).expect("remove granted root");

        let error = read_directory(&root_path, "").expect_err("missing grant");
        assert_eq!(error.code, "project_root_unavailable");
    }

    #[test]
    fn rejects_directories_and_traversal() {
        let root = create_project_tree();

        let directory = preview_file(root.path(), "src", None).expect_err("directory");
        assert_eq!(directory.code, "path_not_file");

        let traversal = read_directory(root.path(), "../").expect_err("traversal");
        assert_eq!(traversal.code, "path_outside_project");

        let missing = preview_file(root.path(), "missing.txt", None).expect_err("missing");
        assert_eq!(missing.code, "path_not_found");
    }

    #[test]
    fn sensitive_policy_is_path_aware_and_covers_credential_names() {
        let root = tempdir().expect("root");
        let sensitive_files = [
            ".npmrc",
            ".netrc",
            ".git-credentials",
            ".pypirc",
            "credentials.json",
            "secrets.json",
            "cert.p8",
            "store.jks",
            "vault.kdbx",
            "id_dsa",
            ".env.local",
            "private.pem",
        ];

        for name in sensitive_files {
            fs::write(root.path().join(name), "fixture-secret-value").expect("secret fixture");
        }
        fs::create_dir_all(root.path().join(".ssh")).expect("ssh dir");
        fs::create_dir_all(root.path().join(".aws")).expect("aws dir");
        fs::create_dir_all(root.path().join(".gnupg")).expect("gnupg dir");
        fs::write(root.path().join(".ssh/config"), "fixture-secret-value").expect("ssh file");
        fs::write(root.path().join(".aws/credentials"), "fixture-secret-value").expect("aws file");
        fs::write(
            root.path().join(".gnupg/secring.gpg"),
            "fixture-secret-value",
        )
        .expect("gnupg file");
        fs::write(root.path().join("normal.txt"), "ordinary content").expect("normal file");
        fs::write(root.path().join(".env.example"), "EXAMPLE_VALUE=1").expect("example");

        for relative in [
            ".npmrc",
            ".netrc",
            ".git-credentials",
            ".pypirc",
            "credentials.json",
            "secrets.json",
            "cert.p8",
            "store.jks",
            "vault.kdbx",
            "id_dsa",
            "src/.aws/credentials",
            "src/.ssh/config",
            "src/.gnupg/key",
        ] {
            assert!(
                is_sensitive_relative_path(relative),
                "{relative} must be sensitive"
            );
        }
        assert!(is_sensitive_file("CREDENTIALS.JSON"));
        let cases: serde_json::Value =
            serde_json::from_str(include_str!("../../src/lib/sensitive-file-cases.json"))
                .expect("shared sensitive name cases");
        for (list, expected) in [("sensitive", true), ("allowed", false)] {
            for name in cases[list].as_array().expect("case list") {
                let name = name.as_str().expect("case name");
                assert_eq!(is_sensitive_file(name), expected, "{name}");
            }
        }
        assert!(is_sensitive_file("MY.P8"));
        assert!(!is_sensitive_relative_path(".env.example"));
        assert!(!is_sensitive_relative_path("src/normal.txt"));

        let listing = read_directory(root.path(), "").expect("listing");
        let listed = listing
            .entries
            .iter()
            .map(|entry| entry.name.as_str())
            .collect::<Vec<_>>();
        assert!(listed.contains(&".env.example"));
        assert!(listed.contains(&"normal.txt"));
        for hidden in [
            ".npmrc",
            ".netrc",
            ".git-credentials",
            ".pypirc",
            "credentials.json",
            "secrets.json",
            "cert.p8",
            "store.jks",
            "vault.kdbx",
            "id_dsa",
            ".ssh",
            ".aws",
            ".gnupg",
        ] {
            assert!(!listed.contains(&hidden), "{hidden} must be hidden");
        }

        for relative in [
            ".npmrc",
            ".netrc",
            ".git-credentials",
            ".pypirc",
            "credentials.json",
            "secrets.json",
            "cert.p8",
            "store.jks",
            "vault.kdbx",
            "id_dsa",
            ".ssh/config",
            ".aws/credentials",
            ".gnupg/secring.gpg",
        ] {
            let error = preview_file(root.path(), relative, None).expect_err("sensitive");
            assert_eq!(error.code, "sensitive_file", "{relative}");
            assert!(!error.message.contains("fixture-secret-value"));
        }

        assert_eq!(
            read_directory(root.path(), ".ssh")
                .expect_err("sensitive directory listing")
                .code,
            "sensitive_file"
        );
        assert_eq!(
            list_directory_tree(root.path(), ".ssh", 1, 10)
                .expect_err("sensitive tree listing")
                .code,
            "sensitive_file"
        );

        let hits = search_files(root.path(), "fixture-secret-value", 20).expect("search");
        assert!(hits.is_empty());

        let info = summarize_project(root.path(), "Demo").expect("summary");
        assert!(!info.top_level_truncated);
        assert!(
            info.top_level_entries
                .iter()
                .any(|entry| entry == ".env.example")
        );
        for hidden in [
            ".npmrc/",
            ".npmrc",
            "credentials.json",
            "secrets.json",
            ".ssh/",
            ".aws/",
            ".gnupg/",
            "id_dsa",
        ] {
            assert!(
                !info.top_level_entries.iter().any(|entry| entry == hidden),
                "{hidden} must not leak"
            );
        }
    }

    fn tree_names(listing: &DirectoryListing) -> Vec<&str> {
        listing
            .entries
            .iter()
            .map(|entry| entry.relative_path.as_str())
            .collect::<Vec<_>>()
    }

    #[test]
    fn list_directory_tree_is_deterministic_bounded_by_depth_and_sorted() {
        let root = tempdir().expect("root");
        fs::create_dir_all(root.path().join("alpha/nested/deep")).expect("deep dirs");
        fs::create_dir_all(root.path().join("beta")).expect("beta dir");
        fs::create_dir_all(root.path().join("node_modules/pkg")).expect("excluded dir");
        fs::create_dir_all(root.path().join(".ssh")).expect("sensitive dir");
        fs::write(root.path().join("zeta.txt"), "z").expect("zeta");
        fs::write(root.path().join("Alpha.txt"), "a").expect("alpha");
        fs::write(root.path().join("alpha/a.txt"), "a").expect("a file");
        fs::write(root.path().join("alpha/nested/b.txt"), "b").expect("b file");
        fs::write(root.path().join("alpha/nested/deep/c.txt"), "c").expect("c file");
        fs::write(root.path().join("beta/x.txt"), "x").expect("x file");
        fs::write(root.path().join("node_modules/pkg/index.js"), "ignored").expect("vendor");
        fs::write(root.path().join(".ssh/config"), "ignored").expect("ssh");

        let depth_one = list_directory_tree(root.path(), "", 1, 100).expect("depth one");
        let names = depth_one
            .entries
            .iter()
            .map(|entry| entry.name.as_str())
            .collect::<Vec<_>>();
        assert_eq!(names, vec!["alpha", "beta", "Alpha.txt", "zeta.txt"]);
        assert!(depth_one.entries[0].kind == FileKind::Directory);
        assert_eq!(depth_one.entries[2].kind, FileKind::File);
        assert!(!depth_one.truncated);
        assert!(!depth_one.inaccessible);

        let depth_two = list_directory_tree(root.path(), "", 2, 100).expect("depth two");
        let names = tree_names(&depth_two);
        assert!(names.contains(&"alpha/a.txt"));
        assert!(names.contains(&"alpha/nested"));
        assert!(names.contains(&"beta/x.txt"));
        assert!(!names.contains(&"alpha/nested/b.txt"));
        assert_eq!(
            depth_two,
            list_directory_tree(root.path(), "", 2, 100).expect("again")
        );

        let depth_three = list_directory_tree(root.path(), "", 3, 100).expect("depth three");
        let names = tree_names(&depth_three);
        assert!(names.contains(&"alpha/nested/b.txt"));
        assert!(names.contains(&"alpha/nested/deep"));
        assert!(!names.contains(&"alpha/nested/deep/c.txt"));
        assert_eq!(
            depth_three,
            list_directory_tree(root.path(), "", 10, 100).expect("clamped depth")
        );

        let nested = list_directory_tree(root.path(), "alpha", 1, 100).expect("nested");
        assert_eq!(nested.relative_path, "alpha");
        assert_eq!(tree_names(&nested), vec!["alpha/nested", "alpha/a.txt"]);

        let limited = list_directory_tree(root.path(), "", 1, 2).expect("limited");
        assert_eq!(
            limited
                .entries
                .iter()
                .map(|entry| entry.name.as_str())
                .collect::<Vec<_>>(),
            vec!["alpha", "beta"]
        );
        assert!(limited.truncated);

        let exact = list_directory_tree(root.path(), "", 1, 4).expect("exact");
        assert!(!exact.truncated);
        assert_eq!(exact.entries.len(), 4);
    }

    #[test]
    fn list_directory_tree_sorts_files_before_applying_limits() {
        let root = tempdir().expect("root");
        fs::write(root.path().join("zeta.txt"), "z").expect("zeta");
        fs::write(root.path().join("Alpha.txt"), "a").expect("parallel");
        fs::write(root.path().join("beta.txt"), "b").expect("beta");

        let limited = list_directory_tree(root.path(), "", 1, 2).expect("limited");
        assert_eq!(
            limited
                .entries
                .iter()
                .map(|entry| entry.name.as_str())
                .collect::<Vec<_>>(),
            vec!["Alpha.txt", "beta.txt"]
        );
        assert!(limited.truncated);
    }

    #[test]
    fn ranged_read_handles_offsets_line_endings_and_errors() {
        let root = tempdir().expect("root");
        fs::write(
            root.path().join("lines.txt"),
            "one\nTwo\nthree\nFour\nfive\nsix",
        )
        .expect("lines");
        fs::write(root.path().join("crlf.txt"), "a\r\nb\r\n").expect("crlf");
        fs::write(root.path().join("trailing.txt"), "a\nb\n").expect("trailing");
        fs::write(root.path().join("empty.txt"), "").expect("empty");
        fs::write(root.path().join("binary.bin"), [0_u8, 1, 2, 3]).expect("binary");
        fs::write(root.path().join("invalid.txt"), [b'o', b'k', b'\n', 0xff]).expect("invalid");
        fs::write(root.path().join(".env"), "secret").expect("secret");

        let full = read_file_range(root.path(), "lines.txt", 1, 400).expect("full");
        assert_eq!(full.path, "lines.txt");
        assert_eq!(full.start_line, 1);
        assert_eq!(full.end_line, 6);
        assert_eq!(full.total_lines, 6);
        assert_eq!(
            full.content,
            "1: one\n2: Two\n3: three\n4: Four\n5: five\n6: six"
        );
        assert!(!full.truncated);
        assert_eq!(full.truncated_by, None);
        assert_eq!(full.next_start_line, None);
        assert!(!full.line_truncated);

        let offset = read_file_range(root.path(), "lines.txt", 2, 2).expect("offset");
        assert_eq!(offset.start_line, 2);
        assert_eq!(offset.end_line, 3);
        assert_eq!(offset.total_lines, 6);
        assert_eq!(offset.content, "2: Two\n3: three");
        assert!(offset.truncated);
        assert_eq!(offset.truncated_by.as_deref(), Some("line_count"));
        assert_eq!(offset.next_start_line, Some(4));

        let tail = read_file_range(root.path(), "lines.txt", 5, 2).expect("tail");
        assert_eq!(tail.start_line, 5);
        assert_eq!(tail.end_line, 6);
        assert_eq!(tail.content, "5: five\n6: six");
        assert!(!tail.truncated);
        assert_eq!(tail.next_start_line, None);

        let crlf = read_file_range(root.path(), "crlf.txt", 1, 10).expect("crlf");
        assert_eq!(crlf.total_lines, 2);
        assert_eq!(crlf.content, "1: a\n2: b");
        assert!(!crlf.truncated);

        let trailing = read_file_range(root.path(), "trailing.txt", 1, 10).expect("trailing");
        assert_eq!(trailing.total_lines, 2);
        assert_eq!(trailing.content, "1: a\n2: b");

        let empty = read_file_range(root.path(), "empty.txt", 1, 400).expect("empty");
        assert_eq!(empty.start_line, 1);
        assert_eq!(empty.end_line, 0);
        assert_eq!(empty.total_lines, 0);
        assert_eq!(empty.content, "");
        assert!(!empty.truncated);
        assert_eq!(empty.truncated_by, None);
        assert_eq!(empty.next_start_line, None);
        assert!(!empty.line_truncated);
        assert_eq!(empty.size_bytes, 0);

        assert_eq!(
            read_file_range(root.path(), "lines.txt", 7, 1)
                .expect_err("past end")
                .code,
            "invalid_range"
        );
        assert_eq!(
            read_file_range(root.path(), "lines.txt", 0, 1)
                .expect_err("zero start")
                .code,
            "invalid_range"
        );
        assert_eq!(
            read_file_range(root.path(), "lines.txt", 1, 0)
                .expect_err("zero count")
                .code,
            "invalid_range"
        );
        assert_eq!(
            read_file_range(root.path(), "lines.txt", 1, 2001)
                .expect_err("too many lines")
                .code,
            "invalid_range"
        );
        assert_eq!(
            read_file_range(root.path(), "missing.txt", 1, 10)
                .expect_err("missing")
                .code,
            "path_not_found"
        );
        assert_eq!(
            read_file_range(root.path(), ".env", 1, 10)
                .expect_err("sensitive")
                .code,
            "sensitive_file"
        );
        assert_eq!(
            read_file_range(root.path(), "binary.bin", 1, 10)
                .expect_err("binary")
                .code,
            "binary_file"
        );
        assert_eq!(
            read_file_range(root.path(), "invalid.txt", 1, 10)
                .expect_err("invalid utf8")
                .code,
            "invalid_utf8"
        );

        fs::create_dir_all(root.path().join("dir")).expect("dir");
        assert_eq!(
            read_file_range(root.path(), "dir", 1, 10)
                .expect_err("directory")
                .code,
            "path_not_file"
        );

        let sparse = fs::File::create(root.path().join("large.txt")).expect("sparse file");
        sparse.set_len(8 * 1024 * 1024 + 1).expect("sparse len");
        assert_eq!(
            read_file_range(root.path(), "large.txt", 1, 10)
                .expect_err("oversized")
                .code,
            "file_too_large"
        );
    }

    #[test]
    fn ranged_read_enforces_character_budget_and_partial_first_line() {
        let root = tempdir().expect("root");
        let many_lines = (0..150)
            .map(|index| format!("{index:03}-{}", "x".repeat(100)))
            .collect::<Vec<_>>()
            .join("\n");
        fs::write(root.path().join("many.txt"), many_lines).expect("many lines");

        let capped = read_file_range(root.path(), "many.txt", 1, 2000).expect("capped");
        assert_eq!(capped.total_lines, 150);
        assert!(capped.truncated);
        assert_eq!(capped.truncated_by.as_deref(), Some("char_limit"));
        assert!(!capped.line_truncated);
        assert!(capped.content.chars().count() <= MAX_RANGE_CONTENT_CHARS);
        assert!(capped.end_line >= 1 && capped.end_line < 150);
        assert_eq!(capped.next_start_line, Some(capped.end_line + 1));

        let huge_line = "a".repeat(20_000);
        fs::write(root.path().join("huge.txt"), huge_line).expect("huge line");
        let partial = read_file_range(root.path(), "huge.txt", 1, 1).expect("partial");
        assert_eq!(partial.total_lines, 1);
        assert_eq!(partial.start_line, 1);
        assert_eq!(partial.end_line, 1);
        assert_eq!(partial.content.chars().count(), MAX_RANGE_CONTENT_CHARS);
        assert!(partial.content.starts_with("1: a"));
        assert!(partial.line_truncated);
        assert!(partial.truncated);
        assert_eq!(partial.truncated_by.as_deref(), Some("char_limit"));
        assert_eq!(partial.next_start_line, Some(2));
    }

    #[test]
    fn detailed_search_reports_lines_filters_and_respects_limits() {
        let root = tempdir().expect("root");
        fs::create_dir_all(root.path().join("src")).expect("src dir");
        fs::create_dir_all(root.path().join("sub")).expect("sub dir");
        fs::create_dir_all(root.path().join("build")).expect("build dir");
        fs::create_dir_all(root.path().join("nested")).expect("nested dir");
        fs::create_dir_all(root.path().join(".ssh")).expect("ssh dir");
        fs::write(
            root.path().join(".gitignore"),
            "# comment\n\nignored.txt\n*.log\n/root-only.txt\nbuild/\nnested/**\n!important.log\n",
        )
        .expect("gitignore");
        fs::write(
            root.path().join("src/app.ts"),
            "const needle = 1;\n  Another NEEDLE line\nplain\n",
        )
        .expect("app");
        fs::write(root.path().join("src/other.ts"), "needle in other\n").expect("other");
        fs::write(
            root.path().join("src/data.bin"),
            [0_u8, b'n', b'e', b'e', b'd', b'l', b'e'],
        )
        .expect("binary");
        fs::write(
            root.path().join("large.txt"),
            format!("needle {}", "x".repeat(260 * 1024)),
        )
        .expect("large");
        fs::write(root.path().join("ignored.txt"), "needle ignored\n").expect("ignored");
        fs::write(root.path().join("debug.log"), "needle log\n").expect("log");
        fs::write(root.path().join("important.log"), "needle important\n").expect("important");
        fs::write(root.path().join("root-only.txt"), "needle root only\n").expect("root-only");
        fs::write(
            root.path().join("sub/root-only.txt"),
            "needle nested root\n",
        )
        .expect("nested root-only");
        fs::write(root.path().join("build/output.txt"), "needle build\n").expect("build file");
        fs::write(root.path().join("nested/deep.txt"), "needle deep\n").expect("deep file");
        fs::write(root.path().join(".env"), "needle secret\n").expect("env");
        fs::write(root.path().join(".ssh/config"), "needle ssh\n").expect("ssh config");

        let results =
            search_files_detailed(root.path(), "needle", SearchOptions::default()).expect("search");
        let hit_pairs = results
            .hits
            .iter()
            .map(|hit| (hit.relative_path.as_str(), hit.kind.as_str(), hit.line))
            .collect::<Vec<_>>();
        assert_eq!(
            hit_pairs,
            vec![
                ("src/app.ts", "content", Some(1)),
                ("src/app.ts", "content", Some(2)),
                ("src/other.ts", "content", Some(1)),
                ("sub/root-only.txt", "content", Some(1)),
            ]
        );
        assert!(!results.truncated);
        assert!(!results.results_truncated);
        assert!(!results.scan_truncated);
        assert_eq!(results.visited_files, 6);
        assert_eq!(results.scan_limit, 4000);
        for hit in &results.hits {
            let snippet = hit.snippet.as_deref().expect("snippet");
            assert!(snippet.chars().count() <= 162);
            assert!(!snippet.contains("  "));
            assert!(snippet.to_lowercase().contains("needle"));
        }

        let case_sensitive = search_files_detailed(
            root.path(),
            "NEEDLE",
            SearchOptions {
                case_sensitive: true,
                ..SearchOptions::default()
            },
        )
        .expect("case sensitive");
        assert_eq!(case_sensitive.hits.len(), 1);
        assert_eq!(case_sensitive.hits[0].line, Some(2));

        let globbed = search_files_detailed(
            root.path(),
            "needle",
            SearchOptions {
                glob: Some("*.ts".to_string()),
                ..SearchOptions::default()
            },
        )
        .expect("globbed");
        assert_eq!(globbed.visited_files, 2);
        assert_eq!(globbed.hits.len(), 3);
        assert!(
            globbed
                .hits
                .iter()
                .all(|hit| hit.relative_path.ends_with(".ts"))
        );

        let scoped = search_files_detailed(
            root.path(),
            "needle",
            SearchOptions {
                path: Some("src".to_string()),
                ..SearchOptions::default()
            },
        )
        .expect("scoped");
        assert_eq!(scoped.visited_files, 3);
        assert_eq!(scoped.hits.len(), 3);
        assert!(
            scoped
                .hits
                .iter()
                .all(|hit| hit.relative_path.starts_with("src/"))
        );

        let limited = search_files_detailed(
            root.path(),
            "needle",
            SearchOptions {
                limit: 1,
                ..SearchOptions::default()
            },
        )
        .expect("limited");
        assert_eq!(limited.hits.len(), 1);
        assert!(limited.results_truncated);
        assert!(limited.truncated);
        assert_eq!(limited.hits[0].line, Some(1));

        let capped =
            search_files_with_scan_limit(root.path(), "needle", SearchOptions::default(), 3)
                .expect("scan capped");
        assert_eq!(capped.visited_files, 3);
        assert_eq!(capped.scan_limit, 3);
        assert!(capped.scan_truncated);
        assert!(capped.truncated);

        let exact =
            search_files_with_scan_limit(root.path(), "needle", SearchOptions::default(), 6)
                .expect("exact scan");
        assert_eq!(exact.visited_files, 6);
        assert!(!exact.scan_truncated);
        assert!(!exact.truncated);

        assert_eq!(
            search_files_detailed(root.path(), "   ", SearchOptions::default())
                .expect_err("invalid query")
                .code,
            "invalid_search"
        );
        assert_eq!(
            search_files_detailed(
                root.path(),
                "needle",
                SearchOptions {
                    path: Some("src/app.ts".to_string()),
                    ..SearchOptions::default()
                }
            )
            .expect_err("file scope")
            .code,
            "path_not_directory"
        );
        assert_eq!(
            search_files_detailed(
                root.path(),
                "needle",
                SearchOptions {
                    path: Some("../".to_string()),
                    ..SearchOptions::default()
                }
            )
            .expect_err("outside scope")
            .code,
            "path_outside_project"
        );
    }

    #[test]
    fn list_and_search_skip_external_and_symlinked_paths() {
        let root = tempdir().expect("root");
        let outside = tempdir().expect("outside");
        fs::write(outside.path().join("outside.txt"), "marker outside").expect("outside file");
        fs::write(root.path().join("real.txt"), "marker inside").expect("inside file");

        let escape = root.path().join("escape.txt");
        #[cfg(unix)]
        let escape_result = std::os::unix::fs::symlink(outside.path().join("outside.txt"), &escape);
        #[cfg(windows)]
        let escape_result =
            std::os::windows::fs::symlink_file(outside.path().join("outside.txt"), &escape);
        #[cfg(not(any(unix, windows)))]
        let escape_result: std::io::Result<()> = Err(std::io::Error::other("unsupported platform"));

        if escape_result.is_err() {
            eprintln!("skipping symlink escape test: symlinks are unavailable");
            return;
        }

        let alias = root.path().join("alias.txt");
        #[cfg(unix)]
        let _ = std::os::unix::fs::symlink(root.path().join("real.txt"), &alias);
        #[cfg(windows)]
        let _ = std::os::windows::fs::symlink_file(root.path().join("real.txt"), &alias);

        fs::create_dir_all(root.path().join("realdir")).expect("realdir");
        fs::write(root.path().join("realdir/child.txt"), "child content").expect("child");
        let dir_link = root.path().join("dirlink");
        #[cfg(unix)]
        let dir_link_result = std::os::unix::fs::symlink(root.path().join("realdir"), &dir_link);
        #[cfg(windows)]
        let dir_link_result =
            std::os::windows::fs::symlink_dir(root.path().join("realdir"), &dir_link);
        #[cfg(not(any(unix, windows)))]
        let dir_link_result: std::io::Result<()> =
            Err(std::io::Error::other("unsupported platform"));

        let listing = list_directory_tree(root.path(), "", 3, 100).expect("listing");
        let names = tree_names(&listing);
        assert!(!names.contains(&"escape.txt"));
        assert!(names.contains(&"real.txt"));
        assert!(names.contains(&"realdir/child.txt"));
        if alias.symlink_metadata().is_ok() {
            let alias_entry = listing
                .entries
                .iter()
                .find(|entry| entry.name == "alias.txt")
                .expect("inside symlink listed");
            assert!(alias_entry.is_symlink);
        }
        if dir_link_result.is_ok() {
            let link_entry = listing
                .entries
                .iter()
                .find(|entry| entry.name == "dirlink")
                .expect("directory symlink listed");
            assert!(link_entry.is_symlink);
            assert!(!names.iter().any(|name| name.starts_with("dirlink/")));
        }

        let results =
            search_files_detailed(root.path(), "marker", SearchOptions::default()).expect("search");
        assert_eq!(
            results
                .hits
                .iter()
                .map(|hit| hit.relative_path.as_str())
                .collect::<Vec<_>>(),
            vec!["real.txt"]
        );
        assert!(
            search_files_detailed(root.path(), "escape", SearchOptions::default())
                .expect("path search")
                .hits
                .is_empty()
        );
    }

    #[test]
    fn summarize_project_flags_top_level_truncation_edges() {
        let crowded = tempdir().expect("crowded root");
        for index in 0..51 {
            fs::write(crowded.path().join(format!("file-{index:02}.txt")), "x").expect("file");
        }
        let info = summarize_project(crowded.path(), "Crowded").expect("summary");
        assert!(info.top_level_truncated);
        assert_eq!(info.top_level_entries.len(), 50);
        assert!(
            info.top_level_entries
                .iter()
                .all(|entry| entry.starts_with("file-"))
        );

        let scanned_cap = tempdir().expect("scan cap");
        for index in 0..201 {
            fs::write(scanned_cap.path().join(format!(".env.{index}")), "secret")
                .expect("sensitive file");
        }
        let info = summarize_project(scanned_cap.path(), "Scanned").expect("summary");
        assert!(!info.top_level_truncated);
        assert!(info.top_level_entries.is_empty());
    }

    #[test]
    fn parent_folder_names_do_not_block_a_project_but_credential_folders_do() {
        let parent = tempdir().expect("parent");
        let ordinary = parent.path().join("work.env").join("app");
        let private = parent.path().join(".ssh").join("app");

        for root in [&ordinary, &private] {
            fs::create_dir_all(root).expect("root");
            fs::write(root.join("main.txt"), "content").expect("file");
        }

        assert!(preview_file(&ordinary, "main.txt", None).is_ok());
        assert_eq!(
            preview_file(&private, "main.txt", None)
                .expect_err("credential folder")
                .code,
            "sensitive_file"
        );
    }
}
