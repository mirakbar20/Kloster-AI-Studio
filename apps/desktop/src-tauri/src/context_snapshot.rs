use crate::db::Database;
use crate::durable_agent::DurableAgentRun;
use crate::error::{CommandError, CommandResult};
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::Path;

pub const PROJECT_CONTEXT_SNAPSHOT_SCHEMA_VERSION: u32 = 1;
pub const MAX_CONTEXT_SNAPSHOT_CHARS: usize = 16_000;
pub const MAX_TOP_LEVEL_ENTRIES: usize = 60;
pub const MAX_ENTRY_CHARS: usize = 200;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SnapshotRefreshReason {
    Initial,
    Resume,
    WorkspaceChanged,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SnapshotManifests {
    pub readme: bool,
    pub git: bool,
    pub package_json: bool,
    pub cargo_toml: bool,
    pub pyproject: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProjectContextSnapshotV1 {
    pub schema_version: u32,
    pub captured_at: i64,
    pub captured_by: String,
    pub workspace_fingerprint: String,
    pub project_name: String,
    pub top_level_entries: Vec<String>,
    pub manifests: SnapshotManifests,
    pub truncated: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub previous_fingerprint: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub refresh_reason: Option<SnapshotRefreshReason>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SnapshotValidation {
    Empty,
    Legacy(String),
    V1(ProjectContextSnapshotV1),
}

fn invalid_snapshot(message: &str) -> CommandError {
    CommandError::new("invalid_context_snapshot", message)
}

fn is_trim_whitespace(character: char) -> bool {
    character.is_whitespace() || character == '\u{feff}'
}

fn is_valid_fingerprint(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 67
        && value.starts_with("v2:")
        && bytes[3..]
            .iter()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

fn is_safe_entry(entry: &str) -> bool {
    if entry.is_empty()
        || entry.chars().count() > MAX_ENTRY_CHARS
        || entry.chars().any(char::is_control)
    {
        return false;
    }
    if entry.starts_with('/') || entry.starts_with('\\') {
        return false;
    }
    let bytes = entry.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return false;
    }
    let without_directory_marker = entry.strip_suffix('/').unwrap_or(entry);
    !without_directory_marker
        .split(['/', '\\'])
        .any(|component| component.is_empty() || component == ".." || component == ".")
}

fn validate_snapshot_struct(snapshot: &ProjectContextSnapshotV1) -> CommandResult<()> {
    if snapshot.schema_version != PROJECT_CONTEXT_SNAPSHOT_SCHEMA_VERSION {
        return Err(invalid_snapshot(
            "The project context snapshot schema version is not supported.",
        ));
    }

    if snapshot.captured_by != "native" {
        return Err(invalid_snapshot(
            "The project context snapshot was not captured by the native host.",
        ));
    }

    if !is_valid_fingerprint(&snapshot.workspace_fingerprint) {
        return Err(invalid_snapshot(
            "The project context snapshot workspace fingerprint is invalid.",
        ));
    }

    if let Some(previous) = &snapshot.previous_fingerprint {
        if !is_valid_fingerprint(previous) {
            return Err(invalid_snapshot(
                "The project context snapshot previous fingerprint is invalid.",
            ));
        }
    }

    if snapshot.captured_at < 0 || snapshot.captured_at > 9_007_199_254_740_991 {
        return Err(invalid_snapshot(
            "The project context snapshot capturedAt is invalid.",
        ));
    }

    if snapshot
        .project_name
        .trim_matches(is_trim_whitespace)
        .is_empty()
        || snapshot.project_name.chars().count() > MAX_ENTRY_CHARS
        || snapshot.project_name.chars().any(char::is_control)
    {
        return Err(invalid_snapshot(
            "The project context snapshot project name is invalid.",
        ));
    }

    if snapshot.top_level_entries.len() > MAX_TOP_LEVEL_ENTRIES {
        return Err(invalid_snapshot(
            "The project context snapshot contains too many top-level entries.",
        ));
    }

    if snapshot
        .top_level_entries
        .iter()
        .any(|entry| !is_safe_entry(entry))
    {
        return Err(invalid_snapshot(
            "The project context snapshot contains an invalid top-level entry.",
        ));
    }

    Ok(())
}

pub fn validate_context_snapshot_raw(raw: &str) -> CommandResult<SnapshotValidation> {
    let trimmed = raw.trim_matches(is_trim_whitespace);
    if trimmed.is_empty() {
        return Ok(SnapshotValidation::Empty);
    }

    if trimmed.starts_with('{') || trimmed.starts_with('[') {
        let snapshot: ProjectContextSnapshotV1 = serde_json::from_str(trimmed).map_err(|_| {
            invalid_snapshot("The project context snapshot is not valid schema-version-1 JSON.")
        })?;
        validate_snapshot_struct(&snapshot)?;
        let compact = serde_json::to_string(&snapshot)?;
        if compact.chars().count() > MAX_CONTEXT_SNAPSHOT_CHARS {
            return Err(invalid_snapshot(
                "The context snapshot exceeds the size limit.",
            ));
        }
        return Ok(SnapshotValidation::V1(snapshot));
    }

    if raw.chars().count() > MAX_CONTEXT_SNAPSHOT_CHARS {
        return Err(invalid_snapshot(
            "The context snapshot exceeds the size limit.",
        ));
    }

    if raw
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    {
        return Err(invalid_snapshot(
            "The legacy context snapshot contains unsupported control characters.",
        ));
    }

    Ok(SnapshotValidation::Legacy(raw.to_string()))
}

pub fn validate_context_snapshot_for_storage(raw: Option<&str>) -> CommandResult<Option<String>> {
    let Some(raw) = raw else {
        return Ok(None);
    };

    match validate_context_snapshot_raw(raw)? {
        SnapshotValidation::Empty => Ok(None),
        SnapshotValidation::Legacy(text) => Ok(Some(text)),
        SnapshotValidation::V1(snapshot) => {
            let serialized = serde_json::to_string(&snapshot)?;
            if serialized.chars().count() > MAX_CONTEXT_SNAPSHOT_CHARS {
                return Err(invalid_snapshot(
                    "The context snapshot exceeds the size limit.",
                ));
            }
            Ok(Some(serialized))
        }
    }
}

fn parse_refresh_reason(reason: Option<&str>) -> CommandResult<SnapshotRefreshReason> {
    match reason {
        None | Some("initial") => Ok(SnapshotRefreshReason::Initial),
        Some("resume") => Ok(SnapshotRefreshReason::Resume),
        Some("workspace_changed") => Ok(SnapshotRefreshReason::WorkspaceChanged),
        Some(_) => Err(CommandError::new(
            "invalid_reason",
            "The context snapshot refresh reason is not supported.",
        )),
    }
}

fn sanitize_bounded(value: &str, max_chars: usize) -> (String, bool) {
    let mut sanitized = String::new();
    let mut cut = false;
    let mut count = 0usize;

    for character in value.chars() {
        if count >= max_chars {
            cut = true;
            break;
        }
        sanitized.push(if character.is_control() {
            ' '
        } else {
            character
        });
        count += 1;
    }

    (sanitized, cut)
}

pub fn build_project_snapshot(
    root: &Path,
    project_name: &str,
    previous_fingerprint: Option<String>,
    reason: Option<&str>,
) -> CommandResult<ProjectContextSnapshotV1> {
    let refresh_reason = parse_refresh_reason(reason)?;
    let fingerprint_before = crate::durable_agent::compute_workspace_fingerprint(root)?;
    let summary = crate::files::summarize_project(root, project_name)?;
    let fingerprint_after = crate::durable_agent::compute_workspace_fingerprint(root)?;

    if fingerprint_before != fingerprint_after {
        return Err(CommandError::new(
            "workspace_changed_during_snapshot",
            "The workspace changed while the project context snapshot was being captured.",
        ));
    }

    let (sanitized_name, _) = sanitize_bounded(project_name, MAX_ENTRY_CHARS);
    let mut entries = Vec::new();
    let mut entries_truncated = false;

    for entry in summary.top_level_entries.iter().take(MAX_TOP_LEVEL_ENTRIES) {
        let (sanitized, cut) = sanitize_bounded(entry, MAX_ENTRY_CHARS);
        if cut {
            entries_truncated = true;
        }
        if !is_safe_entry(&sanitized) {
            entries_truncated = true;
            continue;
        }
        entries.push(sanitized);
    }

    let truncated = summary.top_level_truncated
        || summary.top_level_entries.len() > MAX_TOP_LEVEL_ENTRIES
        || entries_truncated;

    let snapshot = ProjectContextSnapshotV1 {
        schema_version: PROJECT_CONTEXT_SNAPSHOT_SCHEMA_VERSION,
        captured_at: crate::db::now_millis(),
        captured_by: "native".to_string(),
        workspace_fingerprint: fingerprint_before,
        project_name: sanitized_name,
        top_level_entries: entries,
        manifests: SnapshotManifests {
            readme: summary.has_readme,
            git: summary.has_git,
            package_json: summary.has_package_json,
            cargo_toml: summary.has_cargo_toml,
            pyproject: summary.has_pyproject,
        },
        truncated,
        previous_fingerprint,
        refresh_reason: Some(refresh_reason),
    };

    validate_snapshot_struct(&snapshot)?;
    Ok(snapshot)
}

fn serialize_snapshot_bounded(
    mut snapshot: ProjectContextSnapshotV1,
) -> CommandResult<(ProjectContextSnapshotV1, String)> {
    let mut serialized = serde_json::to_string(&snapshot)?;

    while serialized.chars().count() > MAX_CONTEXT_SNAPSHOT_CHARS
        && !snapshot.top_level_entries.is_empty()
    {
        snapshot.top_level_entries.pop();
        snapshot.truncated = true;
        serialized = serde_json::to_string(&snapshot)?;
    }

    if serialized.chars().count() > MAX_CONTEXT_SNAPSHOT_CHARS {
        return Err(invalid_snapshot(
            "The context snapshot exceeds the size limit.",
        ));
    }

    match validate_context_snapshot_raw(&serialized)? {
        SnapshotValidation::V1(validated) => Ok((validated, serialized)),
        _ => Err(invalid_snapshot(
            "The context snapshot did not validate after serialization.",
        )),
    }
}

pub(crate) fn build_project_snapshot_with_json(
    root: &Path,
    project_name: &str,
    previous_fingerprint: Option<String>,
    reason: Option<&str>,
) -> CommandResult<(ProjectContextSnapshotV1, String)> {
    let snapshot = build_project_snapshot(root, project_name, previous_fingerprint, reason)?;
    serialize_snapshot_bounded(snapshot)
}

pub fn build_project_snapshot_json(
    root: &Path,
    project_name: &str,
    previous_fingerprint: Option<String>,
    reason: Option<&str>,
) -> CommandResult<String> {
    Ok(build_project_snapshot_with_json(root, project_name, previous_fingerprint, reason)?.1)
}

pub(crate) fn sha256_hex(text: &str) -> String {
    hex::encode(Sha256::digest(text.as_bytes()))
}

pub(crate) fn snapshot_hash(raw: Option<&str>) -> Option<String> {
    raw.map(sha256_hex)
}

#[tauri::command]
pub fn build_project_context_snapshot(
    state: tauri::State<'_, crate::AppState>,
    project_id: String,
) -> CommandResult<String> {
    let (root_path, project_name) = state.db.with_connection(|connection| {
        let project = crate::projects::find_project(connection, &project_id)?;
        Ok((project.root_path, project.name))
    })?;

    build_project_snapshot_json(Path::new(&root_path), &project_name, None, Some("initial"))
}

fn validate_refresh_status(status: &str) -> CommandResult<()> {
    if matches!(
        status,
        "awaiting_approval" | "awaiting_operation_results" | "interrupted"
    ) {
        return Ok(());
    }

    Err(CommandError::new(
        "invalid_durable_state",
        "The durable run state does not allow refreshing project context.",
    ))
}

fn normalize_refresh_reason(reason: Option<&str>) -> CommandResult<&'static str> {
    match reason {
        None | Some("resume") => Ok("resume"),
        Some("workspace_changed") => Ok("workspace_changed"),
        Some(_) => Err(CommandError::new(
            "invalid_reason",
            "The context refresh reason must be resume or workspace_changed.",
        )),
    }
}

pub fn refresh_durable_run_context_in_db(
    database: &Database,
    run_id: &str,
    expected_run_version: i64,
    reason: Option<&str>,
) -> CommandResult<DurableAgentRun> {
    let reason = normalize_refresh_reason(reason)?;

    let (record, root_path, project_name) = database.with_connection(|connection| {
        let record = crate::durable_agent::require_run_record(connection, run_id)?;
        crate::durable_agent::ensure_active_record(&record)?;
        crate::durable_agent::ensure_manifest_compatible(&record)?;
        validate_refresh_status(&record.run.status)?;

        if record.run.lease_owner.is_some() {
            return Err(CommandError::new(
                "lease_active",
                "The durable run has an active lease and cannot refresh project context.",
            ));
        }

        if record.run.run_version != expected_run_version {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before context refresh was admitted.",
            ));
        }

        let project: Option<(String, String)> = connection
            .query_row(
                "SELECT root_path, name FROM projects WHERE id = ?1",
                rusqlite::params![record.run.project_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let (root_path, project_name) = project.ok_or_else(|| {
            CommandError::new("project_not_found", "The project no longer exists.")
        })?;

        Ok((record, root_path, project_name))
    })?;

    let old_fingerprint = record.run.workspace_fingerprint.clone();
    let (snapshot, snapshot_json) = build_project_snapshot_with_json(
        Path::new(&root_path),
        &project_name,
        old_fingerprint.clone(),
        Some(reason),
    )?;

    if old_fingerprint.as_deref() == Some(snapshot.workspace_fingerprint.as_str()) {
        return Ok(record.run);
    }

    database.with_immediate_transaction(|transaction| {
        let now = crate::db::now_millis();
        let current = crate::durable_agent::require_run_record(transaction, run_id)?;
        crate::durable_agent::ensure_active_record(&current)?;
        crate::durable_agent::ensure_manifest_compatible(&current)?;
        validate_refresh_status(&current.run.status)?;

        if current.run.lease_owner.is_some() {
            return Err(CommandError::new(
                "lease_active",
                "The durable run has an active lease and cannot refresh project context.",
            ));
        }

        if current.run.run_version != expected_run_version {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before context refresh committed.",
            ));
        }

        let from_version = expected_run_version;
        let to_version = from_version + 1;
        let updated = transaction.execute(
            "UPDATE agent_runs
             SET context_snapshot = ?1, workspace_fingerprint = ?2,
                 run_version = run_version + 1, updated_at = ?3
             WHERE id = ?4 AND workflow_kind = 'durable' AND run_version = ?5",
            rusqlite::params![
                &snapshot_json,
                &snapshot.workspace_fingerprint,
                now,
                run_id,
                from_version
            ],
        )?;

        if updated != 1 {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before context refresh committed.",
            ));
        }

        let payload = serde_json::json!({
            "oldFingerprint": old_fingerprint,
            "newFingerprint": snapshot.workspace_fingerprint,
            "snapshotHash": sha256_hex(&snapshot_json),
            "reason": reason,
            "fromVersion": from_version,
            "toVersion": to_version,
        });
        crate::durable_agent::insert_state_event(
            transaction,
            run_id,
            to_version,
            "context_refreshed",
            Some(&payload),
            now,
        )?;

        Ok(crate::durable_agent::require_run_record(transaction, run_id)?.run)
    })
}

#[tauri::command]
pub fn refresh_durable_run_context(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
    expected_run_version: i64,
    reason: Option<String>,
) -> CommandResult<DurableAgentRun> {
    refresh_durable_run_context_in_db(&state.db, &run_id, expected_run_version, reason.as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::chats::create_chat_shell;
    use crate::durable_agent::{
        CreateDurableAgentRunInput, DurableAgentRun, DurableLoopLimits, acquire_lease,
        allocate_model_request_in_db, create_durable_run, suspend_model_request_in_db,
    };
    use crate::path_guard::canonicalize_grant_root;
    use crate::projects::create_project;
    use rusqlite::params;
    use serde_json::{Value, json};
    use std::fs;
    use tempfile::tempdir;

    fn valid_fingerprint(character: char) -> String {
        format!("v2:{}", character.to_string().repeat(64))
    }

    fn valid_snapshot() -> ProjectContextSnapshotV1 {
        ProjectContextSnapshotV1 {
            schema_version: 1,
            captured_at: 1_700_000_000_000,
            captured_by: "native".to_string(),
            workspace_fingerprint: valid_fingerprint('a'),
            project_name: "Demo".to_string(),
            top_level_entries: vec!["src/".to_string(), "README.md".to_string()],
            manifests: SnapshotManifests {
                readme: true,
                git: true,
                package_json: true,
                cargo_toml: false,
                pyproject: false,
            },
            truncated: false,
            previous_fingerprint: None,
            refresh_reason: Some(SnapshotRefreshReason::Initial),
        }
    }

    fn valid_snapshot_value() -> Value {
        serde_json::to_value(valid_snapshot()).expect("snapshot value")
    }

    fn parse_error_code(raw: &str) -> String {
        validate_context_snapshot_raw(raw)
            .expect_err("raw snapshot should be rejected")
            .code
    }

    fn assert_invalid_value(value: &Value) {
        let raw = serde_json::to_string(value).expect("json");
        assert_eq!(
            parse_error_code(&raw),
            "invalid_context_snapshot",
            "raw={raw}"
        );
    }

    #[test]
    fn validates_empty_legacy_and_v1_snapshots() {
        assert_eq!(
            validate_context_snapshot_raw("   \n ").expect("empty"),
            SnapshotValidation::Empty
        );
        assert_eq!(
            validate_context_snapshot_raw("project snapshot").expect("legacy"),
            SnapshotValidation::Legacy("project snapshot".to_string())
        );
        assert_eq!(
            validate_context_snapshot_raw("line one\nline two").expect("legacy newlines"),
            SnapshotValidation::Legacy("line one\nline two".to_string())
        );
        let max_legacy = "x".repeat(MAX_CONTEXT_SNAPSHOT_CHARS);
        assert_eq!(
            validate_context_snapshot_raw(&max_legacy).expect("legacy at limit"),
            SnapshotValidation::Legacy(max_legacy)
        );
        assert_eq!(
            parse_error_code(&"x".repeat(MAX_CONTEXT_SNAPSHOT_CHARS + 1)),
            "invalid_context_snapshot"
        );
        assert_eq!(
            parse_error_code("legacy\u{0007}snapshot"),
            "invalid_context_snapshot"
        );

        let snapshot = valid_snapshot();
        let serialized = serde_json::to_string(&snapshot).expect("serialize snapshot");
        assert_eq!(
            validate_context_snapshot_raw(&serialized).expect("v1"),
            SnapshotValidation::V1(snapshot.clone())
        );
        let pretty = serde_json::to_string_pretty(&snapshot).expect("pretty snapshot");
        assert_eq!(
            validate_context_snapshot_raw(&pretty).expect("v1 whitespace"),
            SnapshotValidation::V1(snapshot)
        );
    }

    #[test]
    fn rejects_malformed_and_non_legacy_json() {
        for raw in [
            "{\"schemaVersion\":1",
            "{\"schemaVersion\":1,}",
            "[]",
            "[1,2]",
            "  { \"schemaVersion\": 1 }",
        ] {
            assert_eq!(
                parse_error_code(raw),
                "invalid_context_snapshot",
                "raw={raw}"
            );
        }
    }

    #[test]
    fn rejects_invalid_v1_fields_and_bounds() {
        let mut value = valid_snapshot_value();
        value["schemaVersion"] = json!(2);
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["capturedBy"] = json!("renderer");
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        for fingerprint in [
            json!("v2:abc"),
            json!(valid_fingerprint('A')),
            json!(format!("v3:{}", "a".repeat(64))),
            json!("x"),
        ] {
            let mut value = valid_snapshot_value();
            value["workspaceFingerprint"] = fingerprint;
            assert_eq!(
                parse_error_code(&serde_json::to_string(&value).expect("json")),
                "invalid_context_snapshot"
            );
        }

        let mut value = valid_snapshot_value();
        value["previousFingerprint"] = json!("v2:bad");
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["projectName"] = json!("x".repeat(MAX_ENTRY_CHARS + 1));
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["projectName"] = json!("bad\nname");
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["topLevelEntries"] = json!(vec!["entry".to_string(); MAX_TOP_LEVEL_ENTRIES + 1]);
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        for entry in [
            "x".repeat(MAX_ENTRY_CHARS + 1),
            "/etc/passwd".to_string(),
            "\\Windows\\System32".to_string(),
            "C:\\Windows".to_string(),
            "a/../b".to_string(),
            "a\\..\\b".to_string(),
            "bad\u{0007}entry".to_string(),
        ] {
            let mut value = valid_snapshot_value();
            value["topLevelEntries"] = json!([entry]);
            assert_eq!(
                parse_error_code(&serde_json::to_string(&value).expect("json")),
                "invalid_context_snapshot"
            );
        }

        let mut value = valid_snapshot_value();
        value["manifests"]
            .as_object_mut()
            .expect("manifests")
            .remove("readme");
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["manifests"]["readme"] = json!("yes");
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["manifests"]["extra"] = json!(true);
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["truncated"] = json!("false");
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["refreshReason"] = json!("other");
        assert_eq!(
            parse_error_code(&serde_json::to_string(&value).expect("json")),
            "invalid_context_snapshot"
        );

        let mut value = valid_snapshot_value();
        value["topLevelEntries"] = json!(vec!["\"".repeat(MAX_ENTRY_CHARS); MAX_TOP_LEVEL_ENTRIES]);
        let oversized = serde_json::to_string(&value).expect("json");
        assert!(oversized.chars().count() > MAX_CONTEXT_SNAPSHOT_CHARS);
        assert_eq!(parse_error_code(&oversized), "invalid_context_snapshot");
    }

    #[test]
    fn stringifies_snapshot_for_storage_by_variant() {
        assert_eq!(
            validate_context_snapshot_for_storage(None).expect("none"),
            None
        );
        assert_eq!(
            validate_context_snapshot_for_storage(Some("   ")).expect("empty"),
            None
        );
        assert_eq!(
            validate_context_snapshot_for_storage(Some("project snapshot")).expect("legacy"),
            Some("project snapshot".to_string())
        );

        let snapshot = valid_snapshot();
        let value = valid_snapshot_value();
        let pretty_input = serde_json::to_string_pretty(&value).expect("pretty");
        let stored = validate_context_snapshot_for_storage(Some(&pretty_input))
            .expect("v1 storage")
            .expect("stored v1");
        assert_eq!(
            stored,
            serde_json::to_string(&snapshot).expect("compact snapshot")
        );
        assert!(stored.chars().count() <= MAX_CONTEXT_SNAPSHOT_CHARS);
        assert_eq!(
            validate_context_snapshot_raw(&stored).expect("stored validates"),
            SnapshotValidation::V1(snapshot)
        );
    }

    #[test]
    fn serialization_bounds_snapshot_entries_and_preserves_validity() {
        let mut snapshot = valid_snapshot();
        snapshot.top_level_entries = vec!["\"".repeat(MAX_ENTRY_CHARS); MAX_TOP_LEVEL_ENTRIES];
        let initial = serde_json::to_string(&snapshot).expect("initial json");
        assert!(initial.chars().count() > MAX_CONTEXT_SNAPSHOT_CHARS);

        let (bounded, serialized) =
            serialize_snapshot_bounded(snapshot.clone()).expect("bounded serialize");
        assert!(bounded.truncated);
        assert!(bounded.top_level_entries.len() < MAX_TOP_LEVEL_ENTRIES);
        assert!(serialized.chars().count() <= MAX_CONTEXT_SNAPSHOT_CHARS);
        match validate_context_snapshot_raw(&serialized).expect("bounded validates") {
            SnapshotValidation::V1(parsed) => {
                assert_eq!(parsed, bounded);
                assert!(parsed.truncated);
            }
            other => panic!("unexpected validation: {other:?}"),
        }
    }

    struct SnapshotFixture {
        _directory: tempfile::TempDir,
        root: String,
        chat_id: String,
    }

    fn make_fixture(database: &Database) -> SnapshotFixture {
        let directory = tempdir().expect("temp project");
        fs::create_dir_all(directory.path().join("src")).expect("src dir");
        fs::create_dir_all(directory.path().join(".git")).expect(".git dir");
        fs::write(directory.path().join("src/main.ts"), "export {};").expect("source");
        fs::write(
            directory.path().join("package.json"),
            "{\"name\":\"snapshot-test\"}",
        )
        .expect("package");
        fs::write(directory.path().join("README.md"), "# Snapshot Demo").expect("readme");
        let root = canonicalize_grant_root(directory.path().to_str().expect("project root str"))
            .expect("canonical root")
            .to_string_lossy()
            .into_owned();
        let (_project_id, chat_id) = database
            .with_connection(|connection| {
                let project = create_project(connection, "Snapshot Demo", &root)?;
                let chat = create_chat_shell(connection, &project.id, None)?;
                Ok((project.id, chat.id))
            })
            .expect("project and chat");

        SnapshotFixture {
            _directory: directory,
            root,
            chat_id,
        }
    }

    fn durable_limits() -> DurableLoopLimits {
        DurableLoopLimits {
            max_steps: 6,
            max_context_chars: 60_000,
            max_tool_calls: 8,
            tool_timeout_ms: 30_000,
            max_duplicate_tool_calls: 1,
            require_plan: false,
        }
    }

    fn create_run_for_chat(
        database: &Database,
        chat_id: &str,
        context_snapshot: Option<&str>,
    ) -> DurableAgentRun {
        create_durable_run(
            database,
            CreateDurableAgentRunInput {
                chat_id: chat_id.to_string(),
                goal: "Inspect the project and finish".to_string(),
                mode: "agent".to_string(),
                provider: "openai-compatible".to_string(),
                model_id: "test-model".to_string(),
                model_settings: json!({"maxTokens": 1024, "temperature": 0.2}),
                loop_limits: serde_json::to_value(durable_limits()).expect("limits json"),
                context_snapshot: context_snapshot.map(str::to_string),
                initial_workspace_fingerprint: None,
            },
        )
        .expect("durable run")
    }

    fn interrupt_run(database: &Database, run: &DurableAgentRun) -> DurableAgentRun {
        let lease =
            acquire_lease(database, &run.id, Some(run.run_version)).expect("lease acquired");
        let allocation =
            allocate_model_request_in_db(database, &lease, None).expect("attempt allocated");
        suspend_model_request_in_db(
            database,
            &allocation.lease_token,
            &allocation.attempt.id,
            Some("model_request_failed".to_string()),
            "Interrupted for snapshot refresh test.".to_string(),
        )
        .expect("run suspended")
    }

    fn state_events(database: &Database, run_id: &str) -> Vec<(String, i64, Option<Value>)> {
        database
            .with_connection(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_kind, run_version, payload_json FROM agent_state_events
                     WHERE run_id = ?1 ORDER BY created_at, id",
                )?;
                let rows = statement.query_map(params![run_id], |row| {
                    let payload: Option<String> = row.get(2)?;
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, i64>(1)?,
                        payload.and_then(|raw| serde_json::from_str::<Value>(&raw).ok()),
                    ))
                })?;
                Ok(rows.collect::<Result<Vec<_>, _>>()?)
            })
            .expect("state events")
    }

    #[test]
    fn builds_native_snapshot_from_project_tree_without_absolute_root() {
        let directory = tempdir().expect("temp project");
        fs::create_dir_all(directory.path().join("src")).expect("src dir");
        fs::create_dir_all(directory.path().join(".git")).expect(".git dir");
        fs::write(directory.path().join("src/lib.rs"), "pub fn demo() {}").expect("source");
        fs::write(
            directory.path().join("Cargo.toml"),
            "[package]\nname = \"demo\"",
        )
        .expect("cargo");
        fs::write(directory.path().join("README.md"), "# Demo").expect("readme");

        let snapshot =
            build_project_snapshot(directory.path(), "Demo Project", None, Some("initial"))
                .expect("snapshot");
        assert_eq!(
            snapshot.schema_version,
            PROJECT_CONTEXT_SNAPSHOT_SCHEMA_VERSION
        );
        assert_eq!(snapshot.captured_by, "native");
        assert!(snapshot.captured_at > 0);
        assert!(snapshot.workspace_fingerprint.starts_with("v2:"));
        assert_eq!(snapshot.workspace_fingerprint.len(), 67);
        assert_eq!(snapshot.project_name, "Demo Project");
        assert!(snapshot.top_level_entries.contains(&"src/".to_string()));
        assert!(
            snapshot
                .top_level_entries
                .contains(&"Cargo.toml".to_string())
        );
        assert!(snapshot.manifests.readme);
        assert!(snapshot.manifests.git);
        assert!(snapshot.manifests.cargo_toml);
        assert!(!snapshot.manifests.package_json);
        assert!(!snapshot.manifests.pyproject);
        assert!(!snapshot.truncated);
        assert!(snapshot.previous_fingerprint.is_none());
        assert_eq!(
            snapshot.refresh_reason,
            Some(SnapshotRefreshReason::Initial)
        );

        let serialized = build_project_snapshot_json(directory.path(), "Demo Project", None, None)
            .expect("snapshot json");
        let canonical_root = dunce::canonicalize(directory.path())
            .expect("canonical root")
            .to_string_lossy()
            .into_owned();
        assert!(!serialized.contains(&canonical_root.replace('\\', "\\\\")));
        assert!(!serialized.contains(&canonical_root));
        assert!(!serialized.contains("rootPath"));
        match validate_context_snapshot_raw(&serialized).expect("valid json") {
            SnapshotValidation::V1(parsed) => {
                assert_eq!(parsed.refresh_reason, Some(SnapshotRefreshReason::Initial));
                assert_eq!(parsed.workspace_fingerprint, snapshot.workspace_fingerprint);
            }
            other => panic!("unexpected validation: {other:?}"),
        }
    }

    #[test]
    fn sanitizes_snapshot_name_entries_and_truncates_top_level() {
        let directory = tempdir().expect("temp project");
        for index in 0..55 {
            fs::write(
                directory.path().join(format!("file-{index:02}.txt")),
                "content",
            )
            .expect("file");
        }
        let long_name = format!("{}\n{}", "A".repeat(150), "B".repeat(100));
        let snapshot = build_project_snapshot(
            directory.path(),
            &long_name,
            Some(valid_fingerprint('b')),
            Some("resume"),
        )
        .expect("snapshot");

        assert_eq!(snapshot.project_name.chars().count(), MAX_ENTRY_CHARS);
        assert!(!snapshot.project_name.chars().any(char::is_control));
        assert!(snapshot.top_level_entries.len() <= MAX_TOP_LEVEL_ENTRIES);
        assert!(snapshot.truncated);
        assert_eq!(snapshot.previous_fingerprint, Some(valid_fingerprint('b')));
        assert_eq!(snapshot.refresh_reason, Some(SnapshotRefreshReason::Resume));
        for entry in &snapshot.top_level_entries {
            assert!(entry.chars().count() <= MAX_ENTRY_CHARS);
            assert!(is_safe_entry(entry));
        }
    }

    #[test]
    fn rejects_invalid_snapshot_reason_in_builder() {
        let directory = tempdir().expect("temp project");
        let error = build_project_snapshot(directory.path(), "Demo", None, Some("other"))
            .expect_err("invalid reason");
        assert_eq!(error.code, "invalid_reason");
    }

    #[test]
    fn create_durable_run_uses_snapshot_validator_for_all_variants() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);

        let legacy = create_run_for_chat(&database, &fixture.chat_id, Some("project snapshot"));
        assert_eq!(legacy.context_snapshot.as_deref(), Some("project snapshot"));

        let empty = create_run_for_chat(&database, &fixture.chat_id, Some("   "));
        let empty_snapshot: ProjectContextSnapshotV1 =
            serde_json::from_str(empty.context_snapshot.as_deref().expect("native snapshot"))
                .expect("valid snapshot");
        assert_eq!(empty_snapshot.captured_by, "native");
        assert_eq!(empty_snapshot.schema_version, 1);

        let none = create_run_for_chat(&database, &fixture.chat_id, None);
        let none_snapshot: ProjectContextSnapshotV1 =
            serde_json::from_str(none.context_snapshot.as_deref().expect("native snapshot"))
                .expect("valid snapshot");
        assert_eq!(none_snapshot.captured_by, "native");
        assert_eq!(
            none.workspace_fingerprint.as_deref(),
            Some(none_snapshot.workspace_fingerprint.as_str())
        );

        let snapshot = valid_snapshot();
        let raw = serde_json::to_string_pretty(&snapshot).expect("pretty");
        let v1 = create_run_for_chat(&database, &fixture.chat_id, Some(&raw));
        let rebuilt: ProjectContextSnapshotV1 =
            serde_json::from_str(v1.context_snapshot.as_deref().expect("native snapshot"))
                .expect("valid snapshot");
        assert_eq!(rebuilt.captured_by, "native");
        assert_eq!(
            v1.workspace_fingerprint.as_deref(),
            Some(rebuilt.workspace_fingerprint.as_str())
        );

        for invalid in [
            "{\"schemaVersion\":1".to_string(),
            "x".repeat(MAX_CONTEXT_SNAPSHOT_CHARS + 1),
            "legacy\u{0001}snapshot".to_string(),
        ] {
            let error = create_durable_run(
                &database,
                CreateDurableAgentRunInput {
                    chat_id: fixture.chat_id.clone(),
                    goal: "Inspect the project and finish".to_string(),
                    mode: "agent".to_string(),
                    provider: "openai-compatible".to_string(),
                    model_id: "test-model".to_string(),
                    model_settings: json!({"maxTokens": 1024, "temperature": 0.2}),
                    loop_limits: serde_json::to_value(durable_limits()).expect("limits json"),
                    context_snapshot: Some(invalid.clone()),
                    initial_workspace_fingerprint: None,
                },
            )
            .expect_err("invalid snapshot rejected");
            assert_eq!(error.code, "invalid_context_snapshot");
        }
    }

    #[test]
    fn refresh_unchanged_returns_existing_snapshot_without_version_or_event() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_run_for_chat(&database, &fixture.chat_id, Some("legacy snapshot"));
        let interrupted = interrupt_run(&database, &run);
        let events_before = state_events(&database, &run.id);

        let refreshed =
            refresh_durable_run_context_in_db(&database, &run.id, interrupted.run_version, None)
                .expect("unchanged refresh");
        assert_eq!(refreshed.run_version, interrupted.run_version);
        assert_eq!(
            refreshed.context_snapshot.as_deref(),
            Some("legacy snapshot")
        );
        assert_eq!(
            refreshed.workspace_fingerprint,
            interrupted.workspace_fingerprint
        );
        assert_eq!(state_events(&database, &run.id).len(), events_before.len());
    }

    #[test]
    fn refresh_changed_updates_snapshot_version_and_writes_hash_only_event() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_run_for_chat(&database, &fixture.chat_id, Some("legacy snapshot"));
        let interrupted = interrupt_run(&database, &run);
        let old_fingerprint = interrupted
            .workspace_fingerprint
            .clone()
            .expect("old fingerprint");
        fs::write(
            fixture._directory.path().join("new-file.txt"),
            "changed workspace",
        )
        .expect("workspace change");

        let refreshed = refresh_durable_run_context_in_db(
            &database,
            &run.id,
            interrupted.run_version,
            Some("workspace_changed"),
        )
        .expect("changed refresh");
        assert_eq!(refreshed.run_version, interrupted.run_version + 1);
        assert_eq!(refreshed.status, "interrupted");
        assert!(refreshed.lease_owner.is_none());
        let new_fingerprint = refreshed
            .workspace_fingerprint
            .clone()
            .expect("new fingerprint");
        assert_ne!(new_fingerprint, old_fingerprint);
        assert!(new_fingerprint.starts_with("v2:") && new_fingerprint.len() == 67);

        let snapshot_json = refreshed.context_snapshot.clone().expect("snapshot stored");
        assert!(!snapshot_json.contains(&fixture.root));
        assert!(!snapshot_json.contains("legacy snapshot"));
        match validate_context_snapshot_raw(&snapshot_json).expect("stored snapshot validates") {
            SnapshotValidation::V1(snapshot) => {
                assert_eq!(snapshot.workspace_fingerprint, new_fingerprint);
                assert_eq!(snapshot.previous_fingerprint, Some(old_fingerprint.clone()));
                assert_eq!(
                    snapshot.refresh_reason,
                    Some(SnapshotRefreshReason::WorkspaceChanged)
                );
                assert_eq!(snapshot.project_name, "Snapshot Demo");
                assert!(
                    snapshot
                        .top_level_entries
                        .iter()
                        .any(|entry| entry == "new-file.txt")
                );
            }
            other => panic!("unexpected snapshot: {other:?}"),
        }

        let events = state_events(&database, &run.id);
        let refresh_events: Vec<_> = events
            .iter()
            .filter(|(kind, _, _)| kind == "context_refreshed")
            .collect();
        assert_eq!(refresh_events.len(), 1);
        let (_, run_version, payload) = refresh_events[0];
        assert_eq!(*run_version, interrupted.run_version + 1);
        let payload = payload.as_ref().expect("payload");
        assert_eq!(payload["oldFingerprint"], json!(old_fingerprint));
        assert_eq!(payload["newFingerprint"], json!(new_fingerprint));
        assert_eq!(payload["snapshotHash"], json!(sha256_hex(&snapshot_json)));
        assert_eq!(payload["reason"], json!("workspace_changed"));
        assert_eq!(payload["fromVersion"], json!(interrupted.run_version));
        assert_eq!(payload["toVersion"], json!(interrupted.run_version + 1));
        let payload_text = serde_json::to_string(payload).expect("payload text");
        assert!(!payload_text.contains(&fixture.root));
        assert!(!payload_text.contains("new-file.txt"));
        assert!(!payload_text.contains("src/"));

        let again = refresh_durable_run_context_in_db(
            &database,
            &run.id,
            refreshed.run_version,
            Some("resume"),
        )
        .expect("unchanged second refresh");
        assert_eq!(again.run_version, refreshed.run_version);
        assert_eq!(again.context_snapshot, refreshed.context_snapshot);
        assert_eq!(
            state_events(&database, &run.id)
                .iter()
                .filter(|(kind, _, _)| kind == "context_refreshed")
                .count(),
            1
        );
    }

    #[test]
    fn refresh_accepts_paused_statuses_and_rejects_invalid_inputs() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_run_for_chat(&database, &fixture.chat_id, None);

        assert_eq!(
            refresh_durable_run_context_in_db(&database, &run.id, run.run_version, Some("initial"))
                .expect_err("invalid reason")
                .code,
            "invalid_reason"
        );
        assert_eq!(
            refresh_durable_run_context_in_db(&database, "missing-run", 0, None)
                .expect_err("missing run")
                .code,
            "durable_run_not_found"
        );
        assert_eq!(
            refresh_durable_run_context_in_db(&database, &run.id, run.run_version, None)
                .expect_err("created status")
                .code,
            "invalid_durable_state"
        );

        let interrupted = interrupt_run(&database, &run);
        assert_eq!(
            refresh_durable_run_context_in_db(
                &database,
                &run.id,
                interrupted.run_version - 1,
                None
            )
            .expect_err("stale version")
            .code,
            "stale_run_version"
        );

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET lease_owner = 'active-owner', lease_expires_at = ?1
                     WHERE id = ?2",
                    params![crate::db::now_millis() + 60_000, run.id],
                )?;
                Ok(())
            })
            .expect("active lease fixture");
        assert_eq!(
            refresh_durable_run_context_in_db(&database, &run.id, interrupted.run_version, None)
                .expect_err("active lease")
                .code,
            "lease_active"
        );

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs
                     SET lease_owner = NULL, lease_expires_at = NULL, status = 'awaiting_approval'
                     WHERE id = ?1",
                    params![run.id],
                )?;
                Ok(())
            })
            .expect("awaiting_approval fixture");
        fs::write(
            fixture._directory.path().join("paused.txt"),
            "paused change",
        )
        .expect("workspace change");
        let refreshed = refresh_durable_run_context_in_db(
            &database,
            &run.id,
            interrupted.run_version,
            Some("resume"),
        )
        .expect("awaiting_approval refresh");
        assert_eq!(refreshed.status, "awaiting_approval");
        assert_eq!(refreshed.run_version, interrupted.run_version + 1);
        let snapshot_json = refreshed.context_snapshot.expect("snapshot");
        assert!(snapshot_json.contains("\"refreshReason\":\"resume\""));

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET status = 'completed' WHERE id = ?1",
                    params![run.id],
                )?;
                Ok(())
            })
            .expect("terminal fixture");
        assert_eq!(
            refresh_durable_run_context_in_db(&database, &run.id, refreshed.run_version, None)
                .expect_err("terminal status")
                .code,
            "invalid_durable_state"
        );
    }

    #[test]
    fn accepts_internal_backslash_and_rejects_disallowed_entry_shapes() {
        for entry in [
            "docs\\guide.md",
            "a\\b/c",
            "src/",
            "v1.2.3.ts",
            "café notes 😀.md",
            "file name #1 & (copy) 100%.txt",
        ] {
            assert!(is_safe_entry(entry), "entry={entry}");
        }
        assert!(is_safe_entry(&"😀".repeat(MAX_ENTRY_CHARS)));
        assert!(!is_safe_entry(&"😀".repeat(MAX_ENTRY_CHARS + 1)));

        let mut invalid_entries = vec![
            String::new(),
            "/etc/passwd".to_string(),
            "\\Windows\\System32".to_string(),
            "\\\\server\\share".to_string(),
            "C:/x".to_string(),
            "C:x".to_string(),
            "c:\\x".to_string(),
            ".".to_string(),
            "..".to_string(),
            "a/./b".to_string(),
            "a/../b".to_string(),
            "a\\..\\b".to_string(),
            "./".to_string(),
            "../".to_string(),
            "a//b".to_string(),
            "a\\\\b".to_string(),
            "a/b//".to_string(),
            "src\\".to_string(),
            "a/b\\".to_string(),
            "x".repeat(MAX_ENTRY_CHARS + 1),
            "😀".repeat(MAX_ENTRY_CHARS + 1),
            "bad\nentry".to_string(),
            "bad\tentry".to_string(),
        ];
        for control in [
            '\u{0000}', '\u{0007}', '\u{001f}', '\u{007f}', '\u{0080}', '\u{0085}', '\u{009f}',
        ] {
            invalid_entries.push(format!("bad{control}entry"));
        }
        for entry in invalid_entries {
            assert!(!is_safe_entry(&entry), "entry={entry:?}");
            let mut value = valid_snapshot_value();
            value["topLevelEntries"] = json!([entry]);
            assert_invalid_value(&value);
        }
    }

    #[test]
    fn shared_golden_snapshot_fixture_matches_typescript_contract() {
        let fingerprint_a = format!("v2:{}", "a".repeat(64));
        let fingerprint_b = format!("v2:{}", "b".repeat(64));
        let golden = ProjectContextSnapshotV1 {
            schema_version: 1,
            captured_at: 1_700_000_000_000,
            captured_by: "native".to_string(),
            workspace_fingerprint: fingerprint_a.clone(),
            project_name: "Kloster Café 🚀 Demo".to_string(),
            top_level_entries: vec![
                "README.md".to_string(),
                "src/".to_string(),
                "v1.2.3.ts".to_string(),
                "file name #1 & (copy) 100%.txt".to_string(),
                "café notes 😀.md".to_string(),
                "docs\\guide.md".to_string(),
            ],
            manifests: SnapshotManifests {
                readme: true,
                git: true,
                package_json: false,
                cargo_toml: true,
                pyproject: false,
            },
            truncated: false,
            previous_fingerprint: Some(fingerprint_b.clone()),
            refresh_reason: Some(SnapshotRefreshReason::Resume),
        };
        let expected = format!(
            r#"{{"schemaVersion":1,"capturedAt":1700000000000,"capturedBy":"native","workspaceFingerprint":"{fingerprint_a}","projectName":"Kloster Café 🚀 Demo","topLevelEntries":["README.md","src/","v1.2.3.ts","file name #1 & (copy) 100%.txt","café notes 😀.md","docs\\guide.md"],"manifests":{{"readme":true,"git":true,"packageJson":false,"cargoToml":true,"pyproject":false}},"truncated":false,"previousFingerprint":"{fingerprint_b}","refreshReason":"resume"}}"#
        );

        assert_eq!(
            serde_json::to_string(&golden).expect("golden compact"),
            expected
        );
        match validate_context_snapshot_raw(&expected).expect("valid golden snapshot") {
            SnapshotValidation::V1(snapshot) => {
                assert_eq!(snapshot, golden);
                assert_eq!(
                    serde_json::to_string(&snapshot).expect("reserialized golden"),
                    expected
                );
            }
            other => panic!("expected V1 snapshot, got {other:?}"),
        }
        assert_eq!(
            validate_context_snapshot_for_storage(Some(&expected)).expect("golden storage"),
            Some(expected)
        );
    }

    #[test]
    fn accepts_shared_safe_entry_shapes_and_project_names() {
        let long_entry = "😀".repeat(MAX_ENTRY_CHARS);
        for entry in [
            "README.md",
            "src/",
            "v1.2.3.ts",
            "file name #1 & (copy) 100%.txt",
            "café notes 😀.md",
            "docs\\guide.md",
            "a\\b/c",
            "a/b/",
            long_entry.as_str(),
        ] {
            let mut value = valid_snapshot_value();
            value["topLevelEntries"] = json!([entry]);
            let raw = serde_json::to_string(&value).expect("json");
            match validate_context_snapshot_raw(&raw).expect("valid entry") {
                SnapshotValidation::V1(snapshot) => {
                    assert_eq!(snapshot.top_level_entries, vec![entry.to_string()]);
                }
                other => panic!("expected V1 snapshot, got {other:?}"),
            }
        }

        let long_name = "😀".repeat(MAX_ENTRY_CHARS);
        for project_name in ["Kloster Café 🚀", long_name.as_str()] {
            let mut value = valid_snapshot_value();
            value["projectName"] = json!(project_name);
            let raw = serde_json::to_string(&value).expect("json");
            match validate_context_snapshot_raw(&raw).expect("valid project name") {
                SnapshotValidation::V1(snapshot) => {
                    assert_eq!(snapshot.project_name.as_str(), project_name);
                }
                other => panic!("expected V1 snapshot, got {other:?}"),
            }
        }
    }

    #[test]
    fn rejects_shared_invalid_project_names() {
        let invalid_names = vec![
            String::new(),
            "   ".to_string(),
            "\t".to_string(),
            "\u{00a0}".to_string(),
            "bad\nname".to_string(),
            "bad\rname".to_string(),
            "bad\tname".to_string(),
            "bad\u{0000}name".to_string(),
            "bad\u{007f}name".to_string(),
            "bad\u{0080}name".to_string(),
            "bad\u{009f}name".to_string(),
            "x".repeat(MAX_ENTRY_CHARS + 1),
            "😀".repeat(MAX_ENTRY_CHARS + 1),
        ];
        for project_name in invalid_names {
            let mut value = valid_snapshot_value();
            value["projectName"] = json!(project_name);
            assert_invalid_value(&value);
        }
    }

    #[test]
    fn rejects_shared_invalid_structure_bounds_and_fingerprints() {
        let with = |field: &str, field_value: Value| {
            let mut snapshot = valid_snapshot_value();
            snapshot[field] = field_value;
            snapshot
        };
        let invalid_values = vec![
            with("schemaVersion", json!(0)),
            with("schemaVersion", json!(2)),
            with("schemaVersion", json!("1")),
            with("capturedBy", json!("renderer")),
            with("workspaceFingerprint", json!("v2:abc")),
            with("workspaceFingerprint", json!(valid_fingerprint('A'))),
            with(
                "workspaceFingerprint",
                json!(format!("v1:{}", "a".repeat(64))),
            ),
            with("previousFingerprint", json!("v2:bad")),
            with("refreshReason", json!("other")),
            with("capturedAt", json!(-1)),
            with("capturedAt", json!(9_007_199_254_740_992_i64)),
            with("capturedAt", json!(1.5)),
            with("capturedAt", json!("1700000000000")),
            with("extra", json!(true)),
            with("rootPath", json!("C:\\project")),
            with("truncated", json!("false")),
            with("topLevelEntries", json!("README.md")),
            with(
                "topLevelEntries",
                json!(vec!["file".to_string(); MAX_TOP_LEVEL_ENTRIES + 1]),
            ),
            with(
                "topLevelEntries",
                json!(vec!["\"".repeat(MAX_ENTRY_CHARS); MAX_TOP_LEVEL_ENTRIES]),
            ),
            with("manifests", json!(null)),
            with("manifests", json!([])),
            with(
                "manifests",
                json!({
                    "readme": true,
                    "git": false,
                    "packageJson": false,
                    "cargoToml": false,
                    "pyproject": false,
                    "extra": true
                }),
            ),
            with(
                "manifests",
                json!({
                    "readme": "yes",
                    "git": false,
                    "packageJson": false,
                    "cargoToml": false,
                    "pyproject": false
                }),
            ),
            with(
                "manifests",
                json!({
                    "git": false,
                    "packageJson": false,
                    "cargoToml": false,
                    "pyproject": false
                }),
            ),
        ];
        for value in invalid_values {
            assert_invalid_value(&value);
        }

        for raw in [
            "{bad",
            "{\"schemaVersion\":1",
            "{\"schemaVersion\":1,}",
            "[]",
            "[1,2]",
            "{\"schemaVersion\":1}",
        ] {
            assert_eq!(
                parse_error_code(raw),
                "invalid_context_snapshot",
                "raw={raw}"
            );
        }
    }

    #[test]
    fn accepts_absent_and_null_optionals_while_validating_present_optionals() {
        let base_value = json!({
            "schemaVersion": 1,
            "capturedAt": 1_700_000_000_000_i64,
            "capturedBy": "native",
            "workspaceFingerprint": valid_fingerprint('a'),
            "projectName": "Demo",
            "topLevelEntries": ["README.md"],
            "manifests": {
                "readme": true,
                "git": false,
                "packageJson": false,
                "cargoToml": false,
                "pyproject": false
            },
            "truncated": false
        });
        let base_raw = serde_json::to_string(&base_value).expect("json");
        let expected_base = format!(
            r#"{{"schemaVersion":1,"capturedAt":1700000000000,"capturedBy":"native","workspaceFingerprint":"{fingerprint}","projectName":"Demo","topLevelEntries":["README.md"],"manifests":{{"readme":true,"git":false,"packageJson":false,"cargoToml":false,"pyproject":false}},"truncated":false}}"#,
            fingerprint = valid_fingerprint('a')
        );
        let base_snapshot =
            match validate_context_snapshot_raw(&base_raw).expect("absent optionals") {
                SnapshotValidation::V1(snapshot) => snapshot,
                other => panic!("expected V1 snapshot, got {other:?}"),
            };
        assert!(base_snapshot.previous_fingerprint.is_none());
        assert!(base_snapshot.refresh_reason.is_none());
        assert_eq!(
            serde_json::to_string(&base_snapshot).expect("compact"),
            expected_base
        );

        let mut null_value = base_value.clone();
        null_value["previousFingerprint"] = json!(null);
        null_value["refreshReason"] = json!(null);
        let null_raw = serde_json::to_string(&null_value).expect("json");
        match validate_context_snapshot_raw(&null_raw).expect("null optionals") {
            SnapshotValidation::V1(snapshot) => {
                assert_eq!(snapshot, base_snapshot);
                let compact = serde_json::to_string(&snapshot).expect("compact");
                assert_eq!(compact, expected_base);
                assert!(!compact.contains("previousFingerprint"));
                assert!(!compact.contains("refreshReason"));
            }
            other => panic!("expected V1 snapshot, got {other:?}"),
        }
        assert_eq!(
            validate_context_snapshot_for_storage(Some(&null_raw)).expect("null storage"),
            Some(expected_base)
        );

        let mut present_value = base_value;
        present_value["previousFingerprint"] = json!(valid_fingerprint('b'));
        present_value["refreshReason"] = json!("workspace_changed");
        let present_raw = serde_json::to_string(&present_value).expect("json");
        match validate_context_snapshot_raw(&present_raw).expect("present optionals") {
            SnapshotValidation::V1(snapshot) => {
                assert_eq!(snapshot.previous_fingerprint, Some(valid_fingerprint('b')));
                assert_eq!(
                    snapshot.refresh_reason,
                    Some(SnapshotRefreshReason::WorkspaceChanged)
                );
            }
            other => panic!("expected V1 snapshot, got {other:?}"),
        }
    }

    #[test]
    fn accepts_legacy_whitespace_controls_and_rejects_other_controls() {
        assert_eq!(
            validate_context_snapshot_raw("   \n\t ").expect("empty"),
            SnapshotValidation::Empty
        );
        let legacy = "line one\nline two\r\n\tindented";
        assert_eq!(
            validate_context_snapshot_raw(legacy).expect("legacy"),
            SnapshotValidation::Legacy(legacy.to_string())
        );
        let max_legacy = "x".repeat(MAX_CONTEXT_SNAPSHOT_CHARS);
        assert_eq!(
            validate_context_snapshot_raw(&max_legacy).expect("max legacy"),
            SnapshotValidation::Legacy(max_legacy)
        );
        assert_eq!(
            parse_error_code(&"x".repeat(MAX_CONTEXT_SNAPSHOT_CHARS + 1)),
            "invalid_context_snapshot"
        );
        for control in [
            '\u{0000}', '\u{0001}', '\u{0007}', '\u{0008}', '\u{000b}', '\u{000c}', '\u{000e}',
            '\u{001f}', '\u{007f}', '\u{0080}', '\u{0085}', '\u{009b}', '\u{009f}',
        ] {
            let raw = format!("legacy{control}snapshot");
            assert_eq!(
                parse_error_code(&raw),
                "invalid_context_snapshot",
                "control={control:?}"
            );
        }
    }

    #[test]
    fn builds_native_snapshot_with_platform_safe_names_and_sensitive_exclusions() {
        let directory = tempdir().expect("temp project");
        let root = directory.path();
        fs::create_dir_all(root.join("src")).expect("src dir");
        fs::write(root.join("src").join("main.ts"), "export {};").expect("source");
        fs::create_dir_all(root.join(".git")).expect(".git dir");
        fs::write(root.join(".git").join("config"), "[core]").expect("git config");
        fs::write(root.join(".env"), "SECRET=value").expect("env");
        for name in [
            "file name #1 & (copy).txt",
            "café notes 😀.md",
            "100% done.txt",
            "v1.2.3.ts",
        ] {
            fs::write(root.join(name), "content").expect("safe fixture file");
        }

        let (snapshot, serialized) =
            build_project_snapshot_with_json(root, "Kloster Café 🚀 Demo", None, Some("initial"))
                .expect("native snapshot");
        assert_eq!(snapshot.project_name, "Kloster Café 🚀 Demo");
        assert_eq!(
            serde_json::to_string(&snapshot).expect("compact"),
            serialized
        );
        match validate_context_snapshot_raw(&serialized).expect("native snapshot validates") {
            SnapshotValidation::V1(parsed) => {
                assert_eq!(parsed, snapshot);
                for expected in [
                    "file name #1 & (copy).txt",
                    "café notes 😀.md",
                    "100% done.txt",
                    "v1.2.3.ts",
                    "src/",
                ] {
                    assert!(
                        parsed
                            .top_level_entries
                            .iter()
                            .any(|entry| entry == expected),
                        "missing entry {expected}"
                    );
                }
                assert!(
                    !parsed
                        .top_level_entries
                        .iter()
                        .any(|entry| entry == ".env" || entry == ".git")
                );
                assert!(parsed.manifests.git);
                assert!(!parsed.manifests.readme);
                assert_eq!(parsed.refresh_reason, Some(SnapshotRefreshReason::Initial));
            }
            other => panic!("expected V1 snapshot, got {other:?}"),
        }
        let canonical_root = dunce::canonicalize(root)
            .expect("canonical root")
            .to_string_lossy()
            .into_owned();
        assert!(!serialized.contains(&canonical_root));
        assert!(!serialized.contains(&canonical_root.replace('\\', "\\\\")));
        assert!(!serialized.contains("rootPath"));
    }
}
