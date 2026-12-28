use crate::db::Database;
use crate::durable_agent::{
    DurableAgentRun, DurableLoopLimits, require_run_record, workspace_fingerprint_with_coverage,
};
use crate::error::{CommandError, CommandResult};
use crate::verification::{
    CompletionAssessment, VerificationSummary, build_verification_summary, load_latest_completion,
    load_run_verification, sanitize_command_display,
};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;

const MAX_ACTIVITY_ITEMS: usize = 100;
const MAX_TITLE_CHARS: usize = 120;
const MAX_DETAIL_CHARS: usize = 300;
const MAX_ATTENTION_ROWS: i64 = 200;
const MAX_CHECKPOINT_SUMMARIES: usize = 20;

const ACTIVE_RUN_STATUSES_SQL: &str = "'created', 'planning', 'executing_model',
    'executing_tools', 'awaiting_approval', 'awaiting_operation_results', 'resuming',
    'interrupted'";

const RUN_UNRESOLVED_SQL: &str = "(
    EXISTS (
        SELECT 1 FROM agent_pending_operations op
        WHERE op.run_id = r.id
          AND (
              op.decision_state = 'pending'
              OR (
                  op.decision_state = 'approved'
                  AND op.execution_state IN (
                      'not_started', 'claimed', 'applying_or_starting', 'running', 'unknown'
                  )
              )
          )
    )
    OR EXISTS (
        SELECT 1 FROM agent_command_operations cmd
        WHERE cmd.run_id = r.id
          AND (
              cmd.decision_state = 'pending'
              OR (
                  cmd.decision_state = 'approved'
                  AND (
                      cmd.execution_state IN ('not_started', 'claimed', 'starting', 'running')
                      OR (
                          cmd.execution_state = 'unknown'
                          AND cmd.verification_state <> 'verified'
                      )
                  )
              )
          )
    )
)";

const READ_ONLY_TOOL_NAMES: &[&str] = &[
    "list_files",
    "read_file",
    "search_files",
    "project_info",
    "read_skill",
    "describe_mcp_tool",
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanRevision {
    pub seq: i64,
    pub recorded_at: i64,
    pub steps: Vec<String>,
    pub replaced: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineItem {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub detail: Option<String>,
    pub status: String,
    pub timestamp: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingSummary {
    pub pending_approvals: i64,
    pub pending_executions: i64,
    pub unknown_count: i64,
    pub interrupted: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckpointSummary {
    pub seq: i64,
    pub model_turn_index: i64,
    pub state_after: String,
    pub tool_call_count: i64,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableRunTimeline {
    pub run: DurableAgentRun,
    pub plan: Option<Vec<String>>,
    pub plan_revisions: Vec<PlanRevision>,
    pub checkpoints: Vec<CheckpointSummary>,
    pub activity: Vec<TimelineItem>,
    pub pending: PendingSummary,
    pub limits: Option<DurableLoopLimits>,
    pub completion: Option<CompletionAssessment>,
    pub verification: VerificationSummary,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableAttentionSummary {
    pub chat_id: String,
    pub run_id: String,
    pub status: String,
    pub pending_approvals: i64,
    pub pending_executions: i64,
    pub unknown_count: i64,
    pub interrupted: bool,
    pub updated_at: i64,
}

pub(crate) fn is_active_run_status(status: &str) -> bool {
    matches!(
        status,
        "created"
            | "planning"
            | "executing_model"
            | "executing_tools"
            | "awaiting_approval"
            | "awaiting_operation_results"
            | "resuming"
            | "interrupted"
    )
}

pub(crate) fn ensure_project_workspace_mutation_available(
    connection: &Connection,
    current_id: &str,
    run_id: &str,
) -> CommandResult<()> {
    let project_id: Option<String> = connection
        .query_row(
            "SELECT c.project_id FROM agent_runs r JOIN chats c ON c.id = r.chat_id
             WHERE r.id = ?1",
            params![run_id],
            |row| row.get(0),
        )
        .optional()?;
    let Some(project_id) = project_id else {
        return Ok(());
    };

    let busy: Option<String> = connection
        .query_row(
            "SELECT kind FROM (
                 SELECT 'file_operation' AS kind
                 FROM agent_pending_operations op
                 JOIN agent_runs r ON r.id = op.run_id
                 JOIN chats c ON c.id = r.chat_id
                 WHERE c.project_id = ?1
                   AND op.id <> ?2
                   AND op.execution_state IN ('claimed', 'applying_or_starting', 'running')
                 UNION ALL
                 SELECT 'command' AS kind
                 FROM agent_command_operations cmd
                 JOIN agent_runs r ON r.id = cmd.run_id
                 JOIN chats c ON c.id = r.chat_id
                 WHERE c.project_id = ?1
                   AND cmd.id <> ?2
                   AND cmd.execution_state IN ('claimed', 'starting', 'running')
             )
             LIMIT 1",
            params![project_id, current_id],
            |row| row.get(0),
        )
        .optional()?;

    if let Some(kind) = busy {
        return Err(CommandError::new(
            "workspace_mutation_busy",
            format!(
                "Another workspace mutation ({kind}) is already executing in this project. Wait for it to finish before starting this operation."
            ),
        ));
    }

    Ok(())
}

pub(crate) struct ActiveChatRunBlock {
    pub(crate) run_id: String,
    pub(crate) status: String,
}

pub(crate) fn find_blocking_chat_run(
    connection: &Connection,
    chat_id: &str,
) -> CommandResult<Option<ActiveChatRunBlock>> {
    let sql = format!(
        "SELECT r.id, r.status FROM agent_runs r
         WHERE r.chat_id = ?1 AND r.workflow_kind = 'durable'
           AND (r.status IN ({ACTIVE_RUN_STATUSES_SQL}) OR {RUN_UNRESOLVED_SQL})
         ORDER BY r.updated_at DESC, r.id DESC
         LIMIT 1"
    );
    Ok(connection
        .query_row(&sql, params![chat_id], |row| {
            Ok(ActiveChatRunBlock {
                run_id: row.get(0)?,
                status: row.get(1)?,
            })
        })
        .optional()?)
}

pub fn get_durable_run_timeline_in_db(
    database: &Database,
    run_id: &str,
) -> CommandResult<DurableRunTimeline> {
    database.with_connection(|connection| build_run_timeline(connection, run_id))
}

#[tauri::command]
pub fn get_durable_run_timeline(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
) -> CommandResult<DurableRunTimeline> {
    get_durable_run_timeline_in_db(&state.db, &run_id)
}

pub fn list_durable_attention_in_db(
    database: &Database,
    project_id: &str,
) -> CommandResult<Vec<DurableAttentionSummary>> {
    database.with_connection(|connection| {
        let sql = format!(
            "SELECT r.chat_id, r.id, r.status,
                    (SELECT COUNT(*) FROM agent_pending_operations op
                     WHERE op.run_id = r.id AND op.decision_state = 'pending')
                    + (SELECT COUNT(*) FROM agent_command_operations cmd
                       WHERE cmd.run_id = r.id AND cmd.decision_state = 'pending'),
                    (SELECT COUNT(*) FROM agent_pending_operations op
                     WHERE op.run_id = r.id
                       AND (
                         (op.decision_state = 'approved' AND op.execution_state = 'not_started')
                         OR op.execution_state IN ('claimed', 'applying_or_starting', 'running')
                       ))
                    + (SELECT COUNT(*) FROM agent_command_operations cmd
                       WHERE cmd.run_id = r.id
                         AND (
                           (cmd.decision_state = 'approved' AND cmd.execution_state = 'not_started')
                           OR cmd.execution_state IN ('claimed', 'starting', 'running')
                         )),
                    (SELECT COUNT(*) FROM agent_pending_operations op
                     WHERE op.run_id = r.id AND op.execution_state = 'unknown')
                    + (SELECT COUNT(*) FROM agent_command_operations cmd
                       WHERE cmd.run_id = r.id AND cmd.execution_state = 'unknown'
                         AND cmd.verification_state <> 'verified'),
                    r.updated_at
             FROM agent_runs r
             JOIN chats c ON c.id = r.chat_id
             JOIN projects p ON p.id = c.project_id
             WHERE r.workflow_kind = 'durable'
               AND c.project_id = ?1
               AND c.archived_at IS NULL
               AND p.archived_at IS NULL
               AND (r.status IN ({ACTIVE_RUN_STATUSES_SQL}) OR {RUN_UNRESOLVED_SQL})
             ORDER BY r.updated_at DESC, r.id DESC
             LIMIT ?2"
        );
        let mut statement = connection.prepare(&sql)?;
        let mut rows = statement
            .query_map(params![project_id, MAX_ATTENTION_ROWS], |row| {
                let status: String = row.get(2)?;
                Ok(DurableAttentionSummary {
                    chat_id: row.get(0)?,
                    run_id: row.get(1)?,
                    status: status.clone(),
                    pending_approvals: row.get(3)?,
                    pending_executions: row.get(4)?,
                    unknown_count: row.get(5)?,
                    interrupted: status == "interrupted",
                    updated_at: row.get(6)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let project_root: Option<String> = connection
            .query_row(
                "SELECT root_path FROM projects
                 WHERE id = ?1 AND archived_at IS NULL",
                params![project_id],
                |row| row.get(0),
            )
            .optional()?;
        let current_fingerprint = project_root
            .as_deref()
            .and_then(|root| workspace_fingerprint_with_coverage(Path::new(root)).0);
        let completed_sql = format!(
            "SELECT r.chat_id, r.id, r.status,
                    (SELECT COUNT(*) FROM agent_pending_operations op
                     WHERE op.run_id = r.id AND op.decision_state = 'pending')
                    + (SELECT COUNT(*) FROM agent_command_operations cmd
                       WHERE cmd.run_id = r.id AND cmd.decision_state = 'pending'),
                    (SELECT COUNT(*) FROM agent_pending_operations op
                     WHERE op.run_id = r.id
                       AND (
                         (op.decision_state = 'approved' AND op.execution_state = 'not_started')
                         OR op.execution_state IN ('claimed', 'applying_or_starting', 'running')
                       ))
                    + (SELECT COUNT(*) FROM agent_command_operations cmd
                       WHERE cmd.run_id = r.id
                         AND (
                           (cmd.decision_state = 'approved' AND cmd.execution_state = 'not_started')
                           OR cmd.execution_state IN ('claimed', 'starting', 'running')
                         )),
                    (SELECT COUNT(*) FROM agent_pending_operations op
                     WHERE op.run_id = r.id AND op.execution_state = 'unknown')
                    + (SELECT COUNT(*) FROM agent_command_operations cmd
                       WHERE cmd.run_id = r.id AND cmd.execution_state = 'unknown'
                         AND cmd.verification_state <> 'verified'),
                    r.updated_at
             FROM agent_runs r
             JOIN chats c ON c.id = r.chat_id
             JOIN projects p ON p.id = c.project_id
             WHERE r.workflow_kind = 'durable'
               AND c.project_id = ?1
               AND c.archived_at IS NULL
               AND p.archived_at IS NULL
               AND r.status = 'completed'
             ORDER BY r.updated_at DESC, r.id DESC
             LIMIT ?2"
        );
        let mut completed_statement = connection.prepare(&completed_sql)?;
        let completed_candidates: Vec<DurableAttentionSummary> = completed_statement
            .query_map(params![project_id, MAX_ATTENTION_ROWS], |row| {
                Ok(DurableAttentionSummary {
                    chat_id: row.get(0)?,
                    run_id: row.get(1)?,
                    status: row.get(2)?,
                    pending_approvals: row.get(3)?,
                    pending_executions: row.get(4)?,
                    unknown_count: row.get(5)?,
                    interrupted: false,
                    updated_at: row.get(6)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        for candidate in completed_candidates {
            if rows.iter().any(|row| row.run_id == candidate.run_id) {
                continue;
            }
            let completion = load_latest_completion(connection, &candidate.run_id)?;
            let loaded = load_run_verification(
                connection,
                &candidate.run_id,
                current_fingerprint.as_deref(),
            )?;
            let verification = build_verification_summary(&loaded.receipts);
            let completion_needs_attention = completion.as_ref().is_some_and(|completion| {
                matches!(
                    completion.kind.as_str(),
                    "unverified" | "partially_verified"
                )
            });
            let verification_needs_attention =
                matches!(verification.status.as_str(), "failed" | "stale" | "partial");
            if completion_needs_attention || verification_needs_attention {
                rows.push(candidate);
            }
        }
        rows.sort_by(|left, right| {
            right
                .updated_at
                .cmp(&left.updated_at)
                .then_with(|| right.run_id.cmp(&left.run_id))
        });
        if rows.len() > usize::try_from(MAX_ATTENTION_ROWS).unwrap_or(usize::MAX) {
            rows.truncate(usize::try_from(MAX_ATTENTION_ROWS).unwrap_or(usize::MAX));
        }
        Ok(rows)
    })
}

#[tauri::command]
pub fn list_durable_attention(
    state: tauri::State<'_, crate::AppState>,
    project_id: String,
) -> CommandResult<Vec<DurableAttentionSummary>> {
    list_durable_attention_in_db(&state.db, &project_id)
}

fn build_run_timeline(connection: &Connection, run_id: &str) -> CommandResult<DurableRunTimeline> {
    let record = require_run_record(connection, run_id)?;
    if record.chat_archived_at.is_some() || record.project_archived_at.is_some() {
        return Err(CommandError::new(
            "durable_run_not_found",
            "The durable agent run no longer exists.",
        ));
    }
    let run = record.run;
    let stored_plan = run.plan.as_ref().and_then(normalize_plan_value);
    let mut plan_revisions = load_plan_revisions(connection, &run.id)?;
    if plan_revisions.is_empty() {
        if let Some(steps) = stored_plan.as_ref().filter(|steps| !steps.is_empty()) {
            let recorded_at = if run.updated_at > 0 {
                run.updated_at
            } else {
                run.created_at
            };
            plan_revisions.push(PlanRevision {
                seq: 1,
                recorded_at,
                steps: steps.clone(),
                replaced: false,
            });
        }
    }
    let plan = stored_plan.or_else(|| plan_revisions.last().map(|revision| revision.steps.clone()));
    let checkpoint_rows = load_checkpoint_rows(connection, &run.id)?;
    let checkpoint_start = checkpoint_rows
        .len()
        .saturating_sub(MAX_CHECKPOINT_SUMMARIES);
    let checkpoints = checkpoint_rows[checkpoint_start..]
        .iter()
        .map(|row| CheckpointSummary {
            seq: row.seq,
            model_turn_index: row.model_turn_index,
            state_after: row.state_after.clone(),
            tool_call_count: row.tool_call_count,
            created_at: row.created_at,
        })
        .collect::<Vec<_>>();
    let pending = load_pending_summary(connection, &run.id, run.status == "interrupted")?;
    let limits = run
        .loop_limits
        .as_ref()
        .and_then(|value| serde_json::from_value::<DurableLoopLimits>(value.clone()).ok());
    let activity = build_activity(connection, &run.id, &plan_revisions, &checkpoint_rows)?;
    let project_root: Option<String> = connection
        .query_row(
            "SELECT p.root_path
             FROM chats c JOIN projects p ON p.id = c.project_id
             WHERE c.id = ?1",
            params![run.chat_id],
            |row| row.get(0),
        )
        .optional()?;
    let current_fingerprint = project_root
        .as_deref()
        .and_then(|root| workspace_fingerprint_with_coverage(Path::new(root)).0);
    let loaded_verification =
        load_run_verification(connection, &run.id, current_fingerprint.as_deref())?;
    let verification = build_verification_summary(&loaded_verification.receipts);
    let completion = load_latest_completion(connection, &run.id)?;

    Ok(DurableRunTimeline {
        run,
        plan,
        plan_revisions,
        checkpoints,
        activity,
        pending,
        limits,
        completion,
        verification,
    })
}

fn normalize_plan_value(value: &Value) -> Option<Vec<String>> {
    let items = match value {
        Value::Array(items) => items,
        Value::Object(map) => map.get("steps").and_then(Value::as_array)?,
        _ => return None,
    };
    let steps = items
        .iter()
        .filter_map(Value::as_str)
        .map(str::trim)
        .filter(|step| !step.is_empty())
        .map(str::to_string)
        .collect::<Vec<_>>();
    Some(steps)
}

fn load_plan_revisions(connection: &Connection, run_id: &str) -> CommandResult<Vec<PlanRevision>> {
    let mut statement = connection.prepare(
        "SELECT payload_json, created_at
         FROM agent_state_events
         WHERE run_id = ?1 AND event_kind = 'plan_recorded'
         ORDER BY run_version ASC, created_at ASC, rowid ASC",
    )?;
    let rows = statement
        .query_map(params![run_id], |row| {
            Ok((row.get::<_, Option<String>>(0)?, row.get::<_, i64>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let mut revisions = Vec::new();
    for (index, (payload_json, created_at)) in rows.into_iter().enumerate() {
        let Some(payload) = payload_json
            .as_deref()
            .and_then(|raw| serde_json::from_str::<Value>(raw).ok())
        else {
            continue;
        };
        let steps = payload
            .get("steps")
            .and_then(normalize_plan_value)
            .unwrap_or_default();
        if steps.is_empty() {
            continue;
        }
        let seq = payload
            .get("revision")
            .and_then(Value::as_i64)
            .filter(|value| *value >= 1)
            .unwrap_or(index as i64 + 1);
        let replaced = payload
            .get("replaced")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        revisions.push(PlanRevision {
            seq,
            recorded_at: created_at,
            steps,
            replaced,
        });
    }
    revisions.sort_by(|left, right| {
        left.seq
            .cmp(&right.seq)
            .then(left.recorded_at.cmp(&right.recorded_at))
    });
    Ok(revisions)
}

struct CheckpointRow {
    seq: i64,
    model_turn_index: i64,
    state_after: String,
    tool_call_count: i64,
    response_outcome: String,
    error_code: Option<String>,
    created_at: i64,
}

fn load_checkpoint_rows(
    connection: &Connection,
    run_id: &str,
) -> CommandResult<Vec<CheckpointRow>> {
    let mut statement = connection.prepare(
        "SELECT seq, model_turn_index, state_after, tool_call_count,
                response_outcome, error_code, created_at
         FROM agent_checkpoints
         WHERE run_id = ?1
         ORDER BY seq ASC",
    )?;
    let rows = statement
        .query_map(params![run_id], |row| {
            Ok(CheckpointRow {
                seq: row.get(0)?,
                model_turn_index: row.get(1)?,
                state_after: row.get(2)?,
                tool_call_count: row.get(3)?,
                response_outcome: row.get(4)?,
                error_code: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn load_pending_summary(
    connection: &Connection,
    run_id: &str,
    interrupted: bool,
) -> CommandResult<PendingSummary> {
    // Command unknown outcomes stay counted until verification reaches "verified".
    let (pending_approvals, pending_executions, unknown_count) = connection.query_row(
        "SELECT
            (SELECT COUNT(*) FROM agent_pending_operations
             WHERE run_id = ?1 AND decision_state = 'pending')
            + (SELECT COUNT(*) FROM agent_command_operations
               WHERE run_id = ?1 AND decision_state = 'pending'),
            (SELECT COUNT(*) FROM agent_pending_operations
             WHERE run_id = ?1
               AND (
                 (decision_state = 'approved' AND execution_state = 'not_started')
                 OR execution_state IN ('claimed', 'applying_or_starting', 'running')
               ))
            + (SELECT COUNT(*) FROM agent_command_operations
               WHERE run_id = ?1
                 AND (
                   (decision_state = 'approved' AND execution_state = 'not_started')
                   OR execution_state IN ('claimed', 'starting', 'running')
                 )),
            (SELECT COUNT(*) FROM agent_pending_operations
             WHERE run_id = ?1 AND execution_state = 'unknown')
            + (SELECT COUNT(*) FROM agent_command_operations
               WHERE run_id = ?1 AND execution_state = 'unknown'
                 AND verification_state <> 'verified')",
        params![run_id],
        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
    )?;
    Ok(PendingSummary {
        pending_approvals,
        pending_executions,
        unknown_count,
        interrupted,
    })
}

fn build_activity(
    connection: &Connection,
    run_id: &str,
    plan_revisions: &[PlanRevision],
    checkpoints: &[CheckpointRow],
) -> CommandResult<Vec<TimelineItem>> {
    let mut items = Vec::new();

    for revision in plan_revisions {
        let title = if revision.seq <= 1 {
            "Plan recorded".to_string()
        } else {
            format!("Plan revised (revision {})", revision.seq)
        };
        let detail = if revision.steps.is_empty() {
            None
        } else {
            Some(
                revision
                    .steps
                    .iter()
                    .enumerate()
                    .map(|(index, step)| format!("{}. {step}", index + 1))
                    .collect::<Vec<_>>()
                    .join(" "),
            )
        };
        items.push(make_item(
            format!("plan:{}", revision.seq),
            "plan",
            title,
            detail,
            "info",
            revision.recorded_at,
        ));
    }

    for checkpoint in checkpoints {
        let status = match checkpoint.state_after.as_str() {
            "completed" => "ok",
            "failed" => "error",
            _ => "info",
        };
        let mut detail = format!(
            "Turn {}, {}, {} tool call(s)",
            checkpoint.model_turn_index, checkpoint.state_after, checkpoint.tool_call_count
        );
        if let Some(code) = checkpoint
            .error_code
            .as_deref()
            .map(str::trim)
            .filter(|code| !code.is_empty())
        {
            detail.push_str(&format!(", error {code}"));
        }
        items.push(make_item(
            format!("checkpoint:{}", checkpoint.seq),
            "checkpoint",
            format!(
                "Checkpoint {}: {}",
                checkpoint.seq, checkpoint.response_outcome
            ),
            Some(detail),
            status,
            checkpoint.created_at,
        ));
    }

    items.extend(load_operation_items(connection, run_id)?);
    items.extend(load_command_items(connection, run_id)?);
    items.extend(load_state_event_items(connection, run_id)?);
    items.extend(load_tool_items(connection, run_id)?);

    // Items of the same moment keep the order in which they were recorded.
    items.sort_by_key(|item| item.timestamp);
    if items.len() > MAX_ACTIVITY_ITEMS {
        items.drain(0..items.len() - MAX_ACTIVITY_ITEMS);
    }
    Ok(items)
}

fn load_operation_items(connection: &Connection, run_id: &str) -> CommandResult<Vec<TimelineItem>> {
    let mut statement = connection.prepare(
        "SELECT id, tool_name, change_kind, relative_path, decision_state,
                execution_state, execution_error_code, execution_error_message,
                updated_at
         FROM agent_pending_operations
         WHERE run_id = ?1
         ORDER BY created_at ASC, rowid ASC",
    )?;
    let rows = statement
        .query_map(params![run_id], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, Option<String>>(6)?,
                row.get::<_, Option<String>>(7)?,
                row.get::<_, i64>(8)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let mut items = Vec::with_capacity(rows.len());
    for (
        id,
        tool_name,
        change_kind,
        relative_path,
        decision_state,
        execution_state,
        error_code,
        error_message,
        updated_at,
    ) in rows
    {
        let action = match change_kind.as_str() {
            "create" => "Create",
            "modify" => "Modify",
            "delete" => "Delete",
            _ => tool_name.as_str(),
        };
        let status = operation_status(&decision_state, &execution_state);
        let detail = error_detail(error_code.as_deref(), error_message.as_deref());
        items.push(make_item(
            format!("file-operation:{id}"),
            "file_operation",
            format!("{action} {relative_path}"),
            detail,
            status,
            updated_at,
        ));
    }
    Ok(items)
}

fn operation_status(decision_state: &str, execution_state: &str) -> &'static str {
    match decision_state {
        "pending" => "pending",
        "rejected" | "cancelled" => "warning",
        "approved" => match execution_state {
            "not_started" | "claimed" | "applying_or_starting" | "running" => "pending",
            "succeeded" => "ok",
            "failed" => "error",
            "unknown" => "warning",
            _ => "info",
        },
        _ => "info",
    }
}

fn load_command_items(connection: &Connection, run_id: &str) -> CommandResult<Vec<TimelineItem>> {
    let mut statement = connection.prepare(
        "SELECT id, program, arguments_json, decision_state, execution_state, exit_code,
                unknown_reason, verification_state, verification_outcome,
                execution_error_code, updated_at
         FROM agent_command_operations
         WHERE run_id = ?1
         ORDER BY created_at ASC, rowid ASC",
    )?;
    let rows = statement
        .query_map(params![run_id], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, Option<i32>>(5)?,
                row.get::<_, Option<String>>(6)?,
                row.get::<_, String>(7)?,
                row.get::<_, Option<String>>(8)?,
                row.get::<_, Option<String>>(9)?,
                row.get::<_, i64>(10)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let mut items = Vec::with_capacity(rows.len());
    for (
        id,
        program,
        arguments_json,
        decision_state,
        execution_state,
        exit_code,
        unknown_reason,
        verification_state,
        verification_outcome,
        error_code,
        updated_at,
    ) in rows
    {
        let arguments = serde_json::from_str::<Vec<String>>(&arguments_json).unwrap_or_default();
        let display = sanitize_command_display(&program, &arguments);
        let attested = execution_state == "unknown"
            && verification_state == "verified"
            && matches!(
                verification_outcome.as_deref(),
                Some("completed" | "not_applied")
            );
        let status = if attested {
            "warning"
        } else {
            command_status(&decision_state, &execution_state)
        };
        let mut detail_parts = Vec::new();
        if attested {
            detail_parts.push("User-attested — no observed exit code".to_string());
        }
        if let Some(exit_code) = exit_code {
            detail_parts.push(format!("Exit code {exit_code}"));
        }
        if execution_state == "unknown" {
            match unknown_reason
                .as_deref()
                .map(str::trim)
                .filter(|reason| !reason.is_empty())
            {
                Some(reason) => detail_parts.push(format!("Outcome unknown: {reason}")),
                None => detail_parts.push("Outcome unknown".to_string()),
            }
        }
        match verification_state.as_str() {
            "verified" => {
                detail_parts.push(format!(
                    "Verified: {}",
                    verification_outcome.as_deref().unwrap_or("verified")
                ));
            }
            "required" => {
                if let Some(outcome) = verification_outcome
                    .as_deref()
                    .map(str::trim)
                    .filter(|outcome| !outcome.is_empty())
                {
                    detail_parts.push(format!("Verification: {outcome}"));
                } else {
                    detail_parts.push("Verification required".to_string());
                }
            }
            _ => {}
        }
        if let Some(error) = error_detail(error_code.as_deref(), None) {
            detail_parts.push(error);
        }
        let detail = if detail_parts.is_empty() {
            None
        } else {
            Some(detail_parts.join("; "))
        };
        items.push(make_item(
            format!("command:{id}"),
            "command",
            if program.starts_with(crate::verification::MCP_PROGRAM_PREFIX) {
                format!("Call {display}")
            } else if program == crate::verification::PAGE_PROGRAM {
                format!("Read {display}")
            } else {
                format!("Run {display}")
            },
            detail,
            status,
            updated_at,
        ));
    }
    Ok(items)
}

fn command_status(decision_state: &str, execution_state: &str) -> &'static str {
    match decision_state {
        "pending" => "pending",
        "rejected" | "cancelled" => "warning",
        "approved" => match execution_state {
            "not_started" | "claimed" | "starting" | "running" => "pending",
            "succeeded" => "ok",
            "failed" | "timed_out" => "error",
            "unknown" | "cancelled" => "warning",
            _ => "info",
        },
        _ => "info",
    }
}

fn error_detail(error_code: Option<&str>, error_message: Option<&str>) -> Option<String> {
    let code = error_code.map(str::trim).filter(|value| !value.is_empty());
    let message = error_message
        .map(str::trim)
        .filter(|value| !value.is_empty());
    match (code, message) {
        (Some(code), Some(message)) => Some(format!("{code}: {message}")),
        (Some(code), None) => Some(code.to_string()),
        (None, Some(message)) => Some(message.to_string()),
        (None, None) => None,
    }
}

fn load_state_event_items(
    connection: &Connection,
    run_id: &str,
) -> CommandResult<Vec<TimelineItem>> {
    let mut statement = connection.prepare(
        "SELECT id, event_kind, payload_json, created_at
         FROM agent_state_events
         WHERE run_id = ?1
         ORDER BY created_at ASC, run_version ASC, rowid ASC",
    )?;
    let rows = statement
        .query_map(params![run_id], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, i64>(3)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let mut items = Vec::new();
    for (id, event_kind, payload_json, created_at) in rows {
        let payload = payload_json
            .as_deref()
            .and_then(|raw| serde_json::from_str::<Value>(raw).ok());
        let mapped = if event_kind == "model_response_committed" {
            let run_status = payload_string(payload.as_ref(), "runStatus")
                .or_else(|| payload_string(payload.as_ref(), "stateAfter"));
            match run_status.as_deref() {
                Some("completed") => Some((
                    "ok",
                    "Run completed".to_string(),
                    payload_string(payload.as_ref(), "errorCode"),
                )),
                Some("failed") => Some((
                    "error",
                    "Run failed".to_string(),
                    payload_string(payload.as_ref(), "errorCode"),
                )),
                _ if payload
                    .as_ref()
                    .and_then(|value| value.get("cutOff"))
                    .and_then(Value::as_bool)
                    == Some(true) =>
                {
                    Some((
                        "warning",
                        "Answer cut off at its length limit".to_string(),
                        Some("Nothing in it was run".to_string()),
                    ))
                }
                _ => None,
            }
        } else {
            map_state_event(&event_kind, payload.as_ref())
        };
        if let Some((status, title, detail)) = mapped {
            items.push(make_item(
                format!("event:{id}"),
                "status",
                title,
                detail,
                status,
                created_at,
            ));
        }
    }
    Ok(items)
}

fn map_state_event(
    event_kind: &str,
    payload: Option<&Value>,
) -> Option<(&'static str, String, Option<String>)> {
    match event_kind {
        "run_cancelled" => Some((
            "warning",
            "Run cancelled".to_string(),
            payload_string(payload, "fromStatus").map(|value| format!("From {value}")),
        )),
        "run_completion_assessed" => {
            let kind = payload_string(payload, "kind").unwrap_or_else(|| "unknown".to_string());
            let has_warnings = payload.is_some_and(|value| {
                ["blockers", "staleReasons"].iter().any(|field| {
                    value
                        .get(*field)
                        .and_then(Value::as_array)
                        .is_some_and(|items| !items.is_empty())
                })
            });
            let status = match kind.as_str() {
                "verification_confirmed" if !has_warnings => "ok",
                "verification_confirmed" => "warning",
                "unverified" | "partially_verified" | "execution_confirmed" => "warning",
                _ => "info",
            };
            Some((status, "Completion assessed".to_string(), Some(kind)))
        }
        "context_refreshed" => Some((
            "info",
            "Context refreshed".to_string(),
            payload_string(payload, "reason"),
        )),
        "run_resumed" => Some((
            "info",
            "Run resumed".to_string(),
            payload_string(payload, "fromStatus").map(|value| format!("From {value}")),
        )),
        "model_request_marked_unknown" => Some((
            "warning",
            "Model request outcome unknown".to_string(),
            payload_string(payload, "reason"),
        )),
        "in_session_recovered" => {
            let status = if payload
                .and_then(|value| value.get("unknownAttempts"))
                .and_then(Value::as_i64)
                .is_some_and(|count| count > 0)
            {
                "warning"
            } else {
                "info"
            };
            let detail = match (
                payload_string(payload, "fromStatus"),
                payload_string(payload, "toStatus"),
            ) {
                (Some(from), Some(to)) => Some(format!("{from} -> {to}")),
                (Some(from), None) => Some(format!("From {from}")),
                (None, Some(to)) => Some(format!("To {to}")),
                (None, None) => None,
            };
            Some((status, "Run recovered".to_string(), detail))
        }
        "stale_lease_cleared" => Some((
            "info",
            "Stale lease cleared".to_string(),
            payload_string(payload, "reason").or_else(|| payload_string(payload, "fromStatus")),
        )),
        "run_interrupted" => Some((
            "warning",
            "Run interrupted".to_string(),
            payload_string(payload, "errorCode"),
        )),
        "operations_recovered" => Some((
            "info",
            "Operations recovered".to_string(),
            payload_string(payload, "runStatus"),
        )),
        "provisional_results_finalized" => Some((
            "info",
            "Provisional results finalized".to_string(),
            payload
                .and_then(|value| value.get("finalizedResults"))
                .and_then(Value::as_i64)
                .map(|count| format!("{count} result(s)")),
        )),
        "step_limit_reached" => Some((
            "warning",
            "Step limit reached".to_string(),
            payload
                .and_then(|value| value.get("maxSteps"))
                .and_then(Value::as_i64)
                .map(|max_steps| format!("Max steps {max_steps}")),
        )),
        "tool_limit_reached" => Some((
            "warning",
            "Tool call limit reached".to_string(),
            payload
                .and_then(|value| value.get("maxToolCalls"))
                .and_then(Value::as_i64)
                .map(|max_calls| format!("Max tool calls {max_calls}")),
        )),
        "limit_extended" => Some((
            "info",
            "Continued with a higher limit".to_string(),
            payload
                .and_then(|value| value.get("maxSteps"))
                .and_then(Value::as_i64)
                .map(|max_steps| format!("Max steps {max_steps}")),
        )),
        "operation_rejected" => Some(("warning", "File operation rejected".to_string(), None)),
        "operation_cancelled" => Some(("warning", "File operation cancelled".to_string(), None)),
        "operation_succeeded" => Some(("ok", "File operation succeeded".to_string(), None)),
        "operation_undone" => Some(("info", "File operation undone".to_string(), None)),
        "operation_failed" => Some((
            "error",
            "File operation failed".to_string(),
            payload_string(payload, "errorCode"),
        )),
        "operation_outcome_unknown" => Some((
            "warning",
            "File operation outcome unknown".to_string(),
            None,
        )),
        "operation_unknown_reconciled" => {
            let outcome = payload_string(payload, "outcome");
            let status = if outcome.as_deref() == Some("succeeded") {
                "ok"
            } else {
                "error"
            };
            Some((status, "File operation reconciled".to_string(), outcome))
        }
        "command_rejected" => Some(("warning", "Command rejected".to_string(), None)),
        "command_cancelled" => Some(("warning", "Command cancelled".to_string(), None)),
        "command_succeeded" => Some((
            "ok",
            "Command succeeded".to_string(),
            payload
                .and_then(|value| value.get("exitCode"))
                .and_then(Value::as_i64)
                .map(|code| format!("Exit code {code}")),
        )),
        "command_failed" => Some((
            "error",
            "Command failed".to_string(),
            payload_string(payload, "errorCode"),
        )),
        "command_timed_out" => Some((
            "error",
            "Command timed out".to_string(),
            payload_string(payload, "errorCode"),
        )),
        "command_outcome_unknown" => Some(("warning", "Command outcome unknown".to_string(), None)),
        "command_outcome_acknowledged" => {
            Some(("info", "Command outcome acknowledged".to_string(), None))
        }
        "command_verified" => Some((
            "ok",
            "Command outcome verified".to_string(),
            payload_string(payload, "verificationOutcome"),
        )),
        "command_verification_recorded" => {
            let outcome = payload_string(payload, "verificationOutcome");
            let status = if matches!(outcome.as_deref(), Some("partial" | "unresolved")) {
                "warning"
            } else {
                "info"
            };
            Some((status, "Command verification recorded".to_string(), outcome))
        }
        _ => None,
    }
}

fn payload_string(payload: Option<&Value>, key: &str) -> Option<String> {
    payload
        .and_then(|value| value.get(key))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

struct ToolResultInfo {
    result_state: Option<String>,
    ok: Option<bool>,
    error_code: Option<String>,
}

fn load_tool_items(connection: &Connection, run_id: &str) -> CommandResult<Vec<TimelineItem>> {
    let mut results = HashMap::new();
    {
        let mut statement = connection.prepare(
            "SELECT tool_call_id, result_state, result_json
             FROM agent_messages
             WHERE run_id = ?1 AND role = 'tool' AND tool_call_id IS NOT NULL
             ORDER BY sequence ASC",
        )?;
        let rows = statement
            .query_map(params![run_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, Option<String>>(1)?,
                    row.get::<_, Option<String>>(2)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        for (tool_call_id, result_state, result_json) in rows {
            let value = result_json
                .as_deref()
                .and_then(|raw| serde_json::from_str::<Value>(raw).ok());
            let ok = value
                .as_ref()
                .and_then(|value| value.get("ok"))
                .and_then(Value::as_bool);
            let error_code = value
                .as_ref()
                .and_then(|value| value.get("errorCode"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|code| !code.is_empty())
                .map(str::to_string);
            results.insert(
                tool_call_id,
                ToolResultInfo {
                    result_state,
                    ok,
                    error_code,
                },
            );
        }
    }

    let mut statement = connection.prepare(
        "SELECT id, tool_calls_json, created_at
         FROM agent_messages
         WHERE run_id = ?1 AND role = 'assistant' AND tool_calls_json IS NOT NULL
         ORDER BY sequence ASC",
    )?;
    let rows = statement
        .query_map(params![run_id], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, i64>(2)?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    let mut items = Vec::new();
    for (message_id, tool_calls_json, created_at) in rows {
        let Ok(Value::Array(calls)) = serde_json::from_str::<Value>(&tool_calls_json) else {
            continue;
        };
        for (index, call) in calls.iter().enumerate() {
            let Some(name) = call.get("name").and_then(Value::as_str) else {
                continue;
            };
            if !READ_ONLY_TOOL_NAMES.contains(&name) {
                continue;
            }
            let arguments = call.get("arguments").unwrap_or(&Value::Null);
            let Some(title) = read_tool_summary(name, arguments) else {
                continue;
            };
            let result = call
                .get("id")
                .and_then(Value::as_str)
                .and_then(|call_id| results.get(call_id));
            let (status, detail) = match result {
                Some(info) if info.result_state.as_deref() == Some("provisional") => {
                    ("pending", None)
                }
                Some(info) if info.ok == Some(false) => ("error", info.error_code.clone()),
                Some(info) if info.ok == Some(true) => ("ok", None),
                Some(info) if info.error_code.is_some() => ("error", info.error_code.clone()),
                Some(_) => ("info", None),
                None => ("pending", None),
            };
            items.push(make_item(
                format!("tool:{message_id}:{index}"),
                "tool",
                title,
                detail,
                status,
                created_at,
            ));
        }
    }
    Ok(items)
}

fn read_tool_summary(name: &str, arguments: &Value) -> Option<String> {
    let object = arguments.as_object();
    let string_arg = |key: &str| {
        object
            .and_then(|object| object.get(key))
            .and_then(Value::as_str)
            .map(|value| value.chars().take(160).collect::<String>())
    };
    let int_arg = |key: &str, default: i64| {
        object
            .and_then(|object| object.get(key))
            .and_then(Value::as_i64)
            .unwrap_or(default)
    };
    match name {
        "list_files" => {
            let path = string_arg("path")
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| ".".to_string());
            let depth = int_arg("depth", 1);
            Some(format!("list_files {path} (depth {depth})"))
        }
        "read_file" => {
            let path = string_arg("path")
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| "(missing)".to_string());
            let start_line = int_arg("start_line", 1);
            let line_count = int_arg("line_count", 400);
            Some(format!(
                "read_file {path} (start {start_line}, count {line_count})"
            ))
        }
        "search_files" => {
            let query = string_arg("query").unwrap_or_default();
            let path = string_arg("path")
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| ".".to_string());
            let glob = string_arg("glob")
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| "*".to_string());
            let limit = int_arg("limit", 20);
            Some(format!(
                "search_files \"{query}\" in {path} (glob {glob}, limit {limit})"
            ))
        }
        "project_info" => Some("project_info".to_string()),
        "read_skill" => {
            let skill = string_arg("skill").unwrap_or_default();
            let file = string_arg("file").filter(|value| !value.trim().is_empty());
            Some(match file {
                Some(file) => format!("read_skill {skill} / {file}"),
                None => format!("read_skill {skill}"),
            })
        }
        "describe_mcp_tool" => Some(format!(
            "describe_mcp_tool {}: {}",
            string_arg("server").unwrap_or_default(),
            string_arg("tool").unwrap_or_default()
        )),
        _ => None,
    }
}

fn make_item(
    id: String,
    kind: &str,
    title: impl AsRef<str>,
    detail: Option<String>,
    status: &str,
    timestamp: i64,
) -> TimelineItem {
    let title = sanitize_field(title.as_ref(), MAX_TITLE_CHARS, "Event");
    let detail = detail
        .as_deref()
        .map(|value| sanitize_field(value, MAX_DETAIL_CHARS, ""))
        .filter(|value| !value.is_empty());
    TimelineItem {
        id,
        kind: kind.to_string(),
        title,
        detail,
        status: status.to_string(),
        timestamp,
    }
}

fn sanitize_field(input: &str, max_chars: usize, fallback: &str) -> String {
    let first_pass = crate::output_redaction::redact_sensitive_output(input);
    let mut collapsed = String::new();
    let mut pending_space = false;
    for character in first_pass.chars() {
        if character.is_control() || character.is_whitespace() {
            pending_space = !collapsed.is_empty();
            continue;
        }
        if pending_space {
            collapsed.push(' ');
            pending_space = false;
        }
        collapsed.push(character);
    }
    let second_pass = crate::output_redaction::redact_sensitive_output(collapsed.trim());
    let truncated = second_pass.chars().take(max_chars).collect::<String>();
    if truncated.trim().is_empty() {
        fallback.to_string()
    } else {
        truncated
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::chats::create_chat_shell;
    use crate::db::now_millis;
    use crate::durable_agent::{
        CommitModelResponseInput, CreateDurableAgentRunInput, DurableCommitResult,
        DurableJsonActionInput, DurableJsonActionKind, DurableModelAttempt, DurableResponseOutcome,
        DurableToolCallInput, LeaseToken, acquire_lease, allocate_model_request_in_db,
        commit_model_response_in_db, create_durable_run, create_durable_run_guarded,
        insert_state_event,
    };
    use crate::durable_commands::{
        DurableCommandRuntime, DurableCommandSummary, execute_operation as execute_command,
    };
    use crate::durable_operations::{
        DurableOperationSummary, execute_operation as execute_file_operation,
    };
    use crate::error::CommandError;
    use crate::path_guard::canonicalize_grant_root;
    use crate::projects::create_project;
    use rusqlite::params;
    use serde_json::json;
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::sync::Arc;
    use std::thread;
    use std::time::{Duration, Instant};
    use tempfile::tempdir;

    struct Fixture {
        _directory: tempfile::TempDir,
        root: PathBuf,
        project_id: String,
        chat_id: String,
    }

    fn create_fixture(database: &Database, name: &str) -> Fixture {
        let directory = tempdir().expect("temp project");
        fs::write(
            directory.path().join("package.json"),
            "{\"name\":\"projection-test\"}",
        )
        .expect("manifest");
        let root = canonicalize_grant_root(directory.path().to_str().expect("root string"))
            .expect("canonical root");
        let root_string = root.to_string_lossy().into_owned();
        let (project_id, chat_id) = database
            .with_connection(|connection| {
                let project = create_project(connection, name, &root_string)?;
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

    fn add_chat(database: &Database, project_id: &str) -> String {
        database
            .with_connection(|connection| Ok(create_chat_shell(connection, project_id, None)?.id))
            .expect("chat")
    }

    fn run_limits() -> DurableLoopLimits {
        DurableLoopLimits {
            max_steps: 12,
            max_context_chars: 60_000,
            max_tool_calls: 20,
            tool_timeout_ms: 30_000,
            max_duplicate_tool_calls: 3,
            require_plan: false,
        }
    }

    fn run_input(chat_id: &str) -> CreateDurableAgentRunInput {
        CreateDurableAgentRunInput {
            chat_id: chat_id.to_string(),
            goal: "Inspect the project and finish".to_string(),
            mode: "agent".to_string(),
            provider: "openai-compatible".to_string(),
            model_id: "test-model".to_string(),
            model_settings: json!({"maxTokens": 1024}),
            loop_limits: serde_json::to_value(run_limits()).expect("limits json"),
            context_snapshot: Some("project snapshot".to_string()),
            initial_workspace_fingerprint: Some("renderer-supplied".to_string()),
        }
    }

    fn create_run(database: &Database, chat_id: &str) -> DurableAgentRun {
        create_durable_run(database, run_input(chat_id)).expect("durable run")
    }

    fn start_attempt(database: &Database, run_id: &str) -> (LeaseToken, DurableModelAttempt) {
        let token = acquire_lease(database, run_id, Some(0)).expect("lease");
        let allocation =
            allocate_model_request_in_db(database, &token, None).expect("attempt allocation");
        (allocation.lease_token, allocation.attempt)
    }

    fn commit_input(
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
            provider_request_id: Some("provider-req".to_string()),
            tool_calls: Vec::new(),
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        }
    }

    fn native_call(id: &str, name: &str, arguments: Value) -> DurableToolCallInput {
        DurableToolCallInput {
            id: id.to_string(),
            name: name.to_string(),
            arguments,
        }
    }

    fn commit_native_calls(
        database: &Database,
        token: &LeaseToken,
        attempt_id: &str,
        calls: Vec<DurableToolCallInput>,
    ) -> DurableCommitResult {
        let mut input = commit_input(
            token,
            attempt_id,
            DurableResponseOutcome::NativeToolCalls,
            "tool batch",
        );
        input.tool_calls = calls;
        commit_model_response_in_db(database, input).expect("native commit")
    }

    fn json_plan_input(
        token: &LeaseToken,
        attempt_id: &str,
        steps: Vec<&str>,
    ) -> CommitModelResponseInput {
        let steps: Vec<String> = steps.into_iter().map(str::to_string).collect();
        let mut input = commit_input(
            token,
            attempt_id,
            DurableResponseOutcome::JsonPlanAction,
            "{\"action\":\"plan\"}",
        );
        input.json_action = Some(DurableJsonActionInput {
            action: DurableJsonActionKind::Plan,
            tool_name: None,
            tool_input: None,
            plan_steps: Some(steps),
            summary: None,
        });
        input.json_invocation_kind = Some(DurableJsonActionKind::Plan);
        input
    }

    fn proposed_file_operation(
        database: &Database,
        chat_id: &str,
        path: &str,
    ) -> (DurableAgentRun, DurableOperationSummary) {
        let run = create_run(database, chat_id);
        let (token, attempt) = start_attempt(database, &run.id);
        commit_native_calls(
            database,
            &token,
            &attempt.id,
            vec![native_call(
                "call-file-1",
                "create_file",
                json!({"path": path, "content": "created"}),
            )],
        );
        let mut operations = crate::durable_operations::list_pending_operations(database, &run.id)
            .expect("pending operations");
        assert_eq!(operations.len(), 1);
        (run, operations.remove(0))
    }

    fn proposed_command(
        database: &Database,
        chat_id: &str,
        program: &str,
        arguments: &[&str],
    ) -> (DurableAgentRun, DurableCommandSummary) {
        let run = create_run(database, chat_id);
        let (token, attempt) = start_attempt(database, &run.id);
        commit_native_calls(
            database,
            &token,
            &attempt.id,
            vec![native_call(
                "call-command-1",
                "propose_command",
                json!({"program": program, "arguments": arguments, "cwd": ""}),
            )],
        );
        let mut commands = crate::durable_commands::list_pending_operations(database, &run.id)
            .expect("pending commands");
        assert_eq!(commands.len(), 1);
        (run, commands.remove(0))
    }

    fn set_run_status(database: &Database, run_id: &str, status: &str, updated_at: i64) {
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET status = ?1, updated_at = ?2 WHERE id = ?3",
                    params![status, updated_at, run_id],
                )?;
                Ok(())
            })
            .expect("set run status");
    }

    fn wait_for_path(path: &Path, timeout: Duration) -> bool {
        let deadline = Instant::now() + timeout;
        loop {
            if path.exists() {
                return true;
            }
            if Instant::now() >= deadline {
                return false;
            }
            thread::sleep(Duration::from_millis(15));
        }
    }

    fn wait_for_command_terminal(database: &Database, command_id: &str) -> DurableCommandSummary {
        let deadline = Instant::now() + Duration::from_secs(20);
        loop {
            let detail = crate::durable_commands::get_operation(database, command_id)
                .expect("command detail");
            if matches!(
                detail.summary.execution_state.as_str(),
                "succeeded" | "failed" | "cancelled" | "timed_out" | "unknown"
            ) {
                return detail.summary;
            }
            assert!(
                Instant::now() < deadline,
                "command did not finish; last state {}",
                detail.summary.execution_state
            );
            thread::sleep(Duration::from_millis(20));
        }
    }

    #[test]
    fn plan_revision_events_record_native_and_json_plans_without_duplicates() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Plan Events");
        let run = create_run(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);

        let first = commit_model_response_in_db(&database, {
            let mut input = commit_input(
                &token,
                &attempt.id,
                DurableResponseOutcome::NativeToolCalls,
                "planning",
            );
            input.tool_calls = vec![native_call(
                "call-plan-1",
                "plan",
                json!({"steps": ["Inspect", "Fix"]}),
            )];
            input
        })
        .expect("native plan commit");
        assert!(first.run.plan_recorded);
        let second_token = first.lease_token.clone().expect("retained lease");
        let allocation =
            allocate_model_request_in_db(&database, &second_token, None).expect("allocation");
        let second = commit_model_response_in_db(
            &database,
            json_plan_input(
                &allocation.lease_token,
                &allocation.attempt.id,
                vec!["One", "Two"],
            ),
        )
        .expect("json plan commit");
        assert!(second.run.plan_recorded);

        let events: Vec<Value> = database
            .with_connection(|connection| {
                let mut statement = connection.prepare(
                    "SELECT payload_json FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'plan_recorded'
                     ORDER BY created_at ASC, run_version ASC, rowid ASC",
                )?;
                let rows = statement
                    .query_map(params![first.run.id], |row| {
                        let raw: Option<String> = row.get(0)?;
                        Ok(
                            serde_json::from_str::<Value>(raw.as_deref().unwrap_or("null"))
                                .unwrap_or(Value::Null),
                        )
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                Ok(rows)
            })
            .expect("plan events");
        assert_eq!(events.len(), 2);
        assert_eq!(events[0]["steps"], json!(["Inspect", "Fix"]));
        assert_eq!(events[0]["revision"], json!(1));
        assert_eq!(events[0]["replaced"], json!(false));
        assert_eq!(events[1]["steps"], json!(["One", "Two"]));
        assert_eq!(events[1]["revision"], json!(2));
        assert_eq!(events[1]["replaced"], json!(true));

        let replay_token = second.lease_token.clone().expect("retained second lease");
        let replay = commit_model_response_in_db(
            &database,
            json_plan_input(&replay_token, &allocation.attempt.id, vec!["One", "Two"]),
        );
        assert!(replay.is_err());
        let event_count: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'plan_recorded'",
                    params![first.run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("event count");
        assert_eq!(event_count, 2);

        let timeline = get_durable_run_timeline_in_db(&database, &first.run.id).expect("timeline");
        assert_eq!(
            timeline.plan,
            Some(vec!["One".to_string(), "Two".to_string()])
        );
        assert_eq!(timeline.plan_revisions.len(), 2);
        assert_eq!(timeline.plan_revisions[0].seq, 1);
        assert!(!timeline.plan_revisions[0].replaced);
        assert_eq!(
            timeline.plan_revisions[0].steps,
            vec!["Inspect".to_string(), "Fix".to_string()]
        );
        assert_eq!(timeline.plan_revisions[1].seq, 2);
        assert!(timeline.plan_revisions[1].replaced);
        assert_eq!(
            timeline.plan_revisions[1].steps,
            vec!["One".to_string(), "Two".to_string()]
        );
    }

    #[test]
    fn legacy_plan_json_synthesizes_single_revision_without_plan_events() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Legacy Plan");
        let run = create_run(&database, &fixture.chat_id);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs
                     SET plan_json = ?1, plan_recorded = 1, updated_at = ?2
                     WHERE id = ?3",
                    params![r#"["Legacy A","Legacy B"]"#, 4242, run.id],
                )?;
                Ok(())
            })
            .expect("legacy plan");
        let timeline = get_durable_run_timeline_in_db(&database, &run.id).expect("timeline");
        assert_eq!(
            timeline.plan,
            Some(vec!["Legacy A".to_string(), "Legacy B".to_string()])
        );
        assert_eq!(timeline.plan_revisions.len(), 1);
        assert_eq!(timeline.plan_revisions[0].seq, 1);
        assert_eq!(timeline.plan_revisions[0].recorded_at, 4242);
        assert!(!timeline.plan_revisions[0].replaced);
        assert_eq!(
            timeline.plan_revisions[0].steps,
            vec!["Legacy A".to_string(), "Legacy B".to_string()]
        );
        assert!(
            timeline
                .activity
                .iter()
                .any(|item| item.kind == "plan" && item.title == "Plan recorded")
        );
    }

    #[test]
    fn timeline_strips_controls_bounds_fields_and_never_exposes_raw_content() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Timeline Projection");
        fs::write(
            fixture.root.join("notes.txt"),
            "TOP_SECRET_FILE_BODY_12345\nline2\n",
        )
        .expect("notes");
        let run = create_run(&database, &fixture.chat_id);
        let (token, attempt) = start_attempt(&database, &run.id);
        commit_native_calls(
            &database,
            &token,
            &attempt.id,
            vec![
                native_call(
                    "call-read",
                    "read_file",
                    json!({"path": "notes.txt", "start_line": 1, "line_count": 1}),
                ),
                native_call(
                    "call-list",
                    "list_files",
                    json!({"path": "bad\u{0007}\n\tpath", "depth": 2}),
                ),
                native_call(
                    "call-search",
                    "search_files",
                    json!({"query": "needle", "path": "src", "glob": "*.rs", "limit": 5}),
                ),
                native_call("call-info", "project_info", json!({})),
                native_call(
                    "call-create",
                    "create_file",
                    json!({"path": "created.txt", "content": "SECRET_CONTENT_SHOULD_NOT_APPEAR"}),
                ),
                native_call(
                    "call-command",
                    "propose_command",
                    json!({
                        "program": "node",
                        "arguments": [
                            "--token",
                            "sk-abcdefghijklmnopqrstuvwxyz123456",
                            "--password=hunter2",
                            "-e",
                            "x"
                        ],
                        "cwd": ""
                    }),
                ),
            ],
        );
        let now = now_millis();
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_pending_operations
                     SET decision_state = 'approved', execution_state = 'failed',
                         execution_error_code = 'file_conflict',
                         execution_error_message = ?1, relative_path = ?2, updated_at = ?3
                     WHERE run_id = ?4",
                    params![
                        format!("bad\u{0001} {}", "x".repeat(500)),
                        "p".repeat(200),
                        now,
                        run.id
                    ],
                )?;
                connection.execute(
                    "UPDATE agent_command_operations
                     SET decision_state = 'approved', execution_state = 'failed',
                         exit_code = 1, stdout = 'RAW_STDOUT_SECRET',
                         stderr = 'RAW_STDERR_SECRET',
                         execution_error_code = 'command_failed',
                         execution_error_message = 'command_failed: exited with code 1. stdout: RAW_ERROR_OUTPUT_SECRET',
                         updated_at = ?1
                     WHERE run_id = ?2",
                    params![now, run.id],
                )?;
                Ok(())
            })
            .expect("update rows");

        let timeline = get_durable_run_timeline_in_db(&database, &run.id).expect("timeline");
        let serialized = serde_json::to_string(&timeline).expect("timeline json");
        for secret in [
            "TOP_SECRET_FILE_BODY_12345",
            "SECRET_CONTENT_SHOULD_NOT_APPEAR",
            "sk-abcdefghijklmnopqrstuvwxyz123456",
            "hunter2",
            "RAW_STDOUT_SECRET",
            "RAW_STDERR_SECRET",
            "RAW_ERROR_OUTPUT_SECRET",
        ] {
            assert!(!serialized.contains(secret), "leaked secret: {secret}");
        }
        assert!(timeline.activity.len() <= MAX_ACTIVITY_ITEMS);
        let mut previous_timestamp = i64::MIN;
        let mut ids = std::collections::HashSet::new();
        for item in &timeline.activity {
            assert!(item.title.chars().count() <= MAX_TITLE_CHARS);
            assert!(!item.title.chars().any(char::is_control));
            assert!(!item.title.contains('\n') && !item.title.contains('\t'));
            if let Some(detail) = &item.detail {
                assert!(detail.chars().count() <= MAX_DETAIL_CHARS);
                assert!(!detail.chars().any(char::is_control));
            }
            assert!(matches!(
                item.status.as_str(),
                "info" | "pending" | "ok" | "warning" | "error"
            ));
            assert!(matches!(
                item.kind.as_str(),
                "plan" | "checkpoint" | "tool" | "file_operation" | "command" | "status"
            ));
            assert!(item.timestamp >= previous_timestamp);
            previous_timestamp = item.timestamp;
            assert!(ids.insert(item.id.clone()), "duplicate activity id");
        }

        let tool_items: Vec<&TimelineItem> = timeline
            .activity
            .iter()
            .filter(|item| item.kind == "tool")
            .collect();
        let read_item = tool_items
            .iter()
            .find(|item| item.title == "read_file notes.txt (start 1, count 1)")
            .expect("read tool summary");
        assert_eq!(read_item.status, "ok");
        assert_eq!(read_item.detail, None);
        let list_item = tool_items
            .iter()
            .find(|item| item.title == "list_files bad path (depth 2)")
            .expect("list tool summary");
        assert_eq!(list_item.status, "error");
        assert_eq!(list_item.detail.as_deref(), Some("invalid_arguments"));
        assert!(tool_items.iter().any(|item| {
            item.title
                .contains("search_files \"needle\" in src (glob *.rs, limit 5)")
        }));
        assert!(tool_items.iter().any(|item| item.title == "project_info"));
        assert!(
            !tool_items
                .iter()
                .any(|item| item.title.contains("SECRET_CONTENT"))
        );

        let file_item = timeline
            .activity
            .iter()
            .find(|item| item.kind == "file_operation")
            .expect("file operation item");
        assert_eq!(file_item.status, "error");
        let file_detail = file_item.detail.as_deref().expect("file detail");
        assert!(file_detail.contains("file_conflict"));
        assert!(file_item.title.starts_with("Create "));
        assert_eq!(file_item.title.chars().count(), MAX_TITLE_CHARS);

        let command_item = timeline
            .activity
            .iter()
            .find(|item| item.kind == "command")
            .expect("command item");
        assert_eq!(command_item.status, "error");
        assert!(command_item.title.contains("Run node"));
        assert!(command_item.title.contains("--token [REDACTED]"));
        assert!(command_item.title.contains("--password=[REDACTED]"));
        let command_detail = command_item.detail.as_deref().expect("command detail");
        assert!(command_detail.contains("Exit code 1"));
        assert!(command_detail.contains("command_failed"));
        assert!(!command_detail.contains("RAW_ERROR_OUTPUT_SECRET"));

        let again = get_durable_run_timeline_in_db(&database, &run.id).expect("timeline again");
        assert_eq!(
            serde_json::to_string(&timeline.activity).expect("activity json"),
            serde_json::to_string(&again.activity).expect("activity json again")
        );
    }

    #[test]
    fn timeline_activity_keeps_latest_hundred_and_checkpoints_latest_twenty() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Timeline Bounds");
        let run = create_run(&database, &fixture.chat_id);
        database
            .with_connection(|connection| {
                for index in 0..150 {
                    insert_state_event(
                        connection,
                        &run.id,
                        1,
                        "run_resumed",
                        Some(&json!({"fromStatus": "interrupted"})),
                        1000 + index,
                    )?;
                }
                Ok(())
            })
            .expect("events");
        let timeline = get_durable_run_timeline_in_db(&database, &run.id).expect("timeline");
        assert_eq!(timeline.activity.len(), MAX_ACTIVITY_ITEMS);
        assert_eq!(timeline.activity.first().expect("first").timestamp, 1050);
        assert_eq!(timeline.activity.last().expect("last").timestamp, 1149);
        assert!(
            timeline
                .activity
                .windows(2)
                .all(|pair| pair[0].timestamp <= pair[1].timestamp)
        );

        let checkpoint_fixture = create_fixture(&database, "Checkpoint Bounds");
        let checkpoint_run = create_run(&database, &checkpoint_fixture.chat_id);
        database
            .with_connection(|connection| {
                for index in 1..=25 {
                    let request_id = format!("req-{index}");
                    connection.execute(
                        "INSERT INTO agent_model_requests (
                            id, run_id, model_turn_index, attempt_number, status,
                            client_request_id, request_hash, created_at
                         ) VALUES (?1, ?2, ?3, 1, 'succeeded', ?4, 'hash', ?5)",
                        params![
                            request_id,
                            checkpoint_run.id,
                            index,
                            format!("client-{index}"),
                            2000 + index
                        ],
                    )?;
                    connection.execute(
                        "INSERT INTO agent_checkpoints (
                            run_id, seq, checkpoint_kind, model_turn_index,
                            model_request_id, assistant_message_id, response_outcome,
                            state_after, tool_call_count, response_excerpt, error_code,
                            precommitted_results_json, created_at
                         ) VALUES (
                            ?1, ?2, 'model_response', ?2, ?3, NULL,
                            'native_non_final_continuation', 'executing_model',
                            0, '', NULL, NULL, ?4
                         )",
                        params![checkpoint_run.id, index, request_id, 2000 + index],
                    )?;
                }
                Ok(())
            })
            .expect("checkpoints");
        let checkpoint_timeline =
            get_durable_run_timeline_in_db(&database, &checkpoint_run.id).expect("timeline");
        assert_eq!(
            checkpoint_timeline.checkpoints.len(),
            MAX_CHECKPOINT_SUMMARIES
        );
        let seqs: Vec<i64> = checkpoint_timeline
            .checkpoints
            .iter()
            .map(|checkpoint| checkpoint.seq)
            .collect();
        assert_eq!(seqs, (6..=25).collect::<Vec<_>>());
        assert_eq!(checkpoint_timeline.checkpoints[0].created_at, 2006);
        assert_eq!(checkpoint_timeline.checkpoints[19].created_at, 2025);
        assert!(
            checkpoint_timeline
                .activity
                .iter()
                .any(|item| item.id == "checkpoint:25")
        );
    }

    fn completion_payload(kind: &str) -> Value {
        json!({
            "kind": kind,
            "reportedSummary": "summary",
            "executionSummary": {
                "succeededOperations": 0,
                "failedOperations": 0,
                "rejectedOperations": 0,
                "unknownOperations": 0,
                "succeededCommands": 0,
                "failedCommands": 0,
                "rejectedCommands": 0,
                "timedOutCommands": 0,
                "cancelledCommands": 0,
                "unknownCommands": 0,
                "attestedCommands": 0
            },
            "verificationResults": [],
            "staleReasons": [],
            "blockers": [],
            "assessedAt": 1234,
            "runVersion": 1,
            "checkpointSeq": 1,
            "workspaceFingerprintAtAssessment": Value::Null,
            "fingerprintCoverage": "unavailable"
        })
    }

    fn receipt_payload(
        command_id: &str,
        kind: &str,
        execution_state: &str,
        exit_code: Option<i64>,
        evidence_kind: &str,
    ) -> Value {
        json!({
            "commandId": command_id,
            "runId": "run",
            "modelRequestId": "request",
            "checkpointSeq": 1,
            "modelTurnIndex": 1,
            "toolCallId": Value::Null,
            "originKind": "json_fallback_action",
            "executionAttemptId": "attempt",
            "commandDisplay": "test command",
            "cwdRelative": "",
            "riskLevel": "medium",
            "timeoutSeconds": 120,
            "kind": kind,
            "kindConfidence": "high",
            "executionState": execution_state,
            "exitCode": exit_code,
            "terminationConfirmed": true,
            "cancelled": false,
            "timedOut": false,
            "startedAt": 900,
            "finishedAt": 990,
            "durationMs": 90,
            "stdoutChars": 0,
            "stderrChars": 0,
            "stdoutTruncated": false,
            "stderrTruncated": false,
            "stdoutHead": "",
            "stdoutTail": "",
            "stderrHead": "",
            "stderrTail": "",
            "omittedOutput": false,
            "outputPreviewVersion": "head-tail-v1",
            "parser": Value::Null,
            "fingerprintBefore": "fp-before",
            "fingerprintAfter": Value::Null,
            "fingerprintCoverage": "unavailable",
            "freshness": "unknown",
            "staleReasons": [],
            "evidenceKind": evidence_kind
        })
    }

    #[test]
    fn completion_event_with_warnings_is_not_green_for_verified_kind() {
        let clean = completion_payload("verification_confirmed");
        let (status, _, detail) =
            map_state_event("run_completion_assessed", Some(&clean)).expect("clean event");
        assert_eq!(status, "ok");
        assert_eq!(detail.as_deref(), Some("verification_confirmed"));

        let mut blocked = completion_payload("verification_confirmed");
        blocked["blockers"] = json!(["stale_verification"]);
        let (status, _, _) =
            map_state_event("run_completion_assessed", Some(&blocked)).expect("blocked event");
        assert_eq!(status, "warning");

        let mut stale = completion_payload("verification_confirmed");
        stale["staleReasons"] = json!(["workspace_changed_since_verification"]);
        let (status, _, _) =
            map_state_event("run_completion_assessed", Some(&stale)).expect("stale event");
        assert_eq!(status, "warning");
    }

    #[test]
    fn timeline_labels_partial_and_unresolved_outcomes_as_pending_not_attested() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Verification Pending Outcomes");
        for (outcome, verification_note) in [
            ("partial", "Only one subset ran."),
            ("unresolved", "Could not determine whether it ran."),
        ] {
            let (run, command) = proposed_command(&database, &fixture.chat_id, "pnpm", &["test"]);
            database
                .with_connection(|connection| {
                    connection.execute(
                        "UPDATE agent_command_operations
                         SET execution_state = 'unknown', verification_state = 'required',
                             verification_outcome = ?1, verification_fingerprint = 'fp-after',
                             verification_note = ?2, acknowledged_at = 1, updated_at = 1002
                         WHERE id = ?3",
                        params![outcome, verification_note, command.id],
                    )?;
                    Ok(())
                })
                .expect("mark pending verification outcome");
            let timeline = get_durable_run_timeline_in_db(&database, &run.id).expect("timeline");
            let item = timeline
                .activity
                .iter()
                .find(|item| item.kind == "command")
                .expect("command activity item");
            let detail = item.detail.clone().unwrap_or_default();
            assert!(
                !detail.contains("User-attested"),
                "unexpected attested label for {outcome}: {detail}"
            );
            assert!(
                detail.contains(&format!("Verification: {outcome}")),
                "missing pending outcome for {outcome}: {detail}"
            );
            assert_eq!(timeline.verification.status, "unverified");
        }
    }

    #[test]
    fn timeline_exposes_completion_verification_attention_and_attested_warning() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Verification Projection");
        let project_id = fixture.project_id.clone();

        let chat_failed = add_chat(&database, &project_id);
        let (run_failed, failed_command) = proposed_command(
            &database,
            &chat_failed,
            "node",
            &["-e", "process.stdout.write('test output')"],
        );
        crate::durable_commands::approve_operation(
            &database,
            &failed_command.id,
            failed_command.run_version,
        )
        .expect("approve failed command");
        let failed_result = json!({
            "verificationReceipt": receipt_payload(
                &failed_command.id,
                "test",
                "failed",
                Some(1),
                "observed_exit"
            )
        })
        .to_string();
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_command_operations
                     SET execution_state = 'failed', exit_code = 1,
                         termination_confirmed = 1, started_at = 900,
                         finished_at = 990, result_json = ?1, updated_at = 990
                     WHERE id = ?2",
                    params![failed_result, failed_command.id],
                )?;
                Ok(())
            })
            .expect("seed failed verification command");
        set_run_status(&database, &run_failed.id, "completed", 1500);
        database
            .with_connection(|connection| {
                let payload = completion_payload("verification_confirmed");
                insert_state_event(
                    connection,
                    &run_failed.id,
                    1,
                    "run_completion_assessed",
                    Some(&payload),
                    1500,
                )?;
                Ok(())
            })
            .expect("failed verification completion event");

        let chat_healthy = add_chat(&database, &project_id);
        let run_healthy = create_run(&database, &chat_healthy);
        set_run_status(&database, &run_healthy.id, "completed", 1600);
        database
            .with_connection(|connection| {
                let payload = completion_payload("verification_confirmed");
                insert_state_event(
                    connection,
                    &run_healthy.id,
                    1,
                    "run_completion_assessed",
                    Some(&payload),
                    1600,
                )?;
                Ok(())
            })
            .expect("healthy completion event");

        let chat_execution = add_chat(&database, &project_id);
        let run_execution = create_run(&database, &chat_execution);
        set_run_status(&database, &run_execution.id, "completed", 1700);
        database
            .with_connection(|connection| {
                let payload = completion_payload("execution_confirmed");
                insert_state_event(
                    connection,
                    &run_execution.id,
                    1,
                    "run_completion_assessed",
                    Some(&payload),
                    1700,
                )?;
                Ok(())
            })
            .expect("execution completion event");

        let chat_attested = add_chat(&database, &project_id);
        let (run_attested, attested_command) = proposed_command(
            &database,
            &chat_attested,
            "node",
            &["-e", "process.exit(0)"],
        );
        crate::durable_commands::approve_operation(
            &database,
            &attested_command.id,
            attested_command.run_version,
        )
        .expect("approve attested command");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_command_operations
                     SET execution_state = 'unknown', verification_state = 'verified',
                         verification_outcome = 'completed', acknowledged_at = 1,
                         verified_at = 2, updated_at = 1002
                     WHERE id = ?1",
                    params![attested_command.id],
                )?;
                Ok(())
            })
            .expect("mark attested command");
        set_run_status(&database, &run_attested.id, "completed", 1800);

        let attention =
            list_durable_attention_in_db(&database, &project_id).expect("attention list");
        let attention_ids: Vec<&str> = attention.iter().map(|item| item.run_id.as_str()).collect();
        assert!(attention_ids.contains(&run_failed.id.as_str()));
        assert!(!attention_ids.contains(&run_healthy.id.as_str()));
        assert!(!attention_ids.contains(&run_execution.id.as_str()));
        assert!(!attention_ids.contains(&run_attested.id.as_str()));
        let failed_row = attention
            .iter()
            .find(|item| item.run_id == run_failed.id)
            .expect("failed attention row");
        assert_eq!(failed_row.status, "completed");

        let failed_timeline =
            get_durable_run_timeline_in_db(&database, &run_failed.id).expect("failed timeline");
        assert_eq!(
            failed_timeline
                .completion
                .as_ref()
                .expect("stored completion")
                .kind,
            "verification_confirmed"
        );
        assert_eq!(failed_timeline.verification.status, "failed");
        let failed_receipt = failed_timeline
            .verification
            .current_receipt
            .as_ref()
            .expect("failed receipt");
        assert_eq!(failed_receipt.execution.execution_state, "failed");
        assert_eq!(failed_receipt.freshness, "unknown");
        assert_eq!(failed_receipt.evidence_kind, "observed_exit");

        let healthy_timeline =
            get_durable_run_timeline_in_db(&database, &run_healthy.id).expect("healthy timeline");
        assert_eq!(
            healthy_timeline
                .completion
                .as_ref()
                .expect("healthy completion")
                .kind,
            "verification_confirmed"
        );
        assert_eq!(healthy_timeline.verification.status, "none");
        assert!(healthy_timeline.verification.receipts.is_empty());

        let attested_timeline =
            get_durable_run_timeline_in_db(&database, &run_attested.id).expect("attested timeline");
        let command_item = attested_timeline
            .activity
            .iter()
            .find(|item| item.kind == "command")
            .expect("attested command item");
        assert_eq!(command_item.status, "warning");
        assert!(
            command_item
                .detail
                .as_deref()
                .is_some_and(|detail| detail.contains("User-attested — no observed exit code"))
        );
        let attested_receipt = attested_timeline
            .verification
            .current_receipt
            .as_ref()
            .expect("attested receipt");
        assert_eq!(attested_receipt.evidence_kind, "user_attested");
        assert_eq!(attested_receipt.freshness, "unknown");
        assert_eq!(attested_receipt.execution.execution_state, "unknown");
        assert_eq!(attested_receipt.execution.exit_code, None);
        assert!(
            attested_receipt
                .stale_reasons
                .contains(&"user_attested".to_string())
        );
    }

    #[test]
    fn attention_lists_active_and_terminal_unresolved_runs_in_project() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Attention");
        let project_id = fixture.project_id.clone();

        let chat_active = add_chat(&database, &project_id);
        let run_active = create_run(&database, &chat_active);
        set_run_status(&database, &run_active.id, "executing_model", 500);

        let chat_interrupted = add_chat(&database, &project_id);
        let run_interrupted = create_run(&database, &chat_interrupted);
        set_run_status(&database, &run_interrupted.id, "interrupted", 600);

        let chat_completed_resolved = add_chat(&database, &project_id);
        let run_completed_resolved = create_run(&database, &chat_completed_resolved);
        set_run_status(&database, &run_completed_resolved.id, "completed", 700);

        let chat_cancelled_resolved = add_chat(&database, &project_id);
        let (run_cancelled_resolved, cancelled_op) =
            proposed_file_operation(&database, &chat_cancelled_resolved, "cancelled.txt");
        crate::durable_operations::reject_operation(
            &database,
            &cancelled_op.id,
            cancelled_op.run_version,
        )
        .expect("reject operation");
        set_run_status(&database, &run_cancelled_resolved.id, "cancelled", 800);

        let chat_pending_file = add_chat(&database, &project_id);
        let (run_pending_file, _) =
            proposed_file_operation(&database, &chat_pending_file, "pending.txt");
        set_run_status(&database, &run_pending_file.id, "completed", 900);

        let chat_pending_exec = add_chat(&database, &project_id);
        let (run_pending_exec, pending_command) = proposed_command(
            &database,
            &chat_pending_exec,
            "node",
            &["-e", "process.exit(0)"],
        );
        crate::durable_commands::approve_operation(
            &database,
            &pending_command.id,
            pending_command.run_version,
        )
        .expect("approve command");
        set_run_status(&database, &run_pending_exec.id, "completed", 1000);

        let chat_unknown_unverified = add_chat(&database, &project_id);
        let (run_unknown_unverified, unknown_command) = proposed_command(
            &database,
            &chat_unknown_unverified,
            "node",
            &["-e", "process.exit(0)"],
        );
        crate::durable_commands::approve_operation(
            &database,
            &unknown_command.id,
            unknown_command.run_version,
        )
        .expect("approve unknown command");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_command_operations
                     SET execution_state = 'unknown', verification_state = 'required',
                         execution_error_code = 'command_outcome_unknown', updated_at = 1001
                     WHERE id = ?1",
                    params![unknown_command.id],
                )?;
                Ok(())
            })
            .expect("mark command unknown");
        set_run_status(&database, &run_unknown_unverified.id, "completed", 1100);

        let chat_unknown_verified = add_chat(&database, &project_id);
        let (run_unknown_verified, verified_command) = proposed_command(
            &database,
            &chat_unknown_verified,
            "node",
            &["-e", "process.exit(0)"],
        );
        crate::durable_commands::approve_operation(
            &database,
            &verified_command.id,
            verified_command.run_version,
        )
        .expect("approve verified command");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_command_operations
                     SET execution_state = 'unknown', verification_state = 'verified',
                         verification_outcome = 'completed', acknowledged_at = 1,
                         verified_at = 2, updated_at = 1002
                     WHERE id = ?1",
                    params![verified_command.id],
                )?;
                Ok(())
            })
            .expect("mark command verified");
        set_run_status(&database, &run_unknown_verified.id, "completed", 1200);

        let chat_failed_pending_exec = add_chat(&database, &project_id);
        let (run_failed_pending_exec, failed_op) =
            proposed_file_operation(&database, &chat_failed_pending_exec, "failed-pending.txt");
        crate::durable_operations::approve_operation(
            &database,
            &failed_op.id,
            failed_op.run_version,
        )
        .expect("approve failed op");
        set_run_status(&database, &run_failed_pending_exec.id, "failed", 1300);

        let chat_archived = add_chat(&database, &project_id);
        let run_archived = create_run(&database, &chat_archived);
        set_run_status(&database, &run_archived.id, "executing_model", 1400);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE chats SET archived_at = 123 WHERE id = ?1",
                    params![chat_archived],
                )?;
                Ok(())
            })
            .expect("archive chat");

        let attention =
            list_durable_attention_in_db(&database, &project_id).expect("attention list");
        let ordered_ids: Vec<&str> = attention.iter().map(|item| item.run_id.as_str()).collect();
        assert_eq!(
            ordered_ids,
            vec![
                run_failed_pending_exec.id.as_str(),
                run_unknown_unverified.id.as_str(),
                run_pending_exec.id.as_str(),
                run_pending_file.id.as_str(),
                run_interrupted.id.as_str(),
                run_active.id.as_str(),
            ]
        );
        assert!(
            attention
                .windows(2)
                .all(|pair| pair[0].updated_at >= pair[1].updated_at)
        );
        let failed = attention
            .iter()
            .find(|item| item.run_id == run_failed_pending_exec.id)
            .expect("failed summary");
        assert_eq!(failed.status, "failed");
        assert_eq!(failed.pending_executions, 1);
        assert_eq!(failed.pending_approvals, 0);
        assert_eq!(failed.unknown_count, 0);
        let unknown = attention
            .iter()
            .find(|item| item.run_id == run_unknown_unverified.id)
            .expect("unknown summary");
        assert_eq!(unknown.unknown_count, 1);
        assert_eq!(unknown.pending_executions, 0);
        let pending_exec = attention
            .iter()
            .find(|item| item.run_id == run_pending_exec.id)
            .expect("pending exec summary");
        assert_eq!(pending_exec.pending_executions, 1);
        assert_eq!(pending_exec.pending_approvals, 0);
        let pending_file = attention
            .iter()
            .find(|item| item.run_id == run_pending_file.id)
            .expect("pending file summary");
        assert_eq!(pending_file.pending_approvals, 1);
        assert_eq!(pending_file.pending_executions, 0);
        let interrupted = attention
            .iter()
            .find(|item| item.run_id == run_interrupted.id)
            .expect("interrupted summary");
        assert!(interrupted.interrupted);
        assert!(
            !attention
                .iter()
                .any(|item| item.run_id == run_completed_resolved.id)
        );
        assert!(
            !attention
                .iter()
                .any(|item| item.run_id == run_cancelled_resolved.id)
        );
        assert!(
            !attention
                .iter()
                .any(|item| item.run_id == run_unknown_verified.id)
        );
        assert!(!attention.iter().any(|item| item.run_id == run_archived.id));
        assert_eq!(attention[0].chat_id, chat_failed_pending_exec);

        let archived_project = create_fixture(&database, "Archived Attention");
        let archived_run = create_run(&database, &archived_project.chat_id);
        set_run_status(&database, &archived_run.id, "executing_model", 1500);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE projects SET archived_at = 123 WHERE id = ?1",
                    params![archived_project.project_id],
                )?;
                Ok(())
            })
            .expect("archive project");
        assert!(
            list_durable_attention_in_db(&database, &archived_project.project_id)
                .expect("archived project attention")
                .is_empty()
        );
        assert!(
            list_durable_attention_in_db(&database, "missing-project")
                .expect("missing project attention")
                .is_empty()
        );
    }

    #[test]
    fn admission_guard_blocks_active_paused_interrupted_and_unresolved_runs() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Admission Guard");
        let statuses = [
            "created",
            "planning",
            "executing_model",
            "executing_tools",
            "awaiting_approval",
            "awaiting_operation_results",
            "resuming",
            "interrupted",
        ];
        for (index, status) in statuses.iter().enumerate() {
            let chat_id = add_chat(&database, &fixture.project_id);
            let run = create_run(&database, &chat_id);
            set_run_status(&database, &run.id, status, 1000 + index as i64);
            let error = create_durable_run_guarded(&database, run_input(&chat_id))
                .expect_err("active status blocks");
            assert_eq!(error.code, "chat_run_active");
            assert_eq!(error.run_id.as_deref(), Some(run.id.as_str()));
            assert_eq!(error.run_status.as_deref(), Some(*status));
            assert!(error.message.contains(&run.id));
            assert!(error.message.contains(status));
            let count: i64 = database
                .with_connection(|connection| {
                    Ok(connection.query_row(
                        "SELECT COUNT(*) FROM agent_runs WHERE chat_id = ?1",
                        params![chat_id],
                        |row| row.get(0),
                    )?)
                })
                .expect("run count");
            assert_eq!(count, 1);
        }

        let completed_unresolved_chat = add_chat(&database, &fixture.project_id);
        let (completed_unresolved_run, _) =
            proposed_file_operation(&database, &completed_unresolved_chat, "unresolved.txt");
        set_run_status(&database, &completed_unresolved_run.id, "completed", 2000);
        let completed_error =
            create_durable_run_guarded(&database, run_input(&completed_unresolved_chat))
                .expect_err("completed unresolved blocks");
        assert_eq!(completed_error.code, "chat_run_active");
        assert_eq!(
            completed_error.run_id.as_deref(),
            Some(completed_unresolved_run.id.as_str())
        );
        assert_eq!(completed_error.run_status.as_deref(), Some("completed"));
        assert!(completed_error.message.contains("unresolved"));

        let failed_unresolved_chat = add_chat(&database, &fixture.project_id);
        let (failed_unresolved_run, failed_command) = proposed_command(
            &database,
            &failed_unresolved_chat,
            "node",
            &["-e", "process.exit(0)"],
        );
        crate::durable_commands::approve_operation(
            &database,
            &failed_command.id,
            failed_command.run_version,
        )
        .expect("approve command");
        set_run_status(&database, &failed_unresolved_run.id, "failed", 2001);
        let failed_error =
            create_durable_run_guarded(&database, run_input(&failed_unresolved_chat))
                .expect_err("failed unresolved blocks");
        assert_eq!(failed_error.code, "chat_run_active");
        assert_eq!(failed_error.run_status.as_deref(), Some("failed"));

        let completed_resolved_chat = add_chat(&database, &fixture.project_id);
        let completed_resolved = create_run(&database, &completed_resolved_chat);
        set_run_status(&database, &completed_resolved.id, "completed", 2002);
        let allowed = create_durable_run_guarded(&database, run_input(&completed_resolved_chat))
            .expect("completed resolved allows");
        assert_eq!(allowed.chat_id, completed_resolved_chat);
        let second_block =
            create_durable_run_guarded(&database, run_input(&completed_resolved_chat))
                .expect_err("new active run blocks");
        assert_eq!(second_block.code, "chat_run_active");
        assert_eq!(second_block.run_id.as_deref(), Some(allowed.id.as_str()));
        assert_eq!(second_block.run_status.as_deref(), Some("created"));

        let cancelled_resolved_chat = add_chat(&database, &fixture.project_id);
        let cancelled_resolved = create_run(&database, &cancelled_resolved_chat);
        set_run_status(&database, &cancelled_resolved.id, "cancelled", 2003);
        let allowed_cancelled =
            create_durable_run_guarded(&database, run_input(&cancelled_resolved_chat))
                .expect("cancelled resolved allows");
        assert_eq!(allowed_cancelled.chat_id, cancelled_resolved_chat);

        let isolated_chat = add_chat(&database, &fixture.project_id);
        let isolated_run = create_run(&database, &isolated_chat);
        set_run_status(&database, &isolated_run.id, "executing_model", 2004);
        let other_chat = add_chat(&database, &fixture.project_id);
        let other_run = create_durable_run_guarded(&database, run_input(&other_chat))
            .expect("per-chat isolation allows");
        assert_eq!(other_run.chat_id, other_chat);
        let blocked_isolated = create_durable_run_guarded(&database, run_input(&isolated_chat))
            .expect_err("isolated blocks");
        assert_eq!(
            blocked_isolated.run_id.as_deref(),
            Some(isolated_run.id.as_str())
        );

        let error = CommandError::chat_run_active(
            "run-1",
            "executing_model",
            "This chat already has an active durable run.",
        );
        let encoded = serde_json::to_value(&error).expect("encoded error");
        assert_eq!(encoded["code"], "chat_run_active");
        assert_eq!(encoded["runId"], "run-1");
        assert_eq!(encoded["runStatus"], "executing_model");
        let plain =
            serde_json::to_value(CommandError::new("other", "message")).expect("plain encoded");
        assert!(plain.get("runId").is_none());
        assert!(plain.get("runStatus").is_none());
    }

    #[test]
    fn workspace_mutation_guard_blocks_file_operations_across_chats_and_projects() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Workspace File Guard");
        let chat_a = fixture.chat_id.clone();
        let chat_b = add_chat(&database, &fixture.project_id);
        let other_project = create_fixture(&database, "Workspace File Guard Other");

        let (_run_a, op_a) = proposed_file_operation(&database, &chat_a, "a.txt");
        let approved_a =
            crate::durable_operations::approve_operation(&database, &op_a.id, op_a.run_version)
                .expect("approve a");
        let now = now_millis();
        database
            .with_connection(|connection| {
                let updated = connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'claimed', claimed_by = 'other-worker',
                         claimed_at = ?1, updated_at = ?1
                     WHERE id = ?2 AND execution_state = 'not_started'",
                    params![now, op_a.id],
                )?;
                assert_eq!(updated, 1);
                Ok(())
            })
            .expect("simulate active file operation");

        let (_run_b, op_b) = proposed_file_operation(&database, &chat_b, "b.txt");
        let approved_b =
            crate::durable_operations::approve_operation(&database, &op_b.id, op_b.run_version)
                .expect("approve b");
        let busy = execute_file_operation(&database, &op_b.id, approved_b.summary.run_version)
            .expect_err("second file operation blocked");
        assert_eq!(busy.code, "workspace_mutation_busy");
        let op_b_after =
            crate::durable_operations::get_operation(&database, &op_b.id).expect("op b after");
        assert_eq!(op_b_after.summary.decision_state, "approved");
        assert_eq!(op_b_after.summary.execution_state, "not_started");
        assert!(!fixture.root.join("b.txt").exists());

        let (_run_cmd_b, cmd_b) =
            proposed_command(&database, &chat_b, "node", &["-e", "process.exit(0)"]);
        let approved_cmd_b =
            crate::durable_commands::approve_operation(&database, &cmd_b.id, cmd_b.run_version)
                .expect("approve command b");
        let runtime = Arc::new(DurableCommandRuntime::new());
        let busy_command = execute_command(
            &database,
            runtime.clone(),
            &cmd_b.id,
            approved_cmd_b.summary.run_version,
        )
        .expect_err("command blocked by active file operation");
        assert_eq!(busy_command.code, "workspace_mutation_busy");
        assert_eq!(
            crate::durable_commands::get_operation(&database, &cmd_b.id)
                .expect("command b after")
                .summary
                .execution_state,
            "not_started"
        );

        let retry_a = execute_file_operation(&database, &op_a.id, approved_a.summary.run_version)
            .expect_err("claimed operation retry");
        assert_eq!(retry_a.code, "operation_already_claimed");

        let (_run_other, op_other) =
            proposed_file_operation(&database, &other_project.chat_id, "other.txt");
        let approved_other = crate::durable_operations::approve_operation(
            &database,
            &op_other.id,
            op_other.run_version,
        )
        .expect("approve other");
        let applied_other =
            execute_file_operation(&database, &op_other.id, approved_other.summary.run_version)
                .expect("other project allowed");
        assert!(applied_other.applied);
        assert_eq!(
            fs::read_to_string(other_project.root.join("other.txt")).expect("other file"),
            "created"
        );

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'succeeded', finished_at = ?1, updated_at = ?1
                     WHERE id = ?2",
                    params![now + 1, op_a.id],
                )?;
                Ok(())
            })
            .expect("release file guard");
        let applied_b = execute_file_operation(&database, &op_b.id, approved_b.summary.run_version)
            .expect("file operation allowed after release");
        assert!(applied_b.applied);
        assert_eq!(
            fs::read_to_string(fixture.root.join("b.txt")).expect("b file"),
            "created"
        );
    }

    #[test]
    fn workspace_mutation_guard_serializes_running_commands_and_finalizes_late_outcome() {
        let database = Database::open_in_memory().expect("database");
        let fixture = create_fixture(&database, "Workspace Command Guard");
        let chat_a = fixture.chat_id.clone();
        let chat_b = add_chat(&database, &fixture.project_id);
        let other_project = create_fixture(&database, "Workspace Command Guard Other");
        let runtime = Arc::new(DurableCommandRuntime::new());
        let script = "const fs=require('node:fs');\
            if(fs.existsSync('cmd-release.txt'))process.exit(0);\
            fs.writeFileSync('cmd-ready.txt','ready');\
            const deadline=Date.now()+10000;\
            const timer=setInterval(()=>{\
              if(fs.existsSync('cmd-release.txt')){clearInterval(timer);process.exit(0);}\
              if(Date.now()>deadline){clearInterval(timer);process.exit(9);}\
            },10);";

        let (_run_a, cmd_a) = proposed_command(&database, &chat_a, "node", &["-e", script]);
        let approved_a =
            crate::durable_commands::approve_operation(&database, &cmd_a.id, cmd_a.run_version)
                .expect("approve command a");
        let started = execute_command(
            &database,
            runtime.clone(),
            &cmd_a.id,
            approved_a.summary.run_version,
        )
        .expect("execute command a");
        assert!(matches!(
            started.summary.execution_state.as_str(),
            "starting" | "running"
        ));
        assert!(
            wait_for_path(&fixture.root.join("cmd-ready.txt"), Duration::from_secs(10)),
            "command did not start"
        );

        let (_run_b, op_b) = proposed_file_operation(&database, &chat_b, "blocked.txt");
        let approved_op_b =
            crate::durable_operations::approve_operation(&database, &op_b.id, op_b.run_version)
                .expect("approve file op b");
        let busy_op =
            execute_file_operation(&database, &op_b.id, approved_op_b.summary.run_version)
                .expect_err("file op blocked by running command");
        assert_eq!(busy_op.code, "workspace_mutation_busy");
        assert!(!fixture.root.join("blocked.txt").exists());
        assert_eq!(
            crate::durable_operations::get_operation(&database, &op_b.id)
                .expect("op b after")
                .summary
                .execution_state,
            "not_started"
        );

        let (_run_cmd_b, cmd_b) =
            proposed_command(&database, &chat_b, "node", &["-e", "process.exit(0)"]);
        let approved_cmd_b =
            crate::durable_commands::approve_operation(&database, &cmd_b.id, cmd_b.run_version)
                .expect("approve command b");
        let busy_command = execute_command(
            &database,
            runtime.clone(),
            &cmd_b.id,
            approved_cmd_b.summary.run_version,
        )
        .expect_err("second command blocked");
        assert_eq!(busy_command.code, "workspace_mutation_busy");
        assert_eq!(
            crate::durable_commands::get_operation(&database, &cmd_b.id)
                .expect("command b after")
                .summary
                .execution_state,
            "not_started"
        );

        let current_cmd_a = crate::durable_commands::get_operation(&database, &cmd_a.id)
            .expect("command a current");
        let retry_a = execute_command(
            &database,
            runtime.clone(),
            &cmd_a.id,
            current_cmd_a.summary.run_version,
        )
        .expect_err("running command retry");
        assert_eq!(retry_a.code, "command_already_claimed");

        let (_run_other, op_other) =
            proposed_file_operation(&database, &other_project.chat_id, "allowed.txt");
        let approved_other = crate::durable_operations::approve_operation(
            &database,
            &op_other.id,
            op_other.run_version,
        )
        .expect("approve other project op");
        let applied_other =
            execute_file_operation(&database, &op_other.id, approved_other.summary.run_version)
                .expect("different project allowed");
        assert!(applied_other.applied);
        assert!(other_project.root.join("allowed.txt").exists());

        fs::write(fixture.root.join("cmd-release.txt"), "go").expect("release command");
        let finished = wait_for_command_terminal(&database, &cmd_a.id);
        assert_eq!(finished.execution_state, "succeeded");
        assert_eq!(finished.exit_code, Some(0));

        let applied_b =
            execute_file_operation(&database, &op_b.id, approved_op_b.summary.run_version)
                .expect("file op allowed after command finished");
        assert!(applied_b.applied);
        assert_eq!(
            fs::read_to_string(fixture.root.join("blocked.txt")).expect("blocked file"),
            "created"
        );
    }
}
