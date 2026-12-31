//! A conversation as a Markdown file. The person picks the place in the window of the system, and
//! the renderer never names a path.

use crate::AppState;
use crate::error::{CommandError, CommandResult};
use crate::files::is_sensitive_relative_path;
use crate::interface_language::{DialogTexts, current_language};
use rusqlite::{Connection, params};

const MAX_NAME_CHARS: usize = 60;

/// A name that every system accepts, made from the title of the chat.
fn file_name(title: &str) -> String {
    let words = title
        .chars()
        .map(|character| {
            if character.is_alphanumeric() || matches!(character, '-' | '_' | '.') {
                character
            } else {
                ' '
            }
        })
        .collect::<String>();
    let name = words
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(MAX_NAME_CHARS)
        .collect::<String>();
    let name = name.trim_matches([' ', '.']);

    // The words around it keep names such as CON, which Windows reserves, from being used alone.
    if name.is_empty() {
        "Kloster.md".to_string()
    } else {
        format!("Kloster - {name}.md")
    }
}

fn changed_files(connection: &Connection, chat_id: &str) -> CommandResult<Vec<String>> {
    let mut statement = connection.prepare(
        "SELECT DISTINCT o.relative_path FROM agent_pending_operations o
         JOIN agent_runs r ON r.id = o.run_id
         WHERE r.chat_id = ?1 AND o.execution_state = 'succeeded' AND o.undone_at IS NULL
         ORDER BY o.relative_path",
    )?;
    let files = statement
        .query_map(params![chat_id], |row| row.get::<_, String>(0))?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(files)
}

/// The name of the file to suggest and its text.
fn write_down(
    connection: &Connection,
    chat_id: &str,
    texts: &DialogTexts,
) -> CommandResult<(String, String)> {
    let chat = crate::chats::find_chat(connection, chat_id)?;
    let title = chat.title.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut text = format!("# {title}\n");

    for message in crate::messages::list_messages_for_chat(connection, chat_id)? {
        if message.content.trim().is_empty() && message.attachments.is_empty() {
            continue;
        }
        let author = if message.role == "user" {
            texts.you
        } else {
            message.model_id.as_deref().unwrap_or("Kloster")
        };
        text.push_str(&format!("\n## {author}\n"));
        if !message.content.trim().is_empty() {
            text.push_str(&format!("\n{}\n", message.content.trim()));
        }
        let files = message
            .attachments
            .iter()
            .filter(|file| !is_sensitive_relative_path(&file.relative_path))
            .map(|file| format!("- `{}`\n", file.relative_path))
            .collect::<String>();
        if !files.is_empty() {
            text.push_str(&format!("\n{files}"));
        }
    }

    let files = changed_files(connection, chat_id)?;
    if !files.is_empty() {
        text.push_str(&format!("\n## {}\n\n", texts.changed_files));
        for file in files {
            text.push_str(&format!("- `{file}`\n"));
        }
    }

    Ok((file_name(&title), text))
}

/// Says whether a file was written. The person may close the window without choosing a place.
#[tauri::command]
pub async fn export_chat(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
    chat_id: String,
) -> CommandResult<bool> {
    let texts = current_language().dialog_texts();
    let (name, text) = state
        .db
        .with_connection(|connection| write_down(connection, &chat_id, texts))?;
    let Some(path) = crate::native_dialog::pick_file_to_save(
        &window,
        texts.save_chat,
        &name,
        ("Markdown", "md"),
    )
    .await?
    else {
        return Ok(false);
    };

    std::fs::write(&path, text).map_err(|_| {
        CommandError::new(
            "chat_not_saved",
            "The conversation could not be saved in this place.",
        )
    })?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;
    use crate::interface_language::Language;
    use crate::messages::MessageAttachment;

    #[test]
    fn names_are_safe_on_every_system() {
        assert_eq!(
            file_name("Fix: a/b\\c <login>?"),
            "Kloster - Fix a b c login.md"
        );
        assert_eq!(file_name("Исправить вход"), "Kloster - Исправить вход.md");
        assert_eq!(file_name("../.."), "Kloster.md");
        assert_eq!(file_name("???"), "Kloster.md");
        assert!(file_name(&"a".repeat(500)).chars().count() < 80);
    }

    #[test]
    fn writes_the_conversation_with_names_of_files_but_not_their_text() {
        let database = Database::open_in_memory().expect("database");
        let text = database
            .with_connection(|connection| {
                let project = crate::projects::create_project(connection, "Demo", "/tmp/demo")?;
                let chat = crate::chats::create_chat_shell(
                    connection,
                    &project.id,
                    Some("Fix  the\nlogin"),
                )?;
                let file = MessageAttachment {
                    name: "login.ts".to_string(),
                    relative_path: "src/login.ts".to_string(),
                    content: "SECRET BODY".to_string(),
                    size: 11,
                    truncated: false,
                 image: None, };
                connection.execute(
                    "INSERT INTO messages (id, chat_id, role, content, status, attachments,
                                           created_at, updated_at)
                     VALUES ('m1', ?1, 'user', 'Why does it fail?', 'complete', ?2, 1, 1)",
                    params![chat.id, serde_json::to_string(&[file]).expect("json")],
                )?;
                connection.execute(
                    "INSERT INTO messages (id, chat_id, role, content, model_id, status,
                                           created_at, updated_at)
                     VALUES ('m2', ?1, 'assistant', 'The token is old.', 'model-1', 'complete', 2, 2),
                            ('m3', ?1, 'assistant', '', 'model-1', 'error', 3, 3)",
                    params![chat.id],
                )?;
                write_down(connection, &chat.id, Language::En.dialog_texts())
            })
            .expect("written");

        assert_eq!(text.0, "Kloster - Fix the login.md");
        assert_eq!(
            text.1,
            "# Fix the login\n\n## You\n\nWhy does it fail?\n\n- `src/login.ts`\n\n## model-1\n\nThe token is old.\n"
        );
    }
}
