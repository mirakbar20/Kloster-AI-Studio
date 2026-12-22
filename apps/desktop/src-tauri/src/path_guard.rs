use crate::error::{CommandError, CommandResult};
use std::path::{Component, Path, PathBuf};

pub fn canonicalize_grant_root(raw: &str) -> CommandResult<PathBuf> {
    let trimmed = raw.trim();

    if trimmed.is_empty() {
        return Err(CommandError::invalid_path("Choose a project folder."));
    }

    let path = Path::new(trimmed);

    if !path.is_absolute() {
        return Err(CommandError::invalid_path(
            "Project folders must be absolute paths.",
        ));
    }

    let canonical = dunce::canonicalize(path).map_err(|_| {
        CommandError::new(
            "path_not_found",
            "The selected folder does not exist or is not accessible.",
        )
    })?;

    if !canonical.is_dir() {
        return Err(CommandError::invalid_path(
            "The selected path is not a folder.",
        ));
    }

    Ok(canonical)
}

fn is_reserved_windows_name(segment: &str) -> bool {
    let trimmed = segment.trim_end_matches([' ', '.']);
    let base = trimmed
        .split('.')
        .next()
        .unwrap_or(trimmed)
        .to_ascii_uppercase();
    matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (base.len() == 4
            && (base.starts_with("COM") || base.starts_with("LPT"))
            && base.as_bytes()[3].is_ascii_digit()
            && base.as_bytes()[3] != b'0')
}

pub fn resolve_project_path(root: &Path, relative: &str) -> CommandResult<PathBuf> {
    let relative_path = Path::new(relative);

    if relative_path.is_absolute() || relative.contains(':') {
        return Err(CommandError::outside_project());
    }

    for component in relative_path.components() {
        match component {
            Component::Normal(segment) => {
                let name = segment.to_string_lossy();
                if name.contains(':') || is_reserved_windows_name(&name) {
                    return Err(CommandError::outside_project());
                }
            }
            Component::CurDir => {}
            _ => return Err(CommandError::outside_project()),
        }
    }

    let canonical_root = dunce::canonicalize(root).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;

    let candidate = if relative.is_empty() {
        canonical_root.clone()
    } else {
        dunce::canonicalize(canonical_root.join(relative_path)).map_err(|_| {
            CommandError::new("path_not_found", "The requested path does not exist.")
        })?
    };

    if !candidate.starts_with(&canonical_root) {
        return Err(CommandError::outside_project());
    }

    Ok(candidate)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    fn write_file(path: &Path) {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create parent directory");
        }
        fs::write(path, "content").expect("write file");
    }

    #[test]
    fn accepts_the_root_and_nested_paths() {
        let root = tempdir().expect("root");
        write_file(&root.path().join("src").join("main.ts"));

        let root_path = canonicalize_grant_root(root.path().to_str().expect("root path"))
            .expect("canonical root");

        assert!(resolve_project_path(&root_path, "").is_ok());
        assert!(resolve_project_path(&root_path, "src").is_ok());
        assert!(resolve_project_path(&root_path, "src/main.ts").is_ok());
    }

    #[test]
    fn rejects_parent_traversal() {
        let root = tempdir().expect("root");
        let outside = tempdir().expect("outside");
        write_file(&outside.path().join("secret.txt"));

        let root_path = canonicalize_grant_root(root.path().to_str().expect("root path"))
            .expect("canonical root");
        let traversal = format!(
            "../{}/secret.txt",
            outside
                .path()
                .file_name()
                .expect("outside name")
                .to_string_lossy()
        );

        let error =
            resolve_project_path(&root_path, &traversal).expect_err("must reject traversal");
        assert_eq!(error.code, "path_outside_project");

        let nested_traversal = resolve_project_path(&root_path, "src/../../secret.txt")
            .expect_err("must reject traversal");
        assert_eq!(nested_traversal.code, "path_outside_project");
    }

    #[test]
    fn rejects_absolute_relative_paths() {
        let root = tempdir().expect("root");
        let outside = tempdir().expect("outside");
        write_file(&outside.path().join("secret.txt"));

        let root_path = canonicalize_grant_root(root.path().to_str().expect("root path"))
            .expect("canonical root");

        let error =
            resolve_project_path(&root_path, outside.path().to_str().expect("outside path"))
                .expect_err("must reject absolute paths");
        assert_eq!(error.code, "path_outside_project");
    }

    #[test]
    fn rejects_paths_that_escape_via_symlink() {
        let root = tempdir().expect("root");
        let outside = tempdir().expect("outside");
        write_file(&outside.path().join("secret.txt"));

        let link = root.path().join("escape");

        #[cfg(unix)]
        let link_result = std::os::unix::fs::symlink(outside.path(), &link);
        #[cfg(windows)]
        let link_result = std::os::windows::fs::symlink_dir(outside.path(), &link);
        #[cfg(not(any(unix, windows)))]
        let link_result: std::io::Result<()> = Err(std::io::Error::other("unsupported platform"));

        if link_result.is_err() {
            eprintln!("skipping symlink escape test: symlinks are unavailable");
            return;
        }

        let root_path = canonicalize_grant_root(root.path().to_str().expect("root path"))
            .expect("canonical root");

        let error = resolve_project_path(&root_path, "escape/secret.txt")
            .expect_err("must reject symlink escape");
        assert_eq!(error.code, "path_outside_project");
    }

    #[test]
    fn accepts_symlinks_that_stay_inside_the_root() {
        let root = tempdir().expect("root");
        write_file(&root.path().join("target").join("inside.txt"));

        let link = root.path().join("link.txt");

        #[cfg(unix)]
        let link_result = std::os::unix::fs::symlink(root.path().join("target/inside.txt"), &link);
        #[cfg(windows)]
        let link_result =
            std::os::windows::fs::symlink_file(root.path().join("target/inside.txt"), &link);
        #[cfg(not(any(unix, windows)))]
        let link_result: std::io::Result<()> = Err(std::io::Error::other("unsupported platform"));

        if link_result.is_err() {
            eprintln!("skipping symlink containment test: symlinks are unavailable");
            return;
        }

        let root_path = canonicalize_grant_root(root.path().to_str().expect("root path"))
            .expect("canonical root");

        assert!(resolve_project_path(&root_path, "link.txt").is_ok());
    }

    #[test]
    fn rejects_roots_that_are_not_folders() {
        let directory = tempdir().expect("temp");
        let file = directory.path().join("file.txt");
        write_file(&file);

        let error = canonicalize_grant_root(file.to_str().expect("file path"))
            .expect_err("must reject files");
        assert_eq!(error.code, "invalid_path");
    }

    #[test]
    fn rejects_empty_and_relative_roots() {
        assert_eq!(
            canonicalize_grant_root("  ").expect_err("empty").code,
            "invalid_path"
        );
        assert_eq!(
            canonicalize_grant_root("relative/folder")
                .expect_err("relative")
                .code,
            "invalid_path"
        );
    }
}
