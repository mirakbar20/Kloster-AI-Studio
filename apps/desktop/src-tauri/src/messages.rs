use crate::AppState;
use crate::chats::DEFAULT_TITLE;
use crate::db::now_millis;
use crate::error::{CommandError, CommandResult};
use crate::files::is_sensitive_relative_path;
use crate::images::Image;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

const MAX_CONTENT_CHARS: usize = 200_000;
const MAX_ATTACHMENTS: usize = 4;
const MAX_ATTACHMENT_CHARS: usize = 32_768;
const MAX_ATTACHMENT_TOTAL_CHARS: usize = 131_072;
const MAX_ATTACHMENT_SIZE: u64 = 10 * 1024 * 1024;
const MAX_ERROR_CHARS: usize = 2_000;
const MAX_ERROR_CODE_CHARS: usize = 64;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageAttachment {
    pub name: String,
    pub relative_path: String,
    pub content: String,
    pub size: u64,
    pub truncated: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<Image>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub chat_id: String,
    pub role: String,
    pub content: String,
    pub provider: Option<String>,
    pub model_id: Option<String>,
    pub status: String,
    pub error: Option<String>,
    pub error_code: Option<String>,
    pub attachments: Vec<MessageAttachment>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Why an answer failed. The interface translates the code; the text is the fallback for the rest.
#[derive(Debug, Clone, Copy)]
pub struct MessageError<'a> {
    pub code: Option<&'a str>,
    pub text: &'a str,
}

fn is_error_code(value: &str) -> bool {
    (1..=MAX_ERROR_CODE_CHARS).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte == b'_')
}

fn validate_message(
    role: &str,
    content: &str,
    status: &str,
    provider: Option<&str>,
    model_id: Option<&str>,
    error: Option<MessageError<'_>>,
    attachments: &[MessageAttachment],
) -> CommandResult<()> {
    if !matches!(role, "user" | "assistant") {
        return Err(CommandError::new(
            "invalid_message",
            "Message role must be user or assistant.",
        ));
    }

    if !matches!(status, "complete" | "truncated" | "cancelled" | "error") {
        return Err(CommandError::new(
            "invalid_message",
            "Message status is not supported.",
        ));
    }

    if content.chars().count() > MAX_CONTENT_CHARS {
        return Err(CommandError::new(
            "invalid_message",
            "Message content exceeds the limit.",
        ));
    }

    if content.is_empty() && attachments.is_empty() && role != "assistant" {
        return Err(CommandError::new(
            "invalid_message",
            "A message needs text or at least one attachment.",
        ));
    }

    if attachments.len() > MAX_ATTACHMENTS {
        return Err(CommandError::new(
            "invalid_attachment",
            format!("A message can include at most {MAX_ATTACHMENTS} attachments."),
        ));
    }

    let mut attachment_chars = 0usize;

    for attachment in attachments {
        if is_sensitive_relative_path(&attachment.relative_path) {
            return Err(CommandError::new(
                "sensitive_file",
                "Sensitive files such as .env and private keys cannot be attached to messages.",
            ));
        }

        if attachment.name.trim().is_empty()
            || attachment.name.chars().count() > 200
            || attachment.relative_path.trim().is_empty()
            || attachment.relative_path.chars().count() > 1_000
        {
            return Err(CommandError::new(
                "invalid_attachment",
                "An attachment has an invalid name or path.",
            ));
        }

        if attachment.content.chars().count() > MAX_ATTACHMENT_CHARS {
            return Err(CommandError::new(
                "invalid_attachment",
                "An attachment exceeds the text limit.",
            ));
        }

        if attachment.size > MAX_ATTACHMENT_SIZE {
            return Err(CommandError::new(
                "invalid_attachment",
                "An attachment is too large.",
            ));
        }

        if let Some(image) = &attachment.image {
            image.validate()?;
        }

        attachment_chars += attachment.content.chars().count();
    }

    if attachment_chars > MAX_ATTACHMENT_TOTAL_CHARS {
        return Err(CommandError::new(
            "invalid_attachment",
            "The combined attachments exceed the limit.",
        ));
    }

    if provider.is_some_and(|value| value.chars().count() > 100)
        || model_id.is_some_and(|value| value.chars().count() > 200)
        || error.is_some_and(|error| {
            error.text.chars().count() > MAX_ERROR_CHARS
                || error.code.is_some_and(|code| !is_error_code(code))
        })
    {
        return Err(CommandError::new(
            "invalid_message",
            "Message metadata exceeds the limit.",
        ));
    }

    Ok(())
}

fn row_to_message(row: &rusqlite::Row<'_>) -> rusqlite::Result<Message> {
    let attachments: Option<String> = row.get(8)?;
    let mut attachments = attachments
        .and_then(|raw| serde_json::from_str::<Vec<MessageAttachment>>(&raw).ok())
        .unwrap_or_default();

    for attachment in &mut attachments {
        if is_sensitive_relative_path(&attachment.relative_path) {
            attachment.content = "[redacted sensitive attachment]".to_string();
            attachment.truncated = false;
            attachment.image = None;
        }
    }

    Ok(Message {
        id: row.get(0)?,
        chat_id: row.get(1)?,
        role: row.get(2)?,
        content: row.get(3)?,
        provider: row.get(4)?,
        model_id: row.get(5)?,
        status: row.get(6)?,
        error: row.get(7)?,
        attachments,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
        error_code: row.get(11)?,
    })
}

fn select_message(connection: &Connection, id: &str) -> CommandResult<Option<Message>> {
    Ok(connection
        .query_row(
            "SELECT m.id, m.chat_id, m.role, m.content, m.provider, m.model_id, m.status, m.error,
                    m.attachments, m.created_at, m.updated_at, m.error_code
             FROM messages m
             JOIN chats c ON c.id = m.chat_id
             JOIN projects p ON p.id = c.project_id
             WHERE m.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
            params![id],
            row_to_message,
        )
        .optional()?)
}

fn find_message(connection: &Connection, id: &str) -> CommandResult<Message> {
    select_message(connection, id)?
        .ok_or_else(|| CommandError::new("message_not_found", "The message no longer exists."))
}

fn title_from_prompt(content: &str) -> String {
    let collapsed = content.split_whitespace().collect::<Vec<_>>().join(" ");

    if collapsed.is_empty() {
        return String::new();
    }

    let mut characters = collapsed.chars();
    let title = characters.by_ref().take(60).collect::<String>();

    if characters.next().is_some() {
        format!("{title}…")
    } else {
        title
    }
}

pub fn list_messages_for_chat(
    connection: &Connection,
    chat_id: &str,
) -> CommandResult<Vec<Message>> {
    let mut statement = connection.prepare(
        "SELECT m.id, m.chat_id, m.role, m.content, m.provider, m.model_id, m.status, m.error,
                m.attachments, m.created_at, m.updated_at, m.error_code
         FROM messages m
         JOIN chats c ON c.id = m.chat_id
         JOIN projects p ON p.id = c.project_id
         WHERE m.chat_id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL
         ORDER BY m.created_at ASC, m.rowid ASC",
    )?;
    let messages = statement
        .query_map(params![chat_id], row_to_message)?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(messages)
}

pub fn insert_message(
    connection: &Connection,
    chat_id: &str,
    role: &str,
    content: &str,
    provider: Option<&str>,
    model_id: Option<&str>,
    status: &str,
    error: Option<MessageError<'_>>,
    attachments: &[MessageAttachment],
) -> CommandResult<Message> {
    validate_message(
        role,
        content,
        status,
        provider,
        model_id,
        error,
        attachments,
    )?;

    let chat_title: Option<String> = connection
        .query_row(
            "SELECT c.title FROM chats c JOIN projects p ON p.id = c.project_id
             WHERE c.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;
    let chat_title = chat_title
        .ok_or_else(|| CommandError::new("chat_not_found", "The chat no longer exists."))?;

    let id = Uuid::new_v4().to_string();
    let now = now_millis();
    let attachments_json = if attachments.is_empty() {
        None
    } else {
        Some(serde_json::to_string(attachments).map_err(|_| {
            CommandError::new("internal_error", "Could not store the message attachments.")
        })?)
    };

    connection.execute(
        "INSERT INTO messages (
            id, chat_id, role, content, provider, model_id, status, error, attachments,
            created_at, updated_at, error_code
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10, ?11)",
        params![
            id,
            chat_id,
            role,
            content,
            provider,
            model_id,
            status,
            error.map(|error| error.text),
            attachments_json,
            now,
            error.and_then(|error| error.code),
        ],
    )?;

    let auto_title = if role == "user" && chat_title == DEFAULT_TITLE {
        let title_source = if content.trim().is_empty() {
            attachments
                .first()
                .map(|attachment| attachment.relative_path.as_str())
                .unwrap_or("")
        } else {
            content
        };
        let title = title_from_prompt(title_source);

        if title.is_empty() { None } else { Some(title) }
    } else {
        None
    };

    match auto_title {
        Some(title) => {
            connection.execute(
                "UPDATE chats SET title = ?1, updated_at = ?2
                 WHERE id = ?3 AND archived_at IS NULL",
                params![title, now, chat_id],
            )?;
        }
        None => {
            connection.execute(
                "UPDATE chats SET updated_at = ?1 WHERE id = ?2 AND archived_at IS NULL",
                params![now, chat_id],
            )?;
        }
    }

    find_message(connection, &id)
}

pub fn remove_message(connection: &Connection, id: &str) -> CommandResult<()> {
    let removed = connection.execute(
        "DELETE FROM messages
         WHERE id = ?1
           AND chat_id IN (
               SELECT c.id FROM chats c JOIN projects p ON p.id = c.project_id
               WHERE c.archived_at IS NULL AND p.archived_at IS NULL
           )",
        params![id],
    )?;

    if removed == 0 {
        return Err(CommandError::new(
            "message_not_found",
            "The message no longer exists.",
        ));
    }

    Ok(())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageSearchHit {
    pub message_id: String,
    pub chat_id: String,
    pub chat_title: String,
    pub role: String,
    pub snippet: String,
    pub created_at: i64,
}

fn escape_like(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

fn build_fts_query(query: &str) -> Option<String> {
    let tokens = query
        .split_whitespace()
        .filter_map(|raw| {
            let token: String = raw
                .chars()
                .filter(|character| character.is_alphanumeric() || *character == '_')
                .collect();

            if token.is_empty() {
                None
            } else {
                Some(format!("{token}*"))
            }
        })
        .take(8)
        .collect::<Vec<_>>();

    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" AND "))
    }
}

fn build_snippet(content: &str, query: &str) -> String {
    let trimmed = content.trim();

    if trimmed.is_empty() {
        return String::new();
    }

    let lower = trimmed.to_lowercase();
    let query_lower = query.to_lowercase();
    let match_char = lower
        .find(&query_lower)
        .map(|byte_index| lower[..byte_index].chars().count())
        .unwrap_or(0);
    let characters = trimmed.chars().collect::<Vec<_>>();
    let start = match_char.saturating_sub(48);
    let end = (start + 160).min(characters.len());
    let mut snippet = characters[start..end].iter().collect::<String>();

    if start > 0 {
        snippet.insert(0, '…');
    }

    if end < characters.len() {
        snippet.push('…');
    }

    snippet.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn search_project_messages(
    connection: &Connection,
    project_id: &str,
    query: &str,
) -> CommandResult<Vec<MessageSearchHit>> {
    let trimmed = query.trim();

    if trimmed.is_empty() || trimmed.chars().count() > 200 {
        return Err(CommandError::new(
            "invalid_search",
            "Search queries must be between 1 and 200 characters.",
        ));
    }

    let pattern = format!("%{}%", escape_like(trimmed));
    let fts_query = build_fts_query(trimmed);
    let mut rows = Vec::new();

    if let Some(fts_query) = fts_query {
        let mut statement = connection.prepare(
            "SELECT m.id, m.chat_id, c.title, m.role, m.content, m.created_at
             FROM messages_fts
             JOIN messages m ON m.rowid = messages_fts.rowid
             JOIN chats c ON c.id = m.chat_id
             JOIN projects p ON p.id = c.project_id
             WHERE messages_fts MATCH ?1 AND c.project_id = ?2
               AND c.archived_at IS NULL AND p.archived_at IS NULL
             ORDER BY bm25(messages_fts), m.created_at DESC
             LIMIT 25",
        )?;
        rows = statement
            .query_map(params![fts_query, project_id], |row| {
                let content: String = row.get(4)?;

                Ok(MessageSearchHit {
                    message_id: row.get(0)?,
                    chat_id: row.get(1)?,
                    chat_title: row.get(2)?,
                    role: row.get(3)?,
                    snippet: build_snippet(&content, trimmed),
                    created_at: row.get(5)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
    }

    if !rows.is_empty() {
        return Ok(rows);
    }

    let mut statement = connection.prepare(
        "SELECT m.id, m.chat_id, c.title, m.role, m.content, m.created_at
         FROM messages m
         JOIN chats c ON c.id = m.chat_id
         JOIN projects p ON p.id = c.project_id
         WHERE c.project_id = ?1 AND m.content LIKE ?2 ESCAPE '\\'
           AND c.archived_at IS NULL AND p.archived_at IS NULL
         ORDER BY m.created_at DESC
         LIMIT 25",
    )?;
    let rows = statement
        .query_map(params![project_id, pattern], |row| {
            let content: String = row.get(4)?;

            Ok(MessageSearchHit {
                message_id: row.get(0)?,
                chat_id: row.get(1)?,
                chat_title: row.get(2)?,
                role: row.get(3)?,
                snippet: build_snippet(&content, trimmed),
                created_at: row.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(rows)
}

#[tauri::command]
pub fn list_messages(
    state: tauri::State<'_, AppState>,
    chat_id: String,
) -> CommandResult<Vec<Message>> {
    state
        .db
        .with_connection(|connection| list_messages_for_chat(connection, &chat_id))
}

#[tauri::command]
pub fn append_message(
    state: tauri::State<'_, AppState>,
    chat_id: String,
    role: String,
    content: String,
    provider: Option<String>,
    model_id: Option<String>,
    status: String,
    error: Option<String>,
    error_code: Option<String>,
    attachments: Option<Vec<MessageAttachment>>,
) -> CommandResult<Message> {
    state.db.with_connection(|connection| {
        insert_message(
            connection,
            &chat_id,
            &role,
            &content,
            provider.as_deref(),
            model_id.as_deref(),
            &status,
            error.as_deref().map(|text| MessageError {
                code: error_code.as_deref(),
                text,
            }),
            &attachments.unwrap_or_default(),
        )
    })
}

#[tauri::command]
pub fn delete_message(state: tauri::State<'_, AppState>, id: String) -> CommandResult<()> {
    state
        .db
        .with_connection(|connection| remove_message(connection, &id))
}

#[tauri::command]
pub fn search_messages(
    state: tauri::State<'_, AppState>,
    project_id: String,
    query: String,
) -> CommandResult<Vec<MessageSearchHit>> {
    state
        .db
        .with_connection(|connection| search_project_messages(connection, &project_id, &query))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::chats::{create_chat_shell, find_chat, remove_chat};
    use crate::db::Database;
    use crate::projects::create_project;
    use std::path::Path;

    fn create_chat(connection: &Connection) -> String {
        let project_id = create_project(
            connection,
            "Demo",
            Path::new("/tmp/message-demo").to_string_lossy().as_ref(),
        )
        .expect("project")
        .id;

        create_chat_shell(connection, &project_id, None)
            .expect("chat")
            .id
    }

    fn attachment() -> MessageAttachment {
        MessageAttachment {
            name: "main.ts".to_string(),
            relative_path: "src/main.ts".to_string(),
            content: "export {};".to_string(),
            size: 10,
            truncated: false,
            image: None,
        }
    }

    #[test]
    fn appends_lists_and_auto_titles() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);
                let user = insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "Fix the login flow",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )?;

                assert_eq!(user.role, "user");
                assert_eq!(find_chat(connection, &chat_id)?.title, "Fix the login flow");

                let assistant = insert_message(
                    connection,
                    &chat_id,
                    "assistant",
                    "Here is a plan.",
                    Some("openai"),
                    Some("model-1"),
                    "complete",
                    None,
                    &[],
                )?;

                let messages = list_messages_for_chat(connection, &chat_id)?;
                assert_eq!(messages.len(), 2);
                assert_eq!(messages[0].id, user.id);
                assert_eq!(messages[1].id, assistant.id);
                assert_eq!(messages[1].provider.as_deref(), Some("openai"));
                assert_eq!(messages[1].model_id.as_deref(), Some("model-1"));

                insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "Second question",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )?;
                assert_eq!(find_chat(connection, &chat_id)?.title, "Fix the login flow");

                Ok(())
            })
            .expect("message repository");
    }

    #[test]
    fn stores_attachments_and_status_metadata() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);
                let message = insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "Explain this file",
                    None,
                    None,
                    "complete",
                    None,
                    &[attachment()],
                )?;

                assert_eq!(message.attachments, vec![attachment()]);

                let _failed = insert_message(
                    connection,
                    &chat_id,
                    "assistant",
                    "partial",
                    Some("openai"),
                    Some("model-1"),
                    "error",
                    Some(MessageError {
                        code: Some("provider_unavailable"),
                        text: "Provider unavailable",
                    }),
                    &[],
                )?;

                let loaded = list_messages_for_chat(connection, &chat_id)?;
                assert_eq!(loaded[0].attachments, vec![attachment()]);
                assert_eq!(loaded[1].status, "error");
                assert_eq!(loaded[1].error.as_deref(), Some("Provider unavailable"));
                assert_eq!(
                    loaded[1].error_code.as_deref(),
                    Some("provider_unavailable")
                );

                Ok(())
            })
            .expect("message repository");
    }

    #[test]
    fn rejects_sensitive_attachments_and_redacts_legacy_snapshots() {
        let fixture_content = "fixture-sensitive-attachment-content";
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);
                let sensitive = MessageAttachment {
                    name: ".env".to_string(),
                    relative_path: ".ENV.LOCAL".to_string(),
                    content: fixture_content.to_string(),
                    size: fixture_content.len() as u64,
                    truncated: false,
                    image: None,
                };

                let rejected = insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "Explain this file",
                    None,
                    None,
                    "complete",
                    None,
                    &[sensitive],
                )
                .expect_err("sensitive attachment must be rejected");
                assert_eq!(rejected.code, "sensitive_file");
                assert!(!rejected.message.contains(fixture_content));
                assert!(list_messages_for_chat(connection, &chat_id)?.is_empty());

                let example = MessageAttachment {
                    name: ".env.example".to_string(),
                    relative_path: ".env.example".to_string(),
                    content: "EXAMPLE=1".to_string(),
                    size: 10,
                    truncated: false,
                    image: None,
                };
                let example_message = insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "",
                    None,
                    None,
                    "complete",
                    None,
                    &[example],
                )?;
                assert_eq!(example_message.attachments[0].relative_path, ".env.example");

                let legacy = insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "Legacy attachment row",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )?;
                let legacy_attachment = MessageAttachment {
                    name: "id_rsa".to_string(),
                    relative_path: "keys/id_rsa".to_string(),
                    content: fixture_content.to_string(),
                    size: fixture_content.len() as u64,
                    truncated: false,
                    image: None,
                };
                let encoded = serde_json::to_string(&vec![legacy_attachment])
                    .expect("legacy attachment json");
                connection.execute(
                    "UPDATE messages SET attachments = ?1 WHERE id = ?2",
                    rusqlite::params![encoded, legacy.id],
                )?;

                let loaded = list_messages_for_chat(connection, &chat_id)?;
                let legacy_loaded = loaded
                    .iter()
                    .find(|message| message.id == legacy.id)
                    .expect("legacy message");
                assert_eq!(legacy_loaded.attachments.len(), 1);
                assert_eq!(
                    legacy_loaded.attachments[0].content,
                    "[redacted sensitive attachment]"
                );
                assert!(
                    !legacy_loaded.attachments[0]
                        .content
                        .contains(fixture_content)
                );

                Ok(())
            })
            .expect("sensitive attachment policy");
    }

    #[test]
    fn rejects_invalid_messages_and_attachments() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);

                let role = insert_message(
                    connection,
                    &chat_id,
                    "system",
                    "no",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )
                .expect_err("role");
                assert_eq!(role.code, "invalid_message");

                let status = insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "hello",
                    None,
                    None,
                    "done",
                    None,
                    &[],
                )
                .expect_err("status");
                assert_eq!(status.code, "invalid_message");

                let empty = insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )
                .expect_err("empty");
                assert_eq!(empty.code, "invalid_message");

                let too_many = vec![attachment(); MAX_ATTACHMENTS + 1];
                let invalid = insert_message(
                    connection, &chat_id, "user", "files", None, None, "complete", None, &too_many,
                )
                .expect_err("attachments");
                assert_eq!(invalid.code, "invalid_attachment");

                for code in ["", "Provider Error", &"a".repeat(MAX_ERROR_CODE_CHARS + 1)] {
                    let error = MessageError {
                        code: Some(code),
                        text: "failed",
                    };
                    let rejected = insert_message(
                        connection,
                        &chat_id,
                        "assistant",
                        "",
                        None,
                        None,
                        "error",
                        Some(error),
                        &[],
                    )
                    .expect_err("error code");
                    assert_eq!(rejected.code, "invalid_message");
                }

                Ok(())
            })
            .expect("message repository");
    }

    #[test]
    fn searches_message_content_within_a_project() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let project_a = create_project(
                    connection,
                    "Project A",
                    Path::new("/tmp/search-a").to_string_lossy().as_ref(),
                )?
                .id;
                let project_b = create_project(
                    connection,
                    "Project B",
                    Path::new("/tmp/search-b").to_string_lossy().as_ref(),
                )?
                .id;
                let chat_a = create_chat_shell(connection, &project_a, None)?.id;
                let chat_b = create_chat_shell(connection, &project_b, None)?.id;

                insert_message(
                    connection,
                    &chat_a,
                    "user",
                    "Please fix the login flow in the auth module.",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )?;
                insert_message(
                    connection,
                    &chat_b,
                    "user",
                    "A login issue in another project.",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )?;
                let assistant = insert_message(
                    connection,
                    &chat_a,
                    "assistant",
                    "The session token is expired.",
                    Some("openai"),
                    Some("model-1"),
                    "complete",
                    None,
                    &[],
                )?;

                let hits = search_project_messages(connection, &project_a, "login")?;
                assert_eq!(hits.len(), 1);
                assert_eq!(hits[0].chat_id, chat_a);
                assert!(hits[0].snippet.contains("login"));

                let prefix = search_project_messages(connection, &project_a, "sess")?;
                assert_eq!(prefix.len(), 1);
                assert_eq!(prefix[0].message_id, assistant.id);

                remove_message(connection, &assistant.id)?;
                let after_delete = search_project_messages(connection, &project_a, "sess")?;
                assert!(after_delete.is_empty());

                let unrelated = search_project_messages(connection, &project_a, "nonexistent")?;
                assert!(unrelated.is_empty());

                let wildcard = search_project_messages(connection, &project_a, "%")?;
                assert!(wildcard.is_empty());

                let invalid = search_project_messages(connection, &project_a, "   ")
                    .expect_err("empty query");
                assert_eq!(invalid.code, "invalid_search");

                Ok(())
            })
            .expect("message search");
    }

    #[test]
    fn deletes_messages() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);
                let message = insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "hello",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )?;

                remove_message(connection, &message.id)?;
                assert!(list_messages_for_chat(connection, &chat_id)?.is_empty());

                let missing = remove_message(connection, &message.id).expect_err("missing");
                assert_eq!(missing.code, "message_not_found");

                Ok(())
            })
            .expect("message repository");
    }

    #[test]
    fn messages_and_attachments_survive_database_reopen() {
        let database_dir = tempfile::tempdir().expect("database dir");
        let project_dir = tempfile::tempdir().expect("project dir");
        let database_path = database_dir.path().join("kloster.db");
        let mut chat_id = String::new();

        {
            let database = Database::open(&database_path).expect("database");
            database
                .with_connection(|connection| {
                    let project = create_project(
                        connection,
                        "Demo",
                        project_dir.path().to_string_lossy().as_ref(),
                    )?;
                    let chat = create_chat_shell(connection, &project.id, None)?;

                    insert_message(
                        connection,
                        &chat.id,
                        "user",
                        "Explain src/main.ts",
                        None,
                        None,
                        "complete",
                        None,
                        &[attachment()],
                    )?;
                    insert_message(
                        connection,
                        &chat.id,
                        "assistant",
                        "It exports an empty object.",
                        Some("openai"),
                        Some("gpt-test"),
                        "complete",
                        None,
                        &[],
                    )?;
                    chat_id = chat.id;

                    Ok(())
                })
                .expect("persist chat history");
        }

        let reopened = Database::open(&database_path).expect("reopen database");
        reopened
            .with_connection(|connection| {
                let chat = crate::chats::find_chat(connection, &chat_id)?;
                assert_eq!(chat.title, "Explain src/main.ts");

                let messages = list_messages_for_chat(connection, &chat_id)?;
                assert_eq!(messages.len(), 2);
                assert_eq!(messages[0].role, "user");
                assert_eq!(messages[0].attachments.len(), 1);
                assert_eq!(messages[0].attachments[0].relative_path, "src/main.ts");
                assert_eq!(messages[1].role, "assistant");
                assert_eq!(messages[1].provider.as_deref(), Some("openai"));
                assert_eq!(messages[1].model_id.as_deref(), Some("gpt-test"));
                assert_eq!(messages[1].content, "It exports an empty object.");

                Ok(())
            })
            .expect("restore chat history");
    }

    #[test]
    fn deleting_a_chat_deletes_its_messages() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);
                insert_message(
                    connection,
                    &chat_id,
                    "user",
                    "hello",
                    None,
                    None,
                    "complete",
                    None,
                    &[],
                )?;
                remove_chat(connection, &chat_id)?;

                assert!(list_messages_for_chat(connection, &chat_id)?.is_empty());

                Ok(())
            })
            .expect("message repository");
    }
}
