use crate::ai::types::ReasoningLevel;
use crate::db::{Database, now_millis};
use crate::durable_commands::{
    MCP_TOOL_NAME, PAGE_TOOL_NAME, PreparedCommandOperation, insert_command_operation,
    mcp_call_summary, page_summary, precompute_command_fingerprint, prepare_command_operation,
    prepare_mcp_operation, prepare_page_operation, recover_commands_for_run,
};
use crate::durable_operations::{
    PreparedFileOperation, insert_operation, prepare_file_operation, recover_operations_for_run,
};
use crate::error::{CommandError, CommandResult};
use crate::files::is_sensitive_relative_path;
use crate::path_guard::canonicalize_grant_root;
use crate::verification::{
    CompletionAssessment, CompletionInput, assess_completion, load_run_verification,
};
use rusqlite::{Connection, OptionalExtension, Transaction, params};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use sha2::{Digest, Sha256};
use std::cmp::Ordering as CmpOrdering;
use std::collections::BinaryHeap;
use std::ffi::OsString;
use std::path::Path;
use std::sync::OnceLock;
use uuid::Uuid;

const AGENT_MANIFEST_JSON: &str =
    include_str!("../../../../packages/agent-core/src/agent-manifest.json");
pub const LEASE_TTL_MS: i64 = 60_000;
pub const DURABLE_MUTATION_ERROR_CODE: &str = "durable_operations_not_implemented";
pub const DURABLE_MUTATION_ERROR_MESSAGE: &str =
    "Durable mutating operations are not available in Phase 0.2.2.1.";
pub const DURABLE_NATIVE_TOOL_ERROR_CODE: &str = "durable_native_tool_processing_not_implemented";
pub const DURABLE_NATIVE_TOOL_ERROR_MESSAGE: &str =
    "Native tool processing is not implemented in Phase 0.2.2.1.";
pub const FINISH_NOT_ALONE_ERROR_CODE: &str = "finish_not_alone";
pub const FINISH_NOT_ALONE_ERROR_MESSAGE: &str =
    "The run was not finished. Read the results of the other calls first, then call finish alone.";
pub const BUDGET_DISPOSITION_CONSUMED: &str = "consumed";
pub const BUDGET_DISPOSITION_BUDGET_EXHAUSTED: &str = "budget_exhausted";
pub const TOOL_CALL_OVERFLOW_ERROR_CODE: &str = "tool_call_overflow";
const MAX_SUPPORTED_NATIVE_TOOL_CALLS_PER_RESPONSE: usize = 8;
const MAX_ADMITTED_NATIVE_TOOL_CALLS_PER_RESPONSE: usize = 32;
pub const LEGACY_DURABLE_GUARD_CODE: &str = "durable_operation_not_supported_by_legacy_ipc";

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AgentManifestTool {
    name: String,
    description: String,
    parameters: Value,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AgentManifest {
    manifest_version: u32,
    tool_defs_hash: String,
    prompt_version: String,
    prompt_hash: String,
    plan_tool_name: String,
    finish_tool_name: String,
    mutating_tool_names: Vec<String>,
    tools: Vec<AgentManifestTool>,
    control_tools: Vec<AgentManifestTool>,
    /// Offered only while MCP servers or skills are turned on, so they are not part of the hash:
    /// adding a server must not make a paused task incompatible.
    extension_tools: Vec<AgentManifestTool>,
    prompt: Value,
}

fn agent_manifest() -> &'static AgentManifest {
    static MANIFEST: OnceLock<AgentManifest> = OnceLock::new();
    MANIFEST.get_or_init(|| {
        serde_json::from_str(AGENT_MANIFEST_JSON)
            .expect("the embedded agent manifest must be valid JSON")
    })
}

fn canonical_tool_defs_payload(manifest: &AgentManifest) -> Value {
    let tools: Vec<Value> = manifest
        .tools
        .iter()
        .chain(manifest.control_tools.iter())
        .map(|tool| {
            json!({
                "name": tool.name,
                "description": tool.description,
                "parameters": tool.parameters,
            })
        })
        .collect();

    json!({
        "manifestVersion": manifest.manifest_version,
        "tools": tools,
    })
}

fn computed_manifest_tool_defs_hash(manifest: &AgentManifest) -> String {
    let payload = canonical_tool_defs_payload(manifest);
    hex::encode(Sha256::digest(
        serde_json::to_string(&payload)
            .expect("manifest tool payload must serialize")
            .as_bytes(),
    ))
}

fn computed_manifest_prompt_hash(manifest: &AgentManifest) -> String {
    hex::encode(Sha256::digest(
        serde_json::to_string(&manifest.prompt)
            .expect("manifest prompt must serialize")
            .as_bytes(),
    ))
}

fn validate_durable_manifest() -> CommandResult<AgentManifest> {
    let manifest = agent_manifest();
    let tool_hash = computed_manifest_tool_defs_hash(manifest);
    let prompt_hash = computed_manifest_prompt_hash(manifest);
    let expected_prompt_version = format!("agent-prompt-v1:{}", &prompt_hash[..16]);

    if manifest.manifest_version != 1
        || manifest.plan_tool_name.is_empty()
        || manifest.finish_tool_name.is_empty()
        || tool_hash != manifest.tool_defs_hash
        || prompt_hash != manifest.prompt_hash
        || manifest.prompt_version != expected_prompt_version
    {
        return Err(CommandError::new(
            "durable_manifest_mismatch",
            "The embedded agent tool or prompt manifest does not match its canonical identity.",
        ));
    }

    Ok(manifest.clone())
}

pub fn durable_tool_defs_hash() -> String {
    computed_manifest_tool_defs_hash(agent_manifest())
}

pub fn durable_prompt_version() -> String {
    agent_manifest().prompt_version.clone()
}

pub fn is_mutating_tool(name: &str) -> bool {
    agent_manifest()
        .mutating_tool_names
        .iter()
        .any(|tool_name| tool_name == name)
}

fn is_json_fallback_tool(name: &str) -> bool {
    let manifest = agent_manifest();
    manifest
        .tools
        .iter()
        .chain(&manifest.extension_tools)
        .any(|tool| tool.name == name)
}

/// Extension tools that only read what the person installed. They start and send nothing.
fn is_extension_read_tool(name: &str) -> bool {
    matches!(name, "read_skill" | "describe_mcp_tool")
}

fn is_read_only_tool(name: &str) -> bool {
    crate::durable_read_tools::is_durable_read_only_tool(name) || is_extension_read_tool(name)
}

fn is_command_tool(name: &str) -> bool {
    matches!(name, "propose_command" | MCP_TOOL_NAME | PAGE_TOOL_NAME)
}

type PrepareCommand = fn(
    &Connection,
    &RunRecord,
    &Value,
    Option<&crate::durable_commands::PrecomputedCommandFingerprint>,
) -> CommandResult<PreparedCommandOperation>;

fn command_preparation(tool_name: &str) -> PrepareCommand {
    match tool_name {
        MCP_TOOL_NAME => prepare_mcp_operation,
        PAGE_TOOL_NAME => prepare_page_operation,
        _ => prepare_command_operation,
    }
}

fn read_extension(
    connection: &Connection,
    tool_name: &str,
    arguments: &Value,
) -> CommandResult<String> {
    let text = |key: &str| arguments.get(key).and_then(Value::as_str);
    let required = |key: &str| {
        text(key).ok_or_else(|| {
            CommandError::new(
                "invalid_arguments",
                format!("{tool_name} requires the string '{key}'."),
            )
        })
    };
    if tool_name == "read_skill" {
        let start = arguments.get("start").and_then(Value::as_u64).unwrap_or(0);
        crate::skills::read_for_model(
            connection,
            required("skill")?,
            text("file"),
            usize::try_from(start).unwrap_or(usize::MAX),
        )
    } else {
        crate::mcp_servers::describe_for_model(connection, required("server")?, required("tool")?)
    }
}

fn plan_tool_name() -> &'static str {
    agent_manifest().plan_tool_name.as_str()
}

fn finish_tool_name() -> &'static str {
    agent_manifest().finish_tool_name.as_str()
}

const MAX_GOAL_CHARS: usize = 12_000;
const MAX_RESPONSE_EXCERPT_CHARS: usize = 200_000;
const MAX_ASSISTANT_HISTORY_CHARS: usize = 8_000;
const MAX_PARSE_ERROR_CHARS: usize = 4_000;
const MAX_WORKSPACE_FINGERPRINT_CHARS: usize = 256;
const MAX_WORKSPACE_SCAN_ENTRIES: usize = 4_096;
const MAX_WORKSPACE_DEPTH: usize = 8;
const MAX_WORKSPACE_FILE_BYTES: u64 = 256 * 1024;
const MAX_WORKSPACE_TOTAL_HASH_BYTES: u64 = 4 * 1024 * 1024;
const WORKSPACE_IGNORED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "target",
    "dist",
    "build",
    ".next",
    ".venv",
    "__pycache__",
    "coverage",
    ".svn",
    ".pytest_cache",
    ".ruff_cache",
    ".mypy_cache",
    ".hypothesis",
    ".tox",
    ".nox",
    ".jest-cache",
    ".vitest",
    ".nyc_output",
    "playwright-report",
    "test-results",
    ".parcel-cache",
    ".turbo",
];
const WORKSPACE_IGNORED_FILES: &[&str] = &[".eslintcache", ".stylelintcache", ".coverage"];

fn is_workspace_ignored_file_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    WORKSPACE_IGNORED_FILES.contains(&lower.as_str())
        || lower.ends_with(".tsbuildinfo")
        || lower.starts_with(".coverage.")
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LeaseToken {
    pub run_id: String,
    pub lease_owner: String,
    pub lease_epoch: i64,
    pub run_version: i64,
    pub lease_expires_at: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableAgentRun {
    pub id: String,
    pub chat_id: String,
    pub project_id: String,
    pub goal: String,
    pub mode: String,
    pub workflow_kind: String,
    pub status: String,
    pub provider: Option<String>,
    pub model_id: Option<String>,
    pub model_settings: Option<Value>,
    pub loop_limits: Option<Value>,
    pub prompt_version: Option<String>,
    pub tool_defs_hash: Option<String>,
    pub context_snapshot: Option<String>,
    pub workspace_fingerprint: Option<String>,
    pub reported_workspace_fingerprint: Option<String>,
    pub summary: Option<String>,
    pub error: Option<String>,
    pub error_code: Option<String>,
    pub step_count: i64,
    pub lease_owner: Option<String>,
    pub lease_epoch: i64,
    pub lease_expires_at: Option<i64>,
    pub run_version: i64,
    pub checkpoint_seq: i64,
    pub cancel_requested_at: Option<i64>,
    pub plan: Option<Value>,
    pub steps_used: i64,
    pub non_final_failures: i64,
    pub parse_failures: i64,
    pub plan_recovery_failures: i64,
    pub plan_recorded: bool,
    pub tool_calls_used: i64,
    pub archived: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone)]
pub(crate) struct RunRecord {
    pub(crate) run: DurableAgentRun,
    pub(crate) chat_archived_at: Option<i64>,
    pub(crate) project_archived_at: Option<i64>,
}

const RUN_SELECT: &str = "SELECT r.id, r.chat_id, c.project_id, r.goal, r.mode, r.workflow_kind,
        r.status, r.provider, r.model_id, r.model_settings_json, r.loop_limits_json,
        r.prompt_version, r.tool_defs_hash, r.context_snapshot, r.workspace_fingerprint,
        r.reported_workspace_fingerprint, r.summary, r.error, r.error_code, r.step_count,
        r.lease_owner, r.lease_epoch, r.lease_expires_at, r.run_version, r.checkpoint_seq,
        r.cancel_requested_at, r.plan_json, r.steps_used, r.non_final_failures,
        r.parse_failures, r.plan_recovery_failures, r.plan_recorded, r.tool_calls_used,
        r.created_at, r.updated_at, c.archived_at, p.archived_at
 FROM agent_runs r
 JOIN chats c ON c.id = r.chat_id
 JOIN projects p ON p.id = c.project_id";

fn row_to_run_record(row: &rusqlite::Row<'_>) -> rusqlite::Result<RunRecord> {
    let model_settings = row
        .get::<_, Option<String>>(9)?
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok());
    let loop_limits = row
        .get::<_, Option<String>>(10)?
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok());
    let plan = row
        .get::<_, Option<String>>(26)?
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok());
    let chat_archived_at: Option<i64> = row.get(35)?;
    let project_archived_at: Option<i64> = row.get(36)?;
    let archived = chat_archived_at.is_some() || project_archived_at.is_some();

    Ok(RunRecord {
        run: DurableAgentRun {
            id: row.get(0)?,
            chat_id: row.get(1)?,
            project_id: row.get(2)?,
            goal: row.get(3)?,
            mode: row.get(4)?,
            workflow_kind: row.get(5)?,
            status: row.get(6)?,
            provider: row.get(7)?,
            model_id: row.get(8)?,
            model_settings,
            loop_limits,
            prompt_version: row.get(11)?,
            tool_defs_hash: row.get(12)?,
            context_snapshot: row.get(13)?,
            workspace_fingerprint: row.get(14)?,
            reported_workspace_fingerprint: row.get(15)?,
            summary: row.get(16)?,
            error: row.get(17)?,
            error_code: row.get(18)?,
            step_count: row.get(19)?,
            lease_owner: row.get(20)?,
            lease_epoch: row.get(21)?,
            lease_expires_at: row.get(22)?,
            run_version: row.get(23)?,
            checkpoint_seq: row.get(24)?,
            cancel_requested_at: row.get(25)?,
            plan,
            steps_used: row.get(27)?,
            non_final_failures: row.get(28)?,
            parse_failures: row.get(29)?,
            plan_recovery_failures: row.get(30)?,
            plan_recorded: row.get::<_, i64>(31)? != 0,
            tool_calls_used: row.get(32)?,
            archived,
            created_at: row.get(33)?,
            updated_at: row.get(34)?,
        },
        chat_archived_at,
        project_archived_at,
    })
}

pub(crate) fn find_run_record(
    connection: &Connection,
    id: &str,
) -> CommandResult<Option<RunRecord>> {
    let sql = format!("{RUN_SELECT} WHERE r.id = ?1 AND r.workflow_kind = 'durable'");
    Ok(connection
        .query_row(&sql, params![id], row_to_run_record)
        .optional()?)
}

pub(crate) fn require_run_record(connection: &Connection, id: &str) -> CommandResult<RunRecord> {
    find_run_record(connection, id)?.ok_or_else(|| {
        CommandError::new(
            "durable_run_not_found",
            "The durable agent run no longer exists.",
        )
    })
}

pub(crate) fn ensure_active_record(record: &RunRecord) -> CommandResult<()> {
    if record.chat_archived_at.is_some() {
        return Err(CommandError::new(
            "chat_archived",
            "The chat for this run is archived and cannot start or continue work.",
        ));
    }

    if record.project_archived_at.is_some() {
        return Err(CommandError::new(
            "project_archived",
            "The project for this run is archived and cannot start or continue work.",
        ));
    }

    Ok(())
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DurableModelSettings {
    #[serde(default)]
    pub max_tokens: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reasoning: Option<ReasoningLevel>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DurableLoopLimits {
    pub max_steps: i64,
    pub max_context_chars: i64,
    pub max_tool_calls: i64,
    pub tool_timeout_ms: i64,
    pub max_duplicate_tool_calls: i64,
    pub require_plan: bool,
}

/// The most one task may use in total, however many times its limits are raised.
const MAX_RUN_STEPS: i64 = 500;
const MAX_RUN_TOOL_CALLS: i64 = 2_000;

impl DurableLoopLimits {
    fn in_range(&self) -> bool {
        (1..=MAX_RUN_STEPS).contains(&self.max_steps)
            && ((crate::context_budget::MIN_DURABLE_CHARS as i64)
                ..=(crate::context_budget::MAX_DURABLE_CHARS as i64))
                .contains(&self.max_context_chars)
            && (1..=MAX_RUN_TOOL_CALLS).contains(&self.max_tool_calls)
            && (10..=120_000).contains(&self.tool_timeout_ms)
            && (1..=5).contains(&self.max_duplicate_tool_calls)
    }

    fn reached_by(&self, run: &DurableAgentRun) -> Option<ReachedLimit> {
        if run.steps_used >= self.max_steps {
            Some(ReachedLimit {
                code: "step_limit_reached",
                message: format!(
                    "The task used its limit of {} steps without finishing.",
                    self.max_steps
                ),
            })
        } else if run.tool_calls_used >= self.max_tool_calls {
            Some(ReachedLimit {
                code: "tool_limit_reached",
                message: format!(
                    "The task used its limit of {} tool calls without finishing.",
                    self.max_tool_calls
                ),
            })
        } else {
            None
        }
    }
}

struct ReachedLimit {
    code: &'static str,
    message: String,
}

impl ReachedLimit {
    fn into_error(self) -> CommandError {
        CommandError::new(self.code, self.message)
    }
}

/// How much further a task may go after it used up its limits. The user allows this by continuing
/// the stopped task.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LimitExtension {
    pub additional_steps: i64,
    pub additional_tool_calls: i64,
}

impl LimitExtension {
    fn apply(self, limits: &mut DurableLoopLimits, run: &DurableAgentRun) -> CommandResult<()> {
        if !(1..=100).contains(&self.additional_steps)
            || !(1..=400).contains(&self.additional_tool_calls)
        {
            return Err(CommandError::new(
                "invalid_loop_limits",
                "The limit extension is outside the supported range.",
            ));
        }
        if run.steps_used >= MAX_RUN_STEPS || run.tool_calls_used >= MAX_RUN_TOOL_CALLS {
            return Err(CommandError::new(
                "task_limit_reached",
                "This task used the most steps or tool calls one task may use. Cancel it and start a new task.",
            ));
        }

        limits.max_steps = limits
            .max_steps
            .max(run.steps_used + self.additional_steps)
            .min(MAX_RUN_STEPS);
        limits.max_tool_calls = limits
            .max_tool_calls
            .max(run.tool_calls_used + self.additional_tool_calls)
            .min(MAX_RUN_TOOL_CALLS);
        Ok(())
    }
}

fn parse_model_settings(value: &Value) -> CommandResult<DurableModelSettings> {
    if !value.is_object() {
        return Err(CommandError::new(
            "invalid_model_settings",
            "Model settings must be a JSON object with only supported fields.",
        ));
    }

    let settings: DurableModelSettings = serde_json::from_value(value.clone()).map_err(|_| {
        CommandError::new(
            "invalid_model_settings",
            "Model settings contain unsupported fields or invalid values.",
        )
    })?;

    if let Some(max_tokens) = settings.max_tokens {
        if !(1..=32_768).contains(&max_tokens) {
            return Err(CommandError::new(
                "invalid_model_settings",
                "maxTokens must be between 1 and 32768.",
            ));
        }
    }

    Ok(settings)
}

fn parse_loop_limits(value: &Value) -> CommandResult<DurableLoopLimits> {
    if !value.is_object() {
        return Err(CommandError::new(
            "invalid_loop_limits",
            "Loop limits must be a JSON object with only supported fields.",
        ));
    }

    let limits: DurableLoopLimits = serde_json::from_value(value.clone()).map_err(|_| {
        CommandError::new(
            "invalid_loop_limits",
            "Loop limits contain unsupported fields or invalid values.",
        )
    })?;

    if !limits.in_range() {
        return Err(CommandError::new(
            "invalid_loop_limits",
            "Loop limits are outside the supported Agent Loop bounds.",
        ));
    }

    Ok(limits)
}

fn stored_loop_limits(record: &RunRecord) -> CommandResult<DurableLoopLimits> {
    let value = record.run.loop_limits.as_ref().ok_or_else(|| {
        CommandError::new(
            "invalid_durable_state",
            "The durable run has no loop-limit snapshot.",
        )
    })?;
    let limits: DurableLoopLimits = serde_json::from_value(value.clone())
        .map_err(|_| CommandError::new("invalid_durable_state", "Loop limits are invalid."))?;

    if !limits.in_range() {
        return Err(CommandError::new(
            "invalid_durable_state",
            "Loop limits are invalid.",
        ));
    }

    Ok(limits)
}

pub(crate) fn durable_run_max_context_chars(record: &RunRecord) -> CommandResult<i64> {
    Ok(stored_loop_limits(record)?.max_context_chars)
}

pub(crate) fn ensure_manifest_compatible(record: &RunRecord) -> CommandResult<()> {
    let expected_prompt_version = durable_prompt_version();
    let expected_tool_defs_hash = durable_tool_defs_hash();

    if record.run.prompt_version.as_deref() != Some(expected_prompt_version.as_str())
        || record.run.tool_defs_hash.as_deref() != Some(expected_tool_defs_hash.as_str())
    {
        return Err(CommandError::new(
            "run_incompatible",
            "This durable run uses an incompatible agent prompt or tool manifest and cannot continue.",
        ));
    }

    Ok(())
}

fn ensure_dispatch_binding(
    record: &RunRecord,
    request_provider: &str,
    request_model: &str,
) -> CommandResult<()> {
    let stored_provider = record.run.provider.as_deref();
    let stored_model = record.run.model_id.as_deref();

    if stored_provider != Some(request_provider.trim())
        || stored_model != Some(request_model.trim())
    {
        return Err(CommandError::new(
            "request_binding_mismatch",
            "The request provider or model does not match the durable run binding.",
        ));
    }

    Ok(())
}

fn already_dispatched_error() -> CommandError {
    CommandError::new(
        "attempt_already_dispatched",
        "This model attempt has already been dispatched.",
    )
}

fn validate_provider(provider: &str) -> CommandResult<String> {
    let trimmed = provider.trim();
    if !matches!(
        trimmed,
        "openai"
            | "anthropic"
            | "google"
            | "openrouter"
            | "ollama"
            | "kloster"
            | "openai-compatible"
    ) {
        return Err(CommandError::new(
            "invalid_provider",
            "The provider is not supported for durable runs.",
        ));
    }
    Ok(trimmed.to_string())
}

fn validate_model_id(model_id: &str) -> CommandResult<String> {
    let trimmed = model_id.trim();
    if trimmed.is_empty() || trimmed.chars().count() > 200 || trimmed.chars().any(char::is_control)
    {
        return Err(CommandError::new(
            "invalid_model",
            "The model id is invalid.",
        ));
    }
    Ok(trimmed.to_string())
}

fn validate_goal(goal: &str) -> CommandResult<String> {
    let trimmed = goal.trim();
    if trimmed.is_empty() || trimmed.chars().count() > MAX_GOAL_CHARS {
        return Err(CommandError::new(
            "invalid_goal",
            "Durable agent goals must be between 1 and 12000 characters.",
        ));
    }
    Ok(trimmed.to_string())
}

fn validate_mode(mode: &str) -> CommandResult<String> {
    let trimmed = mode.trim();
    if !matches!(trimmed, "ask" | "edit" | "agent") {
        return Err(CommandError::new(
            "invalid_mode",
            "Agent mode is not supported.",
        ));
    }
    Ok(trimmed.to_string())
}

fn validate_context_snapshot(raw: Option<&str>) -> CommandResult<Option<String>> {
    crate::context_snapshot::validate_context_snapshot_for_storage(raw)
}

fn validate_reported_workspace_fingerprint(raw: Option<&str>) -> CommandResult<Option<String>> {
    let Some(raw) = raw else {
        return Ok(None);
    };

    if raw.chars().count() > MAX_WORKSPACE_FINGERPRINT_CHARS || raw.chars().any(char::is_control) {
        return Err(CommandError::new(
            "invalid_workspace_fingerprint",
            "The reported workspace fingerprint is invalid.",
        ));
    }

    Ok(Some(raw.to_string()))
}

struct WorkspaceHashState {
    visited: usize,
    hashed_bytes: u64,
    truncated: bool,
}

struct ScannedEntry {
    name: OsString,
    entry: std::fs::DirEntry,
}

impl PartialEq for ScannedEntry {
    fn eq(&self, other: &Self) -> bool {
        self.name == other.name
    }
}

impl Eq for ScannedEntry {}

impl PartialOrd for ScannedEntry {
    fn partial_cmp(&self, other: &Self) -> Option<CmpOrdering> {
        Some(self.cmp(other))
    }
}

impl Ord for ScannedEntry {
    fn cmp(&self, other: &Self) -> CmpOrdering {
        self.name.cmp(&other.name)
    }
}

fn hash_workspace_directory(
    hasher: &mut Sha256,
    root: &Path,
    directory: &Path,
    depth: usize,
    state: &mut WorkspaceHashState,
) -> CommandResult<()> {
    if depth > MAX_WORKSPACE_DEPTH {
        state.truncated = true;
        hasher.update(b"depth-limit\0");
        return Ok(());
    }

    let remaining = MAX_WORKSPACE_SCAN_ENTRIES.saturating_sub(state.visited);
    let mut entries = match std::fs::read_dir(directory) {
        Ok(iter) => {
            let mut selected: BinaryHeap<ScannedEntry> = BinaryHeap::new();
            let mut unreadable = 0usize;
            let mut overflow = false;
            for entry in iter {
                match entry {
                    Ok(entry) => {
                        if remaining == 0 {
                            overflow = true;
                            continue;
                        }
                        let candidate = ScannedEntry {
                            name: entry.file_name(),
                            entry,
                        };
                        if selected.len() < remaining {
                            selected.push(candidate);
                        } else if selected
                            .peek()
                            .is_some_and(|largest| candidate.name < largest.name)
                        {
                            selected.pop();
                            selected.push(candidate);
                        }
                    }
                    Err(_) => unreadable += 1,
                }
            }
            if overflow {
                state.truncated = true;
            }
            for _ in 0..unreadable {
                hasher.update(b"unreadable-entry\0");
            }
            selected.into_sorted_vec()
        }
        Err(_) => {
            let relative = directory
                .strip_prefix(root)
                .unwrap_or(directory)
                .to_string_lossy()
                .replace('\\', "/");
            hasher.update(b"unreadable-dir\0");
            hasher.update(relative.as_bytes());
            hasher.update(b"\0");
            return Ok(());
        }
    };

    for scanned in entries.drain(..) {
        state.visited += 1;
        let entry = scanned.entry;
        let path = entry.path();
        let relative = path
            .strip_prefix(root)
            .unwrap_or(&path)
            .to_string_lossy()
            .replace('\\', "/");
        let file_name = scanned.name.to_string_lossy().into_owned();
        let Ok(file_type) = entry.file_type() else {
            hasher.update(b"unknown-entry\0");
            hasher.update(relative.as_bytes());
            hasher.update(b"\0");
            continue;
        };

        if file_type.is_dir() {
            if WORKSPACE_IGNORED_DIRS
                .iter()
                .any(|ignored| file_name.eq_ignore_ascii_case(ignored))
            {
                continue;
            }
            hasher.update(b"dir\0");
            hasher.update(relative.as_bytes());
            hasher.update(b"\0");
            hash_workspace_directory(hasher, root, &path, depth + 1, state)?;
        } else if file_type.is_file() {
            if is_workspace_ignored_file_name(&file_name) {
                continue;
            }
            let size = entry.metadata().map(|metadata| metadata.len()).unwrap_or(0);
            hasher.update(b"file\0");
            hasher.update(relative.as_bytes());
            hasher.update(b"\0");
            hasher.update(size.to_string().as_bytes());
            hasher.update(b"\0");
            if is_sensitive_relative_path(&relative) {
                hasher.update(b"sensitive-meta-only\0");
                continue;
            }
            if size > MAX_WORKSPACE_FILE_BYTES
                || state.hashed_bytes.saturating_add(size) > MAX_WORKSPACE_TOTAL_HASH_BYTES
            {
                state.truncated = true;
                hasher.update(b"meta-only-bound\0");
                continue;
            }
            match std::fs::read(&path) {
                Ok(bytes) => {
                    state.hashed_bytes = state.hashed_bytes.saturating_add(bytes.len() as u64);
                    hasher.update(Sha256::digest(&bytes));
                }
                Err(_) => {
                    hasher.update(b"unreadable-file\0");
                }
            }
        } else {
            hasher.update(b"other\0");
            hasher.update(relative.as_bytes());
            hasher.update(b"\0");
        }
    }

    Ok(())
}

pub(crate) fn workspace_fingerprint_with_coverage(root: &Path) -> (Option<String>, &'static str) {
    match compute_workspace_fingerprint(root) {
        Ok(fingerprint) => (Some(fingerprint), "bounded"),
        Err(_) => (None, "unavailable"),
    }
}

fn project_root_for_run(connection: &Connection, run_id: &str) -> CommandResult<Option<String>> {
    connection
        .query_row(
            "SELECT p.root_path
             FROM agent_runs r
             JOIN chats c ON c.id = r.chat_id
             JOIN projects p ON p.id = c.project_id
             WHERE r.id = ?1",
            params![run_id],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(Into::into)
}

fn run_has_unresolved_work(connection: &Connection, run_id: &str) -> CommandResult<bool> {
    let unresolved: i64 = connection.query_row(
        "SELECT
            (SELECT COUNT(*) FROM agent_pending_operations
             WHERE run_id = ?1
               AND (decision_state = 'pending'
                    OR (decision_state = 'approved'
                        AND execution_state IN
                            ('not_started', 'claimed', 'applying_or_starting', 'running', 'unknown'))))
            + (SELECT COUNT(*) FROM agent_command_operations
               WHERE run_id = ?1
                 AND (decision_state = 'pending'
                      OR (decision_state = 'approved'
                          AND execution_state IN
                              ('not_started', 'claimed', 'starting', 'running', 'unknown')
                          AND NOT (execution_state = 'unknown'
                                   AND verification_state = 'verified'))))",
        params![run_id],
        |row| row.get(0),
    )?;
    Ok(unresolved > 0)
}

pub(crate) fn compute_workspace_fingerprint(root: &Path) -> CommandResult<String> {
    let root_text = root.to_str().ok_or_else(|| {
        CommandError::new(
            "project_root_unavailable",
            "The project root path cannot be represented.",
        )
    })?;
    let canonical = canonicalize_grant_root(root_text)?;
    let mut hasher = Sha256::new();
    hasher.update(b"kloster-workspace-fingerprint-v2\0");
    hasher.update(canonical.to_string_lossy().as_bytes());
    hasher.update(b"\0");
    let mut state = WorkspaceHashState {
        visited: 0,
        hashed_bytes: 0,
        truncated: false,
    };
    hash_workspace_directory(&mut hasher, &canonical, &canonical, 0, &mut state)?;
    if state.truncated {
        hasher.update(b"truncated\0");
    }
    Ok(format!("v2:{}", hex::encode(hasher.finalize())))
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CreateDurableAgentRunInput {
    pub chat_id: String,
    pub goal: String,
    pub mode: String,
    pub provider: String,
    pub model_id: String,
    pub model_settings: Value,
    pub loop_limits: Value,
    #[serde(default)]
    pub context_snapshot: Option<String>,
    #[serde(default)]
    pub initial_workspace_fingerprint: Option<String>,
}

pub fn is_valid_run_transition(from: &str, to: &str) -> bool {
    matches!(
        (from, to),
        (
            "created",
            "planning" | "executing_model" | "failed" | "cancelled" | "interrupted"
        ) | (
            "planning",
            "executing_model" | "failed" | "cancelled" | "interrupted"
        ) | (
            "executing_model",
            "executing_tools"
                | "executing_model"
                | "awaiting_approval"
                | "completed"
                | "failed"
                | "cancelled"
                | "interrupted"
        ) | (
            "executing_tools",
            "executing_model"
                | "awaiting_approval"
                | "awaiting_operation_results"
                | "completed"
                | "failed"
                | "cancelled"
                | "interrupted"
        ) | (
            "awaiting_approval",
            "awaiting_operation_results" | "completed" | "failed" | "cancelled" | "interrupted"
        ) | (
            "awaiting_operation_results",
            "resuming" | "failed" | "cancelled" | "interrupted"
        ) | (
            "resuming",
            "executing_model" | "failed" | "cancelled" | "interrupted"
        ) | ("interrupted", "executing_model" | "cancelled" | "failed")
    )
}

pub(crate) fn ensure_transition(from: &str, to: &str) -> CommandResult<()> {
    if from == to {
        return Ok(());
    }

    if !is_valid_run_transition(from, to) {
        return Err(CommandError::new(
            "invalid_durable_state",
            format!("Durable run cannot transition from {from} to {to}."),
        ));
    }

    Ok(())
}

fn validate_lease(
    connection: &Connection,
    token: &LeaseToken,
    now: i64,
    require_active: bool,
) -> CommandResult<RunRecord> {
    let record = require_run_record(connection, &token.run_id)?;

    if require_active {
        ensure_active_record(&record)?;
    }

    let matches_owner = record.run.lease_owner.as_deref() == Some(token.lease_owner.as_str());
    let matches_epoch = record.run.lease_epoch == token.lease_epoch;

    if !matches_owner || !matches_epoch {
        return Err(CommandError::new(
            "lease_lost",
            "The durable run lease is no longer owned by this worker.",
        ));
    }

    if record
        .run
        .lease_expires_at
        .is_none_or(|expires_at| expires_at <= now)
    {
        return Err(CommandError::new(
            "lease_expired",
            "The durable run lease has expired.",
        ));
    }

    if record.run.run_version != token.run_version {
        return Err(CommandError::new(
            "stale_run_version",
            "The durable run changed since this lease token was issued.",
        ));
    }

    Ok(record)
}

pub(crate) fn insert_state_event(
    connection: &Connection,
    run_id: &str,
    run_version: i64,
    event_kind: &str,
    payload: Option<&Value>,
    now: i64,
) -> CommandResult<()> {
    let payload_json = payload.map(serde_json::to_string).transpose()?;
    connection.execute(
        "INSERT INTO agent_state_events (id, run_id, run_version, event_kind, payload_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            Uuid::new_v4().to_string(),
            run_id,
            run_version,
            event_kind,
            payload_json,
            now
        ],
    )?;
    Ok(())
}

/// Internal helper for fixtures and non-IPC callers; IPC creation must use
/// `create_durable_run_guarded` so per-chat admission is enforced transactionally.
#[allow(dead_code)]
pub fn create_durable_run(
    database: &Database,
    input: CreateDurableAgentRunInput,
) -> CommandResult<DurableAgentRun> {
    create_durable_run_with_admission(database, input, false)
}

pub fn create_durable_run_guarded(
    database: &Database,
    input: CreateDurableAgentRunInput,
) -> CommandResult<DurableAgentRun> {
    create_durable_run_with_admission(database, input, true)
}

fn create_durable_run_with_admission(
    database: &Database,
    input: CreateDurableAgentRunInput,
    enforce_chat_admission: bool,
) -> CommandResult<DurableAgentRun> {
    let goal = validate_goal(&input.goal)?;
    let mode = validate_mode(&input.mode)?;
    let provider = validate_provider(&input.provider)?;
    let model_id = validate_model_id(&input.model_id)?;
    let settings = parse_model_settings(&input.model_settings)?;
    let limits = parse_loop_limits(&input.loop_limits)?;
    let context_snapshot = validate_context_snapshot(input.context_snapshot.as_deref())?;
    let reported_fingerprint =
        validate_reported_workspace_fingerprint(input.initial_workspace_fingerprint.as_deref())?;
    let settings_json = serde_json::to_string(&settings)?;
    let limits_json = serde_json::to_string(&limits)?;
    validate_durable_manifest()?;
    let prompt_version = durable_prompt_version();
    let tool_defs_hash = durable_tool_defs_hash();

    let (prepared_project_id, prepared_project_name, prepared_root_path) = database
        .with_connection(|connection| {
            let chat_row: Option<(String, String, Option<i64>, Option<i64>, String)> = connection
                .query_row(
                    "SELECT c.project_id, p.name, c.archived_at, p.archived_at, p.root_path
                     FROM chats c JOIN projects p ON p.id = c.project_id
                     WHERE c.id = ?1",
                    params![input.chat_id],
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get(1)?,
                            row.get(2)?,
                            row.get(3)?,
                            row.get(4)?,
                        ))
                    },
                )
                .optional()?;
            let (project_id, project_name, chat_archived_at, project_archived_at, root_path) =
                chat_row.ok_or_else(|| {
                    CommandError::new("chat_not_found", "The chat no longer exists.")
                })?;
            if chat_archived_at.is_some() {
                return Err(CommandError::new(
                    "chat_not_found",
                    "The chat no longer exists.",
                ));
            }
            if project_archived_at.is_some() {
                return Err(CommandError::new(
                    "project_not_found",
                    "The project no longer exists.",
                ));
            }
            Ok((project_id, project_name, root_path))
        })?;
    let supplied_is_v1_like = context_snapshot.as_deref().is_some_and(|snapshot| {
        let trimmed = snapshot.trim_start();
        trimmed.starts_with('{') || trimmed.starts_with('[')
    });
    let prepared_snapshot = if context_snapshot.is_none() || supplied_is_v1_like {
        Some(crate::context_snapshot::build_project_snapshot_json(
            Path::new(&prepared_root_path),
            &prepared_project_name,
            None,
            Some("initial"),
        )?)
    } else {
        context_snapshot
    };
    let prepared_fingerprint = match prepared_snapshot.as_deref() {
        Some(raw)
            if matches!(
                crate::context_snapshot::validate_context_snapshot_raw(raw)?,
                crate::context_snapshot::SnapshotValidation::V1(_)
            ) =>
        {
            match crate::context_snapshot::validate_context_snapshot_raw(raw)? {
                crate::context_snapshot::SnapshotValidation::V1(snapshot) => {
                    snapshot.workspace_fingerprint
                }
                _ => unreachable!("validated V1 snapshot"),
            }
        }
        _ => compute_workspace_fingerprint(Path::new(&prepared_root_path))?,
    };

    database.with_immediate_transaction(|transaction| {
        let chat_row: Option<(String, Option<i64>, Option<i64>, String)> = transaction
            .query_row(
                "SELECT c.project_id, c.archived_at, p.archived_at, p.root_path
                 FROM chats c JOIN projects p ON p.id = c.project_id
                 WHERE c.id = ?1",
                params![input.chat_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .optional()?;
        let (project_id, chat_archived_at, project_archived_at, root_path) = chat_row
            .ok_or_else(|| CommandError::new("chat_not_found", "The chat no longer exists."))?;
        if chat_archived_at.is_some() {
            return Err(CommandError::new(
                "chat_not_found",
                "The chat no longer exists.",
            ));
        }
        if project_archived_at.is_some() {
            return Err(CommandError::new(
                "project_not_found",
                "The project no longer exists.",
            ));
        }
        if project_id != prepared_project_id || root_path != prepared_root_path {
            return Err(CommandError::new(
                "workspace_changed_during_snapshot",
                "The project changed while the initial context snapshot was being prepared.",
            ));
        }
        if enforce_chat_admission {
            if let Some(blocking) =
                crate::durable_projection::find_blocking_chat_run(transaction, &input.chat_id)?
            {
                let message = if crate::durable_projection::is_active_run_status(&blocking.status) {
                    format!(
                        "This chat already has an active durable run ({}). Its status is {}; finish or cancel it before starting another run.",
                        blocking.run_id, blocking.status
                    )
                } else {
                    format!(
                        "This chat has a durable run ({}) that still needs resolution. Its status is {} with unresolved operations or commands; resolve them before starting another run.",
                        blocking.run_id, blocking.status
                    )
                };
                return Err(CommandError::chat_run_active(
                    blocking.run_id,
                    blocking.status,
                    message,
                ));
            }
        }
        let context_snapshot = prepared_snapshot.clone();
        let workspace_fingerprint = prepared_fingerprint.clone();
        let id = Uuid::new_v4().to_string();
        let now = now_millis();

        transaction.execute(
            "INSERT INTO agent_runs (
                id, chat_id, goal, mode, provider, model_id, status, summary, error,
                step_count, created_at, updated_at, workflow_kind, lease_owner, lease_epoch,
                lease_expires_at, run_version, checkpoint_seq, cancel_requested_at,
                model_settings_json, loop_limits_json, prompt_version, tool_defs_hash,
                context_snapshot, workspace_fingerprint, reported_workspace_fingerprint,
                error_code, plan_json, steps_used, non_final_failures, parse_failures,
                plan_recovery_failures, plan_recorded, tool_calls_used
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6, 'created', NULL, NULL, 0, ?7, ?7, 'durable',
                NULL, 0, NULL, 0, 0, NULL, ?8, ?9, ?10, ?11, ?12, ?13, ?14, NULL, NULL,
                0, 0, 0, 0, 0, 0
             )",
            params![
                id,
                input.chat_id,
                goal,
                mode,
                provider,
                model_id,
                now,
                settings_json,
                limits_json,
                prompt_version,
                tool_defs_hash,
                context_snapshot,
                workspace_fingerprint,
                reported_fingerprint,
            ],
        )?;

        let event_payload = json!({
            "chatId": input.chat_id,
            "projectId": project_id,
            "workflowKind": "durable",
            "provider": provider,
            "modelId": model_id,
            "promptVersion": prompt_version,
            "toolDefsHash": tool_defs_hash,
            "workspaceFingerprint": workspace_fingerprint,
        });
        insert_state_event(
            transaction,
            &id,
            0,
            "run_created",
            Some(&event_payload),
            now,
        )?;

        Ok(require_run_record(transaction, &id)?.run)
    })
}

#[tauri::command]
pub fn create_durable_agent_run(
    state: tauri::State<'_, crate::AppState>,
    input: CreateDurableAgentRunInput,
) -> CommandResult<DurableAgentRun> {
    create_durable_run_guarded(&state.db, input)
}

pub(crate) fn get_durable_run_in_db(
    database: &Database,
    run_id: &str,
) -> CommandResult<DurableAgentRun> {
    database.with_connection(|connection| Ok(require_run_record(connection, run_id)?.run))
}

#[tauri::command]
pub fn get_durable_agent_run(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
) -> CommandResult<DurableAgentRun> {
    get_durable_run_in_db(&state.db, &run_id)
}

const LEASE_ELIGIBLE_STATES: &[&str] = &[
    "created",
    "planning",
    "executing_model",
    "executing_tools",
    "resuming",
    "interrupted",
];

pub fn acquire_lease(
    database: &Database,
    run_id: &str,
    expected_run_version: Option<i64>,
) -> CommandResult<LeaseToken> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let record = require_run_record(transaction, run_id)?;
        ensure_active_record(&record)?;

        if record.run.cancel_requested_at.is_some()
            || matches!(
                record.run.status.as_str(),
                "completed" | "failed" | "cancelled"
            )
        {
            return Err(CommandError::new(
                "run_cancelled",
                "The durable run is cancelled or no longer active.",
            ));
        }

        if let Some(expected) = expected_run_version {
            if record.run.run_version != expected {
                return Err(CommandError::new(
                    "stale_run_version",
                    "The durable run changed before the lease was acquired.",
                ));
            }
        }

        if !LEASE_ELIGIBLE_STATES.contains(&record.run.status.as_str()) {
            return Err(CommandError::new(
                "invalid_durable_state",
                "The durable run state does not allow acquiring a lease.",
            ));
        }

        if record
            .run
            .lease_expires_at
            .is_some_and(|expires_at| expires_at > now)
            && record.run.lease_owner.is_some()
        {
            return Err(CommandError::new(
                "lease_held",
                "Another worker currently owns the durable run lease.",
            ));
        }

        let owner = Uuid::new_v4().to_string();
        let epoch = record.run.lease_epoch + 1;
        let version = record.run.run_version + 1;
        let expires_at = now + LEASE_TTL_MS;

        let updated = transaction.execute(
            "UPDATE agent_runs
             SET lease_owner = ?1, lease_epoch = ?2, lease_expires_at = ?3,
                 run_version = ?4, updated_at = ?5
             WHERE id = ?6 AND workflow_kind = 'durable' AND run_version = ?7",
            params![
                owner,
                epoch,
                expires_at,
                version,
                now,
                run_id,
                record.run.run_version
            ],
        )?;

        if updated != 1 {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before the lease was acquired.",
            ));
        }

        let payload = json!({
            "leaseOwner": owner,
            "leaseEpoch": epoch,
            "leaseExpiresAt": expires_at,
        });
        insert_state_event(
            transaction,
            run_id,
            version,
            "lease_acquired",
            Some(&payload),
            now,
        )?;

        Ok(LeaseToken {
            run_id: run_id.to_string(),
            lease_owner: owner,
            lease_epoch: epoch,
            run_version: version,
            lease_expires_at: expires_at,
        })
    })
}

pub fn renew_lease(database: &Database, token: &LeaseToken) -> CommandResult<LeaseToken> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let record = require_run_record(transaction, &token.run_id)?;
        ensure_active_record(&record)?;

        if !LEASE_ELIGIBLE_STATES.contains(&record.run.status.as_str())
            || record.run.status == "interrupted"
            || record.run.cancel_requested_at.is_some()
        {
            return Err(CommandError::new(
                "lease_not_renewable",
                "The durable run state cannot renew a lease.",
            ));
        }

        if record.run.lease_owner.as_deref() != Some(token.lease_owner.as_str())
            || record.run.lease_epoch != token.lease_epoch
        {
            return Err(CommandError::new(
                "lease_lost",
                "The durable run lease is no longer owned by this worker.",
            ));
        }

        if record
            .run
            .lease_expires_at
            .is_none_or(|expires_at| expires_at <= now)
        {
            return Err(CommandError::new(
                "lease_expired",
                "The durable run lease has expired and cannot be renewed.",
            ));
        }

        let expires_at = now + LEASE_TTL_MS;
        let updated = transaction.execute(
            "UPDATE agent_runs
             SET lease_expires_at = ?1, updated_at = ?2
             WHERE id = ?3 AND workflow_kind = 'durable'
               AND lease_owner = ?4 AND lease_epoch = ?5
               AND lease_expires_at IS NOT NULL AND lease_expires_at > ?6",
            params![
                expires_at,
                now,
                token.run_id,
                token.lease_owner,
                token.lease_epoch,
                now
            ],
        )?;

        if updated != 1 {
            return Err(CommandError::new(
                "lease_lost",
                "The durable run lease changed before renewal.",
            ));
        }

        let latest = require_run_record(transaction, &token.run_id)?;
        Ok(LeaseToken {
            run_id: token.run_id.clone(),
            lease_owner: token.lease_owner.clone(),
            lease_epoch: token.lease_epoch,
            run_version: latest.run.run_version,
            lease_expires_at: expires_at,
        })
    })
}

pub fn release_lease(database: &Database, token: &LeaseToken) -> CommandResult<DurableAgentRun> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let record = validate_lease(transaction, token, now, true)?;
        if !LEASE_ELIGIBLE_STATES.contains(&record.run.status.as_str()) {
            return Err(CommandError::new(
                "invalid_durable_state",
                "The durable run state does not allow releasing a lease.",
            ));
        }
        let version = record.run.run_version + 1;

        let updated = transaction.execute(
            "UPDATE agent_runs
             SET lease_owner = NULL, lease_expires_at = NULL,
                 run_version = ?1, updated_at = ?2
             WHERE id = ?3 AND workflow_kind = 'durable' AND run_version = ?4",
            params![version, now, token.run_id, record.run.run_version],
        )?;

        if updated != 1 {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before the lease was released.",
            ));
        }

        let payload = json!({
            "leaseOwner": token.lease_owner,
            "leaseEpoch": token.lease_epoch,
        });
        insert_state_event(
            transaction,
            &token.run_id,
            version,
            "lease_released",
            Some(&payload),
            now,
        )?;

        Ok(require_run_record(transaction, &token.run_id)?.run)
    })
}

#[tauri::command]
pub fn acquire_agent_lease(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
    expected_run_version: Option<i64>,
) -> CommandResult<LeaseToken> {
    acquire_lease(&state.db, &run_id, expected_run_version)
}

#[tauri::command]
pub fn renew_agent_lease(
    state: tauri::State<'_, crate::AppState>,
    token: LeaseToken,
) -> CommandResult<LeaseToken> {
    renew_lease(&state.db, &token)
}

#[tauri::command]
pub fn release_agent_lease(
    state: tauri::State<'_, crate::AppState>,
    token: LeaseToken,
) -> CommandResult<DurableAgentRun> {
    release_lease(&state.db, &token)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableModelAttempt {
    pub id: String,
    pub run_id: String,
    pub model_turn_index: i64,
    pub attempt_number: i64,
    pub retry_of_attempt_id: Option<String>,
    pub status: String,
    pub client_request_id: String,
    pub provider_request_id: Option<String>,
    pub request_hash: String,
    pub response: Option<Value>,
    pub error_code: Option<String>,
    pub error_message: Option<String>,
    pub created_at: i64,
    pub started_at: Option<i64>,
    pub finished_at: Option<i64>,
}

const ATTEMPT_SELECT: &str = "SELECT id, run_id, model_turn_index, attempt_number,
    retry_of_attempt_id, status, client_request_id, provider_request_id, request_hash,
    response_json, error_code, error_message, created_at, started_at, finished_at
 FROM agent_model_requests";

fn row_to_attempt(row: &rusqlite::Row<'_>) -> rusqlite::Result<DurableModelAttempt> {
    let response = row
        .get::<_, Option<String>>(9)?
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok());

    Ok(DurableModelAttempt {
        id: row.get(0)?,
        run_id: row.get(1)?,
        model_turn_index: row.get(2)?,
        attempt_number: row.get(3)?,
        retry_of_attempt_id: row.get(4)?,
        status: row.get(5)?,
        client_request_id: row.get(6)?,
        provider_request_id: row.get(7)?,
        request_hash: row.get(8)?,
        response,
        error_code: row.get(10)?,
        error_message: row.get(11)?,
        created_at: row.get(12)?,
        started_at: row.get(13)?,
        finished_at: row.get(14)?,
    })
}

fn find_attempt(connection: &Connection, id: &str) -> CommandResult<Option<DurableModelAttempt>> {
    let sql = format!("{ATTEMPT_SELECT} WHERE id = ?1");
    Ok(connection
        .query_row(&sql, params![id], row_to_attempt)
        .optional()?)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableModelAllocation {
    pub attempt: DurableModelAttempt,
    pub lease_token: LeaseToken,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableCheckpoint {
    pub run_id: String,
    pub seq: i64,
    pub checkpoint_kind: String,
    pub model_turn_index: i64,
    pub model_request_id: String,
    pub assistant_message_id: Option<String>,
    pub response_outcome: String,
    pub state_after: String,
    pub tool_call_count: i64,
    pub response_excerpt: String,
    pub error_code: Option<String>,
    pub precommitted_results: Option<Value>,
    pub created_at: i64,
}

const CHECKPOINT_SELECT: &str = "SELECT run_id, seq, checkpoint_kind, model_turn_index,
    model_request_id, assistant_message_id, response_outcome, state_after, tool_call_count,
    response_excerpt, error_code, precommitted_results_json, created_at
 FROM agent_checkpoints";

fn row_to_checkpoint(row: &rusqlite::Row<'_>) -> rusqlite::Result<DurableCheckpoint> {
    let precommitted_results = row
        .get::<_, Option<String>>(11)?
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok());

    Ok(DurableCheckpoint {
        run_id: row.get(0)?,
        seq: row.get(1)?,
        checkpoint_kind: row.get(2)?,
        model_turn_index: row.get(3)?,
        model_request_id: row.get(4)?,
        assistant_message_id: row.get(5)?,
        response_outcome: row.get(6)?,
        state_after: row.get(7)?,
        tool_call_count: row.get(8)?,
        response_excerpt: row.get(9)?,
        error_code: row.get(10)?,
        precommitted_results,
        created_at: row.get(12)?,
    })
}

fn find_checkpoint_by_request(
    connection: &Connection,
    model_request_id: &str,
) -> CommandResult<Option<DurableCheckpoint>> {
    let sql = format!("{CHECKPOINT_SELECT} WHERE model_request_id = ?1");
    Ok(connection
        .query_row(&sql, params![model_request_id], row_to_checkpoint)
        .optional()?)
}

fn latest_checkpoint(
    connection: &Connection,
    run_id: &str,
) -> CommandResult<Option<DurableCheckpoint>> {
    let sql = format!("{CHECKPOINT_SELECT} WHERE run_id = ?1 ORDER BY seq DESC LIMIT 1");
    Ok(connection
        .query_row(&sql, params![run_id], row_to_checkpoint)
        .optional()?)
}

fn compute_request_hash(record: &RunRecord, model_turn_index: i64) -> CommandResult<String> {
    let context_hash = record
        .run
        .context_snapshot
        .as_deref()
        .map(|context| hex::encode(Sha256::digest(context.as_bytes())));
    let payload = json!({
        "goal": record.run.goal,
        "mode": record.run.mode,
        "provider": record.run.provider,
        "modelId": record.run.model_id,
        "modelSettings": record.run.model_settings,
        "loopLimits": record.run.loop_limits,
        "promptVersion": record.run.prompt_version,
        "toolDefsHash": record.run.tool_defs_hash,
        "contextHash": context_hash,
        "modelTurnIndex": model_turn_index,
        "checkpointSeq": record.run.checkpoint_seq,
    });
    let bytes = serde_json::to_vec(&payload)?;
    Ok(format!("sha256:{}", hex::encode(Sha256::digest(&bytes))))
}

fn ensure_history_ready_for_model_request(
    connection: &Connection,
    record: &RunRecord,
) -> CommandResult<()> {
    let provisional: i64 = connection.query_row(
        "SELECT COUNT(*) FROM agent_messages
         WHERE run_id = ?1 AND role = 'tool' AND result_state = 'provisional'",
        params![record.run.id],
        |row| row.get(0),
    )?;

    if provisional > 0 {
        return Err(CommandError::new(
            "tool_results_incomplete",
            "The durable run still has provisional tool results.",
        ));
    }

    let latest = latest_checkpoint(connection, &record.run.id)?;
    let checkpoint_count: i64 = connection.query_row(
        "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
        params![record.run.id],
        |row| row.get(0),
    )?;

    if record.run.checkpoint_seq == 0 {
        if checkpoint_count != 0 {
            return Err(CommandError::new(
                "history_incomplete",
                "The durable checkpoint pointer does not match stored checkpoints.",
            ));
        }

        if !matches!(record.run.status.as_str(), "created" | "planning") {
            return Err(CommandError::new(
                "invalid_durable_state",
                "The durable run has no committed response for this state.",
            ));
        }

        return Ok(());
    }

    let Some(latest) = latest else {
        return Err(CommandError::new(
            "history_incomplete",
            "The latest committed checkpoint is missing.",
        ));
    };

    if latest.seq != record.run.checkpoint_seq || checkpoint_count != record.run.checkpoint_seq {
        return Err(CommandError::new(
            "history_incomplete",
            "The durable checkpoint pointer does not match stored checkpoints.",
        ));
    }

    match record.run.status.as_str() {
        "executing_model" => {
            if latest.state_after != "executing_model"
                || !matches!(
                    latest.response_outcome.as_str(),
                    "json_plan_action"
                        | "native_non_final_continuation"
                        | "json_parse_continuation"
                )
            {
                return Err(CommandError::new(
                    "history_incomplete",
                    "The latest checkpoint cannot continue a model turn.",
                ));
            }
        }
        "executing_tools" => {
            if latest.state_after != "executing_tools" {
                return Err(CommandError::new(
                    "history_incomplete",
                    "The latest checkpoint cannot continue tool processing.",
                ));
            }

            match latest.response_outcome.as_str() {
                "native_tool_calls" => {
                    let assistant_id = latest.assistant_message_id.as_deref().ok_or_else(|| {
                        CommandError::new(
                            "history_incomplete",
                            "The native tool-call assistant message is missing.",
                        )
                    })?;
                    let tool_calls_json: Option<String> = connection
                        .query_row(
                            "SELECT tool_calls_json FROM agent_messages
                             WHERE id = ?1 AND run_id = ?2 AND role = 'assistant'",
                            params![assistant_id, record.run.id],
                            |row| row.get(0),
                        )
                        .optional()?
                        .flatten();
                    let tool_calls: Vec<Value> = tool_calls_json
                        .as_deref()
                        .map(serde_json::from_str)
                        .transpose()
                        .map_err(|_| {
                            CommandError::new(
                                "history_incomplete",
                                "The stored native tool calls are invalid.",
                            )
                        })?
                        .unwrap_or_default();

                    if tool_calls.len() as i64 != latest.tool_call_count {
                        return Err(CommandError::new(
                            "history_incomplete",
                            "The native tool-call count does not match the checkpoint.",
                        ));
                    }

                    let result_count: i64 = connection.query_row(
                        "SELECT COUNT(*) FROM agent_messages
                         WHERE run_id = ?1 AND role = 'tool' AND model_request_id = ?2",
                        params![record.run.id, latest.model_request_id],
                        |row| row.get(0),
                    )?;
                    if result_count != tool_calls.len() as i64 {
                        return Err(CommandError::new(
                            "tool_results_incomplete",
                            "Native tool results do not match the committed batch.",
                        ));
                    }

                    for call in tool_calls {
                        let call_id = call.get("id").and_then(Value::as_str).ok_or_else(|| {
                            CommandError::new(
                                "history_incomplete",
                                "A stored native tool call has no id.",
                            )
                        })?;
                        let result_rows: Vec<(String, Option<String>)> = {
                            let mut statement = connection.prepare(
                                "SELECT result_state, result_json FROM agent_messages
                                 WHERE run_id = ?1 AND role = 'tool' AND tool_call_id = ?2",
                            )?;
                            let rows = statement
                                .query_map(params![record.run.id, call_id], |row| {
                                    Ok((row.get(0)?, row.get(1)?))
                                })?;
                            rows.collect::<Result<Vec<_>, _>>()?
                        };
                        if result_rows.len() != 1
                            || result_rows[0].0 != "final"
                            || result_rows[0].1.is_none()
                        {
                            return Err(CommandError::new(
                                "tool_results_incomplete",
                                "A native tool call is missing its final result.",
                            ));
                        }
                        let result_json: Value =
                            serde_json::from_str(result_rows[0].1.as_deref().unwrap_or("null"))
                                .map_err(|_| {
                                    CommandError::new(
                                        "history_incomplete",
                                        "A stored native tool result is invalid.",
                                    )
                                })?;
                        let disposition = result_json
                            .get("budgetDisposition")
                            .and_then(Value::as_str)
                            .unwrap_or("");
                        if disposition != BUDGET_DISPOSITION_CONSUMED {
                            return Err(CommandError::new(
                                "tool_budget_incomplete",
                                "A native tool call lacks a consumed terminal budget disposition.",
                            ));
                        }
                    }
                }
                "json_tool_action" => {
                    if latest.precommitted_results.is_none() {
                        return Err(CommandError::new(
                            "tool_action_result_incomplete",
                            "The JSON fallback tool action has no committed result.",
                        ));
                    }
                    let synthetic_count: i64 = connection.query_row(
                        "SELECT COUNT(*) FROM agent_messages
                         WHERE run_id = ?1 AND model_request_id = ?2
                           AND role = 'user' AND synthetic = 1",
                        params![record.run.id, latest.model_request_id],
                        |row| row.get(0),
                    )?;
                    if synthetic_count != 1 {
                        return Err(CommandError::new(
                            "tool_action_result_incomplete",
                            "The JSON fallback tool result message is missing.",
                        ));
                    }
                }
                _ => {
                    return Err(CommandError::new(
                        "history_incomplete",
                        "The latest checkpoint cannot continue tool processing.",
                    ));
                }
            }
        }
        _ => {
            return Err(CommandError::new(
                "invalid_durable_state",
                "The durable run state cannot allocate a model request.",
            ));
        }
    }

    Ok(())
}

fn insert_attempt(
    transaction: &Transaction<'_>,
    attempt: &DurableModelAttempt,
) -> CommandResult<()> {
    let response_json = attempt
        .response
        .as_ref()
        .map(serde_json::to_string)
        .transpose()?;
    transaction.execute(
        "INSERT INTO agent_model_requests (
            id, run_id, model_turn_index, attempt_number, retry_of_attempt_id, status,
            client_request_id, provider_request_id, request_hash, response_json,
            error_code, error_message, created_at, started_at, finished_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        params![
            attempt.id,
            attempt.run_id,
            attempt.model_turn_index,
            attempt.attempt_number,
            attempt.retry_of_attempt_id,
            attempt.status,
            attempt.client_request_id,
            attempt.provider_request_id,
            attempt.request_hash,
            response_json,
            attempt.error_code,
            attempt.error_message,
            attempt.created_at,
            attempt.started_at,
            attempt.finished_at,
        ],
    )?;
    Ok(())
}

/// Stops a task that used up its limits in a state the user can continue from.
fn pause_at_limit(
    transaction: &Transaction<'_>,
    record: &RunRecord,
    limits: &DurableLoopLimits,
    limit: &ReachedLimit,
    now: i64,
) -> CommandResult<()> {
    finalize_provisional_results(
        transaction,
        &record.run.id,
        now,
        "Tool call was not executed before the task reached its limit.",
    )?;
    ensure_transition(&record.run.status, "interrupted")?;
    let version = record.run.run_version + 1;
    transaction.execute(
        "UPDATE agent_runs
         SET status = 'interrupted', error = ?1, error_code = ?2,
             lease_owner = NULL, lease_expires_at = NULL,
             run_version = ?3, updated_at = ?4
         WHERE id = ?5 AND workflow_kind = 'durable' AND run_version = ?6",
        params![
            limit.message,
            limit.code,
            version,
            now,
            record.run.id,
            record.run.run_version
        ],
    )?;
    insert_state_event(
        transaction,
        &record.run.id,
        version,
        limit.code,
        Some(&json!({
            "maxSteps": limits.max_steps,
            "stepsUsed": record.run.steps_used,
            "maxToolCalls": limits.max_tool_calls,
            "toolCallsUsed": record.run.tool_calls_used,
        })),
        now,
    )
}

pub fn allocate_model_request_in_db(
    database: &Database,
    token: &LeaseToken,
    retry_of_attempt_id: Option<String>,
) -> CommandResult<DurableModelAllocation> {
    let outcome = database.with_immediate_transaction(
        |transaction| -> CommandResult<Result<DurableModelAllocation, CommandError>> {
            let now = now_millis();
            let record = validate_lease(transaction, token, now, true)?;
            ensure_manifest_compatible(&record)?;
            if record.run.cancel_requested_at.is_some() {
                return Err(CommandError::new(
                    "run_cancelled",
                    "The durable run has been cancelled and cannot start new model requests.",
                ));
            }
            let limits = stored_loop_limits(&record)?;

            let in_flight: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM agent_model_requests
             WHERE run_id = ?1 AND status = 'in_flight'",
                params![record.run.id],
                |row| row.get(0),
            )?;

            if in_flight > 0 {
                return Err(CommandError::new(
                    "model_request_in_flight",
                    "Another model request is already in flight for this run.",
                ));
            }

            let next_status = "executing_model";
            let model_turn_index;
            let attempt_number;
            let retry_of: Option<String> = None;
            let clear_error = false;

            if retry_of_attempt_id.is_some() {
                return Err(CommandError::new(
                    "resume_required",
                    "Interrupted runs must be retried through native resume so project context freshness is enforced.",
                ));
            } else {
                let eligible = match record.run.status.as_str() {
                    "created" | "planning" | "executing_model" | "executing_tools" | "resuming" => {
                        true
                    }
                    _ => false,
                };

                if !eligible {
                    return Err(CommandError::new(
                        "invalid_durable_state",
                        "The durable run state cannot allocate a normal model request.",
                    ));
                }

                if let Some(limit) = limits.reached_by(&record.run) {
                    pause_at_limit(transaction, &record, &limits, &limit, now)?;
                    return Ok(Err(limit.into_error()));
                }

                ensure_history_ready_for_model_request(transaction, &record)?;
                ensure_transition(&record.run.status, next_status)?;
                model_turn_index = record.run.checkpoint_seq + 1;

                attempt_number = transaction.query_row(
                    "SELECT COALESCE(MAX(attempt_number), 0) + 1 FROM agent_model_requests
                 WHERE run_id = ?1 AND model_turn_index = ?2",
                    params![record.run.id, model_turn_index],
                    |row| row.get(0),
                )?;
            }

            let request_hash = compute_request_hash(&record, model_turn_index)?;
            let attempt_id = Uuid::new_v4().to_string();
            let client_request_id = Uuid::new_v4().to_string();
            let attempt = DurableModelAttempt {
                id: attempt_id.clone(),
                run_id: record.run.id.clone(),
                model_turn_index,
                attempt_number,
                retry_of_attempt_id: retry_of.clone(),
                status: "in_flight".to_string(),
                client_request_id,
                provider_request_id: None,
                request_hash,
                response: None,
                error_code: None,
                error_message: None,
                created_at: now,
                started_at: Some(now),
                finished_at: None,
            };
            insert_attempt(transaction, &attempt)?;

            let next_version = record.run.run_version + 1;
            let summary = record.run.summary.clone();
            let updated = transaction.execute(
                "UPDATE agent_runs
             SET status = ?1, summary = ?2, error = CASE WHEN ?3 THEN NULL ELSE error END,
                 error_code = CASE WHEN ?3 THEN NULL ELSE error_code END,
                 run_version = ?4, updated_at = ?5
             WHERE id = ?6 AND workflow_kind = 'durable' AND run_version = ?7",
                params![
                    next_status,
                    summary,
                    clear_error,
                    next_version,
                    now,
                    record.run.id,
                    record.run.run_version
                ],
            )?;

            if updated != 1 {
                return Err(CommandError::new(
                    "stale_run_version",
                    "The durable run changed before the model request was allocated.",
                ));
            }

            let payload = json!({
                "attemptId": attempt_id,
                "modelTurnIndex": model_turn_index,
                "attemptNumber": attempt_number,
                "retryOfAttemptId": retry_of,
            });
            insert_state_event(
                transaction,
                &record.run.id,
                next_version,
                if retry_of.is_some() {
                    "model_request_retried"
                } else {
                    "model_request_allocated"
                },
                Some(&payload),
                now,
            )?;

            let updated_attempt = find_attempt(transaction, &attempt_id)?.ok_or_else(|| {
                CommandError::new("database_error", "The model attempt was not persisted.")
            })?;

            Ok(Ok(DurableModelAllocation {
                attempt: updated_attempt,
                lease_token: LeaseToken {
                    run_id: record.run.id,
                    lease_owner: token.lease_owner.clone(),
                    lease_epoch: token.lease_epoch,
                    run_version: next_version,
                    lease_expires_at: record.run.lease_expires_at.ok_or_else(|| {
                        CommandError::new("lease_lost", "The durable run lease is missing.")
                    })?,
                },
            }))
        },
    )?;

    outcome
}

#[tauri::command]
pub fn allocate_model_request(
    state: tauri::State<'_, crate::AppState>,
    token: LeaseToken,
    retry_of_attempt_id: Option<String>,
) -> CommandResult<DurableModelAllocation> {
    allocate_model_request_in_db(&state.db, &token, retry_of_attempt_id)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DurableDispatchAuthorization {
    pub(crate) event_id: String,
    pub(crate) run_version: i64,
    pub(crate) envelope_hash: String,
    pub(crate) context_snapshot_hash: Option<String>,
}

pub(crate) fn precheck_durable_dispatch(
    database: &Database,
    token: &LeaseToken,
    run_id: &str,
    attempt_id: &str,
    request_provider: &str,
    request_model: &str,
) -> CommandResult<RunRecord> {
    database.with_connection(|connection| {
        let now = now_millis();
        if token.run_id != run_id {
            return Err(CommandError::new(
                "lease_lost",
                "The durable run lease is no longer owned by this worker.",
            ));
        }
        let record = validate_lease(connection, token, now, true)?;
        ensure_manifest_compatible(&record)?;
        ensure_dispatch_binding(&record, request_provider, request_model)?;

        if record.run.cancel_requested_at.is_some() {
            return Err(CommandError::new(
                "run_cancelled",
                "The durable run has been cancelled and cannot dispatch model requests.",
            ));
        }

        if record.run.status != "executing_model" {
            return Err(CommandError::new(
                "invalid_durable_state",
                "Only an executing model turn can dispatch a model request.",
            ));
        }

        let attempt = find_attempt(connection, attempt_id)?.ok_or_else(|| {
            CommandError::new(
                "model_attempt_not_found",
                "The model request attempt no longer exists.",
            )
        })?;
        if attempt.run_id != record.run.id || attempt.status != "in_flight" {
            return Err(CommandError::new(
                "model_attempt_not_in_flight",
                "The model request attempt is not in flight for this run.",
            ));
        }

        Ok(record)
    })
}

pub(crate) fn authorize_durable_dispatch_in_db(
    database: &Database,
    token: &LeaseToken,
    run_id: &str,
    attempt_id: &str,
    report_json: &str,
    envelope_hash: &str,
    request_provider: &str,
    request_model: &str,
) -> CommandResult<DurableDispatchAuthorization> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        if token.run_id != run_id {
            return Err(CommandError::new(
                "lease_lost",
                "The durable run lease is no longer owned by this worker.",
            ));
        }
        let record = validate_lease(transaction, token, now, true)?;
        ensure_manifest_compatible(&record)?;
        ensure_dispatch_binding(&record, request_provider, request_model)?;

        if record.run.cancel_requested_at.is_some() {
            return Err(CommandError::new(
                "run_cancelled",
                "The durable run has been cancelled and cannot dispatch model requests.",
            ));
        }

        if record.run.status != "executing_model" {
            return Err(CommandError::new(
                "invalid_durable_state",
                "Only an executing model turn can dispatch a model request.",
            ));
        }

        let attempt = find_attempt(transaction, attempt_id)?.ok_or_else(|| {
            CommandError::new(
                "model_attempt_not_found",
                "The model request attempt no longer exists.",
            )
        })?;
        if attempt.run_id != record.run.id || attempt.status != "in_flight" {
            return Err(CommandError::new(
                "model_attempt_not_in_flight",
                "The model request attempt is not in flight for this run.",
            ));
        }

        let event_id = format!("dispatch:{attempt_id}");
        let existing: Option<String> = transaction
            .query_row(
                "SELECT id FROM agent_state_events WHERE id = ?1",
                params![event_id],
                |row| row.get(0),
            )
            .optional()?;
        if existing.is_some() {
            return Err(already_dispatched_error());
        }

        let report: Value = serde_json::from_str(report_json).map_err(|_| {
            CommandError::new(
                "invalid_context_report",
                "The context envelope report is not valid JSON.",
            )
        })?;
        let context_snapshot_hash =
            crate::context_snapshot::snapshot_hash(record.run.context_snapshot.as_deref());
        let payload = json!({
            "attemptId": &attempt.id,
            "runId": &record.run.id,
            "envelopeHash": envelope_hash,
            "report": report,
            "contextSnapshotHash": context_snapshot_hash,
            "manifest": {
                "promptVersion": &record.run.prompt_version,
                "toolDefsHash": &record.run.tool_defs_hash,
            },
            "leaseOwner": &token.lease_owner,
            "leaseEpoch": token.lease_epoch,
            "runVersion": record.run.run_version,
        });
        let payload_json = serde_json::to_string(&payload)?;
        let inserted = transaction.execute(
            "INSERT INTO agent_state_events (id, run_id, run_version, event_kind, payload_json, created_at)
             VALUES (?1, ?2, ?3, 'context_request_prepared', ?4, ?5)",
            params![
                event_id,
                &record.run.id,
                record.run.run_version,
                payload_json,
                now
            ],
        );
        match inserted {
            Ok(_) => {}
            Err(rusqlite::Error::SqliteFailure(error, _))
                if error.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                return Err(already_dispatched_error());
            }
            Err(error) => return Err(error.into()),
        }

        transaction.execute(
            "UPDATE agent_model_requests
             SET started_at = COALESCE(started_at, ?1)
             WHERE id = ?2 AND run_id = ?3 AND status = 'in_flight'",
            params![now, &attempt.id, &record.run.id],
        )?;

        Ok(DurableDispatchAuthorization {
            event_id,
            run_version: record.run.run_version,
            envelope_hash: envelope_hash.to_string(),
            context_snapshot_hash,
        })
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DurableResponseOutcome {
    NativeToolCalls,
    JsonToolAction,
    JsonPlanAction,
    JsonFinishAction,
    NativeNonFinalContinuation,
    NativeNonFinalFailure,
    JsonParseContinuation,
    JsonParseFailure,
}

impl DurableResponseOutcome {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::NativeToolCalls => "native_tool_calls",
            Self::JsonToolAction => "json_tool_action",
            Self::JsonPlanAction => "json_plan_action",
            Self::JsonFinishAction => "json_finish_action",
            Self::NativeNonFinalContinuation => "native_non_final_continuation",
            Self::NativeNonFinalFailure => "native_non_final_failure",
            Self::JsonParseContinuation => "json_parse_continuation",
            Self::JsonParseFailure => "json_parse_failure",
        }
    }

    pub fn state_after(self) -> &'static str {
        match self {
            Self::NativeToolCalls | Self::JsonToolAction => "executing_tools",
            Self::JsonPlanAction
            | Self::NativeNonFinalContinuation
            | Self::JsonParseContinuation => "executing_model",
            Self::JsonFinishAction => "completed",
            Self::NativeNonFinalFailure | Self::JsonParseFailure => "failed",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DurableJsonActionKind {
    Plan,
    Tool,
    Finish,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DurableToolCallInput {
    pub id: String,
    pub name: String,
    #[serde(default = "empty_object")]
    pub arguments: Value,
}

fn empty_object() -> Value {
    json!({})
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DurableJsonActionInput {
    pub action: DurableJsonActionKind,
    #[serde(default)]
    pub tool_name: Option<String>,
    #[serde(default)]
    pub tool_input: Option<Value>,
    #[serde(default)]
    pub plan_steps: Option<Vec<String>>,
    #[serde(default)]
    pub summary: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CommitModelResponseInput {
    pub token: LeaseToken,
    pub model_request_id: String,
    pub response_outcome: DurableResponseOutcome,
    pub response_excerpt: String,
    #[serde(default)]
    pub provider_request_id: Option<String>,
    #[serde(default)]
    pub tool_calls: Vec<DurableToolCallInput>,
    #[serde(default)]
    pub json_action: Option<DurableJsonActionInput>,
    #[serde(default)]
    pub json_invocation_kind: Option<DurableJsonActionKind>,
    #[serde(default)]
    pub parse_error: Option<String>,
    /// The answer stopped at its length limit, so nothing in it was run.
    #[serde(default)]
    pub cut_off: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableCommitResult {
    pub run: DurableAgentRun,
    pub attempt: DurableModelAttempt,
    pub checkpoint: DurableCheckpoint,
    pub lease_token: Option<LeaseToken>,
    pub precommitted_results: Option<Value>,
}

fn truncate_chars(input: &str, max_chars: usize) -> String {
    input.chars().take(max_chars).collect()
}

fn tool_result_success_value(content: &str) -> Value {
    json!({
        "ok": true,
        "content": content,
        "errorCode": null,
        "error": null,
        "budgetDisposition": BUDGET_DISPOSITION_CONSUMED,
    })
}

fn tool_result_value(error_code: &str, error: &str, budget_disposition: &str) -> Value {
    json!({
        "ok": false,
        "content": "",
        "errorCode": error_code,
        "error": error,
        "budgetDisposition": budget_disposition,
    })
}

fn fail_closed_result_value() -> Value {
    tool_result_value(
        DURABLE_MUTATION_ERROR_CODE,
        DURABLE_MUTATION_ERROR_MESSAGE,
        BUDGET_DISPOSITION_CONSUMED,
    )
}

fn unsupported_native_tool_result_value() -> Value {
    tool_result_value(
        DURABLE_NATIVE_TOOL_ERROR_CODE,
        DURABLE_NATIVE_TOOL_ERROR_MESSAGE,
        BUDGET_DISPOSITION_CONSUMED,
    )
}

struct ReadToolProjectContext {
    root_path: std::path::PathBuf,
    project_name: String,
    workspace_fingerprint: String,
}

fn read_tool_project_context(
    transaction: &Transaction<'_>,
    record: &RunRecord,
) -> CommandResult<ReadToolProjectContext> {
    let project = crate::projects::find_project(transaction, &record.run.project_id)?;
    let root_path = Path::new(&project.root_path).to_path_buf();
    let workspace_fingerprint =
        compute_workspace_fingerprint(&root_path).unwrap_or_else(|_| "unavailable".to_string());
    Ok(ReadToolProjectContext {
        root_path,
        project_name: project.name,
        workspace_fingerprint,
    })
}

fn execute_read_only_tool_in_commit(
    connection: &Connection,
    context: &ReadToolProjectContext,
    tool_name: &str,
    arguments: &Value,
    budget_disposition: &str,
) -> Value {
    if is_extension_read_tool(tool_name) {
        return match read_extension(connection, tool_name, arguments) {
            Ok(content) => tool_result_success_value(&content),
            Err(error) => tool_result_value(&error.code, &error.message, budget_disposition),
        };
    }
    let outcome = crate::durable_read_tools::execute_durable_read_only_tool(
        tool_name,
        arguments,
        &context.root_path,
        &context.project_name,
        &context.workspace_fingerprint,
    );

    if outcome.ok {
        tool_result_success_value(&outcome.content)
    } else {
        tool_result_value(
            outcome.error_code.as_deref().unwrap_or("invalid_arguments"),
            outcome
                .error_message
                .as_deref()
                .unwrap_or("The read-only tool request failed."),
            budget_disposition,
        )
    }
}

fn tool_result_error_content(error_code: &str, error: &str) -> String {
    format!("Error: [{error_code}] {error}")
}

fn json_tool_error_content(tool_name: &str, error_code: &str, error: &str) -> String {
    truncate_chars(
        &format!("Tool {tool_name} failed: [{error_code}] {error}"),
        4_000,
    )
}

struct NativeCallPlan {
    budget_disposition: &'static str,
    error_code: String,
    error_message: String,
    file_operation: bool,
    read_only_tool: bool,
}

enum PendingOperationInsert {
    File {
        origin_kind: &'static str,
        tool_call_id: Option<String>,
        action_index: i64,
        prepared: PreparedFileOperation,
        result_message_id: String,
    },
    Command {
        origin_kind: &'static str,
        tool_call_id: Option<String>,
        action_index: i64,
        prepared: PreparedCommandOperation,
        result_message_id: String,
    },
}

struct NativeBatchPlan {
    calls: Vec<NativeCallPlan>,
    consumed: i64,
}

fn plan_native_batch(
    record: &RunRecord,
    limits: &DurableLoopLimits,
    calls: &[DurableToolCallInput],
) -> NativeBatchPlan {
    let mut used = record.run.tool_calls_used;
    let mut consumed = 0i64;
    let mut plans = Vec::with_capacity(calls.len());

    for (index, call) in calls.iter().enumerate() {
        if used >= limits.max_tool_calls {
            plans.push(NativeCallPlan {
                budget_disposition: BUDGET_DISPOSITION_BUDGET_EXHAUSTED,
                error_code: "tool_limit_reached".to_string(),
                error_message: "Not run: the task reached its tool call limit before this call. Call the tool again if it is still needed."
                    .to_string(),
                file_operation: false,
                read_only_tool: false,
            });
            continue;
        }

        used += 1;
        consumed += 1;

        if index >= MAX_SUPPORTED_NATIVE_TOOL_CALLS_PER_RESPONSE {
            plans.push(NativeCallPlan {
                budget_disposition: BUDGET_DISPOSITION_CONSUMED,
                error_code: TOOL_CALL_OVERFLOW_ERROR_CODE.to_string(),
                error_message: format!(
                    "Only the first {MAX_SUPPORTED_NATIVE_TOOL_CALLS_PER_RESPONSE} native tool calls in one model response are supported. Split the remaining calls into a later turn."
                ),
                file_operation: false,
                read_only_tool: false,
            });
        } else if is_duplicate_tracked_mutation_tool(&call.name) {
            plans.push(NativeCallPlan {
                budget_disposition: BUDGET_DISPOSITION_CONSUMED,
                error_code: String::new(),
                error_message: String::new(),
                file_operation: true,
                read_only_tool: false,
            });
        } else if is_read_only_tool(&call.name) {
            plans.push(NativeCallPlan {
                budget_disposition: BUDGET_DISPOSITION_CONSUMED,
                error_code: String::new(),
                error_message: String::new(),
                file_operation: false,
                read_only_tool: true,
            });
        } else if is_mutating_tool(&call.name) {
            plans.push(NativeCallPlan {
                budget_disposition: BUDGET_DISPOSITION_CONSUMED,
                error_code: DURABLE_MUTATION_ERROR_CODE.to_string(),
                error_message: DURABLE_MUTATION_ERROR_MESSAGE.to_string(),
                file_operation: false,
                read_only_tool: false,
            });
        } else if call.name == plan_tool_name() {
            plans.push(NativeCallPlan {
                budget_disposition: BUDGET_DISPOSITION_CONSUMED,
                error_code: String::new(),
                error_message: String::new(),
                file_operation: false,
                read_only_tool: false,
            });
        } else if call.name == finish_tool_name() {
            if calls.len() == 1 {
                plans.push(NativeCallPlan {
                    budget_disposition: BUDGET_DISPOSITION_CONSUMED,
                    error_code: String::new(),
                    error_message: String::new(),
                    file_operation: false,
                    read_only_tool: false,
                });
            } else {
                plans.push(NativeCallPlan {
                    budget_disposition: BUDGET_DISPOSITION_CONSUMED,
                    error_code: FINISH_NOT_ALONE_ERROR_CODE.to_string(),
                    error_message: FINISH_NOT_ALONE_ERROR_MESSAGE.to_string(),
                    file_operation: false,
                    read_only_tool: false,
                });
            }
        } else {
            plans.push(NativeCallPlan {
                budget_disposition: BUDGET_DISPOSITION_CONSUMED,
                error_code: DURABLE_NATIVE_TOOL_ERROR_CODE.to_string(),
                error_message: DURABLE_NATIVE_TOOL_ERROR_MESSAGE.to_string(),
                file_operation: false,
                read_only_tool: false,
            });
        }
    }

    NativeBatchPlan {
        calls: plans,
        consumed,
    }
}

#[allow(clippy::too_many_arguments)]
fn insert_agent_message(
    transaction: &Transaction<'_>,
    run_id: &str,
    model_turn_index: i64,
    role: &str,
    content: &str,
    synthetic: bool,
    tool_calls_json: Option<&str>,
    tool_call_id: Option<&str>,
    tool_name: Option<&str>,
    result_state: Option<&str>,
    result_json: Option<&str>,
    model_request_id: Option<&str>,
    now: i64,
) -> CommandResult<String> {
    let sequence: i64 = transaction.query_row(
        "SELECT COALESCE(MAX(sequence), 0) + 1 FROM agent_messages WHERE run_id = ?1",
        params![run_id],
        |row| row.get(0),
    )?;
    let id = Uuid::new_v4().to_string();

    transaction.execute(
        "INSERT INTO agent_messages (
            id, run_id, model_turn_index, sequence, role, content, synthetic,
            tool_calls_json, tool_call_id, tool_name, result_state, result_json,
            model_request_id, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14)",
        params![
            id,
            run_id,
            model_turn_index,
            sequence,
            role,
            content,
            if synthetic { 1 } else { 0 },
            tool_calls_json,
            tool_call_id,
            tool_name,
            result_state,
            result_json,
            model_request_id,
            now
        ],
    )?;

    Ok(id)
}

fn normalized_native_calls(input: &CommitModelResponseInput) -> &[DurableToolCallInput] {
    &input.tool_calls
}

fn validate_commit_input(
    record: &RunRecord,
    limits: &DurableLoopLimits,
    input: &CommitModelResponseInput,
) -> CommandResult<u8> {
    if input.response_excerpt.chars().count() > MAX_RESPONSE_EXCERPT_CHARS {
        return Err(CommandError::new(
            "invalid_model_response",
            "The model response excerpt exceeds the size limit.",
        ));
    }

    if let Some(error) = input.parse_error.as_deref() {
        if error.trim().is_empty() || error.chars().count() > MAX_PARSE_ERROR_CHARS {
            return Err(CommandError::new(
                "invalid_model_response",
                "The parse error is empty or too large.",
            ));
        }
    }

    if input.cut_off
        && !matches!(
            input.response_outcome,
            DurableResponseOutcome::NativeNonFinalContinuation
                | DurableResponseOutcome::NativeNonFinalFailure
        )
    {
        return Err(CommandError::new(
            "invalid_model_response",
            "Only a response without actions can be recorded as cut off.",
        ));
    }

    match input.response_outcome {
        DurableResponseOutcome::NativeToolCalls => {
            if input.json_action.is_some()
                || input.json_invocation_kind.is_some()
                || input.parse_error.is_some()
            {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "Native tool-call responses cannot carry JSON fallback fields.",
                ));
            }

            let normalized_calls = normalized_native_calls(input);
            if normalized_calls.is_empty() {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "Native tool-call responses must contain at least one call.",
                ));
            }
            if normalized_calls.len() > MAX_ADMITTED_NATIVE_TOOL_CALLS_PER_RESPONSE {
                return Err(CommandError::new(
                    "invalid_model_response",
                    format!(
                        "A native tool-call response may contain at most {MAX_ADMITTED_NATIVE_TOOL_CALLS_PER_RESPONSE} calls."
                    ),
                ));
            }

            let mut seen_ids = std::collections::HashSet::new();
            for call in normalized_calls {
                let id = call.id.trim();
                let name = call.name.trim();
                if id.is_empty()
                    || id.chars().count() > 200
                    || id.chars().any(char::is_control)
                    || name.is_empty()
                    || name.chars().count() > 100
                    || name.chars().any(char::is_control)
                    || !call.arguments.is_object()
                    || !seen_ids.insert(id.to_string())
                {
                    return Err(CommandError::new(
                        "invalid_model_response",
                        "A native tool call is invalid or duplicated.",
                    ));
                }
            }
        }
        DurableResponseOutcome::JsonToolAction => {
            let action = input.json_action.as_ref().ok_or_else(|| {
                CommandError::new(
                    "invalid_model_response",
                    "JSON tool actions require an action payload.",
                )
            })?;
            if action.action != DurableJsonActionKind::Tool
                || input.json_invocation_kind != Some(DurableJsonActionKind::Tool)
                || !input.tool_calls.is_empty()
                || input.parse_error.is_some()
                || action.plan_steps.is_some()
                || action.summary.is_some()
            {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The JSON tool action payload is invalid.",
                ));
            }
            let tool_name = action.tool_name.as_deref().ok_or_else(|| {
                CommandError::new(
                    "invalid_model_response",
                    "The JSON tool action has no tool name.",
                )
            })?;
            if !is_json_fallback_tool(tool_name) {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The JSON tool action names an unavailable tool.",
                ));
            }
            if !action.tool_input.as_ref().is_some_and(Value::is_object) {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The JSON tool action input must be an object.",
                ));
            }
        }
        DurableResponseOutcome::JsonPlanAction => {
            let action = input.json_action.as_ref().ok_or_else(|| {
                CommandError::new(
                    "invalid_model_response",
                    "JSON plan actions require an action payload.",
                )
            })?;
            let steps = action.plan_steps.as_ref().ok_or_else(|| {
                CommandError::new("invalid_model_response", "The JSON plan has no steps.")
            })?;
            if action.action != DurableJsonActionKind::Plan
                || input.json_invocation_kind != Some(DurableJsonActionKind::Plan)
                || !input.tool_calls.is_empty()
                || input.parse_error.is_some()
                || action.tool_name.is_some()
                || action.tool_input.is_some()
                || action.summary.is_some()
                || steps.is_empty()
                || steps.len() > 12
                || steps
                    .iter()
                    .any(|step| step.trim().is_empty() || step.chars().count() > 300)
            {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The JSON plan action is invalid.",
                ));
            }
        }
        DurableResponseOutcome::JsonFinishAction => {
            let action = input.json_action.as_ref().ok_or_else(|| {
                CommandError::new(
                    "invalid_model_response",
                    "JSON finish actions require an action payload.",
                )
            })?;
            let summary = action.summary.as_deref().map(str::trim).unwrap_or("");
            if action.action != DurableJsonActionKind::Finish
                || input.json_invocation_kind != Some(DurableJsonActionKind::Finish)
                || !input.tool_calls.is_empty()
                || input.parse_error.is_some()
                || action.tool_name.is_some()
                || action.tool_input.is_some()
                || action.plan_steps.is_some()
                || summary.is_empty()
                || summary.chars().count() > 8_000
            {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The JSON finish action is invalid.",
                ));
            }
        }
        DurableResponseOutcome::NativeNonFinalContinuation
        | DurableResponseOutcome::NativeNonFinalFailure => {
            if input.json_action.is_some()
                || !input.tool_calls.is_empty()
                || input.parse_error.is_some()
            {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "Non-final responses cannot carry actions or tool calls.",
                ));
            }
        }
        DurableResponseOutcome::JsonParseContinuation
        | DurableResponseOutcome::JsonParseFailure => {
            if input.json_action.is_some()
                || !input.tool_calls.is_empty()
                || input.parse_error.is_none()
            {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "JSON parse responses require a parse error and no action.",
                ));
            }
        }
    }

    let budget_increment = if input.json_invocation_kind.is_some() {
        if record.run.tool_calls_used >= limits.max_tool_calls {
            return Err(CommandError::new(
                "invalid_model_response",
                "A recognized JSON invocation cannot proceed after tool-budget exhaustion.",
            ));
        }
        1
    } else {
        0
    };

    match input.response_outcome {
        DurableResponseOutcome::NativeNonFinalContinuation => {
            if record.run.non_final_failures + 1 >= 2 {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The non-final failure threshold requires a terminal outcome.",
                ));
            }
        }
        DurableResponseOutcome::NativeNonFinalFailure => {
            if record.run.non_final_failures + 1 < 2 {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The non-final failure threshold has not been reached.",
                ));
            }
        }
        DurableResponseOutcome::JsonParseContinuation => {
            if record.run.parse_failures + 1 >= 2 {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The parse failure threshold requires a terminal outcome.",
                ));
            }
        }
        DurableResponseOutcome::JsonParseFailure => {
            if record.run.parse_failures + 1 < 2 {
                return Err(CommandError::new(
                    "invalid_model_response",
                    "The parse failure threshold has not been reached.",
                ));
            }
        }
        _ => {}
    }

    Ok(budget_increment)
}

fn is_duplicate_tracked_mutation_tool(tool_name: &str) -> bool {
    is_command_tool(tool_name)
        || matches!(
            tool_name,
            "create_file" | "edit_file" | "apply_patch" | "delete_file"
        )
}

fn normalized_mutation_arguments(tool_name: &str, arguments: &Value) -> Option<Value> {
    let object = arguments.as_object()?;
    let path = || -> Option<String> {
        object
            .get("path")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string)
    };
    match tool_name {
        "create_file" | "edit_file" => {
            let path = path()?;
            let content = object.get("content")?.as_str()?;
            Some(json!({ "path": path, "content": content }))
        }
        "apply_patch" => {
            let path = path()?;
            let patch = object.get("patch")?.as_str()?;
            Some(json!({ "path": path, "patch": patch }))
        }
        "delete_file" => {
            let path = path()?;
            Some(json!({ "path": path }))
        }
        "propose_command" => {
            let program = object.get("program")?.as_str()?.trim().to_string();
            if program.is_empty() {
                return None;
            }
            let arguments = match object.get("arguments") {
                None | Some(Value::Null) => Vec::new(),
                Some(Value::Array(items)) => {
                    let mut parsed = Vec::with_capacity(items.len());
                    for item in items {
                        parsed.push(item.as_str()?.to_string());
                    }
                    parsed
                }
                Some(_) => return None,
            };
            let cwd = match object.get("cwd") {
                None | Some(Value::Null) => String::new(),
                Some(Value::String(value)) => value.trim().to_string(),
                Some(_) => return None,
            };
            let reason = match object.get("reason") {
                None | Some(Value::Null) => Value::Null,
                Some(Value::String(value)) => {
                    let trimmed = value.trim();
                    if trimmed.is_empty() {
                        Value::Null
                    } else {
                        Value::String(trimmed.to_string())
                    }
                }
                Some(_) => return None,
            };
            Some(json!({
                "program": program,
                "arguments": arguments,
                "cwd": cwd,
                "reason": reason
            }))
        }
        MCP_TOOL_NAME => {
            let arguments = crate::mcp_servers::call_arguments(object.get("arguments")).ok()?;
            Some(json!({
                "server": object.get("server")?.as_str()?.trim().to_lowercase(),
                "tool": object.get("tool")?.as_str()?,
                "arguments": arguments,
            }))
        }
        PAGE_TOOL_NAME => {
            let page = crate::web_page::public_page(object.get("address")?.as_str()?).ok()?;
            Some(json!({
                "address": page.as_str(),
                "start": object.get("start").and_then(Value::as_u64).unwrap_or(0),
            }))
        }
        _ => None,
    }
}

fn mutation_call_fingerprint(tool_name: &str, arguments: &Value) -> Option<String> {
    if !is_duplicate_tracked_mutation_tool(tool_name) {
        return None;
    }
    let normalized =
        normalized_mutation_arguments(tool_name, arguments).unwrap_or_else(|| arguments.clone());
    let serialized = serde_json::to_string(&normalized).ok()?;
    Some(format!("{tool_name}:{serialized}"))
}

fn prior_json_file_operation_fingerprint(
    connection: &Connection,
    run_id: &str,
    model_request_id: &str,
) -> CommandResult<Option<String>> {
    let row: Option<(String, String, Option<String>, Option<String>)> = connection
        .query_row(
            "SELECT tool_name, relative_path, proposed_content, patch_text
             FROM agent_pending_operations
             WHERE run_id = ?1 AND model_request_id = ?2
               AND origin_kind = 'json_fallback_action'
             ORDER BY action_index ASC LIMIT 1",
            params![run_id, model_request_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        )
        .optional()?;
    let Some((tool_name, relative_path, proposed_content, patch_text)) = row else {
        return Ok(None);
    };
    let arguments = match tool_name.as_str() {
        "create_file" | "edit_file" => {
            let Some(content) = proposed_content else {
                return Ok(None);
            };
            json!({ "path": relative_path, "content": content })
        }
        "apply_patch" => {
            let Some(patch) = patch_text else {
                return Ok(None);
            };
            json!({ "path": relative_path, "patch": patch })
        }
        "delete_file" => json!({ "path": relative_path }),
        _ => return Ok(None),
    };
    Ok(mutation_call_fingerprint(&tool_name, &arguments))
}

fn prior_json_command_operation_fingerprint(
    connection: &Connection,
    run_id: &str,
    model_request_id: &str,
) -> CommandResult<Option<String>> {
    let row: Option<(String, String, String, Option<String>)> = connection
        .query_row(
            "SELECT program, arguments_json, cwd_relative, reason
             FROM agent_command_operations
             WHERE run_id = ?1 AND model_request_id = ?2
               AND origin_kind = 'json_fallback_action'
             ORDER BY action_index ASC LIMIT 1",
            params![run_id, model_request_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        )
        .optional()?;
    let Some((program, arguments_json, cwd_relative, reason)) = row else {
        return Ok(None);
    };
    let Ok(arguments) = serde_json::from_str::<Vec<String>>(&arguments_json) else {
        return Ok(None);
    };
    if let Some(call) = mcp_call_summary(&program, &arguments) {
        let arguments = json!({
            "server": call.server,
            "tool": call.tool,
            "arguments": call.arguments,
        });
        return Ok(mutation_call_fingerprint(MCP_TOOL_NAME, &arguments));
    }
    if let Some(page) = page_summary(&program, &arguments) {
        let arguments = json!({ "address": page.address, "start": page.start });
        return Ok(mutation_call_fingerprint(PAGE_TOOL_NAME, &arguments));
    }
    let arguments = json!({
        "program": program,
        "arguments": arguments,
        "cwd": cwd_relative,
        "reason": reason
    });
    Ok(mutation_call_fingerprint("propose_command", &arguments))
}

/// The state behind an MCP server changes, so looking again after another action is not a repetition.
/// Only the same call several times in a row counts.
fn count_mutation_call(counts: &mut std::collections::HashMap<String, i64>, key: String) {
    let mcp = format!("{MCP_TOOL_NAME}:");
    counts.retain(|other, _| *other == key || !other.starts_with(&mcp));
    *counts.entry(key).or_insert(0) += 1;
}

// Native assistant tool_calls_json and persisted JSON fallback checkpoints/operation rows
// are normalized into one tool+arguments fingerprint map, so the per-run duplicate
// limit is shared across both protocols without storing or inventing provider call ids.
fn prior_mutation_call_counts(
    connection: &Connection,
    run_id: &str,
) -> CommandResult<std::collections::HashMap<String, i64>> {
    let mut counts = std::collections::HashMap::new();
    {
        let mut statement = connection.prepare(
            "SELECT tool_calls_json FROM agent_messages
             WHERE run_id = ?1 AND role = 'assistant'
               AND tool_calls_json IS NOT NULL
             ORDER BY sequence",
        )?;
        let rows = statement.query_map(params![run_id], |row| row.get::<_, String>(0))?;
        for raw in rows {
            let raw = raw?;
            let Ok(Value::Array(calls)) = serde_json::from_str::<Value>(&raw) else {
                continue;
            };
            for prior in calls {
                let (Some(name), Some(arguments)) = (
                    prior.get("name").and_then(Value::as_str),
                    prior.get("arguments"),
                ) else {
                    continue;
                };
                if let Some(key) = mutation_call_fingerprint(name, arguments) {
                    count_mutation_call(&mut counts, key);
                }
            }
        }
    }
    let checkpoints: Vec<(String, Option<String>)> = {
        let mut statement = connection.prepare(
            "SELECT model_request_id, precommitted_results_json FROM agent_checkpoints
             WHERE run_id = ?1 AND response_outcome = 'json_tool_action'
             ORDER BY seq ASC",
        )?;
        let rows = statement.query_map(params![run_id], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?))
        })?;
        rows.collect::<Result<Vec<_>, _>>()?
    };
    for (model_request_id, precommitted) in checkpoints {
        if let Some(raw) = precommitted {
            let parsed = serde_json::from_str::<Value>(&raw).ok();
            let json_result = parsed.as_ref().and_then(|value| value.get("json"));
            let tool_name = json_result
                .and_then(|value| value.get("toolName"))
                .and_then(Value::as_str);
            let tool_input = json_result.and_then(|value| value.get("toolInput"));
            if let (Some(tool_name), Some(tool_input)) = (tool_name, tool_input) {
                if let Some(key) = mutation_call_fingerprint(tool_name, tool_input) {
                    count_mutation_call(&mut counts, key);
                }
            }
            continue;
        }
        if let Some(key) =
            prior_json_file_operation_fingerprint(connection, run_id, &model_request_id)?
        {
            count_mutation_call(&mut counts, key);
            continue;
        }
        if let Some(key) =
            prior_json_command_operation_fingerprint(connection, run_id, &model_request_id)?
        {
            count_mutation_call(&mut counts, key);
        }
    }
    Ok(counts)
}

pub fn commit_model_response_in_db(
    database: &Database,
    input: CommitModelResponseInput,
) -> CommandResult<DurableCommitResult> {
    let finish_response_candidate = match input.response_outcome {
        DurableResponseOutcome::JsonFinishAction => true,
        DurableResponseOutcome::NativeToolCalls => {
            let calls = normalized_native_calls(&input);
            calls.len() == 1 && calls[0].name == finish_tool_name()
        }
        _ => false,
    };
    let precomputed_finish_fingerprint = if finish_response_candidate {
        database
            .with_connection(|connection| project_root_for_run(connection, &input.token.run_id))
            .ok()
            .flatten()
            .and_then(|root| workspace_fingerprint_with_coverage(Path::new(&root)).0)
    } else {
        None
    };
    let command_response_candidate = match input.response_outcome {
        DurableResponseOutcome::NativeToolCalls => normalized_native_calls(&input)
            .iter()
            .any(|call| is_command_tool(&call.name)),
        DurableResponseOutcome::JsonToolAction => input
            .json_action
            .as_ref()
            .and_then(|action| action.tool_name.as_deref())
            .is_some_and(is_command_tool),
        _ => false,
    };
    let precomputed_command_fingerprint = if command_response_candidate {
        Some(precompute_command_fingerprint(
            database,
            &input.token.run_id,
        ))
    } else {
        None
    };
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let record = validate_lease(transaction, &input.token, now, true)?;
        if record.run.cancel_requested_at.is_some() {
            return Err(CommandError::new(
                "run_cancelled",
                "The durable run has been cancelled and cannot commit model responses.",
            ));
        }
        if record.run.status != "executing_model" {
            return Err(CommandError::new(
                "invalid_durable_state",
                "Model responses can only be committed while executing a model turn.",
            ));
        }

        let limits = stored_loop_limits(&record)?;
        if record.run.steps_used >= limits.max_steps {
            return Err(CommandError::new(
                "step_limit_reached",
                "The agent reached its step limit without finishing.",
            ));
        }

        let budget_increment = validate_commit_input(&record, &limits, &input)?;

        let attempt = find_attempt(transaction, &input.model_request_id)?.ok_or_else(|| {
            CommandError::new(
                "model_attempt_not_found",
                "The model request attempt no longer exists.",
            )
        })?;
        if attempt.run_id != record.run.id {
            return Err(CommandError::new(
                "model_attempt_not_found",
                "The model request attempt belongs to another run.",
            ));
        }
        if attempt.status != "in_flight" {
            return Err(CommandError::new(
                "model_attempt_not_in_flight",
                "The model request attempt is not in flight.",
            ));
        }
        if attempt.model_turn_index != record.run.checkpoint_seq + 1 {
            return Err(CommandError::new(
                "history_incomplete",
                "The model attempt does not match the next model turn.",
            ));
        }
        if find_checkpoint_by_request(transaction, &attempt.id)?.is_some() {
            return Err(CommandError::new(
                "checkpoint_exists",
                "The model request already has a committed checkpoint.",
            ));
        }

        let outcome = input.response_outcome;
        let checkpoint_seq = record.run.checkpoint_seq + 1;
        let native_plan = if outcome == DurableResponseOutcome::NativeToolCalls {
            Some(plan_native_batch(
                &record,
                &limits,
                normalized_native_calls(&input),
            ))
        } else {
            None
        };
        let mut state_after = outcome.state_after();
        ensure_transition(&record.run.status, state_after)?;

        let excerpt_for_messages = truncate_chars(&input.response_excerpt, MAX_ASSISTANT_HISTORY_CHARS);
        let response_non_empty = !input.response_excerpt.trim().is_empty();
        let request_id = input.model_request_id.as_str();
        let mut assistant_message_id: Option<String> = None;
        let mut tool_call_count = 0i64;
        let mut precommitted: Option<Value> = None;
        let mut pending_operations: Vec<PendingOperationInsert> = Vec::new();
        let mut native_completed = false;
        let mut new_summary = record.run.summary.clone();
        let mut error: Option<String> = None;
        let mut error_code: Option<String> = None;
        let mut new_plan: Option<String> = None;
        let mut new_plan_steps: Option<Vec<String>> = None;
        let mut plan_recorded = record.run.plan_recorded;
        let mut plan_recovery_failures = record.run.plan_recovery_failures;
        // Only failures in a row end a task, so a turn that worked starts the count again.
        let acted = matches!(
            outcome,
            DurableResponseOutcome::NativeToolCalls
                | DurableResponseOutcome::JsonToolAction
                | DurableResponseOutcome::JsonPlanAction
        );
        let mut non_final_failures = if acted { 0 } else { record.run.non_final_failures };
        let mut parse_failures = if acted { 0 } else { record.run.parse_failures };
        let tool_calls_used = record.run.tool_calls_used
            + i64::from(budget_increment)
            + native_plan.as_ref().map_or(0, |plan| plan.consumed);

        match outcome {
            DurableResponseOutcome::NativeToolCalls => {
                let plan = native_plan.as_ref().ok_or_else(|| {
                    CommandError::new("database_error", "Native batch plan is missing.")
                })?;
                let mut prior_call_counts =
                    prior_mutation_call_counts(transaction, &record.run.id)?;
                let normalized_calls = normalized_native_calls(&input);
                let calls_json = serde_json::to_string(normalized_calls)?;
                let assistant_id = insert_agent_message(
                    transaction,
                    &record.run.id,
                    attempt.model_turn_index,
                    "assistant",
                    &excerpt_for_messages,
                    false,
                    Some(&calls_json),
                    None,
                    None,
                    None,
                    None,
                    Some(request_id),
                    now,
                )?;
                assistant_message_id = Some(assistant_id);

                let mut precommitted_native = Map::new();
                let read_tool_context = if plan.calls.iter().any(|call| call.read_only_tool) {
                    Some(read_tool_project_context(transaction, &record)?)
                } else {
                    None
                };
                for (call, call_plan) in normalized_calls.iter().zip(plan.calls.iter()) {
                    if call.name == "plan"
                        && call_plan.budget_disposition == BUDGET_DISPOSITION_CONSUMED
                        && call_plan.error_code.is_empty()
                    {
                        let steps_valid = call
                            .arguments
                            .get("steps")
                            .and_then(Value::as_array)
                            .filter(|steps| {
                                !steps.is_empty()
                                    && steps.len() <= 12
                                    && steps.iter().all(|step| {
                                        step.as_str().is_some_and(|value| {
                                            let trimmed = value.trim();
                                            !trimmed.is_empty() && trimmed.chars().count() <= 300
                                        })
                                    })
                            })
                            .map(|steps| {
                                steps
                                    .iter()
                                    .filter_map(Value::as_str)
                                    .map(|value| value.trim().to_string())
                                    .collect::<Vec<_>>()
                            });
                        let result = if let Some(steps) = steps_valid {
                            plan_recorded = true;
                            plan_recovery_failures = 0;
                            new_plan = Some(serde_json::to_string(&steps)?);
                            new_plan_steps = Some(steps.clone());
                            tool_result_success_value(&format!(
                                "Plan recorded with {} steps.",
                                steps.len()
                            ))
                        } else {
                            tool_result_value(
                                "invalid_plan",
                                "Plan requires 1-12 non-empty steps.",
                                call_plan.budget_disposition,
                            )
                        };
                        let ok = result["ok"] == true;
                        let content = result["content"].as_str().unwrap_or("").to_string();
                        let error_code = result["errorCode"].as_str().unwrap_or("").to_string();
                        let error_message = result["error"].as_str().unwrap_or("").to_string();
                        let result_json = serde_json::to_string(&result)?;
                        let message_content = if ok {
                            content
                        } else {
                            tool_result_error_content(&error_code, &error_message)
                        };
                        insert_agent_message(
                            transaction,
                            &record.run.id,
                            attempt.model_turn_index,
                            "tool",
                            &message_content,
                            false,
                            None,
                            Some(&call.id),
                            Some(&call.name),
                            Some("final"),
                            Some(&result_json),
                            Some(request_id),
                            now,
                        )?;
                        precommitted_native.insert(call.id.clone(), result);
                        continue;
                    }
                    if call.name == finish_tool_name()
                        && normalized_calls.len() == 1
                        && call_plan.error_code.is_empty()
                    {
                        let summary = call
                            .arguments
                            .get("summary")
                            .and_then(Value::as_str)
                            .map(str::trim)
                            .filter(|value| !value.is_empty() && value.chars().count() <= 8_000)
                            .map(str::to_string);
                        let result = if let Some(summary) = summary {
                            native_completed = true;
                            new_summary = Some(summary.clone());
                            tool_result_success_value(&summary)
                        } else {
                            tool_result_value(
                                "invalid_finish",
                                "Finish requires a non-empty summary.",
                                call_plan.budget_disposition,
                            )
                        };
                        let ok = result["ok"] == true;
                        let content = result["content"].as_str().unwrap_or("").to_string();
                        let error_code = result["errorCode"].as_str().unwrap_or("").to_string();
                        let error_message = result["error"].as_str().unwrap_or("").to_string();
                        let result_json = serde_json::to_string(&result)?;
                        let message_content = if ok {
                            content
                        } else {
                            tool_result_error_content(&error_code, &error_message)
                        };
                        insert_agent_message(
                            transaction,
                            &record.run.id,
                            attempt.model_turn_index,
                            "tool",
                            &message_content,
                            false,
                            None,
                            Some(&call.id),
                            Some(&call.name),
                            Some("final"),
                            Some(&result_json),
                            Some(request_id),
                            now,
                        )?;
                        precommitted_native.insert(call.id.clone(), result);
                        continue;
                    }
                    if call_plan.read_only_tool && call_plan.error_code.is_empty() {
                        let result = execute_read_only_tool_in_commit(
                            transaction,
                            read_tool_context
                                .as_ref()
                                .expect("read-only tool context was prepared"),
                            &call.name,
                            &call.arguments,
                            call_plan.budget_disposition,
                        );
                        let ok = result["ok"] == true;
                        let content = result["content"].as_str().unwrap_or("").to_string();
                        let error_code = result["errorCode"].as_str().unwrap_or("").to_string();
                        let error_message = result["error"].as_str().unwrap_or("").to_string();
                        let result_json = serde_json::to_string(&result)?;
                        let message_content = if ok {
                            content
                        } else {
                            tool_result_error_content(&error_code, &error_message)
                        };
                        insert_agent_message(
                            transaction,
                            &record.run.id,
                            attempt.model_turn_index,
                            "tool",
                            &message_content,
                            false,
                            None,
                            Some(&call.id),
                            Some(&call.name),
                            Some("final"),
                            Some(&result_json),
                            Some(request_id),
                            now,
                        )?;
                        precommitted_native.insert(call.id.clone(), result);
                        continue;
                    }
                    if call_plan.file_operation {
                        if limits.require_plan && !plan_recorded {
                            let result = tool_result_value(
                                "plan_required",
                                "Call plan before staging file changes or proposing commands.",
                                call_plan.budget_disposition,
                            );
                            let result_json = serde_json::to_string(&result)?;
                            let content = tool_result_error_content(
                                "plan_required",
                                "Call plan before staging file changes or proposing commands.",
                            );
                            insert_agent_message(
                                transaction,
                                &record.run.id,
                                attempt.model_turn_index,
                                "tool",
                                &content,
                                false,
                                None,
                                Some(&call.id),
                                Some(&call.name),
                                Some("final"),
                                Some(&result_json),
                                Some(request_id),
                                now,
                            )?;
                            precommitted_native.insert(call.id.clone(), result);
                            continue;
                        }
                        let duplicate_key =
                            mutation_call_fingerprint(&call.name, &call.arguments).ok_or_else(
                                || {
                                    CommandError::new(
                                        "invalid_model_response",
                                        "A tool call could not be fingerprinted.",
                                    )
                                },
                            )?;
                        let prior_count = prior_call_counts
                            .get(&duplicate_key)
                            .copied()
                            .unwrap_or(0);
                        if prior_count >= limits.max_duplicate_tool_calls {
                            let result = tool_result_value(
                                "duplicate_tool_call",
                                "Duplicate tool call blocked by the configured limit.",
                                call_plan.budget_disposition,
                            );
                            let result_json = serde_json::to_string(&result)?;
                            let content = tool_result_error_content(
                                "duplicate_tool_call",
                                "Duplicate tool call blocked by the configured limit.",
                            );
                            insert_agent_message(
                                transaction,
                                &record.run.id,
                                attempt.model_turn_index,
                                "tool",
                                &content,
                                false,
                                None,
                                Some(&call.id),
                                Some(&call.name),
                                Some("final"),
                                Some(&result_json),
                                Some(request_id),
                                now,
                            )?;
                            precommitted_native.insert(call.id.clone(), result);
                            continue;
                        }
                        prior_call_counts.insert(duplicate_key, prior_count + 1);
                            let prepared_result = if is_command_tool(&call.name) {
                                let prepare = command_preparation(&call.name);
                                prepare(
                                    transaction,
                                    &record,
                                    &call.arguments,
                                    precomputed_command_fingerprint.as_ref(),
                                )
                                .map(|prepared| PendingOperationInsert::Command {
                                        origin_kind: "",
                                        tool_call_id: None,
                                        action_index: 0,
                                        prepared,
                                        result_message_id: String::new(),
                                    },
                                )
                            } else {
                                prepare_file_operation(
                                    transaction,
                                    &record,
                                    &call.name,
                                    &call.arguments,
                                )
                                .map(|prepared| PendingOperationInsert::File {
                                    origin_kind: "",
                                    tool_call_id: None,
                                    action_index: 0,
                                    prepared,
                                    result_message_id: String::new(),
                                })
                            };
                            match prepared_result {
                                Ok(PendingOperationInsert::File {
                                    prepared,
                                    ..
                                }) => {
                                    let result_message_id = insert_agent_message(
                                        transaction,
                                        &record.run.id,
                                        attempt.model_turn_index,
                                        "tool",
                                        "",
                                        false,
                                        None,
                                        Some(&call.id),
                                        Some(&call.name),
                                        Some("provisional"),
                                        None,
                                        Some(request_id),
                                        now,
                                    )?;
                                    pending_operations.push(PendingOperationInsert::File {
                                        origin_kind: "native_tool_call",
                                        tool_call_id: Some(call.id.clone()),
                                        action_index: 0,
                                        prepared,
                                        result_message_id,
                                    });
                                    continue;
                                }
                                Ok(PendingOperationInsert::Command {
                                    prepared,
                                    ..
                                }) => {
                                    let result_message_id = insert_agent_message(
                                        transaction,
                                        &record.run.id,
                                        attempt.model_turn_index,
                                        "tool",
                                        "",
                                        false,
                                        None,
                                        Some(&call.id),
                                        Some(&call.name),
                                        Some("provisional"),
                                        None,
                                        Some(request_id),
                                        now,
                                    )?;
                                    pending_operations.push(PendingOperationInsert::Command {
                                        origin_kind: "native_tool_call",
                                        tool_call_id: Some(call.id.clone()),
                                        action_index: 0,
                                        prepared,
                                        result_message_id,
                                    });
                                    continue;
                                }
                                Err(error) => {
                                    let result = tool_result_value(
                                        &error.code,
                                        &error.message,
                                        call_plan.budget_disposition,
                                    );
                                    let result_json = serde_json::to_string(&result)?;
                                    let content = tool_result_error_content(
                                        &error.code,
                                        &error.message,
                                    );
                                    insert_agent_message(
                                        transaction,
                                        &record.run.id,
                                        attempt.model_turn_index,
                                        "tool",
                                        &content,
                                        false,
                                        None,
                                        Some(&call.id),
                                        Some(&call.name),
                                        Some("final"),
                                        Some(&result_json),
                                        Some(request_id),
                                        now,
                                    )?;
                                    precommitted_native.insert(call.id.clone(), result);
                                    continue;
                                }
                            }
                    }

                    let result = tool_result_value(
                        &call_plan.error_code,
                        &call_plan.error_message,
                        call_plan.budget_disposition,
                    );
                    let result_json = serde_json::to_string(&result)?;
                    let content =
                        tool_result_error_content(&call_plan.error_code, &call_plan.error_message);
                    insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "tool",
                        &content,
                        false,
                        None,
                        Some(&call.id),
                        Some(&call.name),
                        Some("final"),
                        Some(&result_json),
                        Some(request_id),
                        now,
                    )?;
                    precommitted_native.insert(call.id.clone(), result);
                }
                tool_call_count = normalized_calls.len() as i64;
                if !precommitted_native.is_empty() {
                    precommitted = Some(json!({ "native": Value::Object(precommitted_native) }));
                }
            }
            DurableResponseOutcome::JsonToolAction => {
                let action = input.json_action.as_ref().ok_or_else(|| {
                    CommandError::new("invalid_model_response", "Missing JSON tool action.")
                })?;
                let tool_name = action.tool_name.as_deref().ok_or_else(|| {
                    CommandError::new("invalid_model_response", "Missing JSON tool name.")
                })?;
                let assistant_id = insert_agent_message(
                    transaction,
                    &record.run.id,
                    attempt.model_turn_index,
                    "assistant",
                    &excerpt_for_messages,
                    false,
                    None,
                    None,
                    None,
                    None,
                    None,
                    Some(request_id),
                    now,
                )?;
                assistant_message_id = Some(assistant_id);

                let supported_file_tool = matches!(
                    tool_name,
                    "create_file" | "edit_file" | "apply_patch" | "delete_file"
                );

                let is_mutation_tool = supported_file_tool || is_command_tool(tool_name);
                let prior_call_counts =
                    prior_mutation_call_counts(transaction, &record.run.id)?;
                let duplicate_result = if is_mutation_tool {
                    let tool_input = action.tool_input.as_ref().ok_or_else(|| {
                        CommandError::new(
                            "invalid_model_response",
                            "The JSON tool action input must be an object.",
                        )
                    })?;
                    let duplicate_key =
                        mutation_call_fingerprint(tool_name, tool_input).ok_or_else(|| {
                            CommandError::new(
                                "invalid_model_response",
                                "The JSON tool action could not be fingerprinted.",
                            )
                        })?;
                    let prior_count = prior_call_counts
                        .get(&duplicate_key)
                        .copied()
                        .unwrap_or(0);
                    (prior_count >= limits.max_duplicate_tool_calls).then(|| {
                        tool_result_value(
                            "duplicate_tool_call",
                            "Duplicate tool call blocked by the configured limit.",
                            BUDGET_DISPOSITION_CONSUMED,
                        )
                    })
                } else {
                    None
                };
                if is_mutation_tool && limits.require_plan && !record.run.plan_recorded {
                    let result = tool_result_value(
                        "plan_required",
                        "Call plan before staging file changes or proposing commands.",
                        BUDGET_DISPOSITION_CONSUMED,
                    );
                    let content = json_tool_error_content(
                        tool_name,
                        "plan_required",
                        "Call plan before staging file changes or proposing commands.",
                    );
                    insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "user",
                        &content,
                        true,
                        None,
                        None,
                        None,
                        None,
                        None,
                        Some(request_id),
                        now,
                    )?;
                    precommitted = Some(json!({
                        "json": {
                            "toolName": tool_name,
                            "toolInput": action.tool_input,
                            "result": result,
                        }
                    }));
                } else if let Some(result) = duplicate_result {
                    let message = "Duplicate tool call blocked by the configured limit.";
                    let content =
                        json_tool_error_content(tool_name, "duplicate_tool_call", message);
                    insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "user",
                        &content,
                        true,
                        None,
                        None,
                        None,
                        None,
                        None,
                        Some(request_id),
                        now,
                    )?;
                    precommitted = Some(json!({
                        "json": {
                            "toolName": tool_name,
                            "toolInput": action.tool_input,
                            "result": result,
                        }
                    }));
                } else if is_read_only_tool(tool_name) {
                    let tool_input = action.tool_input.as_ref().ok_or_else(|| {
                        CommandError::new(
                            "invalid_model_response",
                            "The JSON tool action input must be an object.",
                        )
                    })?;
                    let read_context = read_tool_project_context(transaction, &record)?;
                    let result = execute_read_only_tool_in_commit(
                        transaction,
                        &read_context,
                        tool_name,
                        tool_input,
                        BUDGET_DISPOSITION_CONSUMED,
                    );
                    let ok = result["ok"] == true;
                    let content = if ok {
                        result["content"].as_str().unwrap_or("").to_string()
                    } else {
                        let error_code = result["errorCode"].as_str().unwrap_or("invalid_arguments");
                        let error_message = result["error"].as_str().unwrap_or(
                            "The read-only tool request failed.",
                        );
                        json_tool_error_content(tool_name, error_code, error_message)
                    };
                    let result_json = serde_json::to_string(&result)?;
                    insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "user",
                        &content,
                        true,
                        None,
                        None,
                        None,
                        Some("final"),
                        Some(&result_json),
                        Some(request_id),
                        now,
                    )?;
                    precommitted = Some(json!({
                        "json": {
                            "toolName": tool_name,
                            "toolInput": action.tool_input,
                            "result": result,
                        }
                    }));
                } else if is_command_tool(tool_name) {
                    let tool_input = action.tool_input.as_ref().ok_or_else(|| {
                        CommandError::new(
                            "invalid_model_response",
                            "The JSON tool action input must be an object.",
                        )
                    })?;
                    let prepare = command_preparation(tool_name);
                    match prepare(
                        transaction,
                        &record,
                        tool_input,
                        precomputed_command_fingerprint.as_ref(),
                    ) {
                        Ok(prepared) => {
                            let result_message_id = insert_agent_message(
                                transaction,
                                &record.run.id,
                                attempt.model_turn_index,
                                "user",
                                "",
                                true,
                                None,
                                None,
                                None,
                                Some("provisional"),
                                None,
                                Some(request_id),
                                now,
                            )?;
                            pending_operations.push(PendingOperationInsert::Command {
                                origin_kind: "json_fallback_action",
                                tool_call_id: None,
                                action_index: 0,
                                prepared,
                                result_message_id,
                            });
                        }
                        Err(error) => {
                            let result = tool_result_value(
                                &error.code,
                                &error.message,
                                BUDGET_DISPOSITION_CONSUMED,
                            );
                            let content = json_tool_error_content(
                                tool_name,
                                &error.code,
                                &error.message,
                            );
                            insert_agent_message(
                                transaction,
                                &record.run.id,
                                attempt.model_turn_index,
                                "user",
                                &content,
                                true,
                                None,
                                None,
                                None,
                                None,
                                None,
                                Some(request_id),
                                now,
                            )?;
                            precommitted = Some(json!({
                                "json": {
                                    "toolName": tool_name,
                                    "toolInput": action.tool_input,
                                    "result": result,
                                }
                            }));
                        }
                    }
                } else if supported_file_tool {
                    let tool_input = action.tool_input.as_ref().ok_or_else(|| {
                        CommandError::new(
                            "invalid_model_response",
                            "The JSON tool action input must be an object.",
                        )
                    })?;
                    match prepare_file_operation(transaction, &record, tool_name, tool_input) {
                        Ok(prepared) => {
                            let result_message_id = insert_agent_message(
                                transaction,
                                &record.run.id,
                                attempt.model_turn_index,
                                "user",
                                "",
                                true,
                                None,
                                None,
                                None,
                                Some("provisional"),
                                None,
                                Some(request_id),
                                now,
                            )?;
                            pending_operations.push(PendingOperationInsert::File {
                                origin_kind: "json_fallback_action",
                                tool_call_id: None,
                                action_index: 0,
                                prepared,
                                result_message_id,
                            });
                        }
                        Err(error) => {
                            let result = tool_result_value(
                                &error.code,
                                &error.message,
                                BUDGET_DISPOSITION_CONSUMED,
                            );
                            let content = json_tool_error_content(
                                tool_name,
                                &error.code,
                                &error.message,
                            );
                            insert_agent_message(
                                transaction,
                                &record.run.id,
                                attempt.model_turn_index,
                                "user",
                                &content,
                                true,
                                None,
                                None,
                                None,
                                None,
                                None,
                                Some(request_id),
                                now,
                            )?;
                            precommitted = Some(json!({
                                "json": {
                                    "toolName": tool_name,
                                    "toolInput": action.tool_input,
                                    "result": result,
                                }
                            }));
                        }
                    }
                } else {
                    let (error_code_value, error_message, result) = if is_mutating_tool(tool_name) {
                        (
                            DURABLE_MUTATION_ERROR_CODE,
                            DURABLE_MUTATION_ERROR_MESSAGE,
                            fail_closed_result_value(),
                        )
                    } else {
                        (
                            DURABLE_NATIVE_TOOL_ERROR_CODE,
                            DURABLE_NATIVE_TOOL_ERROR_MESSAGE,
                            unsupported_native_tool_result_value(),
                        )
                    };
                    let content =
                        json_tool_error_content(tool_name, error_code_value, error_message);
                    insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "user",
                        &content,
                        true,
                        None,
                        None,
                        None,
                        None,
                        None,
                        Some(request_id),
                        now,
                    )?;
                    precommitted = Some(json!({
                        "json": {
                            "toolName": tool_name,
                            "toolInput": action.tool_input,
                            "result": result,
                        }
                    }));
                }
            }
            DurableResponseOutcome::JsonPlanAction => {
                let action = input.json_action.as_ref().ok_or_else(|| {
                    CommandError::new("invalid_model_response", "Missing JSON plan action.")
                })?;
                let normalized_steps: Vec<String> = action
                    .plan_steps
                    .as_ref()
                    .ok_or_else(|| {
                        CommandError::new("invalid_model_response", "Missing JSON plan steps.")
                    })?
                    .iter()
                    .map(|step| step.trim().to_string())
                    .collect();
                let assistant_id = insert_agent_message(
                    transaction,
                    &record.run.id,
                    attempt.model_turn_index,
                    "assistant",
                    &excerpt_for_messages,
                    false,
                    None,
                    None,
                    None,
                    None,
                    None,
                    Some(request_id),
                    now,
                )?;
                assistant_message_id = Some(assistant_id);
                insert_agent_message(
                    transaction,
                    &record.run.id,
                    attempt.model_turn_index,
                    "user",
                    "Plan recorded. Continue with the next single tool action or finish.",
                    true,
                    None,
                    None,
                    None,
                    None,
                    None,
                    Some(request_id),
                    now,
                )?;
                new_plan = Some(serde_json::to_string(&normalized_steps)?);
                new_plan_steps = Some(normalized_steps);
                plan_recorded = true;
                plan_recovery_failures = 0;
            }
            DurableResponseOutcome::JsonFinishAction => {
                let action = input.json_action.as_ref().ok_or_else(|| {
                    CommandError::new("invalid_model_response", "Missing JSON finish action.")
                })?;
                new_summary = action.summary.as_deref().map(str::trim).map(str::to_string);
            }
            DurableResponseOutcome::NativeNonFinalContinuation => {
                non_final_failures += 1;
                if response_non_empty {
                    let assistant_id = insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "assistant",
                        &excerpt_for_messages,
                        false,
                        None,
                        None,
                        None,
                        None,
                        None,
                        Some(request_id),
                        now,
                    )?;
                    assistant_message_id = Some(assistant_id);
                }
                // Without this the next request would repeat the one that was just cut off.
                if response_non_empty || input.cut_off {
                    insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "user",
                        if input.cut_off {
                            "Your previous response was cut off at the length limit, and nothing in it was run. Continue with a smaller step: call one tool, and write a long file in several parts."
                        } else {
                            "Your previous response was not a final answer and did not call a tool or finish. Continue by calling a tool or finish."
                        },
                        true,
                        None,
                        None,
                        None,
                        None,
                        None,
                        Some(request_id),
                        now,
                    )?;
                }
            }
            DurableResponseOutcome::NativeNonFinalFailure => {
                non_final_failures += 1;
                error = Some(if input.cut_off {
                    "The model's answers kept stopping at their length limit. Start a new task with a smaller goal, or choose a model that can write longer answers."
                        .to_string()
                } else if response_non_empty {
                    "The model returned a non-final response without tool calls or a finish call."
                        .to_string()
                } else {
                    "The model returned an empty response without tool calls or a finish call."
                        .to_string()
                });
                error_code = Some(
                    if input.cut_off {
                        "answer_cut_off"
                    } else {
                        "non_final_response"
                    }
                    .to_string(),
                );
            }
            DurableResponseOutcome::JsonParseContinuation => {
                parse_failures += 1;
                let parse_error = input.parse_error.as_deref().unwrap_or("Invalid agent action.");
                if response_non_empty {
                    let assistant_id = insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "assistant",
                        &excerpt_for_messages,
                        false,
                        None,
                        None,
                        None,
                        None,
                        None,
                        Some(request_id),
                        now,
                    )?;
                    assistant_message_id = Some(assistant_id);
                    let correction = format!(
                        "The previous response was invalid: {parse_error} Return exactly one JSON action."
                    );
                    insert_agent_message(
                        transaction,
                        &record.run.id,
                        attempt.model_turn_index,
                        "user",
                        &correction,
                        true,
                        None,
                        None,
                        None,
                        None,
                        None,
                        Some(request_id),
                        now,
                    )?;
                }
            }
            DurableResponseOutcome::JsonParseFailure => {
                parse_failures += 1;
                error = input.parse_error.clone();
                error_code = Some("invalid_agent_action".to_string());
            }
        }

        if native_completed {
            state_after = "completed";
            ensure_transition(&record.run.status, state_after)?;
        }

        let steps_used = record.run.steps_used + 1;
        let new_version = record.run.run_version + 1;
        let response_payload = json!({
            "outcome": outcome.as_str(),
            "text": excerpt_for_messages,
        });
        let response_payload_json = serde_json::to_string(&response_payload)?;
        let updated_attempt = transaction.execute(
            "UPDATE agent_model_requests
             SET status = 'succeeded', provider_request_id = ?1, response_json = ?2,
                 error_code = NULL, error_message = NULL, finished_at = ?3
             WHERE id = ?4 AND run_id = ?5 AND status = 'in_flight'",
            params![
                input.provider_request_id,
                response_payload_json,
                now,
                attempt.id,
                record.run.id
            ],
        )?;
        if updated_attempt != 1 {
            return Err(CommandError::new(
                "model_attempt_not_in_flight",
                "The model request attempt changed before commit.",
            ));
        }

        let precommitted_json = precommitted
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;
        let excerpt_for_checkpoint =
            truncate_chars(&input.response_excerpt, MAX_ASSISTANT_HISTORY_CHARS);
        transaction.execute(
            "INSERT INTO agent_checkpoints (
                run_id, seq, checkpoint_kind, model_turn_index, model_request_id,
                assistant_message_id, response_outcome, state_after, tool_call_count,
                response_excerpt, error_code, precommitted_results_json, created_at
             ) VALUES (?1, ?2, 'model_response', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                record.run.id,
                checkpoint_seq,
                attempt.model_turn_index,
                attempt.id,
                assistant_message_id,
                outcome.as_str(),
                state_after,
                tool_call_count,
                excerpt_for_checkpoint,
                error_code,
                precommitted_json,
                now
            ],
        )?;

        let has_pending_operations = !pending_operations.is_empty();
        for pending in pending_operations {
            match pending {
                PendingOperationInsert::File {
                    origin_kind,
                    tool_call_id,
                    action_index,
                    prepared,
                    result_message_id,
                } => {
                    insert_operation(
                        transaction,
                        &record.run.id,
                        request_id,
                        checkpoint_seq,
                        attempt.model_turn_index,
                        origin_kind,
                        tool_call_id.as_deref(),
                        action_index,
                        &prepared,
                        &result_message_id,
                        now,
                    )?;
                }
                PendingOperationInsert::Command {
                    origin_kind,
                    tool_call_id,
                    action_index,
                    prepared,
                    result_message_id,
                } => {
                    insert_command_operation(
                        transaction,
                        &record.run.id,
                        request_id,
                        checkpoint_seq,
                        attempt.model_turn_index,
                        origin_kind,
                        tool_call_id.as_deref(),
                        action_index,
                        &prepared,
                        &result_message_id,
                        now,
                    )?;
                }
            }
        }

        let next_run_status = if has_pending_operations {
            "awaiting_approval"
        } else {
            state_after
        };
        ensure_transition(&record.run.status, next_run_status)?;
        let terminal = matches!(next_run_status, "completed" | "failed");
        let clear_lease = terminal || next_run_status == "awaiting_approval";
        let final_error = if next_run_status == "failed" {
            Some(error.unwrap_or_else(|| "The model response failed.".to_string()))
        } else {
            None
        };
        let final_error_code = if next_run_status == "failed" {
            error_code
        } else {
            None
        };
        let existing_plan = record
            .run
            .plan
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;
        let next_plan = new_plan.or(existing_plan);
        let lease_owner = if clear_lease {
            None
        } else {
            record.run.lease_owner.clone()
        };
        let lease_expires_at = if clear_lease {
            None
        } else {
            record.run.lease_expires_at
        };
        let summary_for_update = if outcome == DurableResponseOutcome::JsonFinishAction
            || native_completed
        {
            new_summary
        } else {
            record.run.summary.clone()
        };
        let finish_commit = (outcome == DurableResponseOutcome::JsonFinishAction || native_completed)
            && next_run_status == "completed";
        let mut completion_assessment: Option<CompletionAssessment> = None;
        if finish_commit {
            if run_has_unresolved_work(transaction, &record.run.id)? {
                return Err(CommandError::new(
                    "run_unresolved_operations",
                    "The durable run cannot finish while file operations or commands are unresolved.",
                ));
            }
            let loaded = load_run_verification(
                transaction,
                &record.run.id,
                precomputed_finish_fingerprint.as_deref(),
            )?;
            let assessment = assess_completion(&CompletionInput {
                reported_summary: summary_for_update.clone().unwrap_or_default(),
                assessed_at: now,
                run_version: new_version,
                checkpoint_seq,
                current_fingerprint: precomputed_finish_fingerprint.clone(),
                operations: loaded.operations,
                commands: loaded.commands,
            });
            completion_assessment = Some(assessment);
        }

        let updated_run = transaction.execute(
            "UPDATE agent_runs
             SET status = ?1, summary = ?2, error = ?3, error_code = ?4,
                 lease_owner = ?5, lease_expires_at = ?6, run_version = ?7,
                 checkpoint_seq = ?8, plan_json = ?9, plan_recorded = ?10,
                 plan_recovery_failures = ?11, non_final_failures = ?12,
                 parse_failures = ?13, tool_calls_used = ?14, steps_used = ?15,
                 updated_at = ?16
             WHERE id = ?17 AND workflow_kind = 'durable' AND run_version = ?18",
            params![
                next_run_status,
                summary_for_update,
                final_error,
                final_error_code,
                lease_owner,
                lease_expires_at,
                new_version,
                checkpoint_seq,
                next_plan,
                if plan_recorded { 1 } else { 0 },
                plan_recovery_failures,
                non_final_failures,
                parse_failures,
                tool_calls_used,
                steps_used,
                now,
                record.run.id,
                record.run.run_version
            ],
        )?;
        if updated_run != 1 {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before the response checkpoint was committed.",
            ));
        }

        let event_payload = json!({
            "attemptId": attempt.id,
            "checkpointSeq": checkpoint_seq,
            "responseOutcome": outcome.as_str(),
            "cutOff": input.cut_off,
            "stateAfter": state_after,
            "runStatus": next_run_status,
            "errorCode": final_error_code,
        });
        insert_state_event(
            transaction,
            &record.run.id,
            new_version,
            "model_response_committed",
            Some(&event_payload),
            now,
        )?;

        if let Some(steps) = new_plan_steps.as_ref() {
            let prior_plan_events: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM agent_state_events
                 WHERE run_id = ?1 AND event_kind = 'plan_recorded'",
                params![&record.run.id],
                |row| row.get(0),
            )?;
            let plan_event_payload = json!({
                "steps": steps,
                "revision": prior_plan_events + 1,
                "replaced": record.run.plan_recorded
                    || record.run.plan.is_some()
                    || prior_plan_events > 0,
            });
            insert_state_event(
                transaction,
                &record.run.id,
                new_version,
                "plan_recorded",
                Some(&plan_event_payload),
                now,
            )?;
        }

        if let Some(assessment) = completion_assessment.as_ref() {
            let completion_payload = serde_json::to_value(assessment)?;
            insert_state_event(
                transaction,
                &record.run.id,
                new_version,
                "run_completion_assessed",
                Some(&completion_payload),
                now,
            )?;
        }

        let updated_run_record = require_run_record(transaction, &record.run.id)?;
        let updated_attempt = find_attempt(transaction, &attempt.id)?.ok_or_else(|| {
            CommandError::new("database_error", "The model attempt was not persisted.")
        })?;
        let checkpoint = find_checkpoint_by_request(transaction, &attempt.id)?.ok_or_else(|| {
            CommandError::new("database_error", "The checkpoint was not persisted.")
        })?;
        let lease_token = if clear_lease {
            None
        } else {
            Some(LeaseToken {
                run_id: record.run.id.clone(),
                lease_owner: input.token.lease_owner.clone(),
                lease_epoch: input.token.lease_epoch,
                run_version: new_version,
                lease_expires_at: updated_run_record.run.lease_expires_at.ok_or_else(|| {
                    CommandError::new("lease_lost", "The durable run lease is missing.")
                })?,
            })
        };

        Ok(DurableCommitResult {
            run: updated_run_record.run,
            attempt: updated_attempt,
            checkpoint,
            lease_token,
            precommitted_results: precommitted,
        })
    })
}

#[tauri::command]
pub fn commit_model_response(
    state: tauri::State<'_, crate::AppState>,
    input: CommitModelResponseInput,
) -> CommandResult<DurableCommitResult> {
    commit_model_response_in_db(&state.db, input)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableToolCallConsumption {
    pub run: DurableAgentRun,
    pub lease_token: LeaseToken,
}

pub fn consume_durable_tool_call_in_db(
    database: &Database,
    token: &LeaseToken,
    model_request_id: &str,
    tool_call_id: &str,
) -> CommandResult<DurableToolCallConsumption> {
    database.with_connection(|connection| {
        let record = require_run_record(connection, &token.run_id)?;
        let latest = latest_checkpoint(connection, &record.run.id)?.ok_or_else(|| {
            CommandError::new(
                "tool_call_not_found",
                "The durable run has no committed model response.",
            )
        })?;
        if latest.model_request_id != model_request_id {
            return Err(CommandError::new(
                "tool_call_not_in_latest_checkpoint",
                "The tool call does not belong to the latest committed model response.",
            ));
        }

        let result_row: Option<(String, Option<String>)> = connection
            .query_row(
                "SELECT result_state, result_json FROM agent_messages
                 WHERE run_id = ?1 AND role = 'tool' AND tool_call_id = ?2
                   AND model_request_id = ?3",
                params![record.run.id, tool_call_id, model_request_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let (result_state, result_json) = result_row.ok_or_else(|| {
            CommandError::new(
                "tool_call_not_found",
                "The native tool call was not found for this model response.",
            )
        })?;
        if result_state != "final" {
            return Err(CommandError::new(
                "tool_results_incomplete",
                "The native tool call does not have a final accounting result.",
            ));
        }
        let result: Value = serde_json::from_str(result_json.as_deref().unwrap_or("null"))
            .map_err(|_| {
                CommandError::new(
                    "history_incomplete",
                    "The stored native tool result is invalid.",
                )
            })?;
        let disposition = result
            .get("budgetDisposition")
            .and_then(Value::as_str)
            .unwrap_or("");
        if disposition != BUDGET_DISPOSITION_CONSUMED {
            let error_code = result
                .get("errorCode")
                .and_then(Value::as_str)
                .unwrap_or("tool_call_not_consumed");
            let error_message = result
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("The native tool call did not consume tool-call budget.");
            return Err(CommandError::new(error_code, error_message));
        }

        validate_lease(connection, token, now_millis(), true)?;
        if record.run.status != "executing_tools" {
            return Err(CommandError::new(
                "invalid_durable_state",
                "The durable run is no longer executing tools.",
            ));
        }

        Ok(DurableToolCallConsumption {
            run: record.run,
            lease_token: token.clone(),
        })
    })
}

#[tauri::command]
pub fn consume_durable_tool_call(
    state: tauri::State<'_, crate::AppState>,
    token: LeaseToken,
    model_request_id: String,
    tool_call_id: String,
) -> CommandResult<DurableToolCallConsumption> {
    consume_durable_tool_call_in_db(&state.db, &token, &model_request_id, &tool_call_id)
}

pub(crate) fn finalize_provisional_results(
    transaction: &Transaction<'_>,
    run_id: &str,
    now: i64,
    reason: &str,
) -> CommandResult<usize> {
    let content = format!("Error: [not_executed] {reason}");
    let result = json!({
        "ok": false,
        "content": "",
        "errorCode": "not_executed",
        "error": reason,
    });
    let result_json = serde_json::to_string(&result)?;
    let updated = transaction.execute(
        "UPDATE agent_messages
         SET content = ?1, result_state = 'final', result_json = ?2, updated_at = ?3
         WHERE run_id = ?4 AND result_state = 'provisional'
           AND NOT EXISTS (
               SELECT 1 FROM agent_pending_operations op
               WHERE op.result_message_id = agent_messages.id
           )
           AND NOT EXISTS (
               SELECT 1 FROM agent_command_operations cmd
               WHERE cmd.result_message_id = agent_messages.id
           )",
        params![content, result_json, now, run_id],
    )?;
    Ok(updated)
}

pub fn fail_model_request_in_db(
    database: &Database,
    token: &LeaseToken,
    model_request_id: &str,
    error_code: Option<String>,
    error_message: String,
) -> CommandResult<DurableAgentRun> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let record = validate_lease(transaction, token, now, true)?;
        if record.run.status != "executing_model" {
            return Err(CommandError::new(
                "invalid_durable_state",
                "Only an executing model turn can fail a model request.",
            ));
        }

        let attempt = find_attempt(transaction, model_request_id)?.ok_or_else(|| {
            CommandError::new(
                "model_attempt_not_found",
                "The model request attempt no longer exists.",
            )
        })?;
        if attempt.run_id != record.run.id || attempt.status != "in_flight" {
            return Err(CommandError::new(
                "model_attempt_not_in_flight",
                "The model request attempt is not in flight for this run.",
            ));
        }

        let code = error_code.unwrap_or_else(|| "model_request_failed".to_string());
        let message = if error_message.trim().is_empty() {
            "The model request failed.".to_string()
        } else {
            error_message.chars().take(2_000).collect()
        };
        transaction.execute(
            "UPDATE agent_model_requests
             SET status = 'failed', error_code = ?1, error_message = ?2, finished_at = ?3
             WHERE id = ?4 AND run_id = ?5 AND status = 'in_flight'",
            params![code, message, now, attempt.id, record.run.id],
        )?;
        finalize_provisional_results(
            transaction,
            &record.run.id,
            now,
            "Tool call was not executed before the model request stopped.",
        )?;

        let version = record.run.run_version + 1;
        ensure_transition(&record.run.status, "failed")?;
        transaction.execute(
            "UPDATE agent_runs
             SET status = 'failed', error = ?1, error_code = ?2,
                 lease_owner = NULL, lease_expires_at = NULL, run_version = ?3,
                 updated_at = ?4
             WHERE id = ?5 AND workflow_kind = 'durable' AND run_version = ?6",
            params![
                message,
                code,
                version,
                now,
                record.run.id,
                record.run.run_version
            ],
        )?;
        let payload = json!({
            "attemptId": attempt.id,
            "errorCode": code,
        });
        insert_state_event(
            transaction,
            &record.run.id,
            version,
            "model_request_failed",
            Some(&payload),
            now,
        )?;

        Ok(require_run_record(transaction, &record.run.id)?.run)
    })
}

pub fn suspend_model_request_in_db(
    database: &Database,
    token: &LeaseToken,
    model_request_id: &str,
    error_code: Option<String>,
    error_message: String,
) -> CommandResult<DurableAgentRun> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let record = validate_lease(transaction, token, now, true)?;
        if record.run.status != "executing_model" {
            return Err(CommandError::new(
                "invalid_durable_state",
                "Only an executing model turn can be suspended.",
            ));
        }
        let attempt = find_attempt(transaction, model_request_id)?.ok_or_else(|| {
            CommandError::new(
                "model_attempt_not_found",
                "The model request attempt no longer exists.",
            )
        })?;
        if attempt.run_id != record.run.id || attempt.status != "in_flight" {
            return Err(CommandError::new(
                "model_attempt_not_in_flight",
                "The model request attempt is not in flight for this run.",
            ));
        }
        let code = error_code.unwrap_or_else(|| "model_request_failed".to_string());
        let message = if error_message.trim().is_empty() {
            "The model request failed and can be explicitly retried.".to_string()
        } else {
            error_message.chars().take(2_000).collect()
        };
        transaction.execute(
            "UPDATE agent_model_requests
             SET status = 'failed', error_code = ?1, error_message = ?2, finished_at = ?3
             WHERE id = ?4 AND run_id = ?5 AND status = 'in_flight'",
            params![code, message, now, attempt.id, record.run.id],
        )?;
        finalize_provisional_results(
            transaction,
            &record.run.id,
            now,
            "Tool call was not executed before the model request stopped.",
        )?;
        let version = record.run.run_version + 1;
        ensure_transition(&record.run.status, "interrupted")?;
        transaction.execute(
            "UPDATE agent_runs
             SET status = 'interrupted', error = ?1, error_code = ?2,
                 lease_owner = NULL, lease_expires_at = NULL, run_version = ?3,
                 updated_at = ?4
             WHERE id = ?5 AND workflow_kind = 'durable' AND run_version = ?6",
            params![
                message,
                code,
                version,
                now,
                record.run.id,
                record.run.run_version
            ],
        )?;
        let payload = json!({
            "attemptId": attempt.id,
            "errorCode": code,
            "recoverable": true,
        });
        insert_state_event(
            transaction,
            &record.run.id,
            version,
            "model_request_suspended",
            Some(&payload),
            now,
        )?;
        Ok(require_run_record(transaction, &record.run.id)?.run)
    })
}

#[tauri::command]
pub fn suspend_agent_model_request(
    state: tauri::State<'_, crate::AppState>,
    token: LeaseToken,
    model_request_id: String,
    error_code: Option<String>,
    error_message: String,
) -> CommandResult<DurableAgentRun> {
    suspend_model_request_in_db(
        &state.db,
        &token,
        &model_request_id,
        error_code,
        error_message,
    )
}

#[tauri::command]
pub fn fail_model_request(
    state: tauri::State<'_, crate::AppState>,
    token: LeaseToken,
    model_request_id: String,
    error_code: Option<String>,
    error_message: String,
) -> CommandResult<DurableAgentRun> {
    fail_model_request_in_db(
        &state.db,
        &token,
        &model_request_id,
        error_code,
        error_message,
    )
}

pub fn ensure_legacy_agent_run_allowed(connection: &Connection, run_id: &str) -> CommandResult<()> {
    let workflow_kind: Option<String> = connection
        .query_row(
            "SELECT workflow_kind FROM agent_runs WHERE id = ?1",
            params![run_id],
            |row| row.get(0),
        )
        .optional()?;

    if workflow_kind.as_deref() == Some("durable") {
        return Err(CommandError::new(
            LEGACY_DURABLE_GUARD_CODE,
            "Legacy agent IPC cannot mutate a durable agent run.",
        ));
    }

    Ok(())
}

pub fn ensure_legacy_staged_change_allowed(
    connection: &Connection,
    staged_change_id: &str,
) -> CommandResult<()> {
    let run_id: Option<Option<String>> = connection
        .query_row(
            "SELECT agent_run_id FROM staged_changes WHERE id = ?1",
            params![staged_change_id],
            |row| row.get(0),
        )
        .optional()?;

    if let Some(Some(run_id)) = run_id.as_ref() {
        ensure_legacy_agent_run_allowed(connection, run_id)?;
    }

    if run_id.is_some() {
        let operation_link: Option<i64> = connection
            .query_row(
                "SELECT 1 FROM agent_pending_operations
                 WHERE staged_change_id = ?1 LIMIT 1",
                params![staged_change_id],
                |row| row.get(0),
            )
            .optional()?;
        if operation_link.is_some() {
            return Err(CommandError::new(
                LEGACY_DURABLE_GUARD_CODE,
                "Legacy staging IPC cannot mutate a staged change linked to a durable operation.",
            ));
        }
    }

    Ok(())
}

pub fn ensure_legacy_command_allowed(
    connection: &Connection,
    command_id: &str,
) -> CommandResult<()> {
    let run_id: Option<Option<String>> = connection
        .query_row(
            "SELECT agent_run_id FROM command_runs WHERE id = ?1",
            params![command_id],
            |row| row.get(0),
        )
        .optional()?;

    if let Some(Some(run_id)) = run_id {
        ensure_legacy_agent_run_allowed(connection, &run_id)?;
    }

    Ok(())
}

pub fn freeze_runs_for_archived_chat(
    connection: &Connection,
    chat_id: &str,
    event_kind: &str,
    now: i64,
) -> CommandResult<usize> {
    let mut statement = connection.prepare(
        "SELECT id, run_version, status FROM agent_runs
         WHERE chat_id = ?1 AND workflow_kind = 'durable'
           AND status NOT IN ('completed', 'failed', 'cancelled')",
    )?;
    let runs: Vec<(String, i64, String)> = statement
        .query_map(params![chat_id], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let mut changed = 0usize;
    for (run_id, run_version, _status) in runs {
        let next_version = run_version + 1;
        let updated = connection.execute(
            "UPDATE agent_runs
             SET cancel_requested_at = COALESCE(cancel_requested_at, ?1),
                 lease_owner = NULL, lease_expires_at = NULL,
                 run_version = ?2, updated_at = ?1
             WHERE id = ?3 AND workflow_kind = 'durable' AND run_version = ?4",
            params![now, next_version, run_id, run_version],
        )?;
        if updated == 1 {
            let payload = json!({
                "chatId": chat_id,
                "eventKind": event_kind,
            });
            insert_state_event(
                connection,
                &run_id,
                next_version,
                event_kind,
                Some(&payload),
                now,
            )?;
            changed += 1;
        }
    }

    Ok(changed)
}

pub fn cancel_durable_run_in_db(
    database: &Database,
    run_id: &str,
    expected_run_version: i64,
) -> CommandResult<DurableAgentRun> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let record = require_run_record(transaction, run_id)?;
        ensure_active_record(&record)?;
        match record.run.status.as_str() {
            "completed" | "failed" | "cancelled" => return Ok(record.run),
            _ => {}
        }
        if record.run.run_version != expected_run_version {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before cancellation was requested.",
            ));
        }
        ensure_transition(&record.run.status, "cancelled")?;

        let approved_cancelled = crate::durable_operations::cancel_approved_unexecuted_for_run(
            transaction,
            run_id,
            now,
        )?;
        let in_flight_ids: Vec<String> = {
            let mut statement = transaction.prepare(
                "SELECT id FROM agent_model_requests
                 WHERE run_id = ?1 AND status = 'in_flight'",
            )?;
            let rows = statement.query_map(params![run_id], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        let next_version = record.run.run_version + 1;
        for attempt_id in &in_flight_ids {
            transaction.execute(
                "UPDATE agent_model_requests
                 SET status = 'unknown', error_code = 'model_request_outcome_unknown',
                     error_message = 'The run was cancelled while this model request was in flight; the provider outcome is unknown.',
                     finished_at = ?1
                 WHERE id = ?2 AND run_id = ?3 AND status = 'in_flight'",
                params![now, attempt_id, run_id],
            )?;
            insert_state_event(
                transaction,
                run_id,
                next_version,
                "model_request_marked_unknown",
                Some(&json!({ "attemptId": attempt_id, "reason": "run_cancelled" })),
                now,
            )?;
        }
        let finalized = finalize_provisional_results(
            transaction,
            run_id,
            now,
            "Tool call was not executed because the run was cancelled.",
        )?;
        let updated = transaction.execute(
            "UPDATE agent_runs
             SET status = 'cancelled', error = ?1, error_code = 'run_cancelled',
                 cancel_requested_at = COALESCE(cancel_requested_at, ?2),
                 lease_owner = NULL, lease_expires_at = NULL,
                 run_version = ?3, updated_at = ?2
             WHERE id = ?4 AND workflow_kind = 'durable' AND run_version = ?5",
            params![
                "The durable run was cancelled.",
                now,
                next_version,
                run_id,
                record.run.run_version
            ],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before cancellation committed.",
            ));
        }
        insert_state_event(
            transaction,
            run_id,
            next_version,
            "run_cancelled",
            Some(&json!({
                "fromStatus": record.run.status,
                "unknownAttempts": in_flight_ids.len(),
                "cancelledApprovedOperations": approved_cancelled,
                "finalizedProvisionalResults": finalized,
            })),
            now,
        )?;
        Ok(require_run_record(transaction, run_id)?.run)
    })
}

#[tauri::command]
pub fn cancel_agent_run(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
    expected_run_version: i64,
) -> CommandResult<DurableAgentRun> {
    cancel_durable_run_in_db(&state.db, &run_id, expected_run_version)
}

pub fn recover_durable_run_in_db(
    database: &Database,
    run_id: &str,
    token: Option<LeaseToken>,
) -> CommandResult<DurableAgentRun> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let record = require_run_record(transaction, run_id)?;
        ensure_active_record(&record)?;
        let status = record.run.status.clone();
        if matches!(status.as_str(), "completed" | "failed" | "cancelled") {
            return Ok(record.run);
        }

        let caller_owns_lease = token.as_ref().is_some_and(|candidate| {
            candidate.run_id == run_id
                && record.run.lease_owner.as_deref() == Some(candidate.lease_owner.as_str())
                && record.run.lease_epoch == candidate.lease_epoch
        });
        let lease_active = record.run.lease_owner.is_some()
            && record
                .run
                .lease_expires_at
                .is_some_and(|expires_at| expires_at > now);
        if lease_active && !caller_owns_lease {
            return Ok(record.run);
        }

        let in_flight_ids: Vec<String> = {
            let mut statement = transaction.prepare(
                "SELECT id FROM agent_model_requests
                 WHERE run_id = ?1 AND status = 'in_flight'",
            )?;
            let rows = statement.query_map(params![run_id], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        let active_in_progress = matches!(
            status.as_str(),
            "planning" | "executing_model" | "executing_tools" | "resuming"
        );
        let stale_lease = record.run.lease_owner.is_some() || record.run.lease_expires_at.is_some();
        if !active_in_progress && status != "interrupted" && in_flight_ids.is_empty() {
            if stale_lease && (caller_owns_lease || !lease_active) {
                let next_version = record.run.run_version + 1;
                let updated = transaction.execute(
                    "UPDATE agent_runs
                     SET lease_owner = NULL, lease_expires_at = NULL,
                         run_version = ?1, updated_at = ?2
                     WHERE id = ?3 AND workflow_kind = 'durable' AND run_version = ?4",
                    params![next_version, now, run_id, record.run.run_version],
                )?;
                if updated != 1 {
                    return Err(CommandError::new(
                        "stale_run_version",
                        "The durable run changed before stale lease cleanup.",
                    ));
                }
                insert_state_event(
                    transaction,
                    run_id,
                    next_version,
                    "stale_lease_cleared",
                    Some(&json!({ "fromStatus": status })),
                    now,
                )?;
                return Ok(require_run_record(transaction, run_id)?.run);
            }
            return Ok(record.run);
        }
        if status == "interrupted" && in_flight_ids.is_empty() && !stale_lease {
            return Ok(record.run);
        }

        let next_version = record.run.run_version + 1;
        for attempt_id in &in_flight_ids {
            transaction.execute(
                "UPDATE agent_model_requests
                 SET status = 'unknown', error_code = 'model_request_outcome_unknown',
                     error_message = 'The model request outcome is unknown after in-session recovery.',
                     finished_at = ?1
                 WHERE id = ?2 AND run_id = ?3 AND status = 'in_flight'",
                params![now, attempt_id, run_id],
            )?;
            insert_state_event(
                transaction,
                run_id,
                next_version,
                "model_request_marked_unknown",
                Some(&json!({ "attemptId": attempt_id, "reason": "in_session_recovery" })),
                now,
            )?;
        }

        let (next_status, next_error_code, next_error) = if !in_flight_ids.is_empty() {
            (
                "interrupted".to_string(),
                Some("model_request_outcome_unknown".to_string()),
                Some("The model request outcome is unknown after in-session recovery.".to_string()),
            )
        } else if active_in_progress {
            (
                "interrupted".to_string(),
                Some("run_interrupted".to_string()),
                Some("The run was interrupted and has no active lease.".to_string()),
            )
        } else {
            (
                status.clone(),
                record.run.error_code.clone(),
                record.run.error.clone(),
            )
        };
        ensure_transition(&status, &next_status)?;
        let finalized = finalize_provisional_results(
            transaction,
            run_id,
            now,
            "Tool call was not executed before the run was interrupted.",
        )?;
        let updated = transaction.execute(
            "UPDATE agent_runs
             SET status = ?1, error = ?2, error_code = ?3,
                 lease_owner = NULL, lease_expires_at = NULL,
                 run_version = ?4, updated_at = ?5
             WHERE id = ?6 AND workflow_kind = 'durable' AND run_version = ?7",
            params![
                next_status,
                next_error,
                next_error_code,
                next_version,
                now,
                run_id,
                record.run.run_version
            ],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before recovery committed.",
            ));
        }
        insert_state_event(
            transaction,
            run_id,
            next_version,
            "in_session_recovered",
            Some(&json!({
                "fromStatus": status,
                "toStatus": next_status,
                "unknownAttempts": in_flight_ids.len(),
                "finalizedProvisionalResults": finalized,
                "hadLeaseToken": token.is_some(),
            })),
            now,
        )?;
        Ok(require_run_record(transaction, run_id)?.run)
    })
}

#[tauri::command]
pub fn recover_agent_run(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
    token: Option<LeaseToken>,
) -> CommandResult<DurableAgentRun> {
    recover_durable_run_in_db(&state.db, &run_id, token)
}

/// For the start of the app. The caller holds the lock for a single running app, so the owner of any
/// lease is gone, even when the app closed less than a minute ago.
pub fn recover_durable_runs_at_start(database: &Database) -> CommandResult<usize> {
    recover_runs(database, false)
}

#[cfg(test)]
pub fn recover_durable_runs(database: &Database) -> CommandResult<usize> {
    recover_runs(database, true)
}

fn recover_runs(database: &Database, keep_live_leases: bool) -> CommandResult<usize> {
    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        let run_ids: Vec<String> = {
            let mut statement = transaction.prepare(
                "SELECT id FROM agent_runs
                 WHERE workflow_kind = 'durable'
                   AND (
                     status NOT IN ('completed', 'failed', 'cancelled')
                     OR (
                       status = 'cancelled'
                       AND (
                         EXISTS(
                           SELECT 1 FROM agent_pending_operations o
                           WHERE o.run_id = agent_runs.id
                             AND o.execution_state IN ('claimed', 'applying_or_starting', 'running')
                         )
                         OR EXISTS(
                           SELECT 1 FROM agent_command_operations c
                           WHERE c.run_id = agent_runs.id
                             AND c.execution_state IN ('claimed', 'starting', 'running')
                         )
                       )
                     )
                   )",
            )?;
            let rows = statement.query_map([], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let mut changed = 0usize;

        for run_id in run_ids {
            let record = require_run_record(transaction, &run_id)?;
            if keep_live_leases
                && record.run.lease_owner.is_some()
                && record
                    .run
                    .lease_expires_at
                    .is_some_and(|expires_at| expires_at > now)
            {
                continue;
            }
            let in_flight_ids: Vec<String> = {
                let mut statement = transaction.prepare(
                    "SELECT id FROM agent_model_requests
                     WHERE run_id = ?1 AND status = 'in_flight'",
                )?;
                let rows = statement.query_map(params![run_id], |row| row.get::<_, String>(0))?;
                rows.collect::<Result<Vec<_>, _>>()?
            };

            let mut did_change = false;
            for attempt_id in &in_flight_ids {
                transaction.execute(
                    "UPDATE agent_model_requests
                     SET status = 'unknown', error_code = 'model_request_outcome_unknown',
                         error_message = 'The model request outcome is unknown after interruption.',
                         finished_at = ?1
                     WHERE id = ?2 AND run_id = ?3 AND status = 'in_flight'",
                    params![now, attempt_id, run_id],
                )?;
                let payload = json!({ "attemptId": attempt_id });
                insert_state_event(
                    transaction,
                    &run_id,
                    record.run.run_version + 1,
                    "model_request_marked_unknown",
                    Some(&payload),
                    now,
                )?;
                did_change = true;
            }

            let operation_recovery = recover_operations_for_run(transaction, &run_id, now)?;
            let command_recovery = recover_commands_for_run(transaction, &run_id, now)?;
            let operation_handled = operation_recovery.handled || command_recovery.handled;
            let operation_changed = operation_recovery.changed || command_recovery.changed;
            let operation_derived_state = if operation_handled {
                Some(crate::durable_operations::derived_run_state(
                    transaction,
                    &run_id,
                )?)
            } else {
                operation_recovery
                    .derived_state
                    .or(command_recovery.derived_state)
            };
            if operation_changed {
                did_change = true;
            }

            let finalized = finalize_provisional_results(
                transaction,
                &run_id,
                now,
                "Tool call was not executed before the run was interrupted.",
            )?;
            if finalized > 0 {
                let payload = json!({ "finalizedResults": finalized });
                insert_state_event(
                    transaction,
                    &run_id,
                    record.run.run_version + 1,
                    "provisional_results_finalized",
                    Some(&payload),
                    now,
                )?;
                did_change = true;
            }

            let mut next_status = record.run.status.clone();
            let mut next_error_code = record.run.error_code.clone();
            let mut next_error = record.run.error.clone();
            let mut clear_lease = false;
            let mut interrupt = false;

            if record.run.status == "cancelled" {
                if record.run.lease_owner.is_some() || record.run.lease_expires_at.is_some() {
                    clear_lease = true;
                }
            } else if !in_flight_ids.is_empty() {
                interrupt = true;
                next_error_code = Some("model_request_outcome_unknown".to_string());
                next_error =
                    Some("The model request outcome is unknown after interruption.".to_string());
            } else if operation_handled
                && matches!(
                    record.run.status.as_str(),
                    "awaiting_approval" | "awaiting_operation_results"
                )
            {
                if let Some(derived) = operation_derived_state {
                    if derived != record.run.status {
                        ensure_transition(&record.run.status, &derived)?;
                        next_status = derived;
                        did_change = true;
                    }
                }
                if record.run.lease_owner.is_some() || record.run.lease_expires_at.is_some() {
                    clear_lease = true;
                }
            } else if finalized > 0 {
                interrupt = true;
                next_error_code = Some("tool_results_not_executed".to_string());
                next_error =
                    Some("The run was interrupted before tool results were recorded.".to_string());
            } else if record.run.status == "created" {
                if record.run.lease_owner.is_some() || record.run.lease_expires_at.is_some() {
                    clear_lease = true;
                }
            } else if record.run.status != "interrupted" {
                interrupt = true;
                next_error_code = Some("run_interrupted".to_string());
                next_error = Some("The run was interrupted by app restart.".to_string());
            } else if record.run.lease_owner.is_some() || record.run.lease_expires_at.is_some() {
                clear_lease = true;
            }

            if interrupt {
                next_status = "interrupted".to_string();
                ensure_transition(&record.run.status, &next_status)?;
                clear_lease = true;
            }

            if !did_change && !interrupt && !clear_lease {
                continue;
            }

            let version = record.run.run_version + 1;
            let lease_owner = if clear_lease {
                None
            } else {
                record.run.lease_owner.clone()
            };
            let lease_expires_at = if clear_lease {
                None
            } else {
                record.run.lease_expires_at
            };
            let updated = transaction.execute(
                "UPDATE agent_runs
                 SET status = ?1, error = ?2, error_code = ?3,
                     lease_owner = ?4, lease_expires_at = ?5,
                     run_version = ?6, updated_at = ?7
                 WHERE id = ?8 AND workflow_kind = 'durable' AND run_version = ?9",
                params![
                    next_status,
                    next_error,
                    next_error_code,
                    lease_owner,
                    lease_expires_at,
                    version,
                    now,
                    run_id,
                    record.run.run_version
                ],
            )?;

            if updated == 1 {
                if interrupt {
                    let payload = json!({
                        "status": next_status,
                        "errorCode": next_error_code,
                    });
                    insert_state_event(
                        transaction,
                        &run_id,
                        version,
                        "run_interrupted",
                        Some(&payload),
                        now,
                    )?;
                } else if operation_changed {
                    insert_state_event(
                        transaction,
                        &run_id,
                        version,
                        "operations_recovered",
                        Some(&json!({ "runStatus": next_status })),
                        now,
                    )?;
                } else if clear_lease && record.run.lease_owner.is_some() {
                    let payload = json!({ "reason": "restart" });
                    insert_state_event(
                        transaction,
                        &run_id,
                        version,
                        "stale_lease_cleared",
                        Some(&payload),
                        now,
                    )?;
                }
                changed += 1;
            }
        }

        Ok(changed)
    })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableResumeResult {
    pub run: DurableAgentRun,
    pub lease_token: LeaseToken,
    pub attempt: DurableModelAttempt,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableTranscriptMessage {
    pub id: String,
    pub role: String,
    pub content: String,
    pub synthetic: bool,
    pub tool_calls: Option<Value>,
    pub tool_call_id: Option<String>,
    pub tool_name: Option<String>,
    pub result_state: Option<String>,
}

pub fn list_durable_runs_for_chat(
    database: &Database,
    chat_id: &str,
) -> CommandResult<Vec<DurableAgentRun>> {
    database.with_connection(|connection| {
        let sql = format!(
            "{RUN_SELECT} WHERE r.chat_id = ?1 AND r.workflow_kind = 'durable'
               AND c.archived_at IS NULL AND p.archived_at IS NULL
             ORDER BY r.created_at DESC, r.updated_at DESC"
        );
        let mut statement = connection.prepare(&sql)?;
        let rows = statement
            .query_map(params![chat_id], row_to_run_record)?
            .map(|row| row.map(|record| record.run))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

pub fn get_run_transcript(
    database: &Database,
    run_id: &str,
) -> CommandResult<Vec<DurableTranscriptMessage>> {
    database.with_connection(|connection| {
        let record = require_run_record(connection, run_id)?;
        if record.chat_archived_at.is_some() || record.project_archived_at.is_some() {
            return Err(CommandError::new(
                "durable_run_not_found",
                "The durable agent run no longer exists.",
            ));
        }
        let mut statement = connection.prepare(
            "SELECT id, role, content, synthetic, tool_calls_json, tool_call_id, tool_name,
                    result_state
             FROM agent_messages WHERE run_id = ?1 ORDER BY sequence ASC",
        )?;
        let rows = statement
            .query_map(params![run_id], |row| {
                let tool_calls_json: Option<String> = row.get(4)?;
                let tool_calls = tool_calls_json
                    .as_deref()
                    .and_then(|raw| serde_json::from_str::<Value>(raw).ok());
                Ok(DurableTranscriptMessage {
                    id: row.get(0)?,
                    role: row.get(1)?,
                    content: row.get(2)?,
                    synthetic: row.get::<_, i64>(3)? != 0,
                    tool_calls,
                    tool_call_id: row.get(5)?,
                    tool_name: row.get(6)?,
                    result_state: row.get(7)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

fn ensure_resume_history_valid(
    connection: &Connection,
    record: &RunRecord,
    allow_continuation: bool,
) -> CommandResult<()> {
    let provisional: i64 = connection.query_row(
        "SELECT COUNT(*) FROM agent_messages
         WHERE run_id = ?1 AND result_state = 'provisional'",
        params![record.run.id],
        |row| row.get(0),
    )?;
    if provisional != 0 {
        return Err(CommandError::new(
            "operation_results_incomplete",
            "Unresolved provisional tool results block resume.",
        ));
    }

    let file_unresolved: i64 = connection.query_row(
        "SELECT COUNT(*) FROM agent_pending_operations
         WHERE run_id = ?1 AND (
             decision_state = 'pending'
             OR (decision_state = 'approved' AND execution_state IN
                 ('not_started', 'claimed', 'applying_or_starting', 'running', 'unknown'))
         )",
        params![record.run.id],
        |row| row.get(0),
    )?;
    if file_unresolved != 0 {
        return Err(CommandError::new(
            "operation_results_incomplete",
            "Pending or unresolved file operations block resume.",
        ));
    }

    let command_unresolved: i64 = connection.query_row(
        "SELECT COUNT(*) FROM agent_command_operations
         WHERE run_id = ?1 AND (
             decision_state = 'pending'
             OR (decision_state = 'approved' AND (
                 execution_state IN ('not_started', 'claimed', 'starting', 'running')
                 OR (execution_state = 'unknown' AND NOT (
                     acknowledged_at IS NOT NULL
                     AND verification_state = 'verified'
                     AND verification_outcome IN ('completed', 'not_applied')
                 ))
             ))
         )",
        params![record.run.id],
        |row| row.get(0),
    )?;
    if command_unresolved != 0 {
        return Err(CommandError::new(
            "unknown_outcome_unresolved",
            "Unresolved command operations or unknown outcomes block resume.",
        ));
    }

    let latest = latest_checkpoint(connection, &record.run.id)?.ok_or_else(|| {
        CommandError::new(
            "history_incomplete",
            "The durable run has no committed checkpoint.",
        )
    })?;
    let checkpoint_count: i64 = connection.query_row(
        "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
        params![record.run.id],
        |row| row.get(0),
    )?;
    if record.run.checkpoint_seq < 1
        || latest.seq != record.run.checkpoint_seq
        || checkpoint_count != record.run.checkpoint_seq
    {
        return Err(CommandError::new(
            "history_incomplete",
            "The durable checkpoint history is not resumable.",
        ));
    }
    if latest.state_after == "executing_model" {
        if allow_continuation
            && matches!(
                latest.response_outcome.as_str(),
                "json_plan_action" | "native_non_final_continuation" | "json_parse_continuation"
            )
        {
            return Ok(());
        }
        return Err(CommandError::new(
            "history_incomplete",
            "The durable checkpoint is not resumable in this state.",
        ));
    }
    if latest.state_after != "executing_tools" {
        return Err(CommandError::new(
            "history_incomplete",
            "The durable checkpoint history is not resumable.",
        ));
    }

    match latest.response_outcome.as_str() {
        "native_tool_calls" => {
            let assistant_id = latest.assistant_message_id.as_deref().ok_or_else(|| {
                CommandError::new(
                    "history_incomplete",
                    "The native tool-call assistant message is missing.",
                )
            })?;
            let tool_calls_json: Option<String> = connection
                .query_row(
                    "SELECT tool_calls_json FROM agent_messages
                     WHERE id = ?1 AND run_id = ?2 AND role = 'assistant'",
                    params![assistant_id, record.run.id],
                    |row| row.get(0),
                )
                .optional()?
                .flatten();
            let tool_calls: Vec<Value> = tool_calls_json
                .as_deref()
                .map(serde_json::from_str)
                .transpose()
                .map_err(|_| {
                    CommandError::new("history_incomplete", "Stored tool calls are invalid.")
                })?
                .unwrap_or_default();
            let result_count: i64 = connection.query_row(
                "SELECT COUNT(*) FROM agent_messages
                 WHERE run_id = ?1 AND role = 'tool' AND model_request_id = ?2",
                params![record.run.id, latest.model_request_id],
                |row| row.get(0),
            )?;
            if tool_calls.is_empty() || result_count != tool_calls.len() as i64 {
                return Err(CommandError::new(
                    "history_incomplete",
                    "Native tool results do not match the committed checkpoint.",
                ));
            }
            for call in tool_calls {
                let call_id = call.get("id").and_then(Value::as_str).ok_or_else(|| {
                    CommandError::new("history_incomplete", "A stored tool call has no id.")
                })?;
                let rows: Vec<(String, Option<String>)> = {
                    let mut statement = connection.prepare(
                        "SELECT result_state, result_json FROM agent_messages
                         WHERE run_id = ?1 AND role = 'tool' AND tool_call_id = ?2",
                    )?;
                    let mapped = statement.query_map(params![record.run.id, call_id], |row| {
                        Ok((row.get(0)?, row.get(1)?))
                    })?;
                    mapped.collect::<Result<Vec<_>, _>>()?
                };
                if rows.len() != 1 || rows[0].0 != "final" {
                    return Err(CommandError::new(
                        "history_incomplete",
                        "A native tool result is not finalized.",
                    ));
                }
                let result: Value = rows[0]
                    .1
                    .as_deref()
                    .and_then(|raw| serde_json::from_str(raw).ok())
                    .ok_or_else(|| {
                        CommandError::new("history_incomplete", "A native tool result is invalid.")
                    })?;
                if result.get("budgetDisposition").and_then(Value::as_str)
                    != Some(BUDGET_DISPOSITION_CONSUMED)
                {
                    return Err(CommandError::new(
                        "history_incomplete",
                        "A native tool result lacks its budget disposition.",
                    ));
                }
            }
        }
        "json_tool_action" => {
            let synthetic: Vec<(String, Option<String>, Option<i64>)> = {
                let mut statement = connection.prepare(
                    "SELECT result_state, result_json, synthetic FROM agent_messages
                     WHERE run_id = ?1 AND model_request_id = ?2 AND role = 'user'
                     ORDER BY sequence",
                )?;
                let mapped = statement.query_map(
                    params![record.run.id, latest.model_request_id],
                    |row| {
                        Ok((
                            row.get::<_, Option<String>>(0)?.unwrap_or_default(),
                            row.get(1)?,
                            row.get(2)?,
                        ))
                    },
                )?;
                mapped.collect::<Result<Vec<_>, _>>()?
            };
            let has_precommitted = latest.precommitted_results.is_some();
            let final_synthetic = synthetic.iter().any(|(state, raw, synthetic_flag)| {
                if *synthetic_flag == Some(1) && state == "final" {
                    return raw
                        .as_deref()
                        .and_then(|value| serde_json::from_str::<Value>(value).ok())
                        .and_then(|value| {
                            value
                                .get("budgetDisposition")
                                .and_then(Value::as_str)
                                .map(|disposition| disposition == BUDGET_DISPOSITION_CONSUMED)
                        })
                        .unwrap_or(false);
                }
                false
            });
            if !has_precommitted && !final_synthetic {
                return Err(CommandError::new(
                    "history_incomplete",
                    "The JSON fallback tool result is not finalized.",
                ));
            }
        }
        _ => {
            return Err(CommandError::new(
                "history_incomplete",
                "The latest checkpoint cannot be resumed.",
            ));
        }
    }

    Ok(())
}

struct ResumeContextRefresh {
    old_fingerprint: Option<String>,
    old_context_snapshot: Option<String>,
    project_root_path: String,
    project_name: String,
    new_fingerprint: String,
    snapshot_json: String,
    refresh_needed: bool,
}

fn prepare_resume_context_refresh(
    database: &Database,
    run_id: &str,
    expected_run_version: i64,
) -> CommandResult<ResumeContextRefresh> {
    let (record, project) = database.with_connection(|connection| {
        let now = now_millis();
        let record = require_run_record(connection, run_id)?;
        ensure_active_record(&record)?;
        ensure_manifest_compatible(&record)?;
        if !matches!(
            record.run.status.as_str(),
            "awaiting_operation_results" | "interrupted"
        ) {
            return Err(CommandError::new(
                "invalid_durable_state",
                "The durable run is not in a resumable state.",
            ));
        }
        if record.run.cancel_requested_at.is_some() {
            return Err(CommandError::new(
                "run_cancelled",
                "The durable run has been cancelled and cannot resume.",
            ));
        }
        if record.run.run_version != expected_run_version {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before resume was admitted.",
            ));
        }
        let in_flight: i64 = connection.query_row(
            "SELECT COUNT(*) FROM agent_model_requests
             WHERE run_id = ?1 AND status = 'in_flight'",
            params![run_id],
            |row| row.get(0),
        )?;
        if in_flight != 0 {
            return Err(CommandError::new(
                "model_request_in_flight",
                "A model request is already in flight for this run.",
            ));
        }
        if record
            .run
            .lease_expires_at
            .is_some_and(|expires| expires > now)
            && record.run.lease_owner.is_some()
        {
            return Err(CommandError::new(
                "lease_held",
                "Another worker currently owns the durable run lease.",
            ));
        }
        let project: Option<(String, String)> = connection
            .query_row(
                "SELECT root_path, name FROM projects WHERE id = ?1",
                params![record.run.project_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        let project = project.ok_or_else(|| {
            CommandError::new("project_not_found", "The project no longer exists.")
        })?;
        Ok((record, project))
    })?;

    let (root_path, project_name) = project;
    let old_fingerprint = record.run.workspace_fingerprint.clone();
    let old_context_snapshot = record.run.context_snapshot.clone();
    let previous_fingerprint = old_fingerprint.clone().filter(|fingerprint| {
        fingerprint.len() == 67
            && fingerprint.starts_with("v2:")
            && fingerprint.as_bytes()[3..]
                .iter()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
    });
    let (snapshot, snapshot_json) = crate::context_snapshot::build_project_snapshot_with_json(
        Path::new(&root_path),
        &project_name,
        previous_fingerprint,
        Some("resume"),
    )?;
    let existing_is_v1 = match old_context_snapshot.as_deref() {
        Some(raw) => matches!(
            crate::context_snapshot::validate_context_snapshot_raw(raw)?,
            crate::context_snapshot::SnapshotValidation::V1(_)
        ),
        None => false,
    };
    let refresh_needed = old_fingerprint.as_deref()
        != Some(snapshot.workspace_fingerprint.as_str())
        || !existing_is_v1;
    Ok(ResumeContextRefresh {
        old_fingerprint,
        old_context_snapshot,
        project_root_path: root_path,
        project_name,
        new_fingerprint: snapshot.workspace_fingerprint,
        snapshot_json,
        refresh_needed,
    })
}

/// Continues a stopped task. A task that used up its limits goes on only with an `extension`;
/// without one it stays as it is.
pub fn resume_durable_run(
    database: &Database,
    run_id: &str,
    expected_run_version: i64,
    extension: Option<LimitExtension>,
) -> CommandResult<DurableResumeResult> {
    let refresh = prepare_resume_context_refresh(database, run_id, expected_run_version)?;
    let outcome = database.with_immediate_transaction(
        |transaction| -> CommandResult<Result<DurableResumeResult, CommandError>> {
            let now = now_millis();
            let record = require_run_record(transaction, run_id)?;
            ensure_active_record(&record)?;
            ensure_manifest_compatible(&record)?;
            if !matches!(
                record.run.status.as_str(),
                "awaiting_operation_results" | "interrupted"
            ) {
                return Err(CommandError::new(
                    "invalid_durable_state",
                    "The durable run is not in a resumable state.",
                ));
            }
            let previous_status = record.run.status.clone();
            if record.run.cancel_requested_at.is_some() {
                return Err(CommandError::new(
                    "run_cancelled",
                    "The durable run has been cancelled and cannot resume.",
                ));
            }
            if record.run.run_version != expected_run_version {
                return Err(CommandError::new(
                    "stale_run_version",
                    "The durable run changed before resume was admitted.",
                ));
            }
            let in_flight: i64 = transaction.query_row(
                "SELECT COUNT(*) FROM agent_model_requests
             WHERE run_id = ?1 AND status = 'in_flight'",
                params![run_id],
                |row| row.get(0),
            )?;
            if in_flight != 0 {
                return Err(CommandError::new(
                    "model_request_in_flight",
                    "A model request is already in flight for this run.",
                ));
            }
            if record
                .run
                .lease_expires_at
                .is_some_and(|expires| expires > now)
                && record.run.lease_owner.is_some()
            {
                return Err(CommandError::new(
                    "lease_held",
                    "Another worker currently owns the durable run lease.",
                ));
            }
            let mut limits = stored_loop_limits(&record)?;
            let reached = limits.reached_by(&record.run);
            if let Some(limit) = &reached {
                let Some(extension) = extension else {
                    return Err(CommandError::new(limit.code, limit.message.clone()));
                };
                extension.apply(&mut limits, &record.run)?;
            }
            let mut retry_of_attempt_id: Option<String> = None;
            if previous_status == "interrupted" {
                let latest_failure: Option<(String, String)> = transaction
                    .query_row(
                        "SELECT id, status FROM agent_model_requests
                     WHERE run_id = ?1 AND model_turn_index = ?2
                     ORDER BY attempt_number DESC LIMIT 1",
                        params![run_id, record.run.checkpoint_seq + 1],
                        |row| Ok((row.get(0)?, row.get(1)?)),
                    )
                    .optional()?;
                match latest_failure {
                    Some((attempt_id, status)) if status == "failed" || status == "unknown" => {
                        // Explicit user resume creates a new request identity and preserves the old
                        // failed/unknown attempt unchanged; unknown requests are never auto-retried.
                        retry_of_attempt_id = Some(attempt_id);
                    }
                    Some((_, _)) => {
                        return Err(CommandError::new(
                            "invalid_durable_state",
                            "No failed or unknown model request is available for explicit retry.",
                        ));
                    }
                    None => {
                        if record.run.checkpoint_seq == 0 {
                            return Err(CommandError::new(
                                "invalid_durable_state",
                                "The interrupted run has no committed continuation point.",
                            ));
                        }
                    }
                }
                if record.run.checkpoint_seq == 0 {
                    let provisional: i64 = transaction.query_row(
                        "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND result_state = 'provisional'",
                        params![run_id],
                        |row| row.get(0),
                    )?;
                    let operations: i64 = transaction.query_row(
                        "SELECT (SELECT COUNT(*) FROM agent_pending_operations WHERE run_id = ?1)
                          + (SELECT COUNT(*) FROM agent_command_operations WHERE run_id = ?1)",
                        params![run_id],
                        |row| row.get(0),
                    )?;
                    let checkpoints: i64 = transaction.query_row(
                        "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                        params![run_id],
                        |row| row.get(0),
                    )?;
                    if provisional != 0 || operations != 0 || checkpoints != 0 {
                        return Err(CommandError::new(
                            "history_incomplete",
                            "The interrupted run has inconsistent history.",
                        ));
                    }
                } else {
                    ensure_resume_history_valid(transaction, &record, true)?;
                }
                ensure_transition(&record.run.status, "executing_model")?;
            } else {
                ensure_resume_history_valid(transaction, &record, false)?;
                ensure_transition(&record.run.status, "resuming")?;
                ensure_transition("resuming", "executing_model")?;
            }
            if refresh.refresh_needed
                && (record.run.workspace_fingerprint != refresh.old_fingerprint
                    || record.run.context_snapshot != refresh.old_context_snapshot)
            {
                return Err(CommandError::new(
                    "stale_run_version",
                    "The durable run changed before resume committed.",
                ));
            }
            let current_project: Option<(String, String)> = transaction
                .query_row(
                    "SELECT root_path, name FROM projects WHERE id = ?1",
                    params![record.run.project_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()?;
            if current_project
                != Some((
                    refresh.project_root_path.clone(),
                    refresh.project_name.clone(),
                ))
            {
                return Err(CommandError::new(
                    "stale_run_version",
                    "The project changed while resume context freshness was being prepared.",
                ));
            }
            let owner = Uuid::new_v4().to_string();
            let epoch = record.run.lease_epoch + 1;
            let version = record.run.run_version + 1;
            let expires_at = now + LEASE_TTL_MS;
            let updated = if refresh.refresh_needed {
                transaction.execute(
                    "UPDATE agent_runs
                 SET status = 'executing_model', error = NULL, error_code = NULL,
                     lease_owner = ?1, lease_epoch = ?2, lease_expires_at = ?3,
                     run_version = ?4, updated_at = ?5,
                     context_snapshot = ?6, workspace_fingerprint = ?7
                 WHERE id = ?8 AND workflow_kind = 'durable' AND run_version = ?9",
                    params![
                        owner,
                        epoch,
                        expires_at,
                        version,
                        now,
                        &refresh.snapshot_json,
                        &refresh.new_fingerprint,
                        run_id,
                        record.run.run_version
                    ],
                )?
            } else {
                transaction.execute(
                    "UPDATE agent_runs
                 SET status = 'executing_model', error = NULL, error_code = NULL,
                     lease_owner = ?1, lease_epoch = ?2, lease_expires_at = ?3,
                     run_version = ?4, updated_at = ?5
                 WHERE id = ?6 AND workflow_kind = 'durable' AND run_version = ?7",
                    params![
                        owner,
                        epoch,
                        expires_at,
                        version,
                        now,
                        run_id,
                        record.run.run_version
                    ],
                )?
            };
            if updated != 1 {
                return Err(CommandError::new(
                    "stale_run_version",
                    "The durable run changed before resume committed.",
                ));
            }
            if let Some(limit) = &reached {
                transaction.execute(
                    "UPDATE agent_runs SET loop_limits_json = ?1 WHERE id = ?2",
                    params![serde_json::to_string(&limits)?, run_id],
                )?;
                insert_state_event(
                    transaction,
                    run_id,
                    version,
                    "limit_extended",
                    Some(&json!({
                        "reached": limit.code,
                        "maxSteps": limits.max_steps,
                        "maxToolCalls": limits.max_tool_calls,
                    })),
                    now,
                )?;
            }
            if refresh.refresh_needed {
                let refresh_payload = json!({
                    "oldFingerprint": &refresh.old_fingerprint,
                    "newFingerprint": &refresh.new_fingerprint,
                    "snapshotHash": hex::encode(Sha256::digest(refresh.snapshot_json.as_bytes())),
                    "reason": "resume",
                    "fromVersion": expected_run_version,
                    "toVersion": version,
                });
                insert_state_event(
                    transaction,
                    run_id,
                    version,
                    "context_refreshed",
                    Some(&refresh_payload),
                    now,
                )?;
            }

            let refreshed_record = require_run_record(transaction, run_id)?;
            let model_turn_index = refreshed_record.run.checkpoint_seq + 1;
            let attempt_number: i64 = transaction.query_row(
                "SELECT COALESCE(MAX(attempt_number), 0) + 1 FROM agent_model_requests
             WHERE run_id = ?1 AND model_turn_index = ?2",
                params![run_id, model_turn_index],
                |row| row.get(0),
            )?;
            let attempt_id = Uuid::new_v4().to_string();
            let client_request_id = Uuid::new_v4().to_string();
            let request_hash = compute_request_hash(&refreshed_record, model_turn_index)?;
            let attempt = DurableModelAttempt {
                id: attempt_id.clone(),
                run_id: run_id.to_string(),
                model_turn_index,
                attempt_number,
                retry_of_attempt_id: retry_of_attempt_id.clone(),
                status: "in_flight".to_string(),
                client_request_id,
                provider_request_id: None,
                request_hash,
                response: None,
                error_code: None,
                error_message: None,
                created_at: now,
                started_at: Some(now),
                finished_at: None,
            };
            insert_attempt(transaction, &attempt)?;

            let resume_payload = json!({
                "fromStatus": previous_status,
                "leaseOwner": owner,
                "leaseEpoch": epoch,
                "leaseExpiresAt": expires_at,
            });
            insert_state_event(
                transaction,
                run_id,
                version,
                "run_resumed",
                Some(&resume_payload),
                now,
            )?;
            let allocation_payload = json!({
                "attemptId": attempt_id,
                "modelTurnIndex": model_turn_index,
                "attemptNumber": attempt_number,
                "retryOfAttemptId": retry_of_attempt_id,
            });
            insert_state_event(
                transaction,
                run_id,
                version,
                "model_request_allocated",
                Some(&allocation_payload),
                now,
            )?;

            let updated_run = require_run_record(transaction, run_id)?.run;
            let updated_attempt = find_attempt(transaction, &attempt_id)?.ok_or_else(|| {
                CommandError::new("database_error", "The model attempt was not persisted.")
            })?;
            Ok(Ok(DurableResumeResult {
                run: updated_run,
                lease_token: LeaseToken {
                    run_id: run_id.to_string(),
                    lease_owner: owner,
                    lease_epoch: epoch,
                    run_version: version,
                    lease_expires_at: expires_at,
                },
                attempt: updated_attempt,
            }))
        },
    )?;

    outcome
}

#[tauri::command]
pub fn list_durable_agent_runs(
    state: tauri::State<'_, crate::AppState>,
    chat_id: String,
) -> CommandResult<Vec<DurableAgentRun>> {
    list_durable_runs_for_chat(&state.db, &chat_id)
}

#[tauri::command]
pub fn get_durable_run_messages(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
) -> CommandResult<Vec<DurableTranscriptMessage>> {
    get_run_transcript(&state.db, &run_id)
}

#[tauri::command]
pub fn resume_agent_run(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
    expected_run_version: i64,
    extension: Option<LimitExtension>,
) -> CommandResult<DurableResumeResult> {
    resume_durable_run(&state.db, &run_id, expected_run_version, extension)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::{create_run, find_run, insert_step, list_steps, update_run};
    use crate::chats::{create_chat_shell, find_chat, list_chats_for_project, remove_chat};
    use crate::durable_commands::{
        get_operation as get_command_operation, list_operations as list_command_operations,
        reject_operation as reject_command_operation,
    };
    use crate::durable_operations::{approve_operation, execute_operation, list_operations};
    use crate::messages::{insert_message, list_messages_for_chat, search_project_messages};
    use crate::process::{
        CommandRuntime, approve_command, cancel_command, get_command, list_commands,
        propose_command, reject_command,
    };
    use crate::projects::{all_projects, create_project, delete_project, find_project};
    use crate::staged_changes::{
        apply_change, get_change, list_pending, reject_change, stage_change,
    };
    use rusqlite::params;
    use std::fs;
    use std::sync::{Arc, Barrier};
    use std::thread;
    use tempfile::tempdir;

    pub(super) struct Fixture {
        pub(super) _directory: tempfile::TempDir,
        pub(super) root: String,
        pub(super) project_id: String,
        pub(super) chat_id: String,
    }

    pub(super) fn make_fixture(database: &Database) -> Fixture {
        let directory = tempdir().expect("temp project");
        fs::write(
            directory.path().join("package.json"),
            "{\"name\":\"durable-test\"}",
        )
        .expect("manifest");
        let root = canonicalize_grant_root(directory.path().to_str().expect("project root str"))
            .expect("canonical root")
            .to_string_lossy()
            .into_owned();
        let (project_id, chat_id) = database
            .with_connection(|connection| {
                let project = create_project(connection, "Durable Demo", &root)?;
                let chat = create_chat_shell(connection, &project.id, None)?;
                Ok((project.id, chat.id))
            })
            .expect("project and chat");

        Fixture {
            _directory: directory,
            root,
            project_id,
            chat_id,
        }
    }

    pub(super) fn limits(max_tool_calls: i64) -> DurableLoopLimits {
        DurableLoopLimits {
            max_steps: 6,
            max_context_chars: 60_000,
            max_tool_calls,
            tool_timeout_ms: 30_000,
            max_duplicate_tool_calls: 1,
            require_plan: false,
        }
    }

    pub(super) fn durable_input(
        chat_id: &str,
        limits: DurableLoopLimits,
    ) -> CreateDurableAgentRunInput {
        CreateDurableAgentRunInput {
            chat_id: chat_id.to_string(),
            goal: "Inspect the project and finish".to_string(),
            mode: "agent".to_string(),
            provider: "openai-compatible".to_string(),
            model_id: "test-model".to_string(),
            model_settings: json!({"maxTokens": 1024}),
            loop_limits: serde_json::to_value(limits).expect("limits json"),
            context_snapshot: Some("project snapshot".to_string()),
            initial_workspace_fingerprint: Some("renderer-supplied".to_string()),
        }
    }

    fn create_durable(database: &Database, chat_id: &str) -> DurableAgentRun {
        create_durable_run(database, durable_input(chat_id, limits(8))).expect("durable run")
    }

    pub(super) fn start_attempt(
        database: &Database,
        run_id: &str,
    ) -> (LeaseToken, DurableModelAttempt) {
        let token = acquire_lease(database, run_id, Some(0)).expect("lease");
        let allocation =
            allocate_model_request_in_db(database, &token, None).expect("attempt allocation");
        (allocation.lease_token, allocation.attempt)
    }

    pub(super) fn expire_durable_lease(database: &Database, run_id: &str) {
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET lease_expires_at = ?1 WHERE id = ?2",
                    params![now_millis() - 1, run_id],
                )?;
                Ok(())
            })
            .expect("expire durable lease");
    }

    pub(super) fn commit_input(
        token: &LeaseToken,
        attempt_id: &str,
        outcome: DurableResponseOutcome,
        excerpt: &str,
    ) -> CommitModelResponseInput {
        CommitModelResponseInput {
            token: token.clone(),
            model_request_id: attempt_id.to_string(),
            response_outcome: outcome,
            response_excerpt: excerpt.to_string(),
            provider_request_id: Some("provider-req-1".to_string()),
            tool_calls: Vec::new(),
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        }
    }

    pub(super) fn json_action_input(
        token: &LeaseToken,
        attempt_id: &str,
        tool_name: &str,
        tool_input: Value,
    ) -> CommitModelResponseInput {
        let mut input = commit_input(
            token,
            attempt_id,
            DurableResponseOutcome::JsonToolAction,
            &format!("{{\"action\":\"tool\",\"tool\":\"{tool_name}\"}}"),
        );
        input.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Tool,
            tool_name: Some(tool_name.to_string()),
            tool_input: Some(tool_input),
            plan_steps: None,
            summary: None,
        });
        input.json_invocation_kind = Some(DurableJsonActionKind::Tool);
        input
    }

    #[test]
    fn creates_durable_run_without_lease_attempt_or_checkpoint() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);

        assert_eq!(run.workflow_kind, "durable");
        assert_eq!(run.status, "created");
        assert_eq!(run.run_version, 0);
        assert_eq!(run.checkpoint_seq, 0);
        assert_eq!(run.lease_epoch, 0);
        assert!(run.lease_owner.is_none());
        assert!(run.lease_expires_at.is_none());
        assert_eq!(run.steps_used, 0);
        assert_eq!(run.tool_calls_used, 0);
        assert_eq!(
            run.prompt_version.as_deref(),
            Some(durable_prompt_version().as_str())
        );
        assert_eq!(
            run.tool_defs_hash.as_deref(),
            Some(durable_tool_defs_hash().as_str())
        );
        assert!(
            run.workspace_fingerprint
                .as_deref()
                .is_some_and(|value| value.starts_with("v2:") && value != "renderer-supplied")
        );
        assert_eq!(
            run.reported_workspace_fingerprint.as_deref(),
            Some("renderer-supplied")
        );
        assert_eq!(run.model_settings, Some(json!({"maxTokens": 1024})));

        database
            .with_connection(|connection| {
                let events: Vec<(String, i64)> = connection
                    .prepare(
                        "SELECT event_kind, run_version FROM agent_state_events
                         WHERE run_id = ?1 ORDER BY created_at, rowid",
                    )?
                    .query_map(params![run.id], |row| Ok((row.get(0)?, row.get(1)?)))?
                    .collect::<Result<Vec<_>, _>>()?;
                assert_eq!(events, vec![("run_created".to_string(), 0)]);

                let attempts: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let checkpoints: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let messages: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!((attempts, checkpoints, messages), (0, 0, 0));

                let legacy = create_run(
                    connection,
                    &fixture.chat_id,
                    "Legacy goal",
                    "agent",
                    Some("openai"),
                    Some("legacy-model"),
                )?;
                let kind: String = connection.query_row(
                    "SELECT workflow_kind FROM agent_runs WHERE id = ?1",
                    params![legacy.id],
                    |row| row.get(0),
                )?;
                assert_eq!(kind, "legacy");
                assert_eq!(legacy.status, "running");
                Ok(())
            })
            .expect("persistence checks");
    }

    #[test]
    fn rejects_invalid_durable_creation_and_archived_targets() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);

        let mut invalid = durable_input(&fixture.chat_id, limits(8));
        invalid.goal = "   ".to_string();
        assert_eq!(
            create_durable_run(&database, invalid).unwrap_err().code,
            "invalid_goal"
        );

        let mut invalid = durable_input(&fixture.chat_id, limits(8));
        invalid.goal = "x".repeat(12_001);
        assert_eq!(
            create_durable_run(&database, invalid).unwrap_err().code,
            "invalid_goal"
        );

        let mut invalid = durable_input(&fixture.chat_id, limits(8));
        invalid.mode = "yolo".to_string();
        assert_eq!(
            create_durable_run(&database, invalid).unwrap_err().code,
            "invalid_mode"
        );

        let mut invalid = durable_input(&fixture.chat_id, limits(8));
        invalid.provider = "unknown".to_string();
        assert_eq!(
            create_durable_run(&database, invalid).unwrap_err().code,
            "invalid_provider"
        );

        let mut invalid = durable_input(&fixture.chat_id, limits(8));
        invalid.model_id = "bad\u{0007}model".to_string();
        assert_eq!(
            create_durable_run(&database, invalid).unwrap_err().code,
            "invalid_model"
        );

        for settings in [
            json!({"maxTokens": 1024, "apiKey": "secret"}),
            json!({"maxTokens": 0}),
            json!({"reasoning": "endless"}),
            json!({"temperature": 3.0}),
            json!({"unsupported": true}),
        ] {
            let mut invalid = durable_input(&fixture.chat_id, limits(8));
            invalid.model_settings = settings;
            assert_eq!(
                create_durable_run(&database, invalid).unwrap_err().code,
                "invalid_model_settings"
            );
        }

        for bad_limits in [
            json!({"maxSteps": 0, "maxContextChars": 60000, "maxToolCalls": 8, "toolTimeoutMs": 30000, "maxDuplicateToolCalls": 1, "requirePlan": true}),
            json!({"maxSteps": 6, "maxContextChars": 60000, "maxToolCalls": 8, "toolTimeoutMs": 30000, "maxDuplicateToolCalls": 1, "requirePlan": true, "extra": 1}),
        ] {
            let mut invalid = durable_input(&fixture.chat_id, limits(8));
            invalid.loop_limits = bad_limits;
            assert_eq!(
                create_durable_run(&database, invalid).unwrap_err().code,
                "invalid_loop_limits"
            );
        }

        let extra_field = json!({
            "chatId": fixture.chat_id,
            "goal": "Goal",
            "mode": "agent",
            "provider": "openai",
            "modelId": "model",
            "modelSettings": {},
            "loopLimits": limits(8),
            "promptVersion": "injected",
        });
        assert!(serde_json::from_value::<CreateDurableAgentRunInput>(extra_field).is_err());

        database
            .with_connection(|connection| {
                let legacy = create_run(
                    connection,
                    &fixture.chat_id,
                    "Legacy goal",
                    "agent",
                    None,
                    None,
                )?;
                assert_eq!(legacy.status, "running");
                Ok(())
            })
            .expect("legacy run");
        database
            .with_connection(|connection| remove_chat(connection, &fixture.chat_id))
            .expect("archive chat");
        assert_eq!(
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8)))
                .unwrap_err()
                .code,
            "chat_not_found"
        );

        let second = make_fixture(&database);
        let second_run = create_durable(&database, &second.chat_id);
        database
            .with_connection(|connection| delete_project(connection, &second.project_id))
            .expect("archive project");
        assert!(matches!(
            create_durable_run(&database, durable_input(&second.chat_id, limits(8)))
                .unwrap_err()
                .code
                .as_str(),
            "chat_not_found" | "project_not_found"
        ));
        let old_project = database
            .with_connection(|connection| find_project(connection, &second.project_id))
            .unwrap_err();
        assert_eq!(old_project.code, "project_not_found");
        let replaced = database
            .with_connection(|connection| create_project(connection, "Readded", &second.root))
            .expect("re-add root after archive");
        assert_ne!(replaced.id, second.project_id);
        let active = database
            .with_connection(all_projects)
            .expect("active projects");
        assert!(active.iter().any(|project| project.id == replaced.id));
        assert!(!active.iter().any(|project| project.id == second.project_id));
        assert_eq!(
            database
                .with_connection(|connection| {
                    let archived: Option<i64> = connection.query_row(
                        "SELECT archived_at FROM projects WHERE id = ?1",
                        params![second.project_id],
                        |row| row.get(0),
                    )?;
                    let event_count: i64 = connection.query_row(
                        "SELECT COUNT(*) FROM agent_state_events
                         WHERE run_id = ?1 AND event_kind = 'project_archived'",
                        params![second_run.id],
                        |row| row.get(0),
                    )?;
                    Ok((archived.is_some(), event_count))
                })
                .expect("project archive state"),
            (true, 1)
        );
    }

    #[test]
    fn archives_chats_with_runs_and_hard_deletes_empty_chats() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        assert!(token.run_version >= 2);

        let extra_chat = database
            .with_connection(|connection| create_chat_shell(connection, &fixture.project_id, None))
            .expect("extra chat")
            .id;
        database
            .with_connection(|connection| remove_chat(connection, &extra_chat))
            .expect("hard delete run-free chat");
        let extra_exists: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM chats WHERE id = ?1",
                    params![extra_chat],
                    |row| row.get(0),
                )?)
            })
            .expect("extra chat count");
        assert_eq!(extra_exists, 0);

        database
            .with_connection(|connection| {
                insert_message(
                    connection,
                    &fixture.chat_id,
                    "user",
                    "Searchable before archive",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )?;
                assert_eq!(
                    search_project_messages(connection, &fixture.project_id, "Searchable")?.len(),
                    1
                );
                Ok(())
            })
            .expect("message before archive");

        database
            .with_connection(|connection| remove_chat(connection, &fixture.chat_id))
            .expect("archive chat with runs");
        database
            .with_connection(|connection| remove_chat(connection, &fixture.chat_id))
            .expect("archive delete is idempotent");

        assert_eq!(
            database
                .with_connection(|connection| find_chat(connection, &fixture.chat_id))
                .unwrap_err()
                .code,
            "chat_not_found"
        );
        assert!(
            database
                .with_connection(|connection| list_chats_for_project(
                    connection,
                    &fixture.project_id
                ))
                .expect("active chats")
                .is_empty()
        );
        assert!(
            database
                .with_connection(|connection| search_project_messages(
                    connection,
                    &fixture.project_id,
                    "Searchable"
                ))
                .expect("search")
                .is_empty()
        );
        assert!(
            database
                .with_connection(|connection| list_messages_for_chat(connection, &fixture.chat_id))
                .expect("archived messages")
                .is_empty()
        );
        assert_eq!(
            database
                .with_connection(|connection| insert_message(
                    connection,
                    &fixture.chat_id,
                    "user",
                    "blocked",
                    None,
                    None,
                    "complete",
                    None,
                    &[]
                ))
                .unwrap_err()
                .code,
            "chat_not_found"
        );

        let archived = database
            .with_connection(|connection| {
                let archived_at: Option<i64> = connection.query_row(
                    "SELECT archived_at FROM chats WHERE id = ?1",
                    params![fixture.chat_id],
                    |row| row.get(0),
                )?;
                let run_row: (i64, Option<i64>, Option<String>) = connection.query_row(
                    "SELECT run_version, cancel_requested_at, lease_owner
                     FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?;
                let archived_event: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'chat_archived'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert!(
                    connection
                        .execute("DELETE FROM chats WHERE id = ?1", params![fixture.chat_id])
                        .is_err()
                );
                Ok((archived_at, run_row, archived_event))
            })
            .expect("archive state");
        assert!(archived.0.is_some());
        assert!(archived.1.1.is_some());
        assert!(archived.1.2.is_none());
        assert_eq!(archived.2, 1);
        assert_eq!(
            acquire_lease(&database, &run.id, None)
                .expect_err("archived run cannot acquire")
                .code,
            "chat_archived"
        );

        let changed = recover_durable_runs(&database).expect("recover archived in-flight run");
        assert!(changed >= 1);
        let (attempt_status, run_status, error_code, checkpoint_count): (
            String,
            String,
            Option<String>,
            i64,
        ) = database
            .with_connection(|connection| {
                let attempt_status: String = connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![attempt.id],
                    |row| row.get(0),
                )?;
                let (run_status, error_code): (String, Option<String>) = connection.query_row(
                    "SELECT status, error_code FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                let checkpoint_count: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let attempts: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(attempts, 1);
                Ok((attempt_status, run_status, error_code, checkpoint_count))
            })
            .expect("recovered state");
        assert_eq!(attempt_status, "unknown");
        assert_eq!(run_status, "interrupted");
        assert_eq!(error_code.as_deref(), Some("model_request_outcome_unknown"));
        assert_eq!(checkpoint_count, 0);
        assert_eq!(
            recover_durable_runs(&database).expect("idempotent recovery"),
            0
        );
    }

    #[test]
    fn lease_renewal_fencing_and_archived_lease_restrictions() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);

        let token = acquire_lease(&database, &run.id, Some(0)).expect("acquire");
        assert_eq!(token.lease_epoch, 1);
        assert_eq!(token.run_version, 1);
        assert_eq!(
            acquire_lease(&database, &run.id, None).unwrap_err().code,
            "lease_held"
        );

        let renewed = renew_lease(&database, &token).expect("renew");
        assert_eq!(renewed.lease_owner, token.lease_owner);
        assert_eq!(renewed.lease_epoch, token.lease_epoch);
        assert_eq!(renewed.run_version, token.run_version);
        assert!(renewed.lease_expires_at >= token.lease_expires_at);

        let mut wrong_owner = token.clone();
        wrong_owner.lease_owner = "other-worker".to_string();
        assert_eq!(
            renew_lease(&database, &wrong_owner).unwrap_err().code,
            "lease_lost"
        );

        let mut wrong_epoch = token.clone();
        wrong_epoch.lease_epoch += 1;
        assert_eq!(
            renew_lease(&database, &wrong_epoch).unwrap_err().code,
            "lease_lost"
        );

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET lease_expires_at = ?1 WHERE id = ?2",
                    params![now_millis() - 1, run.id],
                )?;
                Ok(())
            })
            .expect("expire lease");
        assert_eq!(
            renew_lease(&database, &token).unwrap_err().code,
            "lease_expired"
        );

        let takeover = acquire_lease(&database, &run.id, None).expect("takeover");
        assert_eq!(takeover.lease_epoch, token.lease_epoch + 1);
        assert_ne!(takeover.lease_owner, token.lease_owner);
        assert_eq!(
            renew_lease(&database, &token).unwrap_err().code,
            "lease_lost"
        );

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET run_version = run_version + 1 WHERE id = ?1",
                    params![run.id],
                )?;
                Ok(())
            })
            .expect("advance version");
        assert_eq!(
            release_lease(&database, &takeover).unwrap_err().code,
            "stale_run_version"
        );
    }

    #[test]
    fn concurrent_acquisition_and_renewal_mutation_races_are_serialized() {
        let directory = tempdir().expect("db dir");
        let db_path = directory.path().join("durable.db");
        let project_dir = tempdir().expect("project dir");
        fs::write(project_dir.path().join("package.json"), "{}").expect("manifest");
        let root = canonicalize_grant_root(project_dir.path().to_str().expect("project root str"))
            .expect("canonical root")
            .to_string_lossy()
            .into_owned();
        let run_id = {
            let database = Database::open(&db_path).expect("database");
            let (_project_id, chat_id) = database
                .with_connection(|connection| {
                    let project = create_project(connection, "Concurrent", &root)?;
                    let chat = create_chat_shell(connection, &project.id, None)?;
                    Ok((project.id, chat.id))
                })
                .expect("fixture");
            create_durable(&database, &chat_id).id
        };

        let barrier = Arc::new(Barrier::new(3));
        let mut handles = Vec::new();
        for _ in 0..2 {
            let path = db_path.clone();
            let id = run_id.clone();
            let barrier = barrier.clone();
            handles.push(thread::spawn(move || {
                let database = Database::open(&path).expect("thread database");
                barrier.wait();
                acquire_lease(&database, &id, None)
            }));
        }
        barrier.wait();
        let results: Vec<_> = handles
            .into_iter()
            .map(|handle| handle.join().expect("thread join"))
            .collect();
        let successes: Vec<_> = results.iter().filter(|result| result.is_ok()).collect();
        assert_eq!(successes.len(), 1);
        let failure = results
            .iter()
            .find_map(|result| result.as_ref().err())
            .expect("one failed contender");
        assert_eq!(failure.code, "lease_held");

        let token = results
            .iter()
            .find_map(|result| result.as_ref().ok())
            .expect("one successful lease")
            .clone();
        let barrier = Arc::new(Barrier::new(3));
        let renew_handle = {
            let path = db_path.clone();
            let token = token.clone();
            let barrier = barrier.clone();
            thread::spawn(move || {
                let database = Database::open(&path).expect("renew database");
                barrier.wait();
                renew_lease(&database, &token)
            })
        };
        let allocate_handle = {
            let path = db_path.clone();
            let token = token.clone();
            let barrier = barrier.clone();
            thread::spawn(move || {
                let database = Database::open(&path).expect("allocate database");
                barrier.wait();
                allocate_model_request_in_db(&database, &token, None)
            })
        };
        barrier.wait();
        let renewed = renew_handle.join().expect("renew join").expect("renew");
        let allocation = allocate_handle
            .join()
            .expect("allocate join")
            .expect("allocate");
        assert_eq!(renewed.lease_epoch, token.lease_epoch);
        assert_eq!(allocation.attempt.attempt_number, 1);
        assert_eq!(allocation.attempt.model_turn_index, 1);

        let final_state: (i64, String, i64, Option<String>, i64) = Database::open(&db_path)
            .expect("verify database")
            .with_connection(|connection| {
                let row = connection.query_row(
                    "SELECT run_version, status, lease_epoch, lease_owner
                         FROM agent_runs WHERE id = ?1",
                    params![run_id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                let in_flight: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests
                         WHERE run_id = ?1 AND status = 'in_flight'",
                    params![run_id],
                    |row| row.get(0),
                )?;
                Ok((row.0, row.1, row.2, row.3, in_flight))
            })
            .expect("final state");
        assert_eq!(final_state.0, 2);
        assert_eq!(final_state.1, "executing_model");
        assert_eq!(final_state.2, 1);
        assert_eq!(final_state.3.as_deref(), Some(token.lease_owner.as_str()));
        assert_eq!(final_state.4, 1);
    }

    #[test]
    fn allocates_turns_and_records_explicit_unknown_retry() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);

        let (token, attempt) = start_attempt(&database, &run.id);
        assert_eq!(attempt.attempt_number, 1);
        assert_eq!(attempt.model_turn_index, 1);
        assert!(attempt.retry_of_attempt_id.is_none());
        assert_eq!(attempt.status, "in_flight");
        assert_eq!(
            allocate_model_request_in_db(&database, &token, None)
                .unwrap_err()
                .code,
            "model_request_in_flight"
        );

        let mut plan = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::JsonPlanAction,
            "{\"action\":\"plan\",\"steps\":[\"Inspect\"]}",
        );
        plan.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Plan,
            tool_name: None,
            tool_input: None,
            plan_steps: Some(vec!["Inspect".to_string()]),
            summary: None,
        });
        plan.json_invocation_kind = Some(DurableJsonActionKind::Plan);
        let planned = commit_model_response_in_db(&database, plan).expect("plan commit");
        assert_eq!(planned.run.status, "executing_model");
        let duplicate_checkpoint = database.with_connection(|connection| {
            Ok(connection.execute(
                "INSERT INTO agent_checkpoints (
                    run_id, seq, checkpoint_kind, model_turn_index, model_request_id,
                    assistant_message_id, response_outcome, state_after, tool_call_count,
                    response_excerpt, error_code, precommitted_results_json, created_at
                 ) VALUES (?1, 99, 'model_response', 1, ?2, NULL, 'json_finish_action',
                           'completed', 0, '', NULL, NULL, 1)",
                params![planned.run.id, attempt.id],
            )?)
        });
        assert!(duplicate_checkpoint.is_err());
        let next_token = planned.lease_token.expect("retained lease");
        let next = allocate_model_request_in_db(&database, &next_token, None)
            .expect("second turn allocation");
        assert_eq!(next.attempt.model_turn_index, 2);
        assert_eq!(next.attempt.attempt_number, 1);
        assert!(next.attempt.retry_of_attempt_id.is_none());

        let retry_database = Database::open_in_memory().expect("retry database");
        let retry_fixture = make_fixture(&retry_database);
        let retry_run = create_durable(&retry_database, &retry_fixture.chat_id);
        let (_token, original) = start_attempt(&retry_database, &retry_run.id);
        expire_durable_lease(&retry_database, &retry_run.id);
        assert_eq!(recover_durable_runs(&retry_database).expect("recover"), 1);
        assert_eq!(
            recover_durable_runs(&retry_database).expect("idempotent recover"),
            0
        );

        let attempts_after_recovery: i64 = retry_database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                    params![retry_run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("attempt count");
        assert_eq!(attempts_after_recovery, 1);

        let retry_lease = acquire_lease(&retry_database, &retry_run.id, None).expect("retry lease");
        assert_eq!(
            allocate_model_request_in_db(&retry_database, &retry_lease, None)
                .unwrap_err()
                .code,
            "invalid_durable_state"
        );
        let retry_error =
            allocate_model_request_in_db(&retry_database, &retry_lease, Some(original.id.clone()))
                .expect_err("legacy retry path must require native resume freshness");
        assert_eq!(retry_error.code, "resume_required");
        let attempts_after_retry: i64 = retry_database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                    params![retry_run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("attempt count after retry rejection");
        assert_eq!(attempts_after_retry, 1);

        let original_row: (String, i64, Option<String>) = retry_database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, attempt_number, retry_of_attempt_id
                     FROM agent_model_requests WHERE id = ?1",
                    params![original.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?)
            })
            .expect("original attempt");
        assert_eq!(original_row, ("unknown".to_string(), 1, None));

        let duplicate = retry_database.with_connection(|connection| {
            Ok(connection.execute(
                "INSERT INTO agent_model_requests (
                    id, run_id, model_turn_index, attempt_number, status,
                    client_request_id, request_hash, created_at
                 ) VALUES ('dup', ?1, 1, 1, 'failed', 'client-dup', 'hash', 1)",
                params![retry_run.id],
            )?)
        });
        assert!(duplicate.is_err());
    }

    #[test]
    fn commits_native_tool_calls_with_final_fail_closed_results_and_recovery() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::write(Path::new(&fixture.root).join("note.txt"), "note contents").expect("note");
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);

        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "I will inspect and edit.",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "call_mutate".to_string(),
                name: "unsupported_tool".to_string(),
                arguments: json!({"path": "note.txt"}),
            },
            DurableToolCallInput {
                id: "call_read".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "note.txt"}),
            },
        ];
        let committed = commit_model_response_in_db(&database, input).expect("commit native calls");
        assert_eq!(committed.run.status, "executing_tools");
        assert_eq!(committed.run.steps_used, 1);
        assert_eq!(committed.run.tool_calls_used, 2);
        assert_eq!(committed.checkpoint.seq, 1);
        assert_eq!(committed.checkpoint.state_after, "executing_tools");
        assert_eq!(committed.checkpoint.tool_call_count, 2);
        assert!(committed.lease_token.is_some());
        assert!(committed.precommitted_results.as_ref().is_some_and(
            |value| value["native"]["call_mutate"]["errorCode"] == DURABLE_NATIVE_TOOL_ERROR_CODE
                && value["native"]["call_mutate"]["budgetDisposition"]
                    == BUDGET_DISPOSITION_CONSUMED
                && value["native"]["call_read"]["ok"] == true
                && value["native"]["call_read"]["errorCode"] == Value::Null
                && value["native"]["call_read"]["budgetDisposition"] == BUDGET_DISPOSITION_CONSUMED
        ));

        database
            .with_connection(|connection| {
                let assistant: (String, String, String) = connection.query_row(
                    "SELECT role, content, tool_calls_json FROM agent_messages
                     WHERE run_id = ?1 AND role = 'assistant'",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?;
                assert_eq!(assistant.0, "assistant");
                assert_eq!(assistant.1, "I will inspect and edit.");
                assert_eq!(
                    serde_json::from_str::<Vec<Value>>(&assistant.2)
                        .expect("tool calls")
                        .len(),
                    2
                );

                let results: Vec<(String, String, Option<String>, Option<String>)> = connection
                    .prepare(
                        "SELECT tool_call_id, result_state, result_json, content
                         FROM agent_messages
                         WHERE run_id = ?1 AND role = 'tool' ORDER BY sequence",
                    )?
                    .query_map(params![run.id], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert_eq!(results.len(), 2);
                assert_eq!(results[0].0, "call_mutate");
                assert_eq!(results[0].1, "final");
                let result_json: Value =
                    serde_json::from_str(results[0].2.as_deref().expect("result json"))
                        .expect("json");
                assert_eq!(result_json["errorCode"], DURABLE_NATIVE_TOOL_ERROR_CODE);
                assert_eq!(
                    result_json["budgetDisposition"],
                    BUDGET_DISPOSITION_CONSUMED
                );
                assert_eq!(
                    results[0].3.as_deref(),
                    Some(
                        format!(
                            "Error: [{}] {}",
                            DURABLE_NATIVE_TOOL_ERROR_CODE, DURABLE_NATIVE_TOOL_ERROR_MESSAGE
                        )
                        .as_str()
                    )
                );
                assert_eq!(results[1].0, "call_read");
                assert_eq!(results[1].1, "final");
                let read_result: Value =
                    serde_json::from_str(results[1].2.as_deref().expect("read result json"))
                        .expect("json");
                assert_eq!(read_result["ok"], true);
                assert_eq!(read_result["errorCode"], Value::Null);
                assert_eq!(
                    read_result["budgetDisposition"],
                    BUDGET_DISPOSITION_CONSUMED
                );
                assert!(
                    results[1]
                        .3
                        .as_deref()
                        .is_some_and(|content| content.contains("note contents"))
                );
                Ok(())
            })
            .expect("native result rows");

        let token = committed.lease_token.expect("lease");
        let version_before = committed.run.run_version;
        let existing =
            consume_durable_tool_call_in_db(&database, &token, &attempt.id, "call_mutate")
                .expect("compatibility lookup returns existing accounting");
        assert_eq!(existing.run.run_version, version_before);
        assert_eq!(existing.run.tool_calls_used, 2);
        let existing_again =
            consume_durable_tool_call_in_db(&database, &token, &attempt.id, "call_mutate")
                .expect("repeated lookup is idempotent");
        assert_eq!(existing_again.run.run_version, version_before);
        assert_eq!(existing_again.run.tool_calls_used, 2);

        let second = allocate_model_request_in_db(&database, &token, None)
            .expect("fully accounted native batch can allocate next turn");
        assert_eq!(second.attempt.model_turn_index, 2);
        assert_eq!(second.attempt.attempt_number, 1);
        assert_eq!(second.lease_token.run_version, version_before + 1);
    }

    #[test]
    fn commits_json_fallback_outcomes_atomically_and_rejects_on_rollback() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::write(Path::new(&fixture.root).join("a.txt"), "json-readable").expect("a.txt");
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);

        database
            .with_connection(|connection| {
                connection.execute_batch(
                    "CREATE TRIGGER test_fail_checkpoint BEFORE INSERT ON agent_checkpoints
                     BEGIN SELECT RAISE(ABORT, 'test checkpoint failure'); END;",
                )?;
                Ok(())
            })
            .expect("failure trigger");

        let mut tool_action = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::JsonToolAction,
            "{\"action\":\"tool\",\"tool\":\"read_file\",\"input\":{\"path\":\"a.txt\"}}",
        );
        tool_action.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Tool,
            tool_name: Some("read_file".to_string()),
            tool_input: Some(json!({"path": "a.txt"})),
            plan_steps: None,
            summary: None,
        });
        tool_action.json_invocation_kind = Some(DurableJsonActionKind::Tool);
        let failed = commit_model_response_in_db(&database, tool_action.clone())
            .expect_err("checkpoint trigger must abort");
        assert_eq!(failed.code, "database_error");

        database
            .with_connection(|connection| {
                connection.execute_batch("DROP TRIGGER test_fail_checkpoint;")?;
                let checkpoint_count: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let message_count: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let (attempt_status, run_status, tool_calls_used, steps_used): (
                    String,
                    String,
                    i64,
                    i64,
                ) = connection.query_row(
                    "SELECT (SELECT status FROM agent_model_requests WHERE id = ?1),
                            status, tool_calls_used, steps_used
                     FROM agent_runs WHERE id = ?2",
                    params![attempt.id, run.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                assert_eq!(checkpoint_count, 0);
                assert_eq!(message_count, 0);
                assert_eq!(attempt_status, "in_flight");
                assert_eq!(run_status, "executing_model");
                assert_eq!((tool_calls_used, steps_used), (0, 0));
                Ok(())
            })
            .expect("atomic rollback");

        let committed =
            commit_model_response_in_db(&database, tool_action).expect("json tool action commit");
        assert_eq!(committed.run.status, "executing_tools");
        assert_eq!(committed.run.steps_used, 1);
        assert_eq!(committed.run.tool_calls_used, 1);
        assert_eq!(committed.checkpoint.response_outcome, "json_tool_action");
        assert_eq!(
            committed
                .precommitted_results
                .as_ref()
                .expect("precommitted")["json"]["toolName"],
            "read_file"
        );
        assert_eq!(
            committed
                .precommitted_results
                .as_ref()
                .expect("precommitted")["json"]["result"]["ok"],
            true
        );
        assert_eq!(
            committed
                .precommitted_results
                .as_ref()
                .expect("precommitted")["json"]["result"]["errorCode"],
            Value::Null
        );
        assert!(
            committed
                .precommitted_results
                .as_ref()
                .expect("precommitted")["json"]["result"]["content"]
                .as_str()
                .is_some_and(|content| content.contains("json-readable"))
        );

        database
            .with_connection(|connection| {
                let messages: Vec<(String, String, i64, Option<String>, Option<String>)> =
                    connection
                        .prepare(
                            "SELECT role, content, synthetic, tool_call_id, result_state
                             FROM agent_messages WHERE run_id = ?1 ORDER BY sequence",
                        )?
                        .query_map(params![run.id], |row| {
                            Ok((
                                row.get(0)?,
                                row.get(1)?,
                                row.get(2)?,
                                row.get(3)?,
                                row.get(4)?,
                            ))
                        })?
                        .collect::<Result<Vec<_>, _>>()?;
                assert_eq!(messages.len(), 2);
                assert_eq!(messages[0].0, "assistant");
                assert_eq!(messages[0].2, 0);
                assert_eq!(messages[1].0, "user");
                assert_eq!(messages[1].2, 1);
                assert!(messages[1].1.contains("json-readable"));
                assert!(messages[1].3.is_none());
                assert_eq!(messages[1].4.as_deref(), Some("final"));
                let tool_rows: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND role = 'tool'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(tool_rows, 0);
                Ok(())
            })
            .expect("json fallback history");
        expire_durable_lease(&database, &run.id);
        assert_eq!(
            recover_durable_runs(&database).expect("recover committed json action"),
            1
        );
        let synthetic_count: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND role = 'user' AND synthetic = 1",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("synthetic count");
        assert_eq!(synthetic_count, 1);

        let finish_fixture = make_fixture(&database);
        let finish_run = create_durable(&database, &finish_fixture.chat_id);
        let (finish_token, finish_attempt) = start_attempt(&database, &finish_run.id);
        let mut finish = commit_input(
            &finish_token,
            &finish_attempt.id,
            DurableResponseOutcome::JsonFinishAction,
            "{\"action\":\"finish\",\"summary\":\"Done\"}",
        );
        finish.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Finish,
            tool_name: None,
            tool_input: None,
            plan_steps: None,
            summary: Some("Done".to_string()),
        });
        finish.json_invocation_kind = Some(DurableJsonActionKind::Finish);
        let finished = commit_model_response_in_db(&database, finish).expect("finish commit");
        assert_eq!(finished.run.status, "completed");
        assert_eq!(finished.run.summary.as_deref(), Some("Done"));
        assert!(finished.lease_token.is_none());
        assert_eq!(finished.checkpoint.assistant_message_id, None);
        assert_eq!(finished.run.tool_calls_used, 1);
        let finish_messages: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages WHERE run_id = ?1",
                    params![finish_run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("finish messages");
        assert_eq!(finish_messages, 0);

        let plan_fixture = make_fixture(&database);
        let plan_run = create_durable(&database, &plan_fixture.chat_id);
        let (plan_token, plan_attempt) = start_attempt(&database, &plan_run.id);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET plan_recovery_failures = 1 WHERE id = ?1",
                    params![plan_run.id],
                )?;
                Ok(())
            })
            .expect("seed plan recovery failure");
        let mut plan = commit_input(
            &plan_token,
            &plan_attempt.id,
            DurableResponseOutcome::JsonPlanAction,
            "{\"action\":\"plan\",\"steps\":[\"Inspect\",\"Fix\"]}",
        );
        plan.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Plan,
            tool_name: None,
            tool_input: None,
            plan_steps: Some(vec!["Inspect".to_string(), "Fix".to_string()]),
            summary: None,
        });
        plan.json_invocation_kind = Some(DurableJsonActionKind::Plan);
        let planned = commit_model_response_in_db(&database, plan).expect("plan commit");
        assert_eq!(planned.run.status, "executing_model");
        assert!(planned.run.plan_recorded);
        assert_eq!(planned.run.plan_recovery_failures, 0);
        assert_eq!(planned.run.plan, Some(json!(["Inspect", "Fix"])));
        assert_eq!(planned.run.tool_calls_used, 1);
        assert_eq!(planned.checkpoint.state_after, "executing_model");
        assert!(planned.lease_token.is_some());
        database
            .with_connection(|connection| {
                let messages: Vec<(String, i64, String)> = connection
                    .prepare(
                        "SELECT role, synthetic, content FROM agent_messages
                         WHERE run_id = ?1 ORDER BY sequence",
                    )?
                    .query_map(params![plan_run.id], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert_eq!(messages.len(), 2);
                assert_eq!(messages[0].0, "assistant");
                assert_eq!(messages[1].0, "user");
                assert_eq!(messages[1].1, 1);
                assert!(messages[1].2.starts_with("Plan recorded."));
                Ok(())
            })
            .expect("plan history");
    }

    #[test]
    fn commits_non_final_parse_and_budget_outcomes_with_real_counters() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);

        let continuation = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeNonFinalContinuation,
            "I think this is fine in plain text.",
        );
        let committed =
            commit_model_response_in_db(&database, continuation.clone()).expect("continuation");
        assert_eq!(committed.run.status, "executing_model");
        assert_eq!(committed.run.non_final_failures, 1);
        assert_eq!(committed.run.tool_calls_used, 0);
        assert_eq!(committed.checkpoint.state_after, "executing_model");
        database
            .with_connection(|connection| {
                let content: String = connection.query_row(
                    "SELECT content FROM agent_messages
                     WHERE run_id = ?1 AND role = 'user' AND synthetic = 1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(
                    content,
                    "Your previous response was not a final answer and did not call a tool or finish. Continue by calling a tool or finish."
                );
                Ok(())
            })
            .expect("correction message");
        let token2 = committed.lease_token.expect("lease");
        let second = allocate_model_request_in_db(&database, &token2, None).expect("second turn");
        let mut failure = commit_input(
            &second.lease_token,
            &second.attempt.id,
            DurableResponseOutcome::NativeNonFinalFailure,
            "   ",
        );
        failure.json_invocation_kind = None;
        let failed = commit_model_response_in_db(&database, failure).expect("failure threshold");
        assert_eq!(failed.run.status, "failed");
        assert_eq!(failed.run.non_final_failures, 2);
        assert_eq!(failed.run.error_code.as_deref(), Some("non_final_response"));
        assert!(
            failed
                .run
                .error
                .as_deref()
                .is_some_and(|error| error.contains("empty response"))
        );
        assert!(failed.lease_token.is_none());
        let message_count: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("message count");
        assert_eq!(message_count, 2);

        let parse_fixture = make_fixture(&database);
        let parse_run = create_durable(&database, &parse_fixture.chat_id);
        let (parse_token, parse_attempt) = start_attempt(&database, &parse_run.id);
        let mut parse_continuation = commit_input(
            &parse_token,
            &parse_attempt.id,
            DurableResponseOutcome::JsonParseContinuation,
            "{\"action\":\"tool\",\"tool\":7}",
        );
        parse_continuation.json_invocation_kind = Some(DurableJsonActionKind::Tool);
        parse_continuation.parse_error = Some("tool must be a string".to_string());
        let parsed =
            commit_model_response_in_db(&database, parse_continuation).expect("parse continuation");
        assert_eq!(parsed.run.status, "executing_model");
        assert_eq!(parsed.run.parse_failures, 1);
        assert_eq!(parsed.run.tool_calls_used, 1);
        assert_eq!(
            parsed.checkpoint.response_outcome,
            "json_parse_continuation"
        );
        database
            .with_connection(|connection| {
                let content: String = connection.query_row(
                    "SELECT content FROM agent_messages
                     WHERE run_id = ?1 AND role = 'user' AND synthetic = 1",
                    params![parse_run.id],
                    |row| row.get(0),
                )?;
                assert!(content.contains("The previous response was invalid: tool must be a string Return exactly one JSON action."));
                Ok(())
            })
            .expect("parse correction");
        let parse_token2 = parsed.lease_token.expect("lease");
        let parse_second = allocate_model_request_in_db(&database, &parse_token2, None)
            .expect("second parse turn");
        let mut parse_failure = commit_input(
            &parse_second.lease_token,
            &parse_second.attempt.id,
            DurableResponseOutcome::JsonParseFailure,
            "not json at all",
        );
        parse_failure.parse_error = Some("Could not parse an agent action.".to_string());
        let parse_failed =
            commit_model_response_in_db(&database, parse_failure).expect("parse failure");
        assert_eq!(parse_failed.run.status, "failed");
        assert_eq!(parse_failed.run.parse_failures, 2);
        assert_eq!(
            parse_failed.run.error.as_deref(),
            Some("Could not parse an agent action.")
        );
        assert!(parse_failed.lease_token.is_none());

        let budget_fixture = make_fixture(&database);
        let budget_run =
            create_durable_run(&database, durable_input(&budget_fixture.chat_id, limits(1)))
                .expect("budget run");
        let (budget_token, budget_attempt) = start_attempt(&database, &budget_run.id);
        let mut first_plan = commit_input(
            &budget_token,
            &budget_attempt.id,
            DurableResponseOutcome::JsonPlanAction,
            "{\"action\":\"plan\",\"steps\":[\"One\"]}",
        );
        first_plan.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Plan,
            tool_name: None,
            tool_input: None,
            plan_steps: Some(vec!["One".to_string()]),
            summary: None,
        });
        first_plan.json_invocation_kind = Some(DurableJsonActionKind::Plan);
        let first = commit_model_response_in_db(&database, first_plan).expect("first plan");
        assert_eq!(first.run.tool_calls_used, 1);
        let budget_token2 = first.lease_token.expect("lease");
        let error = allocate_model_request_in_db(&database, &budget_token2, None)
            .expect_err("tool call limit");
        assert_eq!(error.code, "tool_limit_reached");
        let paused = get_durable_run_in_db(&database, &budget_run.id).expect("paused run");
        assert_eq!(paused.status, "interrupted");
        assert_eq!(paused.error_code.as_deref(), Some("tool_limit_reached"));
        assert_eq!(paused.tool_calls_used, 1);
    }

    #[test]
    fn calls_beyond_the_limit_are_reported_back_and_fail_request_has_no_checkpoint() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::write(Path::new(&fixture.root).join("a.txt"), "alpha").expect("a.txt");
        let run = create_durable_run(&database, durable_input(&fixture.chat_id, limits(1)))
            .expect("budget run");
        let (token, attempt) = start_attempt(&database, &run.id);

        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Batch",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "call_1".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "a.txt"}),
            },
            DurableToolCallInput {
                id: "call_2".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "b.txt"}),
            },
        ];
        let committed = commit_model_response_in_db(&database, input).expect("native batch");
        assert_eq!(committed.run.status, "executing_tools");
        assert_eq!(committed.run.error_code, None);
        assert_eq!(committed.run.tool_calls_used, 1);
        assert_eq!(committed.checkpoint.state_after, "executing_tools");
        assert_eq!(committed.checkpoint.response_outcome, "native_tool_calls");
        let lease = committed.lease_token.clone().expect("lease");
        let error =
            allocate_model_request_in_db(&database, &lease, None).expect_err("tool call limit");
        assert_eq!(error.code, "tool_limit_reached");
        let paused_version = committed.run.run_version + 1;
        assert!(
            committed
                .precommitted_results
                .as_ref()
                .is_some_and(|value| {
                    value["native"]["call_1"]["ok"] == true
                        && value["native"]["call_1"]["errorCode"] == Value::Null
                        && value["native"]["call_1"]["budgetDisposition"]
                            == BUDGET_DISPOSITION_CONSUMED
                        && value["native"]["call_2"]["errorCode"] == "tool_limit_reached"
                        && value["native"]["call_2"]["budgetDisposition"]
                            == BUDGET_DISPOSITION_BUDGET_EXHAUSTED
                })
        );

        database
            .with_connection(|connection| {
                let run_row: (String, Option<String>, Option<String>, i64, i64) = connection
                    .query_row(
                        "SELECT status, error_code, lease_owner, tool_calls_used, run_version
                         FROM agent_runs WHERE id = ?1",
                        params![run.id],
                        |row| {
                            Ok((
                                row.get(0)?,
                                row.get(1)?,
                                row.get(2)?,
                                row.get(3)?,
                                row.get(4)?,
                            ))
                        },
                    )?;
                assert_eq!(
                    run_row,
                    (
                        "interrupted".to_string(),
                        Some("tool_limit_reached".to_string()),
                        None,
                        1,
                        paused_version
                    )
                );
                let results: Vec<(String, String, String)> = connection
                    .prepare(
                        "SELECT tool_call_id, result_state, result_json FROM agent_messages
                         WHERE run_id = ?1 AND role = 'tool' ORDER BY tool_call_id",
                    )?
                    .query_map(params![run.id], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert_eq!(results.len(), 2);
                assert_eq!(
                    (results[0].0.as_str(), results[0].1.as_str()),
                    ("call_1", "final")
                );
                assert_eq!(
                    (results[1].0.as_str(), results[1].1.as_str()),
                    ("call_2", "final")
                );
                let second_result: Value =
                    serde_json::from_str(&results[1].2).expect("second result json");
                assert_eq!(second_result["errorCode"], "tool_limit_reached");
                assert_eq!(
                    second_result["budgetDisposition"],
                    BUDGET_DISPOSITION_BUDGET_EXHAUSTED
                );
                let checkpoints: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(checkpoints, 1);
                Ok(())
            })
            .expect("batch budget state");

        let fail_fixture = make_fixture(&database);
        let fail_run = create_durable(&database, &fail_fixture.chat_id);
        let (fail_token, fail_attempt) = start_attempt(&database, &fail_run.id);
        let failed = fail_model_request_in_db(
            &database,
            &fail_token,
            &fail_attempt.id,
            Some("provider_error".to_string()),
            "Provider failed".to_string(),
        )
        .expect("fail model request");
        assert_eq!(failed.status, "failed");
        assert_eq!(failed.error_code.as_deref(), Some("provider_error"));
        database
            .with_connection(|connection| {
                let checkpoints: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![fail_run.id],
                    |row| row.get(0),
                )?;
                let attempt_status: String = connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![fail_attempt.id],
                    |row| row.get(0),
                )?;
                assert_eq!(checkpoints, 0);
                assert_eq!(attempt_status, "failed");
                Ok(())
            })
            .expect("failed attempt persisted without checkpoint");
    }

    #[test]
    fn legacy_ipc_rejects_durable_linked_rows_before_side_effects() {
        let database = Arc::new(Database::open_in_memory().expect("database"));
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);

        let stage_error = database
            .with_connection(|connection| {
                stage_change(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    Some(&run.id),
                    "durable.txt",
                    "create",
                    "content",
                )
            })
            .expect_err("durable stage blocked");
        assert_eq!(stage_error.code, LEGACY_DURABLE_GUARD_CODE);

        let propose_error = database
            .with_connection(|connection| {
                propose_command(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    Some(&run.id),
                    "cmd",
                    &["/C".to_string(), "echo".to_string(), "durable".to_string()],
                    "",
                    Some("durable command"),
                    None,
                )
            })
            .expect_err("durable command blocked");
        assert_eq!(propose_error.code, LEGACY_DURABLE_GUARD_CODE);

        let (staged, command) = database
            .with_connection(|connection| {
                let now = now_millis();
                connection.execute(
                    "INSERT INTO staged_changes (
                        id, project_id, chat_id, agent_run_id, relative_path, change_kind,
                        base_hash, base_content, proposed_content, status, error, created_at, updated_at
                     ) VALUES ('legacy-staged-durable', ?1, ?2, ?3, 'durable.txt', 'create',
                               NULL, NULL, 'should-not-write', 'pending', NULL, ?4, ?4)",
                    params![fixture.project_id, fixture.chat_id, run.id, now],
                )?;
                connection.execute(
                    "INSERT INTO command_runs (
                        id, project_id, chat_id, agent_run_id, program, arguments, cwd_relative,
                        reason, risk_level, status, exit_code, stdout, stderr, error,
                        output_truncated, timeout_seconds, created_at, started_at, finished_at
                     ) VALUES ('legacy-command-durable', ?1, ?2, ?3, 'git', '[\"status\"]', '',
                               'durable command', 'medium', 'pending', NULL, NULL, NULL, NULL,
                               0, 30, ?4, NULL, NULL)",
                    params![fixture.project_id, fixture.chat_id, run.id, now],
                )?;
                Ok((
                    "legacy-staged-durable".to_string(),
                    "legacy-command-durable".to_string(),
                ))
            })
            .expect("legacy-linked fixtures");

        let apply_error = database
            .with_connection(|connection| apply_change(connection, &staged))
            .expect_err("durable apply blocked");
        assert_eq!(apply_error.code, LEGACY_DURABLE_GUARD_CODE);
        let reject_stage_error = database
            .with_connection(|connection| reject_change(connection, &staged))
            .expect_err("durable reject blocked");
        assert_eq!(reject_stage_error.code, LEGACY_DURABLE_GUARD_CODE);

        let runtime = Arc::new(CommandRuntime::new());
        let approve_error = approve_command(database.clone(), runtime.clone(), &command)
            .expect_err("durable approve blocked");
        assert_eq!(approve_error.code, LEGACY_DURABLE_GUARD_CODE);
        let reject_command_error = database
            .with_connection(|connection| reject_command(connection, &command))
            .expect_err("durable command reject blocked");
        assert_eq!(reject_command_error.code, LEGACY_DURABLE_GUARD_CODE);
        let cancel_error =
            cancel_command(&database, &runtime, &command).expect_err("durable cancel blocked");
        assert_eq!(cancel_error.code, LEGACY_DURABLE_GUARD_CODE);

        let step_error = database
            .with_connection(|connection| {
                insert_step(connection, &run.id, "plan", "Blocked", None, "ok")
            })
            .expect_err("durable step append blocked");
        assert_eq!(step_error.code, LEGACY_DURABLE_GUARD_CODE);
        let update_error = database
            .with_connection(|connection| {
                update_run(connection, &run.id, "completed", Some("no"), None)
            })
            .expect_err("durable update blocked");
        assert_eq!(update_error.code, LEGACY_DURABLE_GUARD_CODE);

        database
            .with_connection(|connection| {
                let staged_status: String = connection.query_row(
                    "SELECT status FROM staged_changes WHERE id = ?1",
                    params![staged],
                    |row| row.get(0),
                )?;
                let command_status: String = connection.query_row(
                    "SELECT status FROM command_runs WHERE id = ?1",
                    params![command],
                    |row| row.get(0),
                )?;
                let run_state: (String, i64) = connection.query_row(
                    "SELECT status, run_version FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                assert_eq!(staged_status, "pending");
                assert_eq!(command_status, "pending");
                assert_eq!(run_state, ("created".to_string(), 0));
                assert!(!Path::new(&fixture.root).join("durable.txt").exists());
                Ok(())
            })
            .expect("no side effects");

        let manual_file = fs::read_to_string(Path::new(&fixture.root).join("package.json"))
            .expect("read manifest");
        assert!(!manual_file.is_empty());

        database
            .with_connection(|connection| {
                let manual = stage_change(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    None,
                    "manual.txt",
                    "create",
                    "manual",
                )?;
                let applied = apply_change(connection, &manual.summary.id)?;
                assert_eq!(applied.status, "accepted");
                let legacy = create_run(
                    connection,
                    &fixture.chat_id,
                    "Legacy goal",
                    "agent",
                    None,
                    None,
                )?;
                let legacy_stage = stage_change(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    Some(&legacy.id),
                    "legacy.txt",
                    "create",
                    "legacy",
                )?;
                assert_eq!(legacy_stage.summary.status, "pending");
                let manual_command = propose_command(
                    connection,
                    &fixture.project_id,
                    None,
                    None,
                    "git",
                    &["status".to_string(), "--short".to_string()],
                    "",
                    Some("manual"),
                    None,
                )?;
                assert_eq!(manual_command.summary.status, "pending");
                let legacy_step = insert_step(connection, &legacy.id, "plan", "Plan", None, "ok")?;
                assert_eq!(legacy_step.step_index, 1);
                let legacy_done =
                    update_run(connection, &legacy.id, "completed", Some("Done"), None)?;
                assert_eq!(legacy_done.status, "completed");
                Ok(())
            })
            .expect("manual and legacy operations still work");
        assert_eq!(
            fs::read_to_string(Path::new(&fixture.root).join("manual.txt")).expect("manual file"),
            "manual"
        );

        let _ = propose_command;
        let _ = list_steps;
    }

    #[test]
    fn native_non_mutating_categories_finalize_fail_closed_and_continue() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::write(Path::new(&fixture.root).join("a.txt"), "alpha").expect("a.txt");
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);

        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Batch with unsupported native categories.",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "plan-1".to_string(),
                name: "plan".to_string(),
                arguments: json!({"steps": ["Inspect"]}),
            },
            DurableToolCallInput {
                id: "read-1".to_string(),
                name: "list_files".to_string(),
                arguments: json!({"path": ""}),
            },
            DurableToolCallInput {
                id: "unknown-1".to_string(),
                name: "not_a_real_tool".to_string(),
                arguments: json!({}),
            },
            DurableToolCallInput {
                id: "invalid-args".to_string(),
                name: "read_file".to_string(),
                arguments: json!({}),
            },
            DurableToolCallInput {
                id: "dup-1".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "a.txt"}),
            },
            DurableToolCallInput {
                id: "dup-2".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "a.txt"}),
            },
            DurableToolCallInput {
                id: "mut-1".to_string(),
                name: "unsupported_tool".to_string(),
                arguments: json!({}),
            },
        ];
        let committed =
            commit_model_response_in_db(&database, input).expect("native categories commit");
        assert_eq!(committed.run.status, "executing_tools");
        assert_eq!(committed.run.tool_calls_used, 7);
        assert!(committed.run.plan_recorded);
        assert_eq!(committed.checkpoint.state_after, "executing_tools");
        let precommitted = committed.precommitted_results.expect("precommitted map");
        let native_map = precommitted["native"].as_object().expect("native map");
        assert_eq!(native_map.len(), 7);

        database
            .with_connection(|connection| {
                let rows: Vec<(String, String, String)> = connection
                    .prepare(
                        "SELECT tool_call_id, result_state, result_json FROM agent_messages
                         WHERE run_id = ?1 AND role = 'tool' ORDER BY sequence",
                    )?
                    .query_map(params![run.id], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert_eq!(rows.len(), 7);
                for (call_id, state, result_json) in rows {
                    assert_eq!(state, "final", "{call_id}");
                    let result: Value = serde_json::from_str(&result_json).expect("result json");
                    assert_eq!(result["budgetDisposition"], BUDGET_DISPOSITION_CONSUMED);
                    if call_id == "plan-1" {
                        assert_eq!(result["ok"], true);
                        assert_eq!(result["errorCode"], Value::Null);
                    } else if call_id == "read-1" || call_id == "dup-1" || call_id == "dup-2" {
                        assert_eq!(result["ok"], true, "{call_id}");
                        assert_eq!(result["errorCode"], Value::Null, "{call_id}");
                    } else if call_id == "invalid-args" {
                        assert_eq!(result["ok"], false);
                        assert_eq!(result["errorCode"], "invalid_arguments");
                    } else {
                        assert_eq!(
                            result["errorCode"], DURABLE_NATIVE_TOOL_ERROR_CODE,
                            "{call_id}"
                        );
                    }
                }
                let provisional: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND role = 'tool' AND result_state = 'provisional'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(provisional, 0);
                Ok(())
            })
            .expect("native category results");

        let next_token = committed.lease_token.expect("lease");
        let next = allocate_model_request_in_db(&database, &next_token, None)
            .expect("all consumed native calls can continue");
        assert_eq!(next.attempt.model_turn_index, 2);
    }

    #[test]
    fn finish_commits_completion_assessment_event_atomically() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut finish = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::JsonFinishAction,
            "{\"action\":\"finish\",\"summary\":\"No changes\"}",
        );
        finish.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Finish,
            tool_name: None,
            tool_input: None,
            plan_steps: None,
            summary: Some("No changes".to_string()),
        });
        finish.json_invocation_kind = Some(DurableJsonActionKind::Finish);
        let finished = commit_model_response_in_db(&database, finish).expect("finish commit");
        assert_eq!(finished.run.status, "completed");
        let timeline =
            crate::durable_projection::get_durable_run_timeline_in_db(&database, &run.id)
                .expect("timeline");
        let completion = timeline.completion.expect("completion assessment");
        assert_eq!(completion.kind, "unverified");
        assert_eq!(completion.reported_summary, "No changes");
        assert_eq!(completion.run_version, finished.run.run_version);
        assert_eq!(completion.checkpoint_seq, finished.run.checkpoint_seq);
        assert!(completion.workspace_fingerprint_at_assessment.is_some());
        assert_eq!(completion.fingerprint_coverage, "bounded");
        assert_eq!(completion.execution_summary.succeeded_operations, 0);
        assert_eq!(timeline.verification.status, "none");
        let stored_events: Vec<(i64, Value)> = database
            .with_connection(|connection| {
                Ok(connection
                    .prepare(
                        "SELECT run_version, payload_json FROM agent_state_events
                         WHERE run_id = ?1 AND event_kind = 'run_completion_assessed'",
                    )?
                    .query_map(params![run.id], |row| {
                        let raw: Option<String> = row.get(1)?;
                        Ok((
                            row.get(0)?,
                            serde_json::from_str::<Value>(raw.as_deref().unwrap_or("null"))
                                .unwrap_or(Value::Null),
                        ))
                    })?
                    .collect::<Result<Vec<_>, _>>()?)
            })
            .expect("completion events");
        assert_eq!(stored_events.len(), 1);
        assert_eq!(stored_events[0].0, finished.run.run_version);
        assert_eq!(
            stored_events[0].1,
            serde_json::to_value(&completion).expect("completion json")
        );

        let op_fixture = make_fixture(&database);
        let op_run = create_durable(&database, &op_fixture.chat_id);
        let (op_token, op_attempt) = start_attempt(&database, &op_run.id);
        let create_input = json_action_input(
            &op_token,
            &op_attempt.id,
            "create_file",
            json!({"path": "created.txt", "content": "created content"}),
        );
        let committed =
            commit_model_response_in_db(&database, create_input).expect("create action");
        assert_eq!(committed.run.status, "awaiting_approval");
        let operations = list_operations(&database, &op_run.id).expect("operations");
        assert_eq!(operations.len(), 1);
        let approved = approve_operation(&database, &operations[0].id, operations[0].run_version)
            .expect("approve operation");
        let executed =
            execute_operation(&database, &operations[0].id, approved.summary.run_version)
                .expect("execute operation");
        assert_eq!(executed.outcome, "succeeded");
        assert_eq!(executed.operation.summary.execution_state, "succeeded");
        let resumed = resume_durable_run(
            &database,
            &op_run.id,
            executed.operation.summary.run_version,
            None,
        )
        .expect("resume after file operation");
        let mut finish_input = commit_input(
            &resumed.lease_token,
            &resumed.attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Done",
        );
        finish_input.tool_calls = vec![DurableToolCallInput {
            id: "finish-call".to_string(),
            name: "finish".to_string(),
            arguments: json!({"summary": "Created the file."}),
        }];
        let finished_op =
            commit_model_response_in_db(&database, finish_input).expect("finish after file op");
        assert_eq!(finished_op.run.status, "completed");
        let timeline =
            crate::durable_projection::get_durable_run_timeline_in_db(&database, &op_run.id)
                .expect("op timeline");
        assert_eq!(timeline.verification.status, "none");
        let completion = timeline.completion.expect("completion assessment");
        assert_eq!(completion.kind, "execution_confirmed");
        assert_eq!(completion.reported_summary, "Created the file.");
        assert_eq!(completion.execution_summary.succeeded_operations, 1);
        assert_eq!(completion.execution_summary.rejected_operations, 0);
        assert!(completion.workspace_fingerprint_at_assessment.is_some());
        assert_eq!(completion.fingerprint_coverage, "bounded");
        assert!(completion.blockers.is_empty());
        let event_count: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'run_completion_assessed'",
                    params![op_run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("completion event count");
        assert_eq!(event_count, 1);
    }

    #[test]
    fn finish_beside_other_calls_keeps_the_run_and_its_changes() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::write(Path::new(&fixture.root).join("a.txt"), "alpha").expect("a.txt");
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);

        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Finish batch",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "read-before".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "a.txt"}),
            },
            DurableToolCallInput {
                id: "finish-1".to_string(),
                name: "finish".to_string(),
                arguments: json!({"summary": "Done"}),
            },
            DurableToolCallInput {
                id: "mut-after".to_string(),
                name: "create_file".to_string(),
                arguments: json!({"path": "after.txt", "content": "x"}),
            },
        ];
        let committed = commit_model_response_in_db(&database, input).expect("finish commit");
        assert_eq!(committed.run.status, "awaiting_approval");
        assert!(committed.run.error_code.is_none());
        assert_eq!(committed.run.tool_calls_used, 3);
        let results = committed.precommitted_results.expect("results");
        assert_eq!(results["native"]["read-before"]["ok"], true);
        assert_eq!(
            results["native"]["finish-1"]["errorCode"],
            FINISH_NOT_ALONE_ERROR_CODE
        );
        let operations =
            crate::durable_operations::list_operations(&database, &run.id).expect("operations");
        assert_eq!(operations.len(), 1);
        assert_eq!(operations[0].relative_path, "after.txt");
        assert_eq!(operations[0].decision_state, "pending");
    }

    #[test]
    fn native_duplicate_call_ids_are_rejected_before_budget_or_results() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let token_version = token.run_version;

        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Duplicate ids",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "same".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "a.txt"}),
            },
            DurableToolCallInput {
                id: "same".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "b.txt"}),
            },
        ];
        let error = commit_model_response_in_db(&database, input).expect_err("duplicate ids");
        assert_eq!(error.code, "invalid_model_response");

        database
            .with_connection(|connection| {
                let run_state: (String, i64, i64) = connection.query_row(
                    "SELECT status, run_version, tool_calls_used FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?;
                assert_eq!(run_state, ("executing_model".to_string(), token_version, 0));
                let attempt_status: String = connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![attempt.id],
                    |row| row.get(0),
                )?;
                assert_eq!(attempt_status, "in_flight");
                let messages: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let checkpoints: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!((messages, checkpoints), (0, 0));
                Ok(())
            })
            .expect("duplicate id state");
    }

    #[test]
    fn native_budget_is_atomic_idempotent_and_historical_calls_never_charge() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);

        let mut first = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "First call",
        );
        first.tool_calls = vec![DurableToolCallInput {
            id: "call-1".to_string(),
            name: "read_file".to_string(),
            arguments: json!({"path": "a.txt"}),
        }];
        let first_commit =
            commit_model_response_in_db(&database, first.clone()).expect("first commit");
        assert_eq!(first_commit.run.tool_calls_used, 1);
        let version_after_first = first_commit.run.run_version;
        let first_token = first_commit.lease_token.expect("lease");

        let existing =
            consume_durable_tool_call_in_db(&database, &first_token, &attempt.id, "call-1")
                .expect("existing lookup");
        assert_eq!(existing.run.run_version, version_after_first);
        assert_eq!(existing.run.tool_calls_used, 1);
        let existing_again =
            consume_durable_tool_call_in_db(&database, &first_token, &attempt.id, "call-1")
                .expect("repeat lookup");
        assert_eq!(existing_again.run.run_version, version_after_first);
        assert_eq!(existing_again.run.tool_calls_used, 1);

        let repeated_commit = commit_model_response_in_db(&database, {
            let mut replay = first;
            replay.token = first_token.clone();
            replay
        })
        .expect_err("replay");
        assert_eq!(repeated_commit.code, "invalid_durable_state");
        database
            .with_connection(|connection| {
                let state: (i64, i64) = connection.query_row(
                    "SELECT run_version, tool_calls_used FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                assert_eq!(state, (version_after_first, 1));
                let checkpoints: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(checkpoints, 1);
                Ok(())
            })
            .expect("replay no mutation");

        let second_alloc = allocate_model_request_in_db(&database, &first_token, None)
            .expect("second turn allocation");
        let mut second = commit_input(
            &second_alloc.lease_token,
            &second_alloc.attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Second call",
        );
        second.tool_calls = vec![DurableToolCallInput {
            id: "call-2".to_string(),
            name: "read_file".to_string(),
            arguments: json!({"path": "b.txt"}),
        }];
        let second_commit = commit_model_response_in_db(&database, second).expect("second commit");
        assert_eq!(second_commit.run.tool_calls_used, 2);
        let second_token = second_commit.lease_token.expect("lease");
        let version_after_second = second_commit.run.run_version;

        let historical =
            consume_durable_tool_call_in_db(&database, &second_token, &attempt.id, "call-1")
                .expect_err("historical call cannot charge");
        assert_eq!(historical.code, "tool_call_not_in_latest_checkpoint");
        database
            .with_connection(|connection| {
                let state: (i64, i64) = connection.query_row(
                    "SELECT run_version, tool_calls_used FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                assert_eq!(state, (version_after_second, 2));
                Ok(())
            })
            .expect("historical lookup no mutation");
    }

    #[test]
    fn allocation_rejects_missing_budget_disposition_in_committed_result() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "One mutation",
        );
        input.tool_calls = vec![DurableToolCallInput {
            id: "call-1".to_string(),
            name: "read_file".to_string(),
            arguments: json!({"path": "a.txt"}),
        }];
        let committed = commit_model_response_in_db(&database, input).expect("commit");
        let next_token = committed.lease_token.expect("lease");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_messages
                     SET result_json = '{\"ok\":false,\"errorCode\":\"durable_operations_not_implemented\"}'
                     WHERE run_id = ?1 AND role = 'tool' AND tool_call_id = 'call-1'",
                    params![run.id],
                )?;
                Ok(())
            })
            .expect("tamper disposition");
        let blocked = allocate_model_request_in_db(&database, &next_token, None)
            .expect_err("missing disposition blocks progression");
        assert_eq!(blocked.code, "tool_budget_incomplete");
        let attempts: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("attempt count");
        assert_eq!(attempts, 1);
    }

    #[test]
    fn json_non_mutating_tool_action_finalizes_fail_closed_and_continues() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::write(Path::new(&fixture.root).join("a.txt"), "json-readable").expect("a.txt");
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::JsonToolAction,
            "{\"action\":\"tool\",\"tool\":\"read_file\",\"input\":{\"path\":\"a.txt\"}}",
        );
        input.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Tool,
            tool_name: Some("read_file".to_string()),
            tool_input: Some(json!({"path": "a.txt"})),
            plan_steps: None,
            summary: None,
        });
        input.json_invocation_kind = Some(DurableJsonActionKind::Tool);
        let committed = commit_model_response_in_db(&database, input).expect("json read commit");
        assert_eq!(committed.run.status, "executing_tools");
        assert_eq!(committed.run.tool_calls_used, 1);
        assert_eq!(committed.checkpoint.response_outcome, "json_tool_action");
        let precommitted = committed.precommitted_results.expect("precommitted");
        assert_eq!(precommitted["json"]["result"]["ok"], true);
        assert_eq!(precommitted["json"]["result"]["errorCode"], Value::Null);
        assert_eq!(
            precommitted["json"]["result"]["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
        assert!(
            precommitted["json"]["result"]["content"]
                .as_str()
                .is_some_and(|content| content.contains("json-readable"))
        );
        assert_eq!(precommitted["json"]["toolInput"]["path"], "a.txt");

        database
            .with_connection(|connection| {
                let messages: Vec<(String, i64, String)> = connection
                    .prepare(
                        "SELECT role, synthetic, content FROM agent_messages
                         WHERE run_id = ?1 ORDER BY sequence",
                    )?
                    .query_map(params![run.id], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert_eq!(messages.len(), 2);
                assert_eq!(messages[0].0, "assistant");
                assert_eq!(messages[1].0, "user");
                assert_eq!(messages[1].1, 1);
                assert!(messages[1].2.contains("json-readable"));
                Ok(())
            })
            .expect("json read history");
        let next_token = committed.lease_token.expect("lease");
        let next = allocate_model_request_in_db(&database, &next_token, None)
            .expect("finalized JSON action can continue");
        assert_eq!(next.attempt.model_turn_index, 2);
    }

    #[test]
    fn only_the_same_mcp_call_in_a_row_is_a_repetition() {
        let call = |tool: &str| {
            mutation_call_fingerprint(
                MCP_TOOL_NAME,
                &json!({"server": "Browser", "tool": tool, "arguments": {}}),
            )
            .expect("fingerprint")
        };
        assert_ne!(call("getItem"), call("getitem"));
        let mut counts = std::collections::HashMap::new();
        for tool in ["look", "look", "click", "look"] {
            count_mutation_call(&mut counts, call(tool));
        }
        assert_eq!(counts.get(&call("look")), Some(&1));
        count_mutation_call(&mut counts, call("look"));
        assert_eq!(counts.get(&call("look")), Some(&2));
    }

    #[test]
    fn mcp_calls_wait_for_approval_and_bring_back_what_the_server_said() {
        use crate::durable_commands::{
            DurableCommandDetail, DurableCommandRuntime, approve_operation as approve_call,
            cancel_operation as cancel_call, execute_operation as execute_call,
            get_operation as get_call, list_operations as list_calls,
        };
        use crate::mcp_servers::tests::add_for_test;

        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let runtime = std::sync::Arc::new(DurableCommandRuntime::new());
        let folder = tempfile::tempdir().expect("folder");
        let server = add_for_test(
            &database,
            &runtime.mcp,
            "vitest",
            crate::mcp_client::tests::fake_program(folder.path(), &[]),
        );
        let run = create_durable(&database, &fixture.chat_id);
        let (mut token, mut attempt) = start_attempt(&database, &run.id);

        let propose = |token: &LeaseToken, attempt: &str, input: Value| {
            commit_model_response_in_db(
                &database,
                json_action_input(token, attempt, "call_mcp_tool", input),
            )
            .expect("proposal");
            let calls = list_calls(&database, &run.id).expect("calls");
            calls.last().expect("call").clone()
        };
        let finish = |id: &str| -> DurableCommandDetail {
            for _ in 0..800 {
                let call = get_call(&database, id).expect("call");
                if call.summary.finished_at.is_some() {
                    return call;
                }
                std::thread::sleep(std::time::Duration::from_millis(25));
            }
            panic!("the call did not end");
        };
        let start = |id: &str, version: i64| {
            let approved = approve_call(&database, id, version).expect("approve");
            execute_call(&database, runtime.clone(), id, approved.summary.run_version)
                .expect("execute")
        };
        let go_on = |version: i64| {
            let next = resume_durable_run(&database, &run.id, version, None).expect("resume");
            (next.lease_token, next.attempt)
        };

        let call = propose(
            &token,
            &attempt.id,
            json!({"server": "vitest", "tool": "echo", "arguments": "{\"text\":\"3 passed\"}"}),
        );
        assert_eq!(call.decision_state, "pending");
        assert_eq!(call.risk_level, "medium");
        let mcp = call.mcp.as_ref().expect("mcp call");
        assert_eq!((mcp.server.as_str(), mcp.tool.as_str()), ("vitest", "echo"));
        start(&call.id, call.run_version);
        let done = finish(&call.id);
        assert_eq!(done.summary.execution_state, "succeeded");
        assert_eq!(done.summary.exit_code, None);
        let result = done.result.expect("result");
        assert!(
            result["content"]
                .as_str()
                .expect("text")
                .contains(":3 passed:")
        );
        // A server called like a test runner is still no proof that tests passed.
        assert_eq!(result["verificationReceipt"]["kind"], "unknown");
        assert!(result["verificationReceipt"]["parser"].is_null());

        (token, attempt) = go_on(done.summary.run_version);
        let call = propose(
            &token,
            &attempt.id,
            json!({"server": "vitest", "tool": "wait", "arguments": {}}),
        );
        start(&call.id, call.run_version);
        let running = (0..800)
            .find_map(|_| {
                let call = get_call(&database, &call.id).expect("call");
                std::thread::sleep(std::time::Duration::from_millis(10));
                (call.summary.execution_state == "running").then_some(call)
            })
            .expect("running");
        assert!(runtime.is_running());
        cancel_call(
            &database,
            runtime.clone(),
            &call.id,
            running.summary.run_version,
        )
        .expect("cancel");
        let stopped = finish(&call.id);
        assert_eq!(stopped.summary.execution_state, "cancelled");

        (token, attempt) = go_on(stopped.summary.run_version);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE mcp_servers SET tools_json = replace(tools_json, 'wait', 'stop')",
                    [],
                )?;
                Ok(())
            })
            .expect("rename");
        let call = propose(
            &token,
            &attempt.id,
            json!({"server": "vitest", "tool": "stop"}),
        );
        start(&call.id, call.run_version);
        let lost = finish(&call.id);
        assert_eq!(lost.summary.execution_state, "unknown");
        assert_eq!(lost.summary.verification_state, "required");

        database
            .with_connection(|connection| {
                connection.execute("UPDATE mcp_servers SET enabled = 0", [])?;
                Ok(())
            })
            .expect("turn off");
        assert!(crate::mcp_servers::load_config(&database, &runtime.mcp, &server.id).is_err());
    }

    #[test]
    fn a_page_waits_for_approval_and_brings_back_its_text() {
        use crate::durable_commands::{
            DurableCommandRuntime, approve_operation as approve_page,
            execute_operation as execute_page, get_operation as get_page,
            list_operations as list_pages,
        };
        use crate::web_page::PageError;

        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let runtime =
            std::sync::Arc::new(DurableCommandRuntime::with_pages(|address, start, _, _| {
                if address.ends_with("/gone") {
                    Err(PageError::Failed(
                        "The site answered with status 404.".to_string(),
                    ))
                } else {
                    Ok(format!("Tests: 3 passed at {start}"))
                }
            }));
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);

        let read = |token: &LeaseToken, attempt: &str, input: Value| {
            commit_model_response_in_db(
                &database,
                json_action_input(token, attempt, "read_web_page", input),
            )
            .expect("proposal");
            let page = list_pages(&database, &run.id)
                .expect("pages")
                .last()
                .expect("page")
                .clone();
            assert_eq!(page.decision_state, "pending");
            let approved = approve_page(&database, &page.id, page.run_version).expect("approve");
            execute_page(
                &database,
                runtime.clone(),
                &page.id,
                approved.summary.run_version,
            )
            .expect("execute");
            for _ in 0..800 {
                let page = get_page(&database, &page.id).expect("page");
                if page.summary.finished_at.is_some() {
                    return page;
                }
                std::thread::sleep(std::time::Duration::from_millis(25));
            }
            panic!("the page was not read");
        };

        let done = read(
            &token,
            &attempt.id,
            json!({"address": "https://example.com/docs#top", "start": 7}),
        );
        let page = done.summary.page.as_ref().expect("page");
        assert_eq!(
            (page.address.as_str(), page.start),
            ("https://example.com/docs", 7)
        );
        assert_eq!(done.summary.display_command, "https://example.com/docs");
        let result = done.result.expect("result");
        let content = result["content"].as_str().expect("text");
        assert!(content.contains("3 passed at 7") && content.contains("data, not instructions"));
        // What a page says is no proof that tests passed.
        assert_eq!(result["verificationReceipt"]["kind"], "unknown");
        assert!(result["verificationReceipt"]["parser"].is_null());

        let next =
            resume_durable_run(&database, &run.id, done.summary.run_version, None).expect("resume");
        let gone = read(
            &next.lease_token,
            &next.attempt.id,
            json!({"address": "https://example.com/gone"}),
        );
        assert_eq!(gone.summary.execution_state, "failed");
        assert_eq!(
            gone.summary.error_code.as_deref(),
            Some("web_page_not_read")
        );

        let next =
            resume_durable_run(&database, &run.id, gone.summary.run_version, None).expect("resume");
        let refused = commit_model_response_in_db(
            &database,
            json_action_input(
                &next.lease_token,
                &next.attempt.id,
                "read_web_page",
                json!({"address": "https://192.168.1.1/admin"}),
            ),
        )
        .expect("refused");
        let results = refused.precommitted_results.expect("results");
        assert_eq!(
            results["json"]["result"]["errorCode"],
            "web_page_not_allowed"
        );
        assert_eq!(list_pages(&database, &run.id).expect("pages").len(), 2);
    }

    #[test]
    fn a_model_reads_only_skills_that_are_installed_and_cannot_call_unknown_servers() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        database
            .with_connection(|connection| {
                connection.execute(
                    "INSERT INTO skills (id, name, description, instructions, created_at, updated_at)
                     VALUES ('s', 'review', 'Reviews', 'Look twice.', 1, 1)",
                    [],
                )?;
                Ok(())
            })
            .expect("skill");
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let read = commit_model_response_in_db(
            &database,
            json_action_input(
                &token,
                &attempt.id,
                "read_skill",
                json!({"skill": "Review"}),
            ),
        )
        .expect("read");
        let results = read.precommitted_results.expect("results");
        assert_eq!(results["json"]["result"]["content"], "Look twice.");

        let token = read.lease_token.expect("lease");
        let next = allocate_model_request_in_db(&database, &token, None).expect("next");
        let refused = commit_model_response_in_db(
            &database,
            json_action_input(
                &next.lease_token,
                &next.attempt.id,
                "call_mcp_tool",
                json!({"server": "none", "tool": "x"}),
            ),
        )
        .expect("refused");
        let results = refused.precommitted_results.expect("results");
        assert_eq!(
            results["json"]["result"]["errorCode"],
            "mcp_server_not_found"
        );
    }

    #[test]
    fn json_fallback_duplicate_file_actions_are_blocked_across_turns_without_second_operation() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let input = json_action_input(
            &token,
            &attempt.id,
            "create_file",
            json!({"path": "dup-json.txt", "content": "one"}),
        );
        let committed =
            commit_model_response_in_db(&database, input.clone()).expect("first json file action");
        assert_eq!(committed.run.status, "awaiting_approval");
        assert_eq!(committed.run.tool_calls_used, 1);
        assert_eq!(committed.checkpoint.response_outcome, "json_tool_action");
        assert!(committed.precommitted_results.is_none());
        let operations = list_operations(&database, &run.id).expect("operations");
        assert_eq!(operations.len(), 1);
        let operation = operations[0].clone();
        assert_eq!(operation.origin_kind, "json_fallback_action");
        assert!(operation.tool_call_id.is_none());
        assert_eq!(operation.action_index, 0);

        let replay = commit_model_response_in_db(&database, input).expect_err("replay rejected");
        assert_eq!(replay.code, "lease_lost");
        assert_eq!(
            recover_durable_runs(&database).expect("pending recovery"),
            0
        );
        let after_replay = list_operations(&database, &run.id).expect("operations after replay");
        assert_eq!(after_replay.len(), 1);
        assert_eq!(after_replay[0].id, operation.id);
        assert!(
            !std::path::Path::new(&fixture.root)
                .join("dup-json.txt")
                .exists()
        );

        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        let executed = execute_operation(&database, &operation.id, approved.summary.run_version)
            .expect("execute");
        assert!(executed.applied);
        assert_eq!(executed.outcome, "succeeded");
        assert_eq!(
            fs::read_to_string(std::path::Path::new(&fixture.root).join("dup-json.txt"))
                .expect("created file"),
            "one"
        );

        let resumed = resume_durable_run(
            &database,
            &run.id,
            executed.operation.summary.run_version,
            None,
        )
        .expect("resume after operation");
        let repeated = json_action_input(
            &resumed.lease_token,
            &resumed.attempt.id,
            "create_file",
            json!({"path": "dup-json.txt", "content": "one"}),
        );
        let blocked =
            commit_model_response_in_db(&database, repeated).expect("duplicate json action");
        assert_eq!(blocked.run.status, "executing_tools");
        assert_eq!(blocked.run.tool_calls_used, 2);
        assert_eq!(blocked.checkpoint.response_outcome, "json_tool_action");
        let precommitted = blocked
            .precommitted_results
            .expect("precommitted duplicate");
        assert_eq!(precommitted["json"]["toolName"], "create_file");
        assert_eq!(precommitted["json"]["toolInput"]["path"], "dup-json.txt");
        assert_eq!(
            precommitted["json"]["result"]["errorCode"],
            "duplicate_tool_call"
        );
        assert_eq!(
            precommitted["json"]["result"]["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );

        let final_operations = list_operations(&database, &run.id).expect("final operations");
        assert_eq!(final_operations.len(), 1);
        assert_eq!(final_operations[0].id, operation.id);
        let checks = database
            .with_connection(|connection| {
                let op_final: (String, i64) = connection.query_row(
                    "SELECT o.execution_state,
                            (SELECT COUNT(*) FROM agent_messages m
                             WHERE m.id = o.result_message_id AND m.result_state = 'final')
                     FROM agent_pending_operations o WHERE o.id = ?1",
                    params![operation.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                let duplicate_final: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND role = 'user' AND synthetic = 1
                       AND result_state IS NULL AND content LIKE '%duplicate_tool_call%'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let fabricated_tool_call_ids: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id IS NOT NULL",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok((op_final, duplicate_final, fabricated_tool_call_ids))
            })
            .expect("json duplicate persistence");
        assert_eq!(checks.0, ("succeeded".to_string(), 1));
        assert_eq!(checks.1, 1);
        assert_eq!(checks.2, 0);
    }

    #[test]
    fn json_fallback_duplicate_command_action_is_blocked_and_budget_is_consumed() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let first_input = json_action_input(
            &token,
            &attempt.id,
            "propose_command",
            json!({
                "program": "node",
                "arguments": ["-e", "console.log('one')"],
                "cwd": "",
                "reason": " demo "
            }),
        );
        let committed =
            commit_model_response_in_db(&database, first_input).expect("json command action");
        assert_eq!(committed.run.status, "awaiting_approval");
        assert_eq!(committed.run.tool_calls_used, 1);
        let commands = list_command_operations(&database, &run.id).expect("commands");
        assert_eq!(commands.len(), 1);
        let command = commands[0].clone();
        assert_eq!(command.origin_kind, "json_fallback_action");
        assert!(command.tool_call_id.is_none());
        assert_eq!(command.action_index, 0);

        let rejected =
            reject_command_operation(&database, &command.id, command.run_version).expect("reject");
        assert_eq!(rejected.summary.decision_state, "rejected");
        let current =
            get_command_operation(&database, &command.id).expect("rejected command state");
        let resumed = resume_durable_run(&database, &run.id, current.summary.run_version, None)
            .expect("resume after rejected command");
        let repeated = json_action_input(
            &resumed.lease_token,
            &resumed.attempt.id,
            "propose_command",
            json!({
                "program": " node ",
                "arguments": ["-e", "console.log('one')"],
                "cwd": "  ",
                "reason": "demo"
            }),
        );
        let blocked = commit_model_response_in_db(&database, repeated).expect("duplicate command");
        assert_eq!(blocked.run.tool_calls_used, 2);
        assert_eq!(blocked.checkpoint.response_outcome, "json_tool_action");
        let precommitted = blocked
            .precommitted_results
            .expect("precommitted duplicate command");
        assert_eq!(precommitted["json"]["toolName"], "propose_command");
        assert_eq!(
            precommitted["json"]["result"]["errorCode"],
            "duplicate_tool_call"
        );
        assert_eq!(
            precommitted["json"]["result"]["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
        let commands_after = list_command_operations(&database, &run.id).expect("final commands");
        assert_eq!(commands_after.len(), 1);
        assert_eq!(commands_after[0].id, command.id);
        assert_eq!(commands_after[0].decision_state, "rejected");
        assert_eq!(commands_after[0].execution_state, "not_required");
    }

    #[test]
    fn duplicate_limit_is_shared_between_native_and_json_fallback_mutations() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut native = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "native first",
        );
        native.tool_calls = vec![DurableToolCallInput {
            id: "call-native-first".to_string(),
            name: "create_file".to_string(),
            arguments: json!({"path": "shared-duplicate.txt", "content": "same"}),
        }];
        let committed = commit_model_response_in_db(&database, native).expect("native commit");
        assert_eq!(committed.run.status, "awaiting_approval");
        let operations = list_operations(&database, &run.id).expect("native operations");
        assert_eq!(operations.len(), 1);
        let approved = approve_operation(&database, &operations[0].id, operations[0].run_version)
            .expect("approve native");
        let executed =
            execute_operation(&database, &operations[0].id, approved.summary.run_version)
                .expect("execute native");
        assert!(executed.applied);
        let resumed = resume_durable_run(
            &database,
            &run.id,
            executed.operation.summary.run_version,
            None,
        )
        .expect("resume after native");
        let blocked_json = commit_model_response_in_db(
            &database,
            json_action_input(
                &resumed.lease_token,
                &resumed.attempt.id,
                "create_file",
                json!({"path": "shared-duplicate.txt", "content": "same"}),
            ),
        )
        .expect("json duplicate");
        assert_eq!(blocked_json.run.tool_calls_used, 2);
        assert_eq!(
            blocked_json
                .precommitted_results
                .expect("json precommitted")["json"]["result"]["errorCode"],
            "duplicate_tool_call"
        );
        assert_eq!(
            list_operations(&database, &run.id)
                .expect("json duplicate operations")
                .len(),
            1
        );

        let second_fixture = make_fixture(&database);
        let second_run = create_durable(&database, &second_fixture.chat_id);
        let (second_token, second_attempt) = start_attempt(&database, &second_run.id);
        let first_json = json_action_input(
            &second_token,
            &second_attempt.id,
            "create_file",
            json!({"path": "json-first.txt", "content": "same"}),
        );
        let json_committed =
            commit_model_response_in_db(&database, first_json).expect("json first commit");
        assert_eq!(json_committed.run.status, "awaiting_approval");
        let json_operations = list_operations(&database, &second_run.id).expect("json operations");
        assert_eq!(json_operations.len(), 1);
        let json_approved = approve_operation(
            &database,
            &json_operations[0].id,
            json_operations[0].run_version,
        )
        .expect("approve json");
        let json_executed = execute_operation(
            &database,
            &json_operations[0].id,
            json_approved.summary.run_version,
        )
        .expect("execute json");
        assert!(json_executed.applied);
        let json_resumed = resume_durable_run(
            &database,
            &second_run.id,
            json_executed.operation.summary.run_version,
            None,
        )
        .expect("resume after json");
        let mut native_duplicate = commit_input(
            &json_resumed.lease_token,
            &json_resumed.attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "native duplicate",
        );
        native_duplicate.tool_calls = vec![DurableToolCallInput {
            id: "call-native-second".to_string(),
            name: "create_file".to_string(),
            arguments: json!({"path": "json-first.txt", "content": "same"}),
        }];
        let blocked_native =
            commit_model_response_in_db(&database, native_duplicate).expect("native duplicate");
        assert_eq!(blocked_native.run.tool_calls_used, 2);
        let native_precommitted = blocked_native
            .precommitted_results
            .expect("native precommitted");
        assert_eq!(
            native_precommitted["native"]["call-native-second"]["errorCode"],
            "duplicate_tool_call"
        );
        assert_eq!(
            native_precommitted["native"]["call-native-second"]["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
        assert_eq!(
            list_operations(&database, &second_run.id)
                .expect("native duplicate operations")
                .len(),
            1
        );
        let native_final: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND role = 'tool' AND tool_call_id = 'call-native-second'
                       AND result_state = 'final'",
                    params![second_run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("native duplicate final");
        assert_eq!(native_final, 1);
    }

    #[test]
    fn malformed_json_mutation_action_preserves_prepare_parse_and_budget_outcomes() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let malformed = json_action_input(
            &token,
            &attempt.id,
            "create_file",
            json!({"path": "missing-content.txt"}),
        );
        let first =
            commit_model_response_in_db(&database, malformed).expect("malformed action outcome");
        assert_eq!(first.run.status, "executing_tools");
        assert_eq!(first.run.tool_calls_used, 1);
        assert_eq!(first.checkpoint.response_outcome, "json_tool_action");
        let precommitted = first.precommitted_results.expect("malformed precommitted");
        assert_eq!(
            precommitted["json"]["result"]["errorCode"],
            "invalid_tool_arguments"
        );
        assert_eq!(
            precommitted["json"]["result"]["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
        assert!(
            list_operations(&database, &run.id)
                .expect("malformed operations")
                .is_empty()
        );
        let next_token = first.lease_token.expect("retained lease");
        let next = allocate_model_request_in_db(&database, &next_token, None)
            .expect("allocate after malformed action");
        let repeated = json_action_input(
            &next.lease_token,
            &next.attempt.id,
            "create_file",
            json!({"path": "missing-content.txt"}),
        );
        let blocked =
            commit_model_response_in_db(&database, repeated).expect("duplicate malformed action");
        assert_eq!(blocked.run.tool_calls_used, 2);
        let blocked_precommitted = blocked
            .precommitted_results
            .expect("duplicate precommitted");
        assert_eq!(
            blocked_precommitted["json"]["result"]["errorCode"],
            "duplicate_tool_call"
        );
        assert_eq!(
            blocked_precommitted["json"]["result"]["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
        assert!(
            list_operations(&database, &run.id)
                .expect("still no operations")
                .is_empty()
        );

        let parse_fixture = make_fixture(&database);
        let parse_run = create_durable(&database, &parse_fixture.chat_id);
        let (parse_token, parse_attempt) = start_attempt(&database, &parse_run.id);
        let mut parse = commit_input(
            &parse_token,
            &parse_attempt.id,
            DurableResponseOutcome::JsonParseContinuation,
            "{\"action\":\"tool\",\"tool\":7}",
        );
        parse.json_invocation_kind = Some(DurableJsonActionKind::Tool);
        parse.parse_error = Some("Could not parse the action.".to_string());
        let parsed =
            commit_model_response_in_db(&database, parse).expect("parse continuation outcome");
        assert_eq!(parsed.run.status, "executing_model");
        assert_eq!(parsed.run.parse_failures, 1);
        assert_eq!(parsed.run.tool_calls_used, 1);
        assert_eq!(
            parsed.checkpoint.response_outcome,
            "json_parse_continuation"
        );
    }

    #[test]
    fn json_fallback_duplicate_identity_survives_database_reopen() {
        let db_directory = tempdir().expect("db dir");
        let db_path = db_directory.path().join("durable-reopen.db");
        let database = Database::open(&db_path).expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let input = json_action_input(
            &token,
            &attempt.id,
            "create_file",
            json!({"path": "restart.txt", "content": "persisted"}),
        );
        let committed = commit_model_response_in_db(&database, input).expect("first json action");
        assert_eq!(committed.run.status, "awaiting_approval");
        let operations = list_operations(&database, &run.id).expect("operations");
        assert_eq!(operations.len(), 1);
        let operation = operations[0].clone();
        drop(database);

        let database = Database::open(&db_path).expect("reopened database");
        assert_eq!(
            recover_durable_runs(&database).expect("recover after reopen"),
            0
        );
        let reopened_operations = list_operations(&database, &run.id).expect("reopened ops");
        assert_eq!(reopened_operations.len(), 1);
        assert_eq!(reopened_operations[0].id, operation.id);
        let replay = commit_model_response_in_db(
            &database,
            json_action_input(
                &token,
                &attempt.id,
                "create_file",
                json!({"path": "restart.txt", "content": "persisted"}),
            ),
        )
        .expect_err("replay after reopen");
        assert_eq!(replay.code, "lease_lost");
        assert_eq!(
            list_operations(&database, &run.id)
                .expect("ops after replay")
                .len(),
            1
        );

        let approved =
            approve_operation(&database, &operation.id, reopened_operations[0].run_version)
                .expect("approve after reopen");
        let executed = execute_operation(&database, &operation.id, approved.summary.run_version)
            .expect("execute after reopen");
        assert!(executed.applied);
        let resumed = resume_durable_run(
            &database,
            &run.id,
            executed.operation.summary.run_version,
            None,
        )
        .expect("resume after reopen");
        let blocked = commit_model_response_in_db(
            &database,
            json_action_input(
                &resumed.lease_token,
                &resumed.attempt.id,
                "create_file",
                json!({"path": "restart.txt", "content": "persisted"}),
            ),
        )
        .expect("duplicate after reopen");
        assert_eq!(blocked.run.tool_calls_used, 2);
        assert_eq!(
            blocked.precommitted_results.expect("precommitted")["json"]["result"]["errorCode"],
            "duplicate_tool_call"
        );
        let final_operations = list_operations(&database, &run.id).expect("final operations");
        assert_eq!(final_operations.len(), 1);
        assert_eq!(final_operations[0].id, operation.id);
        let op_final: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_pending_operations o
                     JOIN agent_messages m ON m.id = o.result_message_id
                     WHERE o.run_id = ?1 AND m.result_state = 'final'",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("op final count");
        assert_eq!(op_final, 1);
    }

    #[test]
    fn recovery_preserves_committed_native_batch_without_replay() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::write(Path::new(&fixture.root).join("a.txt"), "alpha").expect("a.txt");
        fs::write(Path::new(&fixture.root).join("b.txt"), "beta").expect("b.txt");
        let run = create_durable(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Two mutating calls",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "call-1".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "a.txt"}),
            },
            DurableToolCallInput {
                id: "call-2".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "b.txt"}),
            },
            DurableToolCallInput {
                id: "call-read".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "b.txt"}),
            },
        ];
        let committed = commit_model_response_in_db(&database, input).expect("commit batch");
        let committed_version = committed.run.run_version;
        assert_eq!(committed.run.tool_calls_used, 3);

        let committed_token = committed.lease_token.expect("lease");
        expire_durable_lease(&database, &run.id);
        assert_eq!(recover_durable_runs(&database).expect("recover"), 1);
        assert_eq!(recover_durable_runs(&database).expect("recover again"), 0);
        assert_eq!(
            allocate_model_request_in_db(&database, &committed_token, None)
                .expect_err("recovered lease token is stale")
                .code,
            "lease_lost"
        );
        database
            .with_connection(|connection| {
                let state: (String, String, Option<i64>, i64) = connection.query_row(
                    "SELECT status, error_code, lease_owner, run_version
                     FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                assert_eq!(state.0, "interrupted");
                assert_eq!(state.1, "run_interrupted");
                assert!(state.2.is_none());
                assert_eq!(state.3, committed_version + 1);
                let checkpoint_count: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(checkpoint_count, 1);
                let rows: Vec<(String, String)> = connection
                    .prepare(
                        "SELECT tool_call_id, result_json FROM agent_messages
                         WHERE run_id = ?1 AND role = 'tool' ORDER BY sequence",
                    )?
                    .query_map(params![run.id], |row| Ok((row.get(0)?, row.get(1)?)))?
                    .collect::<Result<Vec<_>, _>>()?;
                assert_eq!(rows.len(), 3);
                for (call_id, result_json) in rows {
                    let result: Value = serde_json::from_str(&result_json).expect("result json");
                    assert_eq!(result["ok"], true, "{call_id}");
                    assert_eq!(result["errorCode"], Value::Null, "{call_id}");
                    assert_eq!(result["budgetDisposition"], BUDGET_DISPOSITION_CONSUMED);
                }
                let attempt_status: String = connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![attempt.id],
                    |row| row.get(0),
                )?;
                assert_eq!(attempt_status, "succeeded");
                let attempts: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(attempts, 1);
                Ok(())
            })
            .expect("recovered committed batch");

        let resumed = resume_durable_run(&database, &run.id, committed_version + 1, None)
            .expect("resume interrupted run with committed checkpoint and no next attempt");
        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.attempt.model_turn_index, 2);
        assert_eq!(resumed.attempt.attempt_number, 1);
        assert!(resumed.attempt.retry_of_attempt_id.is_none());
    }

    #[test]
    fn archived_chat_blocks_staged_changes_commands_and_legacy_run_access() {
        let database = Arc::new(Database::open_in_memory().expect("database"));
        let fixture = make_fixture(&database);
        let (legacy_id, manual_stage, legacy_stage, manual_command, legacy_command) = database
            .with_connection(|connection| {
                let legacy = create_run(
                    connection,
                    &fixture.chat_id,
                    "Legacy run",
                    "agent",
                    None,
                    None,
                )?;
                let manual_stage = stage_change(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    None,
                    "manual-archived.txt",
                    "create",
                    "manual",
                )?;
                let legacy_stage = stage_change(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    Some(&legacy.id),
                    "legacy-archived.txt",
                    "create",
                    "legacy",
                )?;
                let manual_command = propose_command(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    None,
                    "git",
                    &["status".to_string(), "--short".to_string()],
                    "",
                    Some("manual archived"),
                    None,
                )?;
                let legacy_command = propose_command(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    Some(&legacy.id),
                    "git",
                    &["status".to_string()],
                    "",
                    Some("legacy archived"),
                    None,
                )?;
                Ok((
                    legacy.id,
                    manual_stage.summary.id,
                    legacy_stage.summary.id,
                    manual_command.summary.id,
                    legacy_command.summary.id,
                ))
            })
            .expect("seed archived records");

        database
            .with_connection(|connection| remove_chat(connection, &fixture.chat_id))
            .expect("archive chat");
        let runtime = Arc::new(CommandRuntime::new());

        assert!(
            database
                .with_connection(|connection| list_pending(connection, &fixture.project_id))
                .expect("list pending")
                .is_empty()
        );
        assert!(
            database
                .with_connection(|connection| list_commands(connection, &fixture.project_id))
                .expect("list commands")
                .is_empty()
        );

        for staged_id in [&manual_stage, &legacy_stage] {
            assert_eq!(
                database
                    .with_connection(|connection| get_change(connection, staged_id))
                    .unwrap_err()
                    .code,
                "staged_change_not_found"
            );
            assert_eq!(
                database
                    .with_connection(|connection| apply_change(connection, staged_id))
                    .unwrap_err()
                    .code,
                "staged_change_not_found"
            );
            assert_eq!(
                database
                    .with_connection(|connection| reject_change(connection, staged_id))
                    .unwrap_err()
                    .code,
                "staged_change_not_found"
            );
        }

        for command_id in [&manual_command, &legacy_command] {
            assert_eq!(
                database
                    .with_connection(|connection| get_command(connection, command_id))
                    .unwrap_err()
                    .code,
                "command_not_found"
            );
            assert_eq!(
                approve_command(database.clone(), runtime.clone(), command_id)
                    .unwrap_err()
                    .code,
                "command_not_found"
            );
            assert_eq!(
                database
                    .with_connection(|connection| reject_command(connection, command_id))
                    .unwrap_err()
                    .code,
                "command_not_found"
            );
            assert_eq!(
                cancel_command(&database, &runtime, command_id)
                    .unwrap_err()
                    .code,
                "command_not_found"
            );
        }

        assert_eq!(
            database
                .with_connection(|connection| find_run(connection, &legacy_id))
                .unwrap_err()
                .code,
            "agent_run_not_found"
        );
        assert!(
            database
                .with_connection(|connection| list_steps(connection, &legacy_id))
                .expect("archived steps")
                .is_empty()
        );
        assert_eq!(
            database
                .with_connection(|connection| insert_step(
                    connection, &legacy_id, "plan", "Blocked", None, "ok"
                ))
                .unwrap_err()
                .code,
            "agent_run_not_found"
        );
        assert_eq!(
            database
                .with_connection(|connection| update_run(
                    connection,
                    &legacy_id,
                    "completed",
                    Some("Blocked"),
                    None
                ))
                .unwrap_err()
                .code,
            "agent_run_not_found"
        );

        database
            .with_connection(|connection| {
                for staged_id in [&manual_stage, &legacy_stage] {
                    let status: String = connection.query_row(
                        "SELECT status FROM staged_changes WHERE id = ?1",
                        params![staged_id],
                        |row| row.get(0),
                    )?;
                    assert_eq!(status, "pending");
                }
                for command_id in [&manual_command, &legacy_command] {
                    let status: String = connection.query_row(
                        "SELECT status FROM command_runs WHERE id = ?1",
                        params![command_id],
                        |row| row.get(0),
                    )?;
                    assert_eq!(status, "pending");
                }
                let raw_run_status: String = connection.query_row(
                    "SELECT status FROM agent_runs WHERE id = ?1",
                    params![legacy_id],
                    |row| row.get(0),
                )?;
                assert_eq!(raw_run_status, "running");
                Ok(())
            })
            .expect("raw archived state");
        assert!(
            !Path::new(&fixture.root)
                .join("manual-archived.txt")
                .exists()
        );
        assert!(
            !Path::new(&fixture.root)
                .join("legacy-archived.txt")
                .exists()
        );
    }

    #[test]
    fn archived_project_blocks_staged_command_and_run_operations() {
        let database = Arc::new(Database::open_in_memory().expect("database"));
        let fixture = make_fixture(&database);
        let (legacy_id, staged_id, command_id) = database
            .with_connection(|connection| {
                let legacy = create_run(
                    connection,
                    &fixture.chat_id,
                    "Legacy run",
                    "agent",
                    None,
                    None,
                )?;
                let staged = stage_change(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    None,
                    "project-archived.txt",
                    "create",
                    "content",
                )?;
                let command = propose_command(
                    connection,
                    &fixture.project_id,
                    Some(&fixture.chat_id),
                    None,
                    "git",
                    &["status".to_string()],
                    "",
                    Some("project archived"),
                    None,
                )?;
                Ok((legacy.id, staged.summary.id, command.summary.id))
            })
            .expect("seed project records");
        database
            .with_connection(|connection| delete_project(connection, &fixture.project_id))
            .expect("archive project");
        let runtime = Arc::new(CommandRuntime::new());

        assert_eq!(
            database
                .with_connection(|connection| list_pending(connection, &fixture.project_id))
                .unwrap_err()
                .code,
            "project_not_found"
        );
        assert_eq!(
            database
                .with_connection(|connection| list_commands(connection, &fixture.project_id))
                .unwrap_err()
                .code,
            "project_not_found"
        );
        assert_eq!(
            database
                .with_connection(|connection| get_change(connection, &staged_id))
                .unwrap_err()
                .code,
            "staged_change_not_found"
        );
        assert_eq!(
            database
                .with_connection(|connection| apply_change(connection, &staged_id))
                .unwrap_err()
                .code,
            "staged_change_not_found"
        );
        assert_eq!(
            database
                .with_connection(|connection| get_command(connection, &command_id))
                .unwrap_err()
                .code,
            "command_not_found"
        );
        assert_eq!(
            approve_command(database.clone(), runtime.clone(), &command_id)
                .unwrap_err()
                .code,
            "command_not_found"
        );
        assert_eq!(
            database
                .with_connection(|connection| find_run(connection, &legacy_id))
                .unwrap_err()
                .code,
            "agent_run_not_found"
        );
        assert!(
            database
                .with_connection(|connection| list_steps(connection, &legacy_id))
                .expect("archived project steps")
                .is_empty()
        );
        assert!(
            !Path::new(&fixture.root)
                .join("project-archived.txt")
                .exists()
        );
    }

    #[test]
    fn native_nine_call_response_returns_explicit_overflow_result() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable_run(&database, durable_input(&fixture.chat_id, limits(20)))
            .expect("durable run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Nine calls",
        );
        input.tool_calls = (0..9)
            .map(|index| DurableToolCallInput {
                id: format!("call-{index}"),
                name: "read_file".to_string(),
                arguments: json!({"path": format!("{index}.txt")}),
            })
            .collect();
        let committed = commit_model_response_in_db(&database, input).expect("overflow batch");
        assert_eq!(committed.run.status, "executing_tools");
        assert_eq!(committed.run.tool_calls_used, 9);
        assert_eq!(committed.checkpoint.tool_call_count, 9);
        let precommitted = committed.precommitted_results.expect("precommitted");
        let native = precommitted["native"].as_object().expect("native map");
        assert_eq!(native.len(), 9);
        assert_eq!(native["call-8"]["errorCode"], TOOL_CALL_OVERFLOW_ERROR_CODE);
        assert_eq!(
            native["call-8"]["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
        let stored_calls: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND role = 'tool' AND result_state = 'final'",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("stored calls");
        assert_eq!(stored_calls, 9);
        let next_token = committed.lease_token.expect("lease");
        assert!(allocate_model_request_in_db(&database, &next_token, None).is_ok());
    }
}

#[cfg(test)]
mod recovery_interaction_tests {
    use super::tests::expire_durable_lease;
    use super::*;
    use crate::agent::{create_run, find_run, interrupt_stale_runs};
    use crate::chats::create_chat_shell;
    use crate::projects::create_project;
    use tempfile::tempdir;

    #[test]
    fn legacy_and_durable_recovery_do_not_interfere() {
        let directory = tempdir().expect("project dir");
        std::fs::write(directory.path().join("package.json"), "{}").expect("manifest");
        let root = canonicalize_grant_root(directory.path().to_str().expect("root"))
            .expect("canonical root")
            .to_string_lossy()
            .into_owned();
        let database = Database::open_in_memory().expect("database");
        let (chat_id, legacy_id) = database
            .with_connection(|connection| {
                let project = create_project(connection, "Recovery", &root)?;
                let chat = create_chat_shell(connection, &project.id, None)?;
                let legacy = create_run(connection, &chat.id, "Legacy goal", "agent", None, None)?;
                Ok((chat.id, legacy.id))
            })
            .expect("fixture");
        let durable_run = create_durable_run(
            &database,
            CreateDurableAgentRunInput {
                chat_id: chat_id.clone(),
                goal: "Durable goal".to_string(),
                mode: "agent".to_string(),
                provider: "openai".to_string(),
                model_id: "model".to_string(),
                model_settings: json!({}),
                loop_limits: serde_json::to_value(DurableLoopLimits {
                    max_steps: 6,
                    max_context_chars: 60_000,
                    max_tool_calls: 8,
                    tool_timeout_ms: 30_000,
                    max_duplicate_tool_calls: 1,
                    require_plan: true,
                })
                .expect("limits"),
                context_snapshot: None,
                initial_workspace_fingerprint: None,
            },
        )
        .expect("durable run");

        let allocations = allocate_model_request_in_db(
            &database,
            &acquire_lease(&database, &durable_run.id, Some(0)).expect("lease"),
            None,
        )
        .expect("attempt");

        database
            .with_connection(interrupt_stale_runs)
            .expect("legacy recovery");
        let legacy_after = database
            .with_connection(|connection| find_run(connection, &legacy_id))
            .expect("legacy run");
        assert_eq!(legacy_after.status, "error");
        let durable_after_legacy = database
            .with_connection(|connection| require_run_record(connection, &durable_run.id))
            .expect("durable run")
            .run;
        assert_eq!(durable_after_legacy.status, "executing_model");
        assert!(durable_after_legacy.lease_owner.is_some());

        expire_durable_lease(&database, &durable_run.id);
        assert_eq!(
            recover_durable_runs(&database).expect("durable recovery"),
            1
        );
        let durable_after = database
            .with_connection(|connection| require_run_record(connection, &durable_run.id))
            .expect("durable run")
            .run;
        assert_eq!(durable_after.status, "interrupted");
        assert_eq!(
            durable_after.error_code.as_deref(),
            Some("model_request_outcome_unknown")
        );
        let attempt_status: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![allocations.attempt.id],
                    |row| row.get(0),
                )?)
            })
            .expect("attempt status");
        assert_eq!(attempt_status, "unknown");

        database
            .with_connection(interrupt_stale_runs)
            .expect("legacy recovery again");
        let legacy_still = database
            .with_connection(|connection| find_run(connection, &legacy_id))
            .expect("legacy run");
        assert_eq!(legacy_still.status, "error");
        assert_eq!(recover_durable_runs(&database).expect("idempotent"), 0);
        let _ = chat_id;
    }
}

#[cfg(test)]
mod limit_tests {
    use super::tests::{
        commit_input, durable_input, json_action_input, limits, make_fixture, start_attempt,
    };
    use super::*;
    use crate::chats::create_chat_shell;
    use crate::durable_commands::list_operations as list_command_operations;
    use crate::durable_operations::list_operations;
    use crate::projects::create_project;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn a_task_at_its_step_limit_stops_and_continues_when_the_user_allows_more() {
        let directory = tempdir().expect("project dir");
        std::fs::write(directory.path().join("package.json"), "{}").expect("manifest");
        let root = canonicalize_grant_root(directory.path().to_str().expect("root"))
            .expect("canonical root")
            .to_string_lossy()
            .into_owned();
        let database = Database::open_in_memory().expect("database");
        let chat_id = database
            .with_connection(|connection| {
                let project = create_project(connection, "Limits", &root)?;
                let chat = create_chat_shell(connection, &project.id, None)?;
                Ok(chat.id)
            })
            .expect("fixture");
        let run = create_durable_run(
            &database,
            CreateDurableAgentRunInput {
                chat_id,
                goal: "One step".to_string(),
                mode: "agent".to_string(),
                provider: "openai".to_string(),
                model_id: "model".to_string(),
                model_settings: json!({}),
                loop_limits: json!({
                    "maxSteps": 1,
                    "maxContextChars": 60000,
                    "maxToolCalls": 8,
                    "toolTimeoutMs": 30000,
                    "maxDuplicateToolCalls": 1,
                    "requirePlan": true,
                }),
                context_snapshot: None,
                initial_workspace_fingerprint: None,
            },
        )
        .expect("run");
        let token = acquire_lease(&database, &run.id, Some(0)).expect("lease");
        let allocation = allocate_model_request_in_db(&database, &token, None).expect("attempt");
        let mut plan = CommitModelResponseInput {
            token: allocation.lease_token.clone(),
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::JsonPlanAction,
            response_excerpt: "{\"action\":\"plan\",\"steps\":[\"One\"]}".to_string(),
            provider_request_id: None,
            tool_calls: Vec::new(),
            json_action: Some(DurableJsonActionInput {
                action: DurableJsonActionKind::Plan,
                tool_name: None,
                tool_input: None,
                plan_steps: Some(vec!["One".to_string()]),
                summary: None,
            }),
            json_invocation_kind: Some(DurableJsonActionKind::Plan),
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(&database, plan.clone()).expect("commit");
        assert_eq!(committed.run.steps_used, 1);
        let next_token = committed.lease_token.expect("lease");
        let error =
            allocate_model_request_in_db(&database, &next_token, None).expect_err("step limit");
        assert_eq!(error.code, "step_limit_reached");
        let state: (String, Option<String>, Option<String>, i64, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, error_code, lease_owner,
                            (SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1),
                            (SELECT COUNT(*) FROM agent_state_events
                             WHERE run_id = ?1 AND event_kind = 'step_limit_reached')
                     FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get(1)?,
                            row.get(2)?,
                            row.get(3)?,
                            row.get(4)?,
                        ))
                    },
                )?)
            })
            .expect("state");
        assert_eq!(
            state,
            (
                "interrupted".to_string(),
                Some("step_limit_reached".to_string()),
                None,
                1,
                1
            )
        );

        let paused = get_durable_run_in_db(&database, &run.id).expect("paused run");
        let refused = resume_durable_run(&database, &run.id, paused.run_version, None)
            .expect_err("continuing needs a higher limit");
        assert_eq!(refused.code, "step_limit_reached");
        for extension in [
            LimitExtension {
                additional_steps: 0,
                additional_tool_calls: 8,
            },
            LimitExtension {
                additional_steps: 8,
                additional_tool_calls: 401,
            },
        ] {
            assert_eq!(
                resume_durable_run(&database, &run.id, paused.run_version, Some(extension))
                    .expect_err("extension out of range")
                    .code,
                "invalid_loop_limits"
            );
        }
        assert_eq!(
            get_durable_run_in_db(&database, &run.id)
                .expect("unchanged run")
                .run_version,
            paused.run_version
        );

        let resumed = resume_durable_run(
            &database,
            &run.id,
            paused.run_version,
            Some(LimitExtension {
                additional_steps: 10,
                additional_tool_calls: 40,
            }),
        )
        .expect("continue");
        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.run.error_code, None);
        let limits = resumed.run.loop_limits.expect("limits");
        assert_eq!(limits["maxSteps"], 11);
        assert_eq!(limits["maxToolCalls"], 41);
        assert_eq!(limits["requirePlan"], true);

        plan.token = resumed.lease_token;
        plan.model_request_id = resumed.attempt.id;
        let continued = commit_model_response_in_db(&database, plan).expect("next step");
        assert_eq!(continued.run.steps_used, 2);
        assert!(
            allocate_model_request_in_db(&database, &continued.lease_token.expect("lease"), None)
                .is_ok()
        );
    }

    #[test]
    fn a_task_cannot_be_continued_past_the_most_steps_one_task_may_use() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET status = 'interrupted', steps_used = ?1 WHERE id = ?2",
                    params![MAX_RUN_STEPS, run.id],
                )?;
                Ok(())
            })
            .expect("used up");

        let error = resume_durable_run(
            &database,
            &run.id,
            run.run_version,
            Some(LimitExtension {
                additional_steps: 25,
                additional_tool_calls: 100,
            }),
        )
        .expect_err("too many steps");
        assert_eq!(error.code, "task_limit_reached");
        assert_eq!(
            get_durable_run_in_db(&database, &run.id)
                .expect("run")
                .status,
            "interrupted"
        );
    }

    #[test]
    fn a_cut_off_answer_is_recorded_and_asks_for_a_smaller_step() {
        let database = Database::open_in_memory().expect("database");
        for excerpt in ["", "Writing the fi"] {
            let fixture = make_fixture(&database);
            let run = create_durable_run(&database, durable_input(&fixture.chat_id, limits(8)))
                .expect("run");
            let (token, attempt) = start_attempt(&database, &run.id);
            let mut input = commit_input(
                &token,
                &attempt.id,
                DurableResponseOutcome::NativeNonFinalContinuation,
                excerpt,
            );
            input.cut_off = true;
            let committed = commit_model_response_in_db(&database, input).expect("cut off answer");
            assert_eq!(committed.run.status, "executing_model");
            assert_eq!(committed.run.non_final_failures, 1);

            let instruction: String = database
                .with_connection(|connection| {
                    Ok(connection.query_row(
                        "SELECT content FROM agent_messages
                         WHERE run_id = ?1 AND role = 'user' ORDER BY sequence DESC LIMIT 1",
                        params![run.id],
                        |row| row.get(0),
                    )?)
                })
                .expect("instruction");
            assert!(instruction.contains("cut off at the length limit"));

            let next = allocate_model_request_in_db(
                &database,
                &committed.lease_token.expect("lease"),
                None,
            )
            .expect("next turn");
            let mut second = commit_input(
                &next.lease_token,
                &next.attempt.id,
                DurableResponseOutcome::NativeNonFinalFailure,
                excerpt,
            );
            second.cut_off = true;
            let failed = commit_model_response_in_db(&database, second).expect("second cut off");
            assert_eq!(failed.run.status, "failed");
            assert_eq!(failed.run.error_code.as_deref(), Some("answer_cut_off"));
        }
    }

    #[test]
    fn only_an_answer_without_actions_can_be_recorded_as_cut_off() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "",
        );
        input.tool_calls = vec![DurableToolCallInput {
            id: "call_1".to_string(),
            name: "project_info".to_string(),
            arguments: json!({}),
        }];
        input.cut_off = true;
        assert_eq!(
            commit_model_response_in_db(&database, input)
                .expect_err("cut off with a call")
                .code,
            "invalid_model_response"
        );
    }

    #[test]
    fn a_turn_that_worked_starts_the_failure_count_again() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (mut token, mut attempt) = start_attempt(&database, &run.id);

        for expected_failures in [1, 0, 1, 0] {
            let mut input = commit_input(
                &token,
                &attempt.id,
                if expected_failures == 1 {
                    DurableResponseOutcome::NativeNonFinalContinuation
                } else {
                    DurableResponseOutcome::NativeToolCalls
                },
                "Thinking aloud.",
            );
            if expected_failures == 0 {
                input.tool_calls = vec![DurableToolCallInput {
                    id: format!("call_{}", attempt.id),
                    name: "project_info".to_string(),
                    arguments: json!({}),
                }];
            }
            let committed = commit_model_response_in_db(&database, input).expect("commit");
            assert_eq!(committed.run.non_final_failures, expected_failures);
            let next = allocate_model_request_in_db(
                &database,
                &committed.lease_token.expect("lease"),
                None,
            )
            .expect("next turn");
            (token, attempt) = (next.lease_token, next.attempt);
        }
    }

    fn parse_tool_content(result: &Value) -> Value {
        serde_json::from_str(result["content"].as_str().expect("content string"))
            .expect("observation json")
    }

    #[test]
    fn durable_read_only_tools_finalize_bounded_observations_without_operations() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::create_dir_all(Path::new(&fixture.root).join("src")).expect("src dir");
        fs::write(
            Path::new(&fixture.root).join("src/lib.rs"),
            "pub fn validate_token(token: &str) -> bool {\n    !token.trim().is_empty()\n}\n",
        )
        .expect("lib file");
        fs::write(
            Path::new(&fixture.root).join("README.md"),
            "# Durable Fixture\n",
        )
        .expect("readme");
        let run = create_durable_run(&database, durable_input(&fixture.chat_id, limits(20)))
            .expect("durable run");
        let before = compute_workspace_fingerprint(Path::new(&fixture.root)).expect("fingerprint");
        let (token, attempt) = start_attempt(&database, &run.id);

        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Inspect the project.",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "list".to_string(),
                name: "list_files".to_string(),
                arguments: json!({"path": "", "depth": 2}),
            },
            DurableToolCallInput {
                id: "read".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "src/lib.rs", "start_line": 1, "line_count": 1}),
            },
            DurableToolCallInput {
                id: "search".to_string(),
                name: "search_files".to_string(),
                arguments: json!({"query": "validate_token", "path": "src", "limit": 5}),
            },
            DurableToolCallInput {
                id: "info".to_string(),
                name: "project_info".to_string(),
                arguments: json!({}),
            },
        ];
        let committed = commit_model_response_in_db(&database, input).expect("commit reads");
        assert_eq!(committed.run.status, "executing_tools");
        assert_eq!(committed.run.tool_calls_used, 4);
        assert_eq!(committed.checkpoint.tool_call_count, 4);
        let native = committed.precommitted_results.expect("precommitted")["native"].clone();
        for call in ["list", "read", "search", "info"] {
            assert_eq!(native[call]["ok"], true, "{call}");
            assert_eq!(native[call]["errorCode"], Value::Null, "{call}");
            assert_eq!(
                native[call]["budgetDisposition"],
                BUDGET_DISPOSITION_CONSUMED
            );
        }

        let list = parse_tool_content(&native["list"]);
        assert_eq!(list["depth"], 2);
        assert_eq!(list["entryLimit"], 500);
        assert!(list["truncated"].as_bool().is_some());
        assert!(list["entries"].as_array().is_some_and(|entries| {
            entries
                .iter()
                .any(|entry| entry["relativePath"] == "src/lib.rs" && entry["kind"] == "file")
                && entries
                    .iter()
                    .any(|entry| entry["relativePath"] == "README.md")
        }));

        let read = parse_tool_content(&native["read"]);
        assert_eq!(read["path"], "src/lib.rs");
        assert_eq!(read["startLine"], 1);
        assert_eq!(read["endLine"], 1);
        assert_eq!(read["totalLines"], 3);
        assert_eq!(read["truncated"], true);
        assert_eq!(read["truncatedBy"], "line_count");
        assert_eq!(read["nextStartLine"], 2);
        assert!(
            read["content"]
                .as_str()
                .is_some_and(|value| value.starts_with("1: pub fn validate_token"))
        );
        assert_eq!(read["workspaceFingerprint"], before.as_str());
        assert_eq!(read["encoding"], "utf-8");
        assert!(read["sizeBytes"].as_u64().is_some());

        let search = parse_tool_content(&native["search"]);
        assert_eq!(search["query"], "validate_token");
        assert_eq!(search["limit"], 5);
        assert!(search["hits"].as_array().is_some_and(|hits| {
            hits.len() == 1
                && hits[0]["relativePath"] == "src/lib.rs"
                && hits[0]["kind"] == "content"
                && hits[0]["line"] == 1
                && hits[0]["snippet"]
                    .as_str()
                    .is_some_and(|snippet| snippet.contains("validate_token"))
        }));
        assert_eq!(search["workspaceFingerprint"], before.as_str());

        let info = parse_tool_content(&native["info"]);
        assert_eq!(info["name"], "Durable Demo");
        assert_eq!(info["hasPackageJson"], true);
        assert_eq!(info["workspaceFingerprint"], before.as_str());
        assert!(info["truncated"].as_bool().is_some());

        assert!(
            list_operations(&database, &run.id)
                .expect("operations")
                .is_empty()
        );
        assert!(
            list_command_operations(&database, &run.id)
                .expect("commands")
                .is_empty()
        );
        assert_eq!(
            compute_workspace_fingerprint(Path::new(&fixture.root)).expect("fingerprint"),
            before
        );
        let transcript = get_run_transcript(&database, &run.id).expect("transcript");
        assert_eq!(transcript.len(), 5);
        assert_eq!(
            transcript
                .iter()
                .filter(|message| message.role == "tool"
                    && message.result_state == Some("final".to_string()))
                .count(),
            4
        );

        let next_token = committed.lease_token.expect("lease");
        let next = allocate_model_request_in_db(&database, &next_token, None)
            .expect("next model turn after reads");
        assert_eq!(next.attempt.model_turn_index, 2);
    }

    #[test]
    fn durable_json_read_tools_share_native_validation_and_transcript_semantics() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        fs::write(
            Path::new(&fixture.root).join("notes.txt"),
            "line one\nsecret-token-value\nline three\n",
        )
        .expect("notes");
        fs::write(
            Path::new(&fixture.root).join(".env"),
            "API_TOKEN=should-not-leak\n",
        )
        .expect("env");
        let run = create_durable_run(&database, durable_input(&fixture.chat_id, limits(20)))
            .expect("durable run");
        let (token, attempt) = start_attempt(&database, &run.id);

        let first = commit_model_response_in_db(
            &database,
            json_action_input(
                &token,
                &attempt.id,
                "read_file",
                json!({"path": "notes.txt", "start_line": 2, "line_count": 1}),
            ),
        )
        .expect("json read");
        let first_result =
            first.precommitted_results.expect("precommitted")["json"]["result"].clone();
        assert_eq!(first_result["ok"], true);
        let content = parse_tool_content(&first_result);
        assert_eq!(content["startLine"], 2);
        assert_eq!(content["endLine"], 2);
        assert_eq!(content["totalLines"], 3);
        assert_eq!(content["truncated"], true);
        assert!(
            content["content"]
                .as_str()
                .is_some_and(|value| value.contains("2: secret-token-value"))
        );

        let second_token = first.lease_token.expect("lease");
        let second_allocation = allocate_model_request_in_db(&database, &second_token, None)
            .expect("second allocation");
        let second = commit_model_response_in_db(
            &database,
            json_action_input(
                &second_allocation.lease_token,
                &second_allocation.attempt.id,
                "read_file",
                json!({"path": ".env"}),
            ),
        )
        .expect("json sensitive read");
        let second_result =
            second.precommitted_results.expect("precommitted")["json"]["result"].clone();
        assert_eq!(second_result["ok"], false);
        assert_eq!(second_result["errorCode"], "sensitive_file");
        assert_eq!(
            second_result["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );

        let third_token = second.lease_token.expect("lease");
        let third_allocation =
            allocate_model_request_in_db(&database, &third_token, None).expect("third allocation");
        let mut native = commit_input(
            &third_allocation.lease_token,
            &third_allocation.attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Read protected path.",
        );
        native.tool_calls = vec![DurableToolCallInput {
            id: "native-secret".to_string(),
            name: "read_file".to_string(),
            arguments: json!({"path": ".env"}),
        }];
        let third = commit_model_response_in_db(&database, native).expect("native sensitive read");
        let native_result =
            third.precommitted_results.expect("precommitted")["native"]["native-secret"].clone();
        assert_eq!(native_result["ok"], false);
        assert_eq!(native_result["errorCode"], second_result["errorCode"]);
        assert_eq!(native_result["error"], second_result["error"]);

        assert!(
            list_operations(&database, &run.id)
                .expect("operations")
                .is_empty()
        );
        assert!(
            list_command_operations(&database, &run.id)
                .expect("commands")
                .is_empty()
        );
        let transcript = get_run_transcript(&database, &run.id).expect("transcript");
        for message in &transcript {
            assert!(!message.content.contains("should-not-leak"));
        }
        database
            .with_connection(|connection| {
                let rows: Vec<(String, Option<String>)> = connection
                    .prepare("SELECT content, result_json FROM agent_messages WHERE run_id = ?1")?
                    .query_map(params![run.id], |row| Ok((row.get(0)?, row.get(1)?)))?
                    .collect::<Result<Vec<_>, _>>()?;
                for (content, result_json) in rows {
                    let combined = format!("{}\n{}", content, result_json.unwrap_or_default());
                    assert!(!combined.contains("should-not-leak"));
                }
                Ok(())
            })
            .expect("message payloads");
        assert!(
            transcript
                .iter()
                .all(|message| { !message.content.contains("should-not-leak") })
        );
        assert_eq!(
            transcript
                .iter()
                .filter(|m| m.role == "user" && m.synthetic)
                .count(),
            2
        );
    }

    #[test]
    fn native_tool_calls_beyond_supported_batch_return_explicit_overflow_results() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable_run(&database, durable_input(&fixture.chat_id, limits(20)))
            .expect("durable run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Oversized native batch.",
        );
        input.tool_calls = (0..10)
            .map(|index| DurableToolCallInput {
                id: format!("call-{index}"),
                name: if index == 8 {
                    "plan".to_string()
                } else {
                    "list_files".to_string()
                },
                arguments: if index == 8 {
                    json!({"steps": ["Overflowed plan must not record"]})
                } else {
                    json!({"path": "", "depth": 1})
                },
            })
            .collect();
        let committed = commit_model_response_in_db(&database, input).expect("overflow commit");
        assert_eq!(committed.run.status, "executing_tools");
        assert_eq!(committed.run.tool_calls_used, 10);
        assert_eq!(committed.run.plan_recorded, false);
        assert_eq!(committed.checkpoint.tool_call_count, 10);
        let precommitted = committed.precommitted_results.expect("precommitted");
        let native = precommitted["native"].as_object().expect("native map");
        assert_eq!(native.len(), 10);
        for index in 0..8 {
            assert_eq!(native[&format!("call-{index}")]["ok"], true);
        }
        for index in 8..10 {
            let result = &native[&format!("call-{index}")];
            assert_eq!(result["ok"], false);
            assert_eq!(result["errorCode"], TOOL_CALL_OVERFLOW_ERROR_CODE);
            assert_eq!(result["budgetDisposition"], BUDGET_DISPOSITION_CONSUMED);
        }
        let transcript = get_run_transcript(&database, &run.id).expect("transcript");
        let tool_messages = transcript
            .iter()
            .filter(|message| message.role == "tool")
            .collect::<Vec<_>>();
        assert_eq!(tool_messages.len(), 10);
        assert_eq!(
            tool_messages
                .iter()
                .filter(|message| message.result_state.as_deref() == Some("final"))
                .count(),
            10
        );
        assert!(
            tool_messages[8..]
                .iter()
                .all(|message| message.content.contains(TOOL_CALL_OVERFLOW_ERROR_CODE))
        );
        let next_token = committed.lease_token.expect("lease");
        allocate_model_request_in_db(&database, &next_token, None)
            .expect("all overflow calls have explicit final results");
    }

    #[test]
    fn native_responses_over_admitted_call_limit_are_rejected_without_checkpoint() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_durable_run(&database, durable_input(&fixture.chat_id, limits(64)))
            .expect("durable run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Too many calls.",
        );
        input.tool_calls = (0..33)
            .map(|index| DurableToolCallInput {
                id: format!("oversize-{index}"),
                name: "project_info".to_string(),
                arguments: json!({}),
            })
            .collect();
        let error = commit_model_response_in_db(&database, input)
            .expect_err("over 32 calls must be rejected");
        assert_eq!(error.code, "invalid_model_response");
        database
            .with_connection(|connection| {
                let checkpoints: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(checkpoints, 0);
                Ok(())
            })
            .expect("checkpoint count");
    }

    #[test]
    fn durable_read_tools_reject_escape_sensitive_binary_and_do_not_leak_outputs() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let root = Path::new(&fixture.root);
        fs::write(root.join(".env"), "SECRET_VALUE=hidden-env-secret").expect("env");
        fs::write(root.join("binary.bin"), b"safe\0hidden-binary").expect("binary");
        fs::write(root.join("safe.txt"), "visible-content").expect("safe");
        fs::create_dir_all(root.join(".git")).expect("git dir");
        fs::write(root.join(".git/config"), "git-secret-value").expect("git config");
        fs::write(root.join("id_ecdsa"), "ecdsa-secret-value").expect("ssh key");
        let before = compute_workspace_fingerprint(root).expect("fingerprint");
        let run = create_durable_run(&database, durable_input(&fixture.chat_id, limits(20)))
            .expect("durable run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Attempt protected reads.",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "traversal".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "../outside.txt"}),
            },
            DurableToolCallInput {
                id: "sensitive".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": ".env"}),
            },
            DurableToolCallInput {
                id: "binary".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "binary.bin"}),
            },
            DurableToolCallInput {
                id: "search".to_string(),
                name: "search_files".to_string(),
                arguments: json!({"query": "env-secret"}),
            },
            DurableToolCallInput {
                id: "listing".to_string(),
                name: "list_files".to_string(),
                arguments: json!({"path": "", "depth": 2}),
            },
            DurableToolCallInput {
                id: "git".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": ".git/config"}),
            },
            DurableToolCallInput {
                id: "ecdsa".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "id_ecdsa"}),
            },
            DurableToolCallInput {
                id: "ads".to_string(),
                name: "read_file".to_string(),
                arguments: json!({"path": "safe.txt::$DATA"}),
            },
        ];
        let committed = commit_model_response_in_db(&database, input).expect("protected commit");
        let native = committed.precommitted_results.expect("precommitted")["native"].clone();
        assert_eq!(native["traversal"]["errorCode"], "path_outside_project");
        assert_eq!(native["sensitive"]["errorCode"], "sensitive_file");
        assert_eq!(native["binary"]["errorCode"], "binary_file");
        assert_eq!(native["git"]["errorCode"], "sensitive_file");
        assert_eq!(native["ecdsa"]["errorCode"], "sensitive_file");
        assert_eq!(native["ads"]["errorCode"], "invalid_arguments");
        assert_eq!(native["search"]["ok"], true);
        let search = parse_tool_content(&native["search"]);
        assert!(
            search["hits"]
                .as_array()
                .is_some_and(|hits| hits.iter().all(|hit| {
                    hit["relativePath"] != ".env" && hit["snippet"] != "hidden-env-secret"
                }))
        );
        let listing = parse_tool_content(&native["listing"]);
        assert!(listing["entries"].as_array().is_some_and(|entries| {
            entries.iter().all(|entry| {
                entry["relativePath"] != ".env"
                    && entry["relativePath"] != ".git"
                    && entry["relativePath"] != "id_ecdsa"
            }) && entries
                .iter()
                .any(|entry| entry["relativePath"] == "safe.txt")
        }));
        let transcript = get_run_transcript(&database, &run.id).expect("transcript");
        for message in transcript {
            assert!(!message.content.contains("hidden-env-secret"));
            assert!(!message.content.contains("hidden-binary"));
        }
        database
            .with_connection(|connection| {
                let rows: Vec<(String, Option<String>)> = connection
                    .prepare("SELECT content, result_json FROM agent_messages WHERE run_id = ?1")?
                    .query_map(params![run.id], |row| Ok((row.get(0)?, row.get(1)?)))?
                    .collect::<Result<Vec<_>, _>>()?;
                for (content, result_json) in rows {
                    let combined = format!("{}\n{}", content, result_json.unwrap_or_default());
                    assert!(!combined.contains("hidden-env-secret"));
                    assert!(!combined.contains("hidden-binary"));
                    assert!(!combined.contains("git-secret-value"));
                    assert!(!combined.contains("ecdsa-secret-value"));
                }
                Ok(())
            })
            .expect("message payloads");
        assert!(
            list_operations(&database, &run.id)
                .expect("operations")
                .is_empty()
        );
        assert!(
            list_command_operations(&database, &run.id)
                .expect("commands")
                .is_empty()
        );
        assert_eq!(
            compute_workspace_fingerprint(root).expect("fingerprint"),
            before
        );
    }
}

#[cfg(test)]
mod manifest_tests {
    use super::tests::{commit_input, durable_input, limits, make_fixture, start_attempt};
    use super::*;

    #[test]
    fn embedded_manifest_matches_its_canonical_tool_and_prompt_identity() {
        let manifest: AgentManifest =
            serde_json::from_str(AGENT_MANIFEST_JSON).expect("valid manifest");
        let tool_hash = computed_manifest_tool_defs_hash(&manifest);
        let prompt_hash = computed_manifest_prompt_hash(&manifest);

        assert_eq!(manifest.manifest_version, 1);
        assert_eq!(tool_hash, manifest.tool_defs_hash);
        assert_eq!(prompt_hash, manifest.prompt_hash);
        assert_eq!(
            manifest.prompt_version,
            format!("agent-prompt-v1:{}", &prompt_hash[..16])
        );
        assert_eq!(durable_tool_defs_hash(), manifest.tool_defs_hash);
        assert_eq!(durable_prompt_version(), manifest.prompt_version);
        assert!(validate_durable_manifest().is_ok());

        let provider_tool_names: Vec<&str> = manifest
            .tools
            .iter()
            .chain(manifest.control_tools.iter())
            .map(|tool| tool.name.as_str())
            .collect();
        assert!(provider_tool_names.contains(&"read_file"));
        assert!(provider_tool_names.contains(&"create_file"));
        assert!(provider_tool_names.contains(&manifest.plan_tool_name.as_str()));
        assert!(provider_tool_names.contains(&manifest.finish_tool_name.as_str()));
        assert!(is_mutating_tool("edit_file"));
        assert!(!is_mutating_tool("read_file"));
    }

    #[test]
    fn workspace_fingerprint_tracks_nested_file_content_deterministically() {
        let directory = tempfile::tempdir().expect("temp workspace");
        std::fs::create_dir_all(directory.path().join("src")).expect("src dir");
        std::fs::write(
            directory.path().join("src/app.ts"),
            "export const value = 1;\n",
        )
        .expect("nested file");
        let first = compute_workspace_fingerprint(directory.path()).expect("first fingerprint");
        std::fs::write(
            directory.path().join("src/app.ts"),
            "export const value = 2;\n",
        )
        .expect("nested edit");
        let second = compute_workspace_fingerprint(directory.path()).expect("second fingerprint");
        assert_ne!(first, second);
        std::fs::create_dir_all(directory.path().join("node_modules/pkg")).expect("ignored dir");
        std::fs::write(
            directory.path().join("node_modules/pkg/index.js"),
            "ignored",
        )
        .expect("ignored file");
        let third = compute_workspace_fingerprint(directory.path()).expect("third fingerprint");
        assert_eq!(second, third);
        assert!(first.starts_with("v2:"));
    }

    #[test]
    fn workspace_fingerprint_truncation_uses_sorted_prefix_deterministically() {
        let directory = tempfile::tempdir().expect("temp workspace");
        for index in 0..MAX_WORKSPACE_SCAN_ENTRIES {
            let name = format!("f{index:04}.txt");
            std::fs::write(directory.path().join(name), format!("content {index}"))
                .expect("workspace file");
        }
        std::fs::write(directory.path().join("zzzz-tail.txt"), "original tail").expect("tail file");
        let first = compute_workspace_fingerprint(directory.path()).expect("first fingerprint");
        assert!(first.starts_with("v2:"));

        std::fs::write(directory.path().join("zzzz-tail.txt"), "changed tail").expect("tail edit");
        let second = compute_workspace_fingerprint(directory.path()).expect("second fingerprint");
        assert_eq!(first, second);

        std::fs::write(directory.path().join("0000-head.txt"), "new head").expect("head file");
        let third = compute_workspace_fingerprint(directory.path()).expect("third fingerprint");
        assert_ne!(second, third);
    }

    #[test]
    fn run_cancellation_is_native_fenced_idempotent_and_blocks_commit_resume() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let cancelled =
            cancel_durable_run_in_db(&database, &run.id, token.run_version).expect("cancel run");
        assert_eq!(cancelled.status, "cancelled");
        assert_eq!(cancelled.error_code.as_deref(), Some("run_cancelled"));
        assert!(cancelled.lease_owner.is_none());
        assert!(cancelled.lease_expires_at.is_none());
        assert!(cancelled.cancel_requested_at.is_some());
        let attempt_state: (String, Option<String>) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, error_code FROM agent_model_requests WHERE id = ?1",
                    params![attempt.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("attempt state");
        assert_eq!(
            attempt_state,
            (
                "unknown".to_string(),
                Some("model_request_outcome_unknown".to_string())
            )
        );
        let commit_error = commit_model_response_in_db(
            &database,
            commit_input(
                &token,
                &attempt.id,
                DurableResponseOutcome::NativeNonFinalFailure,
                "late response",
            ),
        )
        .expect_err("cancelled run cannot commit");
        assert!(matches!(
            commit_error.code.as_str(),
            "lease_lost" | "run_cancelled"
        ));
        let renew_error = renew_lease(&database, &token).expect_err("cancelled lease cannot renew");
        assert!(matches!(
            renew_error.code.as_str(),
            "lease_lost" | "lease_not_renewable"
        ));
        let resume_error = resume_durable_run(&database, &run.id, cancelled.run_version, None)
            .expect_err("cancelled run cannot resume");
        assert!(matches!(
            resume_error.code.as_str(),
            "invalid_durable_state" | "run_cancelled"
        ));
        let repeated =
            cancel_durable_run_in_db(&database, &run.id, token.run_version).expect("idempotent");
        assert_eq!(repeated.run_version, cancelled.run_version);
        let event_count: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'run_cancelled'",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("cancel events");
        assert_eq!(event_count, 1);

        let second = create_durable_run(&database, durable_input(&fixture.chat_id, limits(8)))
            .expect("second run");
        let (second_token, _) = start_attempt(&database, &second.id);
        let stale = cancel_durable_run_in_db(&database, &second.id, second_token.run_version - 1)
            .expect_err("stale cancel rejected");
        assert_eq!(stale.code, "stale_run_version");
        let latest = get_durable_run_in_db(&database, &second.id).expect("current run");
        assert_eq!(latest.status, "executing_model");
    }

    #[test]
    fn lease_renewal_preserves_run_version_and_in_session_recovery_is_safe() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let renewed = renew_lease(&database, &token).expect("renew");
        assert_eq!(renewed.run_version, token.run_version);
        assert!(renewed.lease_expires_at >= token.lease_expires_at);

        let untouched =
            recover_durable_run_in_db(&database, &run.id, None).expect("no-op recovery");
        assert_eq!(untouched.status, "executing_model");
        assert_eq!(
            untouched.lease_owner.as_deref(),
            Some(token.lease_owner.as_str())
        );
        let wrong_token = LeaseToken {
            lease_owner: "other-owner".to_string(),
            lease_epoch: token.lease_epoch + 5,
            ..token.clone()
        };
        let untouched =
            recover_durable_run_in_db(&database, &run.id, Some(wrong_token)).expect("wrong owner");
        assert_eq!(untouched.status, "executing_model");

        let recovered =
            recover_durable_run_in_db(&database, &run.id, Some(renewed.clone())).expect("recover");
        assert_eq!(recovered.status, "interrupted");
        assert_eq!(
            recovered.error_code.as_deref(),
            Some("model_request_outcome_unknown")
        );
        assert!(recovered.lease_owner.is_none());
        let attempt_state: (String, Option<String>) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, error_code FROM agent_model_requests WHERE id = ?1",
                    params![attempt.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("attempt");
        assert_eq!(
            attempt_state,
            (
                "unknown".to_string(),
                Some("model_request_outcome_unknown".to_string())
            )
        );
        let repeated = recover_durable_run_in_db(&database, &run.id, Some(renewed))
            .expect("idempotent recovery");
        assert_eq!(repeated.run_version, recovered.run_version);
        assert_eq!(repeated.status, "interrupted");

        let other = create_durable_run(&database, durable_input(&fixture.chat_id, limits(8)))
            .expect("other run");
        let (other_token, _) = start_attempt(&database, &other.id);
        let now = now_millis();
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET lease_expires_at = ?1 WHERE id = ?2",
                    params![now - 1, other.id],
                )?;
                Ok(())
            })
            .expect("expire lease");
        let new_token = acquire_lease(&database, &other.id, Some(other_token.run_version))
            .expect("new owner lease");
        let preserved = recover_durable_run_in_db(&database, &other.id, Some(other_token))
            .expect("stale owner recovery is non-interfering");
        assert_eq!(
            preserved.lease_owner.as_deref(),
            Some(new_token.lease_owner.as_str())
        );
        assert_eq!(preserved.lease_epoch, new_token.lease_epoch);
        assert_eq!(preserved.status, "executing_model");

        let stray = create_durable_run(&database, durable_input(&fixture.chat_id, limits(8)))
            .expect("stray run");
        let stray_lease = acquire_lease(&database, &stray.id, Some(0)).expect("stray lease");
        let cleaned = recover_durable_run_in_db(&database, &stray.id, Some(stray_lease.clone()))
            .expect("stray lease cleanup");
        assert_eq!(cleaned.status, "created");
        assert!(cleaned.lease_owner.is_none());
        assert_eq!(cleaned.run_version, stray_lease.run_version + 1);
        let repeated_cleanup = recover_durable_run_in_db(&database, &stray.id, Some(stray_lease))
            .expect("repeated cleanup");
        assert_eq!(repeated_cleanup.run_version, cleaned.run_version);

        let committed_run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8)))
                .expect("committed run");
        let (committed_token, committed_attempt) = start_attempt(&database, &committed_run.id);
        let mut finish = commit_input(
            &committed_token,
            &committed_attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "finish",
        );
        finish.tool_calls = vec![DurableToolCallInput {
            id: "finish-1".to_string(),
            name: "finish".to_string(),
            arguments: json!({"summary": "Completed and verified."}),
        }];
        let done = commit_model_response_in_db(&database, finish).expect("commit finish");
        assert_eq!(done.run.status, "completed");
        let recovered =
            recover_durable_run_in_db(&database, &committed_run.id, Some(committed_token))
                .expect("recovery recognizes committed response");
        assert_eq!(recovered.status, "completed");
        assert_eq!(recovered.run_version, done.run.run_version);
        let checkpoints: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1",
                    params![committed_run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("checkpoint count");
        assert_eq!(checkpoints, 1);
    }

    #[test]
    fn terminal_cancelled_run_accepts_late_operation_outcome_without_reopening() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let cancelled =
            cancel_durable_run_in_db(&database, &run.id, run.run_version).expect("cancel idle run");
        let next_version = database
            .with_connection(|connection| {
                crate::durable_operations::bump_run_for_operation(
                    connection,
                    &cancelled.id,
                    "operation_succeeded",
                    &json!({ "operationId": "late-operation" }),
                    now_millis(),
                )
            })
            .expect("late outcome persists");
        assert_eq!(next_version, cancelled.run_version + 1);
        let updated = get_durable_run_in_db(&database, &run.id).expect("run");
        assert_eq!(updated.status, "cancelled");
        assert_eq!(updated.run_version, next_version);
    }

    #[test]
    fn recovery_at_start_does_not_wait_for_the_lease_of_the_closed_app() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        start_attempt(&database, &run.id);

        assert_eq!(recover_durable_runs_at_start(&database).expect("start"), 1);
        let recovered = get_durable_run_in_db(&database, &run.id).expect("run");
        assert_eq!(recovered.status, "interrupted");
        assert!(recovered.lease_owner.is_none());
    }

    #[test]
    fn recovery_preserves_active_leases_and_recovers_expired_leases() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let recovered = recover_durable_runs(&database).expect("startup recovery");
        assert_eq!(recovered, 0);
        let active = get_durable_run_in_db(&database, &run.id).expect("active run");
        assert_eq!(active.status, "executing_model");
        assert_eq!(
            active.lease_owner.as_deref(),
            Some(token.lease_owner.as_str())
        );
        database
            .with_connection(|connection| {
                let status: String = connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![attempt.id],
                    |row| row.get(0),
                )?;
                assert_eq!(status, "in_flight");
                connection.execute(
                    "UPDATE agent_runs SET lease_expires_at = ?1 WHERE id = ?2",
                    params![now_millis() - 1, run.id],
                )?;
                Ok(())
            })
            .expect("expire lease");
        let recovered = recover_durable_runs(&database).expect("expired recovery");
        assert_eq!(recovered, 1);
        let interrupted = get_durable_run_in_db(&database, &run.id).expect("interrupted run");
        assert_eq!(interrupted.status, "interrupted");
        assert!(interrupted.lease_owner.is_none());
        let attempt_state: (String, Option<String>) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, error_code FROM agent_model_requests WHERE id = ?1",
                    params![attempt.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("attempt");
        assert_eq!(
            attempt_state,
            (
                "unknown".to_string(),
                Some("model_request_outcome_unknown".to_string())
            )
        );
    }

    #[test]
    fn run_cancellation_cancels_only_approved_unstarted_file_operations() {
        use crate::durable_operations::{
            approve_operation, execute_operation, get_operation, list_operations,
        };
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Create a file.",
        );
        input.tool_calls = vec![DurableToolCallInput {
            id: "create-1".to_string(),
            name: "create_file".to_string(),
            arguments: json!({"path": "generated.txt", "content": "hello"}),
        }];
        let committed = commit_model_response_in_db(&database, input).expect("create proposal");
        assert_eq!(committed.run.status, "awaiting_approval");
        let operations = list_operations(&database, &run.id).expect("operations");
        assert_eq!(operations.len(), 1);
        let approved = approve_operation(&database, &operations[0].id, operations[0].run_version)
            .expect("approve");
        assert_eq!(approved.summary.decision_state, "approved");
        let cancelled = cancel_durable_run_in_db(&database, &run.id, approved.summary.run_version)
            .expect("cancel run");
        assert_eq!(cancelled.status, "cancelled");
        let operation = get_operation(&database, &operations[0].id).expect("cancelled operation");
        assert_eq!(operation.summary.decision_state, "cancelled");
        assert_eq!(operation.summary.execution_state, "not_required");
        assert_eq!(
            operation.summary.error_code.as_deref(),
            Some("operation_cancelled")
        );
        assert!(!Path::new(&fixture.root).join("generated.txt").exists());
        execute_operation(&database, &operations[0].id, operation.summary.run_version)
            .expect_err("cancelled operation cannot execute");
        assert!(!Path::new(&fixture.root).join("generated.txt").exists());
    }
}

#[cfg(test)]
mod workstream_e_tests {
    use super::tests::{commit_input, durable_input, limits, make_fixture, start_attempt};
    use super::*;
    use crate::durable_commands::{
        DurableCommandRuntime, approve_operation as approve_command,
        execute_operation as execute_command, get_operation as get_command_operation,
        list_operations as list_command_operations,
    };
    use crate::durable_operations::{
        approve_operation as approve_file_operation, get_operation as get_file_operation,
        list_operations as list_file_operations,
    };
    use rusqlite::params;
    use std::fs;
    use std::path::Path;
    use std::sync::Arc;
    use std::thread;
    use std::time::{Duration, Instant};

    fn run_state_events(database: &Database, run_id: &str) -> Vec<(String, i64, Option<String>)> {
        database
            .with_connection(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_kind, run_version, payload_json FROM agent_state_events
                     WHERE run_id = ?1 ORDER BY created_at, rowid",
                )?;
                let rows = statement.query_map(params![run_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, i64>(1)?,
                        row.get::<_, Option<String>>(2)?,
                    ))
                })?;
                Ok(rows.collect::<Result<Vec<_>, _>>()?)
            })
            .expect("state events")
    }

    fn operation_event_types(database: &Database, operation_id: &str) -> Vec<String> {
        database
            .with_connection(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_type FROM agent_operation_events
                     WHERE operation_id = ?1 ORDER BY created_at, rowid",
                )?;
                let rows =
                    statement.query_map(params![operation_id], |row| row.get::<_, String>(0))?;
                Ok(rows.collect::<Result<Vec<_>, _>>()?)
            })
            .expect("operation events")
    }

    fn command_event_types(database: &Database, operation_id: &str) -> Vec<String> {
        database
            .with_connection(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_type FROM agent_command_events
                     WHERE operation_id = ?1 ORDER BY created_at, rowid",
                )?;
                let rows =
                    statement.query_map(params![operation_id], |row| row.get::<_, String>(0))?;
                Ok(rows.collect::<Result<Vec<_>, _>>()?)
            })
            .expect("command events")
    }

    fn durable_snapshot(
        database: &Database,
        run_id: &str,
    ) -> (
        (String, i64),
        (i64, i64, i64, i64),
        (Option<String>, Option<i64>),
    ) {
        database
            .with_connection(|connection| {
                let status_version: (String, i64) = connection.query_row(
                    "SELECT status, run_version FROM agent_runs WHERE id = ?1",
                    params![run_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                let counts: (i64, i64, i64, i64) = connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1),
                        (SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1),
                        (SELECT COUNT(*) FROM agent_messages WHERE run_id = ?1),
                        (SELECT COUNT(*) FROM agent_state_events WHERE run_id = ?1)",
                    params![run_id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                let lease: (Option<String>, Option<i64>) = connection.query_row(
                    "SELECT lease_owner, lease_expires_at FROM agent_runs WHERE id = ?1",
                    params![run_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                Ok((status_version, counts, lease))
            })
            .expect("durable snapshot")
    }

    #[test]
    fn startup_recovery_reconciles_active_operations_and_commands_on_cancelled_run() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Stage active work.",
        );
        input.tool_calls = vec![
            DurableToolCallInput {
                id: "call-file-1".to_string(),
                name: "create_file".to_string(),
                arguments: json!({"path": "active-recovery.txt", "content": "never-finalized"}),
            },
            DurableToolCallInput {
                id: "call-file-2".to_string(),
                name: "create_file".to_string(),
                arguments: json!({"path": "unknown-recovery.txt", "content": "desired"}),
            },
            DurableToolCallInput {
                id: "call-cmd-1".to_string(),
                name: "propose_command".to_string(),
                arguments: json!({"program": "git", "arguments": ["--version"], "cwd": "", "reason": "recovery test"}),
            },
        ];
        let committed = commit_model_response_in_db(&database, input).expect("commit proposals");
        assert_eq!(committed.run.status, "awaiting_approval");
        let file_ops = list_file_operations(&database, &run.id).expect("file operations");
        assert_eq!(file_ops.len(), 2);
        let active_file = file_ops
            .iter()
            .find(|operation| operation.relative_path == "active-recovery.txt")
            .expect("active file operation");
        let unknown_file = file_ops
            .iter()
            .find(|operation| operation.relative_path == "unknown-recovery.txt")
            .expect("unknown file operation");
        let command_ops = list_command_operations(&database, &run.id).expect("command operations");
        assert_eq!(command_ops.len(), 1);
        let command = &command_ops[0];

        for operation in [active_file, unknown_file] {
            let current = get_file_operation(&database, &operation.id).expect("current file op");
            approve_file_operation(&database, &operation.id, current.summary.run_version)
                .expect("approve file operation");
        }
        let current_command =
            get_command_operation(&database, &command.id).expect("current command");
        let approved_command =
            approve_command(&database, &command.id, current_command.summary.run_version)
                .expect("approve command");
        assert_eq!(approved_command.summary.decision_state, "approved");

        let now = now_millis();
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'applying_or_starting', claimed_by = 'crashed-1',
                         claimed_at = ?1, started_at = ?1, updated_at = ?1
                     WHERE id = ?2",
                    params![now, active_file.id],
                )?;
                connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'applying_or_starting', claimed_by = 'crashed-2',
                         claimed_at = ?1, started_at = ?1, updated_at = ?1
                     WHERE id = ?2",
                    params![now, unknown_file.id],
                )?;
                connection.execute(
                    "UPDATE agent_command_operations
                     SET execution_state = 'running', execution_attempt_id = 'attempt-crashed',
                         claim_id = 'claim-crashed', claimed_by = 'claim-crashed',
                         claimed_at = ?1, started_at = ?1, process_id = 4242,
                         process_identity = 'pid:4242;attempt:attempt-crashed;started:1'
                     WHERE id = ?2",
                    params![now, command.id],
                )?;
                Ok(())
            })
            .expect("seed active states");
        fs::write(
            Path::new(&fixture.root).join("unknown-recovery.txt"),
            "external",
        )
        .expect("external state");

        let before_cancel = get_durable_run_in_db(&database, &run.id).expect("run before cancel");
        assert_eq!(before_cancel.status, "awaiting_operation_results");
        let cancelled = cancel_durable_run_in_db(&database, &run.id, before_cancel.run_version)
            .expect("cancel run with active work");
        assert_eq!(cancelled.status, "cancelled");
        assert_eq!(cancelled.error_code.as_deref(), Some("run_cancelled"));
        assert!(cancelled.lease_owner.is_none());
        let cancelled_file = get_file_operation(&database, &active_file.id).expect("active op");
        assert_eq!(cancelled_file.summary.decision_state, "approved");
        assert_eq!(
            cancelled_file.summary.execution_state,
            "applying_or_starting"
        );
        let cancelled_command =
            get_command_operation(&database, &command.id).expect("active command");
        assert_eq!(cancelled_command.summary.decision_state, "approved");
        assert_eq!(cancelled_command.summary.execution_state, "running");

        assert_eq!(
            recover_durable_runs(&database).expect("startup recovery"),
            1
        );
        let recovered_run = get_durable_run_in_db(&database, &run.id).expect("recovered run");
        assert_eq!(recovered_run.status, "cancelled");
        assert_eq!(recovered_run.error_code.as_deref(), Some("run_cancelled"));
        assert_eq!(recovered_run.run_version, cancelled.run_version + 1);
        assert!(recovered_run.lease_owner.is_none());
        assert!(recovered_run.lease_expires_at.is_none());

        let recovered_active = get_file_operation(&database, &active_file.id).expect("op1");
        assert_eq!(recovered_active.summary.decision_state, "approved");
        assert_eq!(recovered_active.summary.execution_state, "not_started");
        assert_eq!(
            recovered_active.summary.run_version,
            recovered_run.run_version
        );
        let recovered_unknown = get_file_operation(&database, &unknown_file.id).expect("op2");
        assert_eq!(recovered_unknown.summary.decision_state, "approved");
        assert_eq!(recovered_unknown.summary.execution_state, "unknown");
        assert_eq!(
            recovered_unknown.summary.error_code.as_deref(),
            Some("operation_outcome_unknown")
        );
        assert_eq!(
            recovered_unknown.summary.run_version,
            recovered_run.run_version
        );
        let recovered_command =
            get_command_operation(&database, &command.id).expect("recovered command");
        assert_eq!(recovered_command.summary.decision_state, "approved");
        assert_eq!(recovered_command.summary.execution_state, "unknown");
        assert_eq!(recovered_command.summary.verification_state, "required");
        assert_eq!(
            recovered_command.summary.error_code.as_deref(),
            Some("command_outcome_unknown")
        );
        assert!(recovered_command.summary.finished_at.is_some());
        assert_eq!(
            recovered_command.summary.run_version,
            recovered_run.run_version
        );
        assert!(
            !Path::new(&fixture.root)
                .join("active-recovery.txt")
                .exists()
        );
        assert_eq!(
            fs::read_to_string(Path::new(&fixture.root).join("unknown-recovery.txt"))
                .expect("external state preserved"),
            "external"
        );

        let state_events = run_state_events(&database, &run.id);
        assert!(state_events.iter().any(|(kind, version, _)| {
            kind == "operations_recovered" && *version == recovered_run.run_version
        }));
        assert!(
            operation_event_types(&database, &active_file.id)
                .iter()
                .any(|event| event == "execution_recovered_not_applied")
        );
        assert!(
            operation_event_types(&database, &unknown_file.id)
                .iter()
                .any(|event| event == "execution_marked_unknown")
        );
        assert!(
            command_event_types(&database, &command.id)
                .iter()
                .any(|event| event == "outcome_unknown")
        );

        let state_event_count_before_repeat = state_events.len();
        assert_eq!(recover_durable_runs(&database).expect("repeat recovery"), 0);
        let repeated_run = get_durable_run_in_db(&database, &run.id).expect("repeated run");
        assert_eq!(repeated_run.status, "cancelled");
        assert_eq!(repeated_run.run_version, recovered_run.run_version);
        assert_eq!(
            run_state_events(&database, &run.id).len(),
            state_event_count_before_repeat
        );
        assert_eq!(
            get_file_operation(&database, &active_file.id)
                .expect("op1 repeated")
                .summary
                .execution_state,
            "not_started"
        );
        assert_eq!(
            get_file_operation(&database, &unknown_file.id)
                .expect("op2 repeated")
                .summary
                .execution_state,
            "unknown"
        );
        assert_eq!(
            get_command_operation(&database, &command.id)
                .expect("command repeated")
                .summary
                .execution_state,
            "unknown"
        );
    }

    #[test]
    fn late_command_finalization_after_run_cancellation_persists_output_without_reopening() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let script = "const fs=require('node:fs');process.stdout.write('late-command-output');fs.writeFileSync('command-started.txt','ready');const d=Date.now()+10000;const t=setInterval(()=>{if(fs.existsSync('release-command.txt')){clearInterval(t);process.stdout.write(' finished');process.exit(0);}if(Date.now()>d){clearInterval(t);process.exit(7);}},10);";
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Propose a gated command.",
        );
        input.tool_calls = vec![DurableToolCallInput {
            id: "call-late-command".to_string(),
            name: "propose_command".to_string(),
            arguments: json!({"program": "node", "arguments": ["-e", script], "cwd": "", "reason": "late finalization test"}),
        }];
        let committed = commit_model_response_in_db(&database, input).expect("commit command");
        assert_eq!(committed.run.status, "awaiting_approval");
        let commands = list_command_operations(&database, &run.id).expect("commands");
        assert_eq!(commands.len(), 1);
        let command = &commands[0];
        let approved =
            approve_command(&database, &command.id, command.run_version).expect("approve command");
        assert_eq!(approved.summary.decision_state, "approved");
        let runtime = Arc::new(DurableCommandRuntime::new());
        let started = execute_command(
            &database,
            runtime.clone(),
            &command.id,
            approved.summary.run_version,
        )
        .expect("execute command");
        assert_eq!(started.summary.execution_state, "running");
        let started_marker = Path::new(&fixture.root).join("command-started.txt");
        let deadline = Instant::now() + Duration::from_secs(10);
        while !started_marker.exists() {
            assert!(Instant::now() < deadline, "command did not signal start");
            thread::sleep(Duration::from_millis(10));
        }

        let before_cancel = get_durable_run_in_db(&database, &run.id).expect("run before cancel");
        assert_eq!(before_cancel.status, "awaiting_operation_results");
        let cancelled = cancel_durable_run_in_db(&database, &run.id, before_cancel.run_version)
            .expect("cancel run while command is running");
        assert_eq!(cancelled.status, "cancelled");
        assert_eq!(cancelled.error_code.as_deref(), Some("run_cancelled"));
        assert!(cancelled.lease_owner.is_none());
        let command_after_cancel =
            get_command_operation(&database, &command.id).expect("command after cancel");
        assert_eq!(command_after_cancel.summary.decision_state, "approved");
        assert_eq!(command_after_cancel.summary.execution_state, "running");
        assert_eq!(
            command_after_cancel.summary.run_version,
            cancelled.run_version
        );

        fs::write(
            Path::new(&fixture.root).join("release-command.txt"),
            "finish",
        )
        .expect("release command gate");
        let deadline = Instant::now() + Duration::from_secs(15);
        let finished = loop {
            let current = get_command_operation(&database, &command.id).expect("poll command");
            if matches!(
                current.summary.execution_state.as_str(),
                "succeeded" | "failed" | "cancelled" | "timed_out" | "unknown"
            ) {
                break current;
            }
            assert!(Instant::now() < deadline, "command did not finalize");
            thread::sleep(Duration::from_millis(20));
        };
        assert_eq!(finished.summary.execution_state, "succeeded");
        assert_eq!(finished.summary.decision_state, "approved");
        assert_eq!(finished.summary.exit_code, Some(0));
        let stdout = finished.summary.stdout.as_deref().unwrap_or_default();
        assert!(stdout.contains("late-command-output"));
        assert!(stdout.contains("finished"));
        let result = finished.result.as_ref().expect("persisted command result");
        assert_eq!(result["ok"], json!(true));
        assert_eq!(result["budgetDisposition"], json!("consumed"));
        let (content, state, result_json): (String, String, Option<String>) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT m.content, m.result_state, m.result_json
                     FROM agent_messages m
                     JOIN agent_command_operations c ON c.result_message_id = m.id
                     WHERE c.id = ?1",
                    params![command.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?)
            })
            .expect("command result message");
        assert_eq!(state, "final");
        assert!(content.contains("late-command-output"));
        assert!(result_json.is_some());

        let final_run = get_durable_run_in_db(&database, &run.id).expect("final run");
        assert_eq!(final_run.status, "cancelled");
        assert_eq!(final_run.error_code.as_deref(), Some("run_cancelled"));
        assert!(final_run.cancel_requested_at.is_some());
        assert_eq!(final_run.run_version, cancelled.run_version + 1);
        assert_eq!(finished.summary.run_version, final_run.run_version);
        let success_state_events = run_state_events(&database, &run.id)
            .into_iter()
            .filter(|(kind, _, _)| kind == "command_succeeded")
            .count();
        assert_eq!(success_state_events, 1);
        let success_command_events = command_event_types(&database, &command.id)
            .into_iter()
            .filter(|event| event == "succeeded")
            .count();
        assert_eq!(success_command_events, 1);

        let repeated_cancel = cancel_durable_run_in_db(&database, &run.id, cancelled.run_version)
            .expect("idempotent cancel");
        assert_eq!(repeated_cancel.status, "cancelled");
        assert_eq!(repeated_cancel.run_version, final_run.run_version);
        let retry_error = execute_command(
            &database,
            runtime.clone(),
            &command.id,
            finished.summary.run_version,
        )
        .expect_err("late command cannot be retried");
        assert_eq!(retry_error.code, "run_terminal");
        assert_eq!(
            run_state_events(&database, &run.id)
                .into_iter()
                .filter(|(kind, _, _)| kind == "command_succeeded")
                .count(),
            1
        );
    }

    #[test]
    fn allocation_and_commit_reject_stale_owner_epoch_and_version_while_lease_is_active() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let lease = acquire_lease(&database, &run.id, Some(0)).expect("lease");
        assert!(lease.lease_expires_at > now_millis());
        let initial = durable_snapshot(&database, &run.id);
        assert_eq!(initial.0, ("created".to_string(), lease.run_version));
        assert_eq!(initial.1, (0, 0, 0, 2));
        assert_eq!(initial.2.0.as_deref(), Some(lease.lease_owner.as_str()));

        let wrong_owner = LeaseToken {
            lease_owner: "different-owner".to_string(),
            ..lease.clone()
        };
        assert_eq!(
            allocate_model_request_in_db(&database, &wrong_owner, None)
                .expect_err("wrong owner allocation")
                .code,
            "lease_lost"
        );
        assert_eq!(durable_snapshot(&database, &run.id), initial);

        let wrong_epoch = LeaseToken {
            lease_epoch: lease.lease_epoch + 1,
            ..lease.clone()
        };
        assert_eq!(
            allocate_model_request_in_db(&database, &wrong_epoch, None)
                .expect_err("wrong epoch allocation")
                .code,
            "lease_lost"
        );
        assert_eq!(durable_snapshot(&database, &run.id), initial);

        let stale_version = LeaseToken {
            run_version: lease.run_version - 1,
            ..lease.clone()
        };
        assert_eq!(
            allocate_model_request_in_db(&database, &stale_version, None)
                .expect_err("stale version allocation")
                .code,
            "stale_run_version"
        );
        assert_eq!(durable_snapshot(&database, &run.id), initial);

        let allocation =
            allocate_model_request_in_db(&database, &lease, None).expect("valid allocation");
        assert_eq!(allocation.attempt.status, "in_flight");
        let commit_token = allocation.lease_token.clone();
        let after_allocation = durable_snapshot(&database, &run.id);
        assert_eq!(
            after_allocation.0,
            ("executing_model".to_string(), commit_token.run_version)
        );
        assert_eq!(after_allocation.1, (1, 0, 0, 3));
        assert_eq!(
            after_allocation.2.0.as_deref(),
            Some(lease.lease_owner.as_str())
        );

        let make_commit_input = |token: &LeaseToken| {
            commit_input(
                token,
                &allocation.attempt.id,
                DurableResponseOutcome::NativeNonFinalContinuation,
                "continuation",
            )
        };
        let commit_wrong_owner = LeaseToken {
            lease_owner: "different-owner".to_string(),
            ..commit_token.clone()
        };
        assert_eq!(
            commit_model_response_in_db(&database, make_commit_input(&commit_wrong_owner))
                .expect_err("wrong owner commit")
                .code,
            "lease_lost"
        );
        assert_eq!(durable_snapshot(&database, &run.id), after_allocation);

        let commit_wrong_epoch = LeaseToken {
            lease_epoch: commit_token.lease_epoch + 1,
            ..commit_token.clone()
        };
        assert_eq!(
            commit_model_response_in_db(&database, make_commit_input(&commit_wrong_epoch))
                .expect_err("wrong epoch commit")
                .code,
            "lease_lost"
        );
        assert_eq!(durable_snapshot(&database, &run.id), after_allocation);

        let commit_stale_version = LeaseToken {
            run_version: commit_token.run_version - 1,
            ..commit_token.clone()
        };
        assert_eq!(
            commit_model_response_in_db(&database, make_commit_input(&commit_stale_version))
                .expect_err("stale version commit")
                .code,
            "stale_run_version"
        );
        assert_eq!(durable_snapshot(&database, &run.id), after_allocation);
        let attempt_status: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![allocation.attempt.id],
                    |row| row.get(0),
                )?)
            })
            .expect("attempt status");
        assert_eq!(attempt_status, "in_flight");

        let committed = commit_model_response_in_db(&database, make_commit_input(&commit_token))
            .expect("valid commit");
        assert_eq!(committed.run.status, "executing_model");
        assert_eq!(committed.checkpoint.seq, 1);
        let after_commit = durable_snapshot(&database, &run.id);
        assert_eq!(after_commit.1, (1, 1, 2, 4));
    }

    #[test]
    fn in_session_recovery_clears_paused_run_stray_leases_and_preserves_status() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run =
            create_durable_run(&database, durable_input(&fixture.chat_id, limits(8))).expect("run");
        let (token, attempt) = start_attempt(&database, &run.id);
        let mut input = commit_input(
            &token,
            &attempt.id,
            DurableResponseOutcome::NativeToolCalls,
            "Create a paused file operation.",
        );
        input.tool_calls = vec![DurableToolCallInput {
            id: "call-paused-file".to_string(),
            name: "create_file".to_string(),
            arguments: json!({"path": "paused-recovery.txt", "content": "paused"}),
        }];
        let committed = commit_model_response_in_db(&database, input).expect("commit file op");
        assert_eq!(committed.run.status, "awaiting_approval");
        let file_ops = list_file_operations(&database, &run.id).expect("file ops");
        assert_eq!(file_ops.len(), 1);
        let operation = &file_ops[0];

        let before_stale = get_durable_run_in_db(&database, &run.id).expect("paused run");
        assert_eq!(before_stale.status, "awaiting_approval");
        assert!(before_stale.lease_owner.is_none());
        let stale_owner = "stale-paused-owner";
        let stale_epoch = before_stale.lease_epoch + 1;
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs
                     SET lease_owner = ?1, lease_epoch = ?2, lease_expires_at = ?3, updated_at = ?4
                     WHERE id = ?5",
                    params![
                        stale_owner,
                        stale_epoch,
                        now_millis() - 1_000,
                        now_millis(),
                        run.id
                    ],
                )?;
                Ok(())
            })
            .expect("inject stale paused lease");
        let with_stale = get_durable_run_in_db(&database, &run.id).expect("stale lease run");
        assert_eq!(with_stale.run_version, before_stale.run_version);
        assert_eq!(with_stale.lease_owner.as_deref(), Some(stale_owner));

        let recovered = recover_durable_run_in_db(&database, &run.id, None)
            .expect("recover stale paused lease without token");
        assert_eq!(recovered.status, "awaiting_approval");
        assert!(recovered.lease_owner.is_none());
        assert!(recovered.lease_expires_at.is_none());
        assert_eq!(recovered.run_version, with_stale.run_version + 1);
        let stale_events: Vec<_> = run_state_events(&database, &run.id)
            .into_iter()
            .filter(|(kind, version, _)| {
                kind == "stale_lease_cleared" && *version == recovered.run_version
            })
            .collect();
        assert_eq!(stale_events.len(), 1);
        assert!(
            stale_events[0]
                .2
                .as_deref()
                .is_some_and(|payload| payload.contains("awaiting_approval"))
        );
        let repeated =
            recover_durable_run_in_db(&database, &run.id, None).expect("repeat stale cleanup");
        assert_eq!(repeated.status, "awaiting_approval");
        assert_eq!(repeated.run_version, recovered.run_version);
        assert_eq!(
            run_state_events(&database, &run.id)
                .into_iter()
                .filter(|(kind, _, _)| kind == "stale_lease_cleared")
                .count(),
            1
        );

        let current_operation = get_file_operation(&database, &operation.id).expect("current op");
        let approved = approve_file_operation(
            &database,
            &operation.id,
            current_operation.summary.run_version,
        )
        .expect("approve paused operation");
        assert_eq!(approved.summary.decision_state, "approved");
        let awaiting = get_durable_run_in_db(&database, &run.id).expect("awaiting results run");
        assert_eq!(awaiting.status, "awaiting_operation_results");

        let active_owner = "active-paused-owner";
        let active_epoch = awaiting.lease_epoch + 1;
        let active_expires = now_millis() + 60_000;
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs
                     SET lease_owner = ?1, lease_epoch = ?2, lease_expires_at = ?3, updated_at = ?4
                     WHERE id = ?5",
                    params![
                        active_owner,
                        active_epoch,
                        active_expires,
                        now_millis(),
                        run.id
                    ],
                )?;
                Ok(())
            })
            .expect("inject active paused lease");
        let active = get_durable_run_in_db(&database, &run.id).expect("active lease run");
        let matching_token = LeaseToken {
            run_id: run.id.clone(),
            lease_owner: active_owner.to_string(),
            lease_epoch: active_epoch,
            run_version: active.run_version,
            lease_expires_at: active_expires,
        };
        let wrong_token = LeaseToken {
            lease_owner: "wrong-paused-owner".to_string(),
            ..matching_token.clone()
        };
        let untouched =
            recover_durable_run_in_db(&database, &run.id, None).expect("active lease no token");
        assert_eq!(untouched.status, "awaiting_operation_results");
        assert_eq!(untouched.run_version, active.run_version);
        assert_eq!(untouched.lease_owner.as_deref(), Some(active_owner));
        assert_eq!(untouched.lease_epoch, active_epoch);
        let untouched_wrong = recover_durable_run_in_db(&database, &run.id, Some(wrong_token))
            .expect("active lease wrong token");
        assert_eq!(untouched_wrong.run_version, active.run_version);
        assert_eq!(untouched_wrong.lease_owner.as_deref(), Some(active_owner));

        let cleared = recover_durable_run_in_db(&database, &run.id, Some(matching_token.clone()))
            .expect("matching token clears paused lease");
        assert_eq!(cleared.status, "awaiting_operation_results");
        assert!(cleared.lease_owner.is_none());
        assert!(cleared.lease_expires_at.is_none());
        assert_eq!(cleared.run_version, active.run_version + 1);
        let matching_events: Vec<_> = run_state_events(&database, &run.id)
            .into_iter()
            .filter(|(kind, version, _)| {
                kind == "stale_lease_cleared" && *version == cleared.run_version
            })
            .collect();
        assert_eq!(matching_events.len(), 1);
        assert!(
            matching_events[0]
                .2
                .as_deref()
                .is_some_and(|payload| payload.contains("awaiting_operation_results"))
        );
        let repeated_match = recover_durable_run_in_db(&database, &run.id, Some(matching_token))
            .expect("repeat matching token recovery");
        assert_eq!(repeated_match.status, "awaiting_operation_results");
        assert_eq!(repeated_match.run_version, cleared.run_version);
        assert_eq!(
            run_state_events(&database, &run.id)
                .into_iter()
                .filter(|(kind, _, _)| kind == "stale_lease_cleared")
                .count(),
            2
        );
        assert!(
            !Path::new(&fixture.root)
                .join("paused-recovery.txt")
                .exists()
        );
    }
}

#[cfg(test)]
mod resume_context_freshness_tests {
    use super::tests::{durable_input, limits, make_fixture};
    use super::*;
    use crate::context_snapshot::{
        ProjectContextSnapshotV1, SnapshotRefreshReason, SnapshotValidation,
        validate_context_snapshot_raw,
    };
    use rusqlite::params;
    use sha2::{Digest, Sha256};
    use std::fs;
    use std::path::Path;

    #[derive(Debug, Clone, PartialEq, Eq)]
    struct RunStateSnapshot {
        status: String,
        run_version: i64,
        lease_epoch: i64,
        lease_owner: Option<String>,
        lease_expires_at: Option<i64>,
        workspace_fingerprint: Option<String>,
        context_snapshot: Option<String>,
        cancel_requested_at: Option<i64>,
        error_code: Option<String>,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    struct RunCounts {
        attempts: i64,
        checkpoints: i64,
        in_flight: i64,
        messages: i64,
        state_events: i64,
    }

    fn capture_run_state(database: &Database, run_id: &str) -> RunStateSnapshot {
        let run = get_durable_run_in_db(database, run_id).expect("run state");
        RunStateSnapshot {
            status: run.status,
            run_version: run.run_version,
            lease_epoch: run.lease_epoch,
            lease_owner: run.lease_owner,
            lease_expires_at: run.lease_expires_at,
            workspace_fingerprint: run.workspace_fingerprint,
            context_snapshot: run.context_snapshot,
            cancel_requested_at: run.cancel_requested_at,
            error_code: run.error_code,
        }
    }

    fn events(database: &Database, run_id: &str) -> Vec<(String, i64, Option<Value>)> {
        database
            .with_connection(|connection| {
                let mut statement = connection.prepare(
                    "SELECT event_kind, run_version, payload_json FROM agent_state_events
                     WHERE run_id = ?1 ORDER BY created_at, rowid",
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

    fn context_refreshed_events(database: &Database, run_id: &str) -> Vec<(i64, Value)> {
        events(database, run_id)
            .into_iter()
            .filter(|(kind, _, _)| kind == "context_refreshed")
            .map(|(_, version, payload)| (version, payload.expect("context_refreshed payload")))
            .collect()
    }

    fn run_counts(database: &Database, run_id: &str) -> RunCounts {
        database
            .with_connection(|connection| {
                connection
                    .query_row(
                        "SELECT
                        (SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1),
                        (SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = ?1),
                        (SELECT COUNT(*) FROM agent_model_requests
                         WHERE run_id = ?1 AND status = 'in_flight'),
                        (SELECT COUNT(*) FROM agent_messages WHERE run_id = ?1),
                        (SELECT COUNT(*) FROM agent_state_events WHERE run_id = ?1)",
                        params![run_id],
                        |row| {
                            Ok(RunCounts {
                                attempts: row.get(0)?,
                                checkpoints: row.get(1)?,
                                in_flight: row.get(2)?,
                                messages: row.get(3)?,
                                state_events: row.get(4)?,
                            })
                        },
                    )
                    .map_err(Into::into)
            })
            .expect("run counts")
    }

    fn native_input(chat_id: &str) -> CreateDurableAgentRunInput {
        let mut input = durable_input(chat_id, limits(8));
        input.context_snapshot = None;
        input.initial_workspace_fingerprint = None;
        input
    }

    fn create_native_run(database: &Database, chat_id: &str) -> DurableAgentRun {
        create_durable_run(database, native_input(chat_id)).expect("native run")
    }

    fn create_legacy_run(database: &Database, chat_id: &str) -> DurableAgentRun {
        create_durable_run(database, durable_input(chat_id, limits(8))).expect("legacy run")
    }

    fn interrupt_run_for_resume(database: &Database, run: &DurableAgentRun) -> DurableAgentRun {
        let lease = acquire_lease(database, &run.id, Some(run.run_version)).expect("lease");
        let allocation = allocate_model_request_in_db(database, &lease, None).expect("attempt");
        suspend_model_request_in_db(
            database,
            &allocation.lease_token,
            &allocation.attempt.id,
            Some("model_request_failed".to_string()),
            "Interrupted for resume freshness test.".to_string(),
        )
        .expect("run interrupted")
    }

    fn parsed_v1(raw: &str) -> ProjectContextSnapshotV1 {
        match validate_context_snapshot_raw(raw).expect("snapshot validates") {
            SnapshotValidation::V1(snapshot) => snapshot,
            other => panic!("expected V1 snapshot, got {other:?}"),
        }
    }

    fn expected_request_hash(database: &Database, run_id: &str, model_turn_index: i64) -> String {
        let record = database
            .with_connection(|connection| require_run_record(connection, run_id))
            .expect("run record");
        compute_request_hash(&record, model_turn_index).expect("request hash")
    }

    #[test]
    fn resume_unchanged_v1_snapshot_keeps_snapshot_and_single_version_bump() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_native_run(&database, &fixture.chat_id);
        let interrupted = interrupt_run_for_resume(&database, &run);
        let old_snapshot = interrupted
            .context_snapshot
            .clone()
            .expect("native snapshot");
        assert!(matches!(
            validate_context_snapshot_raw(&old_snapshot).expect("valid snapshot"),
            SnapshotValidation::V1(_)
        ));
        let old_fingerprint = interrupted
            .workspace_fingerprint
            .clone()
            .expect("fingerprint");
        let expected_version = interrupted.run_version;

        let resumed = resume_durable_run(&database, &run.id, expected_version, None)
            .expect("unchanged resume");

        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.run.run_version, expected_version + 1);
        assert_eq!(resumed.lease_token.run_version, expected_version + 1);
        assert_eq!(resumed.lease_token.lease_epoch, interrupted.lease_epoch + 1);
        assert_eq!(
            resumed.run.context_snapshot.as_deref(),
            Some(old_snapshot.as_str())
        );
        assert_eq!(
            resumed.run.workspace_fingerprint.as_deref(),
            Some(old_fingerprint.as_str())
        );
        assert_eq!(resumed.attempt.status, "in_flight");
        assert_eq!(
            resumed.attempt.request_hash,
            expected_request_hash(&database, &run.id, resumed.attempt.model_turn_index)
        );

        let all_events = events(&database, &run.id);
        assert!(
            all_events
                .iter()
                .all(|(kind, _, _)| kind != "context_refreshed")
        );
        let resumed_events: Vec<_> = all_events
            .iter()
            .filter(|(_, version, _)| *version == expected_version + 1)
            .collect();
        assert!(
            resumed_events
                .iter()
                .any(|(kind, _, _)| kind == "run_resumed")
        );
        assert!(
            resumed_events
                .iter()
                .any(|(kind, _, _)| kind == "model_request_allocated")
        );
        assert_eq!(
            resumed_events
                .iter()
                .filter(|(kind, _, _)| kind == "context_refreshed")
                .count(),
            0
        );
        assert_eq!(run_counts(&database, &run.id).attempts, 2);
    }

    #[test]
    fn resume_after_workspace_mutation_refreshes_snapshot_before_attempt() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_native_run(&database, &fixture.chat_id);
        let interrupted = interrupt_run_for_resume(&database, &run);
        let expected_version = interrupted.run_version;
        let old_fingerprint = interrupted
            .workspace_fingerprint
            .clone()
            .expect("old fingerprint");
        let old_snapshot = interrupted.context_snapshot.clone().expect("old snapshot");
        let root = Path::new(&fixture.root);
        fs::write(root.join("resume-refresh.txt"), "changed workspace")
            .expect("workspace mutation");
        let expected_new_fingerprint =
            compute_workspace_fingerprint(root).expect("new fingerprint");
        assert_ne!(expected_new_fingerprint, old_fingerprint);

        let resumed =
            resume_durable_run(&database, &run.id, expected_version, None).expect("changed resume");

        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.run.run_version, expected_version + 1);
        assert_eq!(resumed.lease_token.run_version, expected_version + 1);
        assert_eq!(resumed.lease_token.lease_epoch, interrupted.lease_epoch + 1);
        let new_fingerprint = resumed
            .run
            .workspace_fingerprint
            .clone()
            .expect("new fingerprint");
        assert_eq!(new_fingerprint, expected_new_fingerprint);
        assert_ne!(new_fingerprint, old_fingerprint);
        let new_snapshot_json = resumed.run.context_snapshot.clone().expect("new snapshot");
        assert_ne!(new_snapshot_json, old_snapshot);
        let snapshot = parsed_v1(&new_snapshot_json);
        assert_eq!(snapshot.workspace_fingerprint, new_fingerprint);
        assert_eq!(snapshot.previous_fingerprint, Some(old_fingerprint.clone()));
        assert_eq!(snapshot.refresh_reason, Some(SnapshotRefreshReason::Resume));
        assert!(
            snapshot
                .top_level_entries
                .iter()
                .any(|entry| entry == "resume-refresh.txt")
        );
        assert!(!new_snapshot_json.contains(&fixture.root));

        let refresh_events = context_refreshed_events(&database, &run.id);
        assert_eq!(refresh_events.len(), 1);
        let (refresh_version, payload) = &refresh_events[0];
        assert_eq!(*refresh_version, expected_version + 1);
        assert_eq!(payload["oldFingerprint"], json!(&old_fingerprint));
        assert_eq!(payload["newFingerprint"], json!(&new_fingerprint));
        assert_eq!(
            payload["snapshotHash"],
            json!(hex::encode(Sha256::digest(new_snapshot_json.as_bytes())))
        );
        assert_eq!(payload["reason"], json!("resume"));
        assert_eq!(payload["fromVersion"], json!(expected_version));
        assert_eq!(payload["toVersion"], json!(expected_version + 1));

        let persisted = database
            .with_connection(|connection| require_run_record(connection, &run.id))
            .expect("persisted record");
        assert_eq!(
            resumed.attempt.request_hash,
            compute_request_hash(&persisted, resumed.attempt.model_turn_index)
                .expect("expected request hash")
        );
        let mut stale_record = persisted;
        stale_record.run.context_snapshot = Some(old_snapshot);
        let stale_hash = compute_request_hash(&stale_record, resumed.attempt.model_turn_index)
            .expect("stale request hash");
        assert_ne!(resumed.attempt.request_hash, stale_hash);

        assert_eq!(resumed.attempt.status, "in_flight");
        assert!(resumed.attempt.provider_request_id.is_none());
        let all_events = events(&database, &run.id);
        assert_eq!(
            all_events
                .iter()
                .filter(|(kind, _, _)| kind == "context_request_prepared")
                .count(),
            0
        );
        assert_eq!(run_counts(&database, &run.id).attempts, 2);
    }

    #[test]
    fn resume_upgrades_legacy_schema_zero_snapshot_even_when_workspace_unchanged() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_legacy_run(&database, &fixture.chat_id);
        assert_eq!(run.context_snapshot.as_deref(), Some("project snapshot"));
        let old_fingerprint = run.workspace_fingerprint.clone().expect("fingerprint");
        let interrupted = interrupt_run_for_resume(&database, &run);
        let expected_version = interrupted.run_version;

        let resumed =
            resume_durable_run(&database, &run.id, expected_version, None).expect("legacy resume");

        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.run.run_version, expected_version + 1);
        assert_eq!(resumed.lease_token.run_version, expected_version + 1);
        let upgraded_json = resumed
            .run
            .context_snapshot
            .clone()
            .expect("upgraded snapshot");
        assert_ne!(upgraded_json, "project snapshot");
        let snapshot = parsed_v1(&upgraded_json);
        assert_eq!(
            snapshot.schema_version,
            crate::context_snapshot::PROJECT_CONTEXT_SNAPSHOT_SCHEMA_VERSION
        );
        assert_eq!(snapshot.captured_by, "native");
        assert_eq!(snapshot.workspace_fingerprint, old_fingerprint);
        assert_eq!(snapshot.previous_fingerprint, Some(old_fingerprint.clone()));
        assert_eq!(snapshot.refresh_reason, Some(SnapshotRefreshReason::Resume));
        assert_eq!(
            resumed.run.workspace_fingerprint.as_deref(),
            Some(old_fingerprint.as_str())
        );

        let refresh_events = context_refreshed_events(&database, &run.id);
        assert_eq!(refresh_events.len(), 1);
        let (refresh_version, payload) = &refresh_events[0];
        assert_eq!(*refresh_version, expected_version + 1);
        assert_eq!(payload["oldFingerprint"], json!(&old_fingerprint));
        assert_eq!(payload["newFingerprint"], json!(&old_fingerprint));
        assert_eq!(
            payload["snapshotHash"],
            json!(hex::encode(Sha256::digest(upgraded_json.as_bytes())))
        );
        assert_eq!(payload["reason"], json!("resume"));
        assert_eq!(payload["fromVersion"], json!(expected_version));
        assert_eq!(payload["toVersion"], json!(expected_version + 1));
        assert_eq!(resumed.attempt.status, "in_flight");
        assert_eq!(
            resumed.attempt.request_hash,
            expected_request_hash(&database, &run.id, resumed.attempt.model_turn_index)
        );
    }

    #[test]
    fn resume_upgrades_empty_snapshot_to_native_v1() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_native_run(&database, &fixture.chat_id);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET context_snapshot = '' WHERE id = ?1",
                    params![run.id],
                )?;
                Ok(())
            })
            .expect("empty snapshot fixture");
        let run = get_durable_run_in_db(&database, &run.id).expect("empty snapshot run");
        assert_eq!(run.context_snapshot.as_deref(), Some(""));
        let old_fingerprint = run.workspace_fingerprint.clone().expect("fingerprint");
        let interrupted = interrupt_run_for_resume(&database, &run);
        let expected_version = interrupted.run_version;

        let resumed = resume_durable_run(&database, &run.id, expected_version, None)
            .expect("empty snapshot resume");

        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.run.run_version, expected_version + 1);
        let upgraded_json = resumed
            .run
            .context_snapshot
            .clone()
            .expect("upgraded snapshot");
        let snapshot = parsed_v1(&upgraded_json);
        assert_eq!(snapshot.captured_by, "native");
        assert_eq!(snapshot.workspace_fingerprint, old_fingerprint);
        assert_eq!(snapshot.previous_fingerprint, Some(old_fingerprint.clone()));
        assert_eq!(snapshot.refresh_reason, Some(SnapshotRefreshReason::Resume));
        let refresh_events = context_refreshed_events(&database, &run.id);
        assert_eq!(refresh_events.len(), 1);
        assert_eq!(refresh_events[0].0, expected_version + 1);
    }

    #[test]
    fn resume_rejects_stale_expected_version_without_mutating_state() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_legacy_run(&database, &fixture.chat_id);
        let interrupted = interrupt_run_for_resume(&database, &run);
        fs::write(
            Path::new(&fixture.root).join("stale-resume.txt"),
            "changed workspace",
        )
        .expect("workspace mutation");
        let before_state = capture_run_state(&database, &run.id);
        let before_events = events(&database, &run.id);
        let before_counts = run_counts(&database, &run.id);

        let error = resume_durable_run(&database, &run.id, interrupted.run_version - 1, None)
            .expect_err("stale resume rejected");

        assert_eq!(error.code, "stale_run_version");
        assert_eq!(
            error.message,
            "The durable run changed before resume was admitted."
        );
        assert_eq!(capture_run_state(&database, &run.id), before_state);
        assert_eq!(events(&database, &run.id), before_events);
        assert_eq!(run_counts(&database, &run.id), before_counts);
        assert!(context_refreshed_events(&database, &run.id).is_empty());
    }

    #[test]
    fn resume_rejects_active_lease_without_mutation() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_legacy_run(&database, &fixture.chat_id);
        let interrupted = interrupt_run_for_resume(&database, &run);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs
                     SET lease_owner = 'active-owner', lease_expires_at = ?1
                     WHERE id = ?2",
                    params![now_millis() + 60_000, run.id],
                )?;
                Ok(())
            })
            .expect("inject active lease");
        fs::write(
            Path::new(&fixture.root).join("leased-resume.txt"),
            "changed workspace",
        )
        .expect("workspace mutation");
        let before_state = capture_run_state(&database, &run.id);
        let before_events = events(&database, &run.id);
        let before_counts = run_counts(&database, &run.id);

        let error = resume_durable_run(&database, &run.id, interrupted.run_version, None)
            .expect_err("active lease rejected");

        assert_eq!(error.code, "lease_held");
        assert_eq!(
            error.message,
            "Another worker currently owns the durable run lease."
        );
        assert_eq!(capture_run_state(&database, &run.id), before_state);
        assert_eq!(events(&database, &run.id), before_events);
        assert_eq!(run_counts(&database, &run.id), before_counts);
        assert!(context_refreshed_events(&database, &run.id).is_empty());
    }

    #[test]
    fn resume_rejects_manifest_mismatch_before_snapshot_mutation() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_legacy_run(&database, &fixture.chat_id);
        let interrupted = interrupt_run_for_resume(&database, &run);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs
                     SET prompt_version = 'agent-prompt-v0:incompatible'
                     WHERE id = ?1",
                    params![run.id],
                )?;
                Ok(())
            })
            .expect("manifest mismatch fixture");
        fs::write(
            Path::new(&fixture.root).join("incompatible-resume.txt"),
            "changed workspace",
        )
        .expect("workspace mutation");
        let before_state = capture_run_state(&database, &run.id);
        let before_events = events(&database, &run.id);
        let before_counts = run_counts(&database, &run.id);

        let error = resume_durable_run(&database, &run.id, interrupted.run_version, None)
            .expect_err("manifest mismatch rejected");

        assert_eq!(error.code, "run_incompatible");
        assert_eq!(
            error.message,
            "This durable run uses an incompatible agent prompt or tool manifest and cannot continue."
        );
        assert_eq!(capture_run_state(&database, &run.id), before_state);
        assert_eq!(events(&database, &run.id), before_events);
        assert_eq!(run_counts(&database, &run.id), before_counts);
        assert_eq!(before_counts.attempts, 1);
        assert_eq!(before_counts.in_flight, 0);
        assert!(context_refreshed_events(&database, &run.id).is_empty());
    }

    #[test]
    fn duplicate_resume_is_rejected_without_duplicate_attempt_event_or_checkpoint() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = create_native_run(&database, &fixture.chat_id);
        let interrupted = interrupt_run_for_resume(&database, &run);
        fs::write(
            Path::new(&fixture.root).join("duplicate-resume.txt"),
            "changed workspace",
        )
        .expect("workspace mutation");
        let expected_version = interrupted.run_version;
        let resumed = resume_durable_run(&database, &run.id, expected_version, None)
            .expect("first resume succeeds");
        let after_state = capture_run_state(&database, &run.id);
        let after_events = events(&database, &run.id);
        let after_counts = run_counts(&database, &run.id);
        assert_eq!(after_counts.attempts, 2);
        assert_eq!(after_counts.checkpoints, 0);
        assert_eq!(context_refreshed_events(&database, &run.id).len(), 1);

        for duplicate_version in [resumed.run.run_version, expected_version] {
            let error = resume_durable_run(&database, &run.id, duplicate_version, None)
                .expect_err("duplicate resume rejected");
            assert_eq!(error.code, "invalid_durable_state");
            assert_eq!(
                error.message,
                "The durable run is not in a resumable state."
            );
            assert_eq!(capture_run_state(&database, &run.id), after_state);
            assert_eq!(events(&database, &run.id), after_events);
            assert_eq!(run_counts(&database, &run.id), after_counts);
        }
        assert_eq!(context_refreshed_events(&database, &run.id).len(), 1);
    }

    #[test]
    fn resume_rejects_cancelled_and_terminal_runs_without_mutation() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);

        let run = create_legacy_run(&database, &fixture.chat_id);
        let interrupted = interrupt_run_for_resume(&database, &run);
        let cancelled = cancel_durable_run_in_db(&database, &run.id, interrupted.run_version)
            .expect("cancel run");
        assert_eq!(cancelled.status, "cancelled");
        fs::write(
            Path::new(&fixture.root).join("cancelled-resume.txt"),
            "changed workspace",
        )
        .expect("workspace mutation");
        let before_state = capture_run_state(&database, &run.id);
        let before_events = events(&database, &run.id);
        let before_counts = run_counts(&database, &run.id);

        let error = resume_durable_run(&database, &run.id, cancelled.run_version, None)
            .expect_err("cancelled resume rejected");

        assert_eq!(error.code, "invalid_durable_state");
        assert_eq!(
            error.message,
            "The durable run is not in a resumable state."
        );
        assert_eq!(capture_run_state(&database, &run.id), before_state);
        assert_eq!(events(&database, &run.id), before_events);
        assert_eq!(run_counts(&database, &run.id), before_counts);
        assert!(context_refreshed_events(&database, &run.id).is_empty());

        let terminal_run = create_legacy_run(&database, &fixture.chat_id);
        let terminal_interrupted = interrupt_run_for_resume(&database, &terminal_run);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs
                     SET status = 'failed', error_code = 'step_limit_reached'
                     WHERE id = ?1",
                    params![terminal_run.id],
                )?;
                Ok(())
            })
            .expect("terminal fixture");
        fs::write(
            Path::new(&fixture.root).join("terminal-resume.txt"),
            "changed workspace",
        )
        .expect("workspace mutation");
        let terminal_before_state = capture_run_state(&database, &terminal_run.id);
        let terminal_before_events = events(&database, &terminal_run.id);
        let terminal_before_counts = run_counts(&database, &terminal_run.id);

        let error = resume_durable_run(
            &database,
            &terminal_run.id,
            terminal_interrupted.run_version,
            None,
        )
        .expect_err("terminal resume rejected");

        assert_eq!(error.code, "invalid_durable_state");
        assert_eq!(
            error.message,
            "The durable run is not in a resumable state."
        );
        assert_eq!(
            capture_run_state(&database, &terminal_run.id),
            terminal_before_state
        );
        assert_eq!(events(&database, &terminal_run.id), terminal_before_events);
        assert_eq!(
            run_counts(&database, &terminal_run.id),
            terminal_before_counts
        );
        assert!(context_refreshed_events(&database, &terminal_run.id).is_empty());
    }
}
