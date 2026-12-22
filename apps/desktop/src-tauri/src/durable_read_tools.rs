use crate::files;
use crate::files::SearchOptions;
use serde_json::{Map, Value, json};
use std::path::Path;

pub(crate) const DURABLE_READ_ONLY_TOOL_NAMES: &[&str] =
    &["list_files", "read_file", "search_files", "project_info"];

const LIST_ENTRY_LIMIT: usize = 500;
const MAX_LIST_OUTPUT_CHARS: usize = 24_000;
const MAX_SEARCH_OUTPUT_CHARS: usize = 24_000;
const MAX_READ_OUTPUT_CHARS: usize = 16_000;
const MAX_PROJECT_INFO_OUTPUT_CHARS: usize = 16_000;
const MAX_PATH_CHARS: usize = 4096;
const MAX_QUERY_CHARS: usize = 100;
const MAX_GLOB_CHARS: usize = 200;
const MAX_READ_LINE_COUNT: i64 = 2000;
const DEFAULT_READ_LINE_COUNT: i64 = 400;
const DEFAULT_SEARCH_LIMIT: i64 = 20;
const MAX_SEARCH_LIMIT: i64 = 50;

#[derive(Debug, Clone)]
pub(crate) struct DurableReadToolOutcome {
    pub ok: bool,
    pub content: String,
    pub error_code: Option<String>,
    pub error_message: Option<String>,
}

impl DurableReadToolOutcome {
    pub(crate) fn error(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            ok: false,
            content: String::new(),
            error_code: Some(code.into()),
            error_message: Some(message.into()),
        }
    }

    fn success(content: String) -> Self {
        Self {
            ok: true,
            content,
            error_code: None,
            error_message: None,
        }
    }
}

pub(crate) fn is_durable_read_only_tool(name: &str) -> bool {
    DURABLE_READ_ONLY_TOOL_NAMES.contains(&name)
}

fn invalid_arguments(message: impl Into<String>) -> DurableReadToolOutcome {
    DurableReadToolOutcome::error("invalid_arguments", message)
}

fn map_command_error(error: crate::error::CommandError) -> DurableReadToolOutcome {
    DurableReadToolOutcome::error(error.code, error.message)
}

fn arguments_object<'a>(
    arguments: &'a Value,
    tool_name: &str,
    allowed: &[&str],
) -> Result<&'a Map<String, Value>, DurableReadToolOutcome> {
    let object = arguments
        .as_object()
        .ok_or_else(|| invalid_arguments("Tool arguments must be a JSON object."))?;

    for key in object.keys() {
        if !allowed.contains(&key.as_str()) {
            return Err(invalid_arguments(format!(
                "Unknown argument '{key}' for tool '{tool_name}'."
            )));
        }
    }

    Ok(object)
}

fn required_string(
    object: &Map<String, Value>,
    key: &str,
) -> Result<String, DurableReadToolOutcome> {
    match object.get(key) {
        None => Err(invalid_arguments(format!(
            "Missing required argument '{key}'."
        ))),
        Some(Value::String(value)) => Ok(value.clone()),
        Some(_) => Err(invalid_arguments(format!(
            "The '{key}' argument must be a string."
        ))),
    }
}

fn optional_string(
    object: &Map<String, Value>,
    key: &str,
    default: &str,
) -> Result<String, DurableReadToolOutcome> {
    match object.get(key) {
        None => Ok(default.to_string()),
        Some(Value::String(value)) => Ok(value.clone()),
        Some(_) => Err(invalid_arguments(format!(
            "The '{key}' argument must be a string."
        ))),
    }
}

fn optional_integer(
    object: &Map<String, Value>,
    key: &str,
    default: i64,
) -> Result<i64, DurableReadToolOutcome> {
    match object.get(key) {
        None => Ok(default),
        Some(Value::Number(number)) => number
            .as_i64()
            .ok_or_else(|| invalid_arguments(format!("The '{key}' argument must be an integer."))),
        Some(_) => Err(invalid_arguments(format!(
            "The '{key}' argument must be an integer."
        ))),
    }
}

fn optional_bool(
    object: &Map<String, Value>,
    key: &str,
    default: bool,
) -> Result<bool, DurableReadToolOutcome> {
    match object.get(key) {
        None => Ok(default),
        Some(Value::Bool(value)) => Ok(*value),
        Some(_) => Err(invalid_arguments(format!(
            "The '{key}' argument must be a boolean."
        ))),
    }
}

fn validate_path_argument(value: &str, required: bool) -> Result<(), DurableReadToolOutcome> {
    if value.chars().count() > MAX_PATH_CHARS {
        return Err(invalid_arguments(format!(
            "The 'path' argument must be at most {MAX_PATH_CHARS} characters."
        )));
    }

    if value.chars().any(char::is_control) {
        return Err(invalid_arguments(
            "The 'path' argument must not contain control characters.",
        ));
    }

    if required && value.trim().is_empty() {
        return Err(invalid_arguments("The 'path' argument must not be empty."));
    }

    if value.contains(':') {
        return Err(invalid_arguments(
            "The 'path' argument must not contain Windows ADS or drive syntax.",
        ));
    }

    if value.split(['/', '\\']).any(|segment| {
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
    }) {
        return Err(invalid_arguments(
            "The 'path' argument must not use reserved Windows device names.",
        ));
    }

    Ok(())
}

fn path_label(path: &str) -> String {
    let normalized = files::normalize_relative(path);

    if normalized.is_empty() {
        ".".to_string()
    } else {
        normalized
    }
}

pub(crate) fn execute_durable_read_only_tool(
    tool_name: &str,
    arguments: &Value,
    project_root: &Path,
    project_name: &str,
    workspace_fingerprint: &str,
) -> DurableReadToolOutcome {
    match tool_name {
        "list_files" => execute_list_files(arguments, project_root),
        "read_file" => execute_read_file(arguments, project_root, workspace_fingerprint),
        "search_files" => execute_search_files(arguments, project_root, workspace_fingerprint),
        "project_info" => {
            execute_project_info(arguments, project_root, project_name, workspace_fingerprint)
        }
        _ => DurableReadToolOutcome::error("unknown_tool", "Unknown durable read-only tool."),
    }
}

fn execute_list_files(arguments: &Value, project_root: &Path) -> DurableReadToolOutcome {
    let object = match arguments_object(arguments, "list_files", &["path", "depth"]) {
        Ok(object) => object,
        Err(outcome) => return outcome,
    };
    let path = match optional_string(object, "path", "") {
        Ok(path) => path,
        Err(outcome) => return outcome,
    };

    if let Err(outcome) = validate_path_argument(&path, false) {
        return outcome;
    }

    let depth_value = match optional_integer(object, "depth", 1) {
        Ok(depth) => depth,
        Err(outcome) => return outcome,
    };

    if !(1..=3).contains(&depth_value) {
        return invalid_arguments("The 'depth' argument must be between 1 and 3.");
    }

    let depth = depth_value as usize;
    let listing = match files::list_directory_tree(project_root, &path, depth, LIST_ENTRY_LIMIT) {
        Ok(listing) => listing,
        Err(error) => return map_command_error(error),
    };
    let label = if listing.relative_path.is_empty() {
        ".".to_string()
    } else {
        listing.relative_path
    };
    let mut entries = listing.entries;
    let mut truncated = listing.truncated;
    let inaccessible = listing.inaccessible;

    loop {
        let value = json!({
            "path": &label,
            "depth": depth,
            "entryLimit": LIST_ENTRY_LIMIT,
            "entries": &entries,
            "truncated": truncated,
            "inaccessible": inaccessible,
        });
        let serialized = match serde_json::to_string(&value) {
            Ok(serialized) => serialized,
            Err(_) => {
                return DurableReadToolOutcome::error(
                    "serialization_error",
                    "The tool result could not be serialized.",
                );
            }
        };

        if serialized.len() <= MAX_LIST_OUTPUT_CHARS {
            return DurableReadToolOutcome::success(serialized);
        }

        if entries.is_empty() {
            return DurableReadToolOutcome::error(
                "output_too_large",
                "The listing output exceeds the size limit.",
            );
        }

        entries.pop();
        truncated = true;
    }
}

fn execute_read_file(
    arguments: &Value,
    project_root: &Path,
    workspace_fingerprint: &str,
) -> DurableReadToolOutcome {
    let object = match arguments_object(
        arguments,
        "read_file",
        &["path", "start_line", "line_count"],
    ) {
        Ok(object) => object,
        Err(outcome) => return outcome,
    };
    let path = match required_string(object, "path") {
        Ok(path) => path,
        Err(outcome) => return outcome,
    };

    if let Err(outcome) = validate_path_argument(&path, true) {
        return outcome;
    }

    let start_line_value = match optional_integer(object, "start_line", 1) {
        Ok(value) => value,
        Err(outcome) => return outcome,
    };

    if start_line_value < 1 {
        return invalid_arguments("The 'start_line' argument must be at least 1.");
    }

    let line_count = match optional_integer(object, "line_count", DEFAULT_READ_LINE_COUNT) {
        Ok(value) => value,
        Err(outcome) => return outcome,
    };

    if !(1..=MAX_READ_LINE_COUNT).contains(&line_count) {
        return invalid_arguments("The 'line_count' argument must be between 1 and 2000.");
    }

    let start_line = match usize::try_from(start_line_value) {
        Ok(value) => value,
        Err(_) => return invalid_arguments("The 'start_line' argument is out of range."),
    };
    let file = match files::read_file_range(project_root, &path, start_line, line_count as usize) {
        Ok(file) => file,
        Err(error) => return map_command_error(error),
    };
    let mut value = json!({
        "path": file.path,
        "startLine": file.start_line,
        "endLine": file.end_line,
        "totalLines": file.total_lines,
        "content": file.content,
        "truncated": file.truncated,
        "truncatedBy": file.truncated_by,
        "nextStartLine": file.next_start_line,
        "lineTruncated": file.line_truncated,
        "sizeBytes": file.size_bytes,
        "encoding": "utf-8",
        "workspaceFingerprint": workspace_fingerprint,
    });

    if serde_json::to_string(&value)
        .is_ok_and(|serialized| serialized.len() > MAX_READ_OUTPUT_CHARS)
    {
        let shortened = value["content"]
            .as_str()
            .unwrap_or("")
            .chars()
            .take(1800)
            .collect::<String>();
        let shortened_lines = shortened.lines().count().max(1) as i64;
        let start_line = value["startLine"].as_i64().unwrap_or(1);
        let shortened_end = start_line.saturating_add(shortened_lines - 1);
        value["content"] = Value::String(shortened);
        value["endLine"] = Value::from(shortened_end);
        value["truncated"] = Value::Bool(true);
        value["truncatedBy"] = Value::String("char_limit".to_string());
        value["lineTruncated"] = Value::Bool(true);
        value["nextStartLine"] = Value::from(shortened_end.saturating_add(1));
    }

    match serde_json::to_string(&value) {
        Ok(serialized) if serialized.len() <= MAX_READ_OUTPUT_CHARS => {
            DurableReadToolOutcome::success(serialized)
        }
        _ => DurableReadToolOutcome::error(
            "output_too_large",
            "The read result exceeds the size limit.",
        ),
    }
}

fn execute_search_files(
    arguments: &Value,
    project_root: &Path,
    workspace_fingerprint: &str,
) -> DurableReadToolOutcome {
    let object = match arguments_object(
        arguments,
        "search_files",
        &["query", "path", "glob", "case_sensitive", "limit"],
    ) {
        Ok(object) => object,
        Err(outcome) => return outcome,
    };
    let query = match required_string(object, "query") {
        Ok(query) => query,
        Err(outcome) => return outcome,
    };
    let query = query.trim();

    if query.is_empty() || query.chars().count() > MAX_QUERY_CHARS {
        return invalid_arguments(format!(
            "The 'query' argument must be between 1 and {MAX_QUERY_CHARS} characters."
        ));
    }

    let path = match optional_string(object, "path", "") {
        Ok(path) => path,
        Err(outcome) => return outcome,
    };

    if let Err(outcome) = validate_path_argument(&path, false) {
        return outcome;
    }

    let glob = match object.get("glob") {
        None => None,
        Some(Value::String(value)) => {
            if value.chars().count() > MAX_GLOB_CHARS {
                return invalid_arguments(format!(
                    "The 'glob' argument must be at most {MAX_GLOB_CHARS} characters."
                ));
            }
            if value.chars().any(char::is_control) {
                return invalid_arguments(
                    "The 'glob' argument must not contain control characters.",
                );
            }
            let trimmed = value.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        Some(_) => {
            return invalid_arguments("The 'glob' argument must be a string.");
        }
    };
    let case_sensitive = match optional_bool(object, "case_sensitive", false) {
        Ok(value) => value,
        Err(outcome) => return outcome,
    };
    let limit_value = match optional_integer(object, "limit", DEFAULT_SEARCH_LIMIT) {
        Ok(value) => value,
        Err(outcome) => return outcome,
    };

    if !(1..=MAX_SEARCH_LIMIT).contains(&limit_value) {
        return invalid_arguments("The 'limit' argument must be between 1 and 50.");
    }

    let limit = limit_value as usize;
    let results = match files::search_files_detailed(
        project_root,
        query,
        SearchOptions {
            path: Some(path.clone()),
            glob: glob.clone(),
            case_sensitive,
            limit,
        },
    ) {
        Ok(results) => results,
        Err(error) => return map_command_error(error),
    };
    let label = path_label(&path);
    let mut hits = results.hits;
    let mut results_truncated = results.results_truncated;
    let mut truncated = results.truncated;
    let scan_truncated = results.scan_truncated;
    let visited_files = results.visited_files;
    let scan_limit = results.scan_limit;

    loop {
        let value = json!({
            "query": query,
            "path": &label,
            "glob": &glob,
            "caseSensitive": case_sensitive,
            "limit": limit,
            "hits": &hits,
            "truncated": truncated,
            "resultsTruncated": results_truncated,
            "scanTruncated": scan_truncated,
            "visitedFiles": visited_files,
            "scanLimit": scan_limit,
            "workspaceFingerprint": workspace_fingerprint,
        });
        let serialized = match serde_json::to_string(&value) {
            Ok(serialized) => serialized,
            Err(_) => {
                return DurableReadToolOutcome::error(
                    "serialization_error",
                    "The tool result could not be serialized.",
                );
            }
        };

        if serialized.len() <= MAX_SEARCH_OUTPUT_CHARS {
            return DurableReadToolOutcome::success(serialized);
        }

        if hits.is_empty() {
            return DurableReadToolOutcome::error(
                "output_too_large",
                "The search output exceeds the size limit.",
            );
        }

        hits.pop();
        results_truncated = true;
        truncated = true;
    }
}

fn execute_project_info(
    arguments: &Value,
    project_root: &Path,
    project_name: &str,
    workspace_fingerprint: &str,
) -> DurableReadToolOutcome {
    if let Err(outcome) = arguments_object(arguments, "project_info", &[]) {
        return outcome;
    }

    let info = match files::summarize_project(project_root, project_name) {
        Ok(info) => info,
        Err(error) => return map_command_error(error),
    };
    let mut truncated = info.top_level_truncated;
    let mut entries = info.top_level_entries;
    loop {
        let value = json!({
            "name": info.name,
            "rootPath": info.root_path,
            "topLevelEntries": &entries,
            "hasReadme": info.has_readme,
            "hasGit": info.has_git,
            "hasPackageJson": info.has_package_json,
            "hasCargoToml": info.has_cargo_toml,
            "hasPyproject": info.has_pyproject,
            "topLevelTruncated": truncated,
            "truncated": truncated,
            "incomplete": truncated,
            "workspaceFingerprint": workspace_fingerprint,
        });
        let serialized = match serde_json::to_string(&value) {
            Ok(serialized) => serialized,
            Err(_) => {
                return DurableReadToolOutcome::error(
                    "serialization_error",
                    "The tool result could not be serialized.",
                );
            }
        };
        if serialized.len() <= MAX_PROJECT_INFO_OUTPUT_CHARS {
            return DurableReadToolOutcome::success(serialized);
        }
        if entries.is_empty() {
            return DurableReadToolOutcome::error(
                "output_too_large",
                "The project metadata output exceeds the size limit.",
            );
        }
        entries.pop();
        truncated = true;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;
    use std::path::Path;
    use tempfile::tempdir;

    const FINGERPRINT: &str = "v2:test-fingerprint";

    fn write_file(root: &Path, relative: &str, content: &str) {
        let path = root.join(relative);

        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create parent");
        }

        fs::write(path, content).expect("write fixture");
    }

    fn create_project() -> tempfile::TempDir {
        let root = tempdir().expect("root");
        write_file(
            root.path(),
            "src/main.ts",
            "export function auth() {\n  return auth();\n}\n",
        );
        write_file(
            root.path(),
            "README.md",
            "# Demo\nNeedle here\nneedle again\n",
        );
        write_file(root.path(), "notes.txt", "one\r\ntwo\r\nthree\r\nfour");
        write_file(root.path(), ".env", "SECRET=needle\n");
        write_file(root.path(), ".ssh/config", "needle in ssh\n");
        root
    }

    fn execute(tool_name: &str, arguments: Value, root: &Path) -> DurableReadToolOutcome {
        execute_durable_read_only_tool(tool_name, &arguments, root, "Demo", FINGERPRINT)
    }

    fn parse_success(outcome: &DurableReadToolOutcome) -> Value {
        assert!(outcome.ok, "expected success, got {:?}", outcome);
        assert!(outcome.error_code.is_none());
        assert!(outcome.error_message.is_none());
        serde_json::from_str(&outcome.content).expect("valid tool JSON")
    }

    fn assert_invalid(outcome: &DurableReadToolOutcome) {
        assert!(!outcome.ok);
        assert_eq!(outcome.error_code.as_deref(), Some("invalid_arguments"));
        assert!(outcome.content.is_empty());
        assert!(
            outcome
                .error_message
                .as_deref()
                .is_some_and(|message| !message.is_empty())
        );
    }

    #[test]
    fn lists_tool_names_and_recognizes_only_read_only_tools() {
        assert_eq!(
            DURABLE_READ_ONLY_TOOL_NAMES,
            &["list_files", "read_file", "search_files", "project_info"]
        );
        for name in DURABLE_READ_ONLY_TOOL_NAMES {
            assert!(is_durable_read_only_tool(name));
        }
        assert!(!is_durable_read_only_tool("create_file"));
        assert!(!is_durable_read_only_tool("propose_command"));
    }

    #[test]
    fn list_files_returns_structured_bounded_listing() {
        let root = create_project();
        let outcome = execute("list_files", json!({}), root.path());
        let value = parse_success(&outcome);

        assert_eq!(value["path"], ".");
        assert_eq!(value["depth"], 1);
        assert_eq!(value["entryLimit"], 500);
        assert_eq!(value["truncated"], false);
        assert_eq!(value["inaccessible"], false);
        let entries = value["entries"].as_array().expect("entries");
        let names = entries
            .iter()
            .map(|entry| entry["name"].as_str().expect("name"))
            .collect::<Vec<_>>();
        assert!(names.contains(&"src"));
        assert!(names.contains(&"README.md"));
        assert!(names.contains(&"notes.txt"));
        assert!(!names.contains(&".env"));
        assert!(!names.contains(&".ssh"));

        let nested = execute(
            "list_files",
            json!({"path": "src", "depth": 2}),
            root.path(),
        );
        let nested = parse_success(&nested);
        assert_eq!(nested["path"], "src");
        assert_eq!(nested["depth"], 2);
        assert!(
            nested["entries"]
                .as_array()
                .expect("entries")
                .iter()
                .any(|entry| entry["relativePath"] == "src/main.ts")
        );
    }

    #[test]
    fn list_files_truncates_large_serialized_output() {
        let root = tempdir().expect("root");

        for index in 0..300 {
            let name = format!("{index:03}-{}", "a".repeat(100));
            write_file(root.path(), &name, "x");
        }

        let outcome = execute("list_files", json!({}), root.path());
        assert!(outcome.ok, "{:?}", outcome);
        assert!(outcome.content.len() <= MAX_LIST_OUTPUT_CHARS);
        let value: Value = serde_json::from_str(&outcome.content).expect("json");
        assert_eq!(value["truncated"], true);
        let entries = value["entries"].as_array().expect("entries");
        assert!(entries.len() < 300);
        assert!(!entries.is_empty());
    }

    #[test]
    fn list_files_rejects_invalid_arguments_and_unknown_tool() {
        let root = create_project();

        for arguments in [
            json!([]),
            json!("root"),
            json!({"path": 1}),
            json!({"depth": 0}),
            json!({"depth": 4}),
            json!({"depth": 1.5}),
            json!({"depth": "2"}),
            json!({"path": "a\u{0000}b"}),
            json!({"extra": true}),
        ] {
            assert_invalid(&execute("list_files", arguments, root.path()));
        }

        let unknown = execute("delete_file", json!({"path": "a"}), root.path());
        assert!(!unknown.ok);
        assert_eq!(unknown.error_code.as_deref(), Some("unknown_tool"));
        assert!(unknown.content.is_empty());
    }

    #[test]
    fn read_file_returns_ranges_and_truncation_metadata() {
        let root = create_project();
        let outcome = execute(
            "read_file",
            json!({"path": "notes.txt", "start_line": 2, "line_count": 2}),
            root.path(),
        );
        let value = parse_success(&outcome);

        assert_eq!(value["path"], "notes.txt");
        assert_eq!(value["startLine"], 2);
        assert_eq!(value["endLine"], 3);
        assert_eq!(value["totalLines"], 4);
        assert_eq!(value["content"], "2: two\n3: three");
        assert_eq!(value["truncated"], true);
        assert_eq!(value["truncatedBy"], "line_count");
        assert_eq!(value["nextStartLine"], 4);
        assert_eq!(value["lineTruncated"], false);
        assert_eq!(value["sizeBytes"], 21);
        assert_eq!(value["encoding"], "utf-8");
        assert_eq!(value["workspaceFingerprint"], FINGERPRINT);

        let tail = execute(
            "read_file",
            json!({"path": "notes.txt", "start_line": 3, "line_count": 5}),
            root.path(),
        );
        let tail = parse_success(&tail);
        assert_eq!(tail["endLine"], 4);
        assert_eq!(tail["truncated"], false);
        assert_eq!(tail["truncatedBy"], Value::Null);
        assert_eq!(tail["nextStartLine"], Value::Null);

        let missing_range = execute(
            "read_file",
            json!({"path": "notes.txt", "start_line": 5}),
            root.path(),
        );
        assert!(!missing_range.ok);
        assert_eq!(missing_range.error_code.as_deref(), Some("invalid_range"));
    }

    #[test]
    fn read_file_validates_arguments_and_maps_file_errors() {
        let root = create_project();
        let long_path = "a".repeat(MAX_PATH_CHARS + 1);

        for arguments in [
            json!({}),
            json!({"path": 1}),
            json!({"path": ""}),
            json!({"path": "   "}),
            json!({"path": "a\nb"}),
            json!({"path": long_path}),
            json!({"path": "notes.txt", "start_line": 0}),
            json!({"path": "notes.txt", "start_line": 1.5}),
            json!({"path": "notes.txt", "line_count": 0}),
            json!({"path": "notes.txt", "line_count": 2001}),
            json!({"path": "notes.txt", "extra": true}),
        ] {
            assert_invalid(&execute("read_file", arguments, root.path()));
        }

        let directory = execute("read_file", json!({"path": "src"}), root.path());
        assert_eq!(directory.error_code.as_deref(), Some("path_not_file"));
        let missing = execute("read_file", json!({"path": "missing.txt"}), root.path());
        assert_eq!(missing.error_code.as_deref(), Some("path_not_found"));
        let sensitive = execute("read_file", json!({"path": ".env"}), root.path());
        assert_eq!(sensitive.error_code.as_deref(), Some("sensitive_file"));
        assert!(
            !sensitive
                .error_message
                .as_deref()
                .unwrap_or("")
                .contains("SECRET")
        );

        write_file(root.path(), "binary.bin", "\0binary");
        let binary = execute("read_file", json!({"path": "binary.bin"}), root.path());
        assert_eq!(binary.error_code.as_deref(), Some("binary_file"));

        fs::write(root.path().join("invalid.txt"), [0xff, 0xfe]).expect("invalid utf8");
        let invalid = execute("read_file", json!({"path": "invalid.txt"}), root.path());
        assert_eq!(invalid.error_code.as_deref(), Some("invalid_utf8"));

        let sparse = fs::File::create(root.path().join("large.txt")).expect("large file");
        sparse.set_len(8 * 1024 * 1024 + 1).expect("sparse size");
        let large = execute("read_file", json!({"path": "large.txt"}), root.path());
        assert_eq!(large.error_code.as_deref(), Some("file_too_large"));
    }

    #[test]
    fn read_file_handles_empty_files() {
        let root = tempdir().expect("root");
        write_file(root.path(), "empty.txt", "");
        let outcome = execute("read_file", json!({"path": "empty.txt"}), root.path());
        let value = parse_success(&outcome);

        assert_eq!(value["startLine"], 1);
        assert_eq!(value["endLine"], 0);
        assert_eq!(value["totalLines"], 0);
        assert_eq!(value["content"], "");
        assert_eq!(value["truncated"], false);
        assert_eq!(value["lineTruncated"], false);
    }

    #[test]
    fn search_files_returns_lines_and_respects_filters() {
        let root = create_project();
        let outcome = execute("search_files", json!({"query": "auth"}), root.path());
        let value = parse_success(&outcome);

        assert_eq!(value["query"], "auth");
        assert_eq!(value["path"], ".");
        assert_eq!(value["glob"], Value::Null);
        assert_eq!(value["caseSensitive"], false);
        assert_eq!(value["limit"], 20);
        assert_eq!(value["truncated"], false);
        assert_eq!(value["resultsTruncated"], false);
        assert_eq!(value["scanTruncated"], false);
        assert_eq!(value["visitedFiles"], 3);
        assert_eq!(value["scanLimit"], 4000);
        assert_eq!(value["workspaceFingerprint"], FINGERPRINT);
        let hits = value["hits"].as_array().expect("hits");
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[0]["relativePath"], "src/main.ts");
        assert_eq!(hits[0]["kind"], "content");
        assert_eq!(hits[0]["line"], 1);
        assert_eq!(hits[1]["line"], 2);
        assert!(
            hits[0]["snippet"]
                .as_str()
                .is_some_and(|snippet| snippet.contains("auth"))
        );
        assert!(
            hits[0]["snippet"]
                .as_str()
                .expect("snippet")
                .chars()
                .count()
                <= 162
        );

        let sensitive = execute("search_files", json!({"query": "SECRET"}), root.path());
        let sensitive = parse_success(&sensitive);
        assert!(sensitive["hits"].as_array().expect("hits").is_empty());

        let case_sensitive = execute(
            "search_files",
            json!({"query": "needle", "case_sensitive": true}),
            root.path(),
        );
        let case_sensitive = parse_success(&case_sensitive);
        let lines = case_sensitive["hits"]
            .as_array()
            .expect("hits")
            .iter()
            .map(|hit| hit["line"].as_u64().expect("line"))
            .collect::<Vec<_>>();
        assert_eq!(lines, vec![3]);

        let limited = execute(
            "search_files",
            json!({"query": "needle", "limit": 1}),
            root.path(),
        );
        let limited = parse_success(&limited);
        assert_eq!(limited["hits"].as_array().expect("hits").len(), 1);
        assert_eq!(limited["truncated"], true);
        assert_eq!(limited["resultsTruncated"], true);

        let scoped = execute(
            "search_files",
            json!({"query": "auth", "path": "src", "glob": "*.ts"}),
            root.path(),
        );
        let scoped = parse_success(&scoped);
        assert_eq!(scoped["path"], "src");
        assert_eq!(scoped["glob"], "*.ts");
        assert!(
            scoped["hits"]
                .as_array()
                .expect("hits")
                .iter()
                .all(|hit| hit["relativePath"] == "src/main.ts")
        );
    }

    #[test]
    fn search_files_rejects_invalid_arguments_and_scopes() {
        let root = create_project();

        for arguments in [
            json!({}),
            json!({"query": "   "}),
            json!({"query": 1}),
            json!({"query": "a".repeat(101)}),
            json!({"query": "auth", "path": 1}),
            json!({"query": "auth", "glob": "a".repeat(201)}),
            json!({"query": "auth", "glob": 1}),
            json!({"query": "auth", "case_sensitive": "true"}),
            json!({"query": "auth", "limit": 0}),
            json!({"query": "auth", "limit": 51}),
            json!({"query": "auth", "limit": 1.5}),
            json!({"query": "auth", "extra": true}),
        ] {
            assert_invalid(&execute("search_files", arguments, root.path()));
        }

        let file_scope = execute(
            "search_files",
            json!({"query": "auth", "path": "src/main.ts"}),
            root.path(),
        );
        assert_eq!(file_scope.error_code.as_deref(), Some("path_not_directory"));

        let outside = execute(
            "search_files",
            json!({"query": "auth", "path": "../"}),
            root.path(),
        );
        assert_eq!(outside.error_code.as_deref(), Some("path_outside_project"));
    }

    #[test]
    fn project_info_combines_summary_fields_and_flags_omissions() {
        let root = create_project();
        let outcome = execute("project_info", json!({}), root.path());
        let value = parse_success(&outcome);

        assert_eq!(value["name"], "Demo");
        assert_eq!(value["hasReadme"], true);
        assert_eq!(value["hasGit"], false);
        assert_eq!(value["truncated"], false);
        assert_eq!(value["incomplete"], false);
        assert_eq!(value["workspaceFingerprint"], FINGERPRINT);
        let entries = value["topLevelEntries"].as_array().expect("entries");
        assert!(entries.iter().any(|entry| entry == "src/"));
        assert!(!entries.iter().any(|entry| entry == ".env"));
        assert!(!entries.iter().any(|entry| entry == ".ssh/"));
        assert!(
            value["rootPath"]
                .as_str()
                .is_some_and(|path| !path.is_empty())
        );
    }

    #[test]
    fn project_info_rejects_arguments_and_reports_truncation() {
        let root = create_project();
        for arguments in [json!([]), json!({"path": "src"}), json!({"extra": true})] {
            assert_invalid(&execute("project_info", arguments, root.path()));
        }

        let crowded = tempdir().expect("crowded root");
        for index in 0..51 {
            write_file(crowded.path(), &format!("file-{index:02}.txt"), "x");
        }
        let outcome = execute("project_info", json!({}), crowded.path());
        let value = parse_success(&outcome);
        assert_eq!(value["truncated"], true);
        assert_eq!(value["incomplete"], true);
        assert_eq!(
            value["topLevelEntries"].as_array().expect("entries").len(),
            50
        );
    }

    #[test]
    fn missing_project_root_propagates_project_root_unavailable() {
        let root = tempdir().expect("root");
        let missing_path = root.path().to_path_buf();
        drop(root);

        for (tool, arguments) in [
            ("list_files", json!({})),
            ("read_file", json!({"path": "a.txt"})),
            ("search_files", json!({"query": "a"})),
            ("project_info", json!({})),
        ] {
            let outcome = execute(tool, arguments, &missing_path);
            assert!(!outcome.ok);
            assert_eq!(
                outcome.error_code.as_deref(),
                Some("project_root_unavailable")
            );
            assert!(outcome.content.is_empty());
        }
    }
}
