use crate::AppState;
use crate::error::{CommandError, CommandResult};
use crate::path_guard::resolve_project_path;
use serde::Serialize;
use std::io::Read;
use std::path::{Component, Path};

const DEFAULT_PREVIEW_BYTES: u64 = 256 * 1024;
const MAX_PREVIEW_BYTES: u64 = 1024 * 1024;
const MAX_DIRECTORY_ENTRIES: usize = 1000;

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

pub(crate) fn is_sensitive_file(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();

    lower == ".env"
        || (lower.starts_with(".env.") && !lower.ends_with(".example"))
        || lower.ends_with(".pem")
        || lower.ends_with(".key")
        || lower.ends_with(".p12")
        || lower.ends_with(".pfx")
        || lower == "id_rsa"
        || lower == "id_ed25519"
}

pub(crate) fn is_sensitive_path(path: &Path) -> bool {
    path.file_name()
        .map(|name| is_sensitive_file(&name.to_string_lossy()))
        .unwrap_or(false)
}

pub(crate) fn is_sensitive_relative_path(relative: &str) -> bool {
    Path::new(relative)
        .file_name()
        .map(|name| is_sensitive_file(&name.to_string_lossy()))
        .unwrap_or(false)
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

fn normalize_relative(relative: &str) -> String {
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

        if is_sensitive_file(&name) {
            continue;
        }

        if is_symlink {
            match dunce::canonicalize(entry.path()) {
                Ok(resolved)
                    if resolved.starts_with(&canonical_root) && !is_sensitive_path(&resolved) => {}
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

        if entries.len() >= MAX_DIRECTORY_ENTRIES {
            truncated = true;
            break;
        }
    }

    entries.sort_by(|left, right| {
        let left_directory = left.kind == FileKind::Directory;
        let right_directory = right.kind == FileKind::Directory;

        right_directory
            .cmp(&left_directory)
            .then_with(|| left.name.to_lowercase().cmp(&right.name.to_lowercase()))
            .then_with(|| left.name.cmp(&right.name))
    });

    Ok(DirectoryListing {
        relative_path: normalized,
        entries,
        truncated,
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

    if is_sensitive_relative_path(relative) || is_sensitive_path(&path) {
        return Err(sensitive_file_error("previewed"));
    }

    read_preview_at(&path, relative, max_bytes)
}

pub fn read_attachment(
    root: &Path,
    absolute: &str,
    max_bytes: Option<u64>,
) -> CommandResult<FilePreview> {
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

    if is_sensitive_path(&candidate) || is_sensitive_relative_path(&relative) {
        return Err(sensitive_file_error("attached to messages"));
    }

    read_preview_at(&candidate, &relative, max_bytes)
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
}

fn search_snippet(content: &str, query: &str) -> String {
    let collapsed = content.split_whitespace().collect::<Vec<_>>().join(" ");
    let lower = collapsed.to_lowercase();
    let query_lower = query.to_lowercase();
    let match_char = lower
        .find(&query_lower)
        .map(|byte_index| lower[..byte_index].chars().count())
        .unwrap_or(0);
    let characters = collapsed.chars().collect::<Vec<_>>();
    let start = match_char.saturating_sub(40);
    let end = (start + 140).min(characters.len());
    let mut snippet = characters[start..end].iter().collect::<String>();

    if start > 0 {
        snippet.insert(0, '…');
    }
    if end < characters.len() {
        snippet.push('…');
    }

    snippet
}

pub fn search_files(root: &Path, query: &str, limit: usize) -> CommandResult<Vec<FileSearchHit>> {
    let needle = query.trim().to_lowercase();

    if needle.is_empty() || needle.chars().count() > 100 {
        return Err(CommandError::new(
            "invalid_search",
            "Search queries must be between 1 and 100 characters.",
        ));
    }

    let limit = limit.clamp(1, 50);
    let canonical_root = dunce::canonicalize(root).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;
    let mut stack = vec![canonical_root.clone()];
    let mut hits = Vec::new();
    let mut visited = 0usize;

    while let Some(directory) = stack.pop() {
        if hits.len() >= limit || visited >= 4_000 {
            break;
        }

        let Ok(entries) = std::fs::read_dir(&directory) else {
            continue;
        };

        for entry in entries.flatten() {
            if hits.len() >= limit || visited >= 4_000 {
                break;
            }

            let Ok(file_type) = entry.file_type() else {
                continue;
            };

            if file_type.is_symlink() {
                continue;
            }

            let name = entry.file_name().to_string_lossy().into_owned();

            if is_sensitive_file(&name) {
                continue;
            }

            if file_type.is_dir() {
                if !is_excluded_directory(&name) {
                    stack.push(entry.path());
                }
                continue;
            }

            if !file_type.is_file() {
                continue;
            }

            visited += 1;
            let Ok(metadata) = entry.metadata() else {
                continue;
            };
            let entry_path = entry.path();
            let Ok(relative) = entry_path.strip_prefix(&canonical_root) else {
                continue;
            };
            let relative = relative
                .components()
                .filter_map(|component| match component {
                    Component::Normal(segment) => Some(segment.to_string_lossy().into_owned()),
                    _ => None,
                })
                .collect::<Vec<_>>()
                .join("/");

            if relative.to_lowercase().contains(&needle) {
                hits.push(FileSearchHit {
                    relative_path: relative,
                    kind: "path".to_string(),
                    snippet: None,
                });
                continue;
            }

            if metadata.len() > 256 * 1024 {
                continue;
            }

            let Ok(bytes) = std::fs::read(entry.path()) else {
                continue;
            };

            if bytes.iter().take(8192).any(|byte| *byte == 0) {
                continue;
            }

            let content = String::from_utf8_lossy(&bytes);

            if content.to_lowercase().contains(&needle) {
                hits.push(FileSearchHit {
                    relative_path: relative,
                    kind: "content".to_string(),
                    snippet: Some(search_snippet(&content, &needle)),
                });
            }
        }
    }

    hits.sort_by(|left, right| left.relative_path.cmp(&right.relative_path));
    Ok(hits)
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

    if let Ok(directory) = std::fs::read_dir(&canonical_root) {
        for entry in directory.flatten().take(200) {
            let name = entry.file_name().to_string_lossy().into_owned();
            let lower = name.to_lowercase();
            has_readme |= lower.starts_with("readme");
            has_git |= lower == ".git";
            has_package_json |= lower == "package.json";
            has_cargo_toml |= lower == "cargo.toml";
            has_pyproject |= lower == "pyproject.toml";

            if entries.len() < 50 && !is_sensitive_file(&name) {
                let suffix = if entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false) {
                    "/"
                } else {
                    ""
                };
                entries.push(format!("{name}{suffix}"));
            }
        }
    }

    entries.sort();

    Ok(ProjectInfoSummary {
        name: name.to_string(),
        root_path: canonical_root.to_string_lossy().into_owned(),
        top_level_entries: entries,
        has_readme,
        has_git,
        has_package_json,
        has_cargo_toml,
        has_pyproject,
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
}
