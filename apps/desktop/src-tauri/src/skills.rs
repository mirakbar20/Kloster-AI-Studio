//! Skills are instructions that the person installed for the model: a `SKILL.md` and text files next
//! to it. They live in the database. A skill inside a project is never loaded by itself, because
//! whoever wrote the project would then instruct the model.

use crate::db::{Database, now_millis};
use crate::error::{CommandError, CommandResult};
use rusqlite::{Connection, OptionalExtension, Transaction, params};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use uuid::Uuid;

const SKILL_FILE: &str = "SKILL.md";
const MAX_SKILLS: i64 = 200;
const MAX_NAME_CHARS: usize = 64;
const MAX_DESCRIPTION_CHARS: usize = 1_024;
const MAX_INSTRUCTIONS_CHARS: usize = 100_000;
const MAX_FILES: usize = 60;
const MAX_FILE_BYTES: u64 = 256 * 1024;
const MAX_ALL_FILES_BYTES: usize = 2 * 1024 * 1024;
const MAX_DEPTH: usize = 4;
const MAX_ENTRIES: usize = 2_000;
const READ_CHARS: usize = 16_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Skill {
    pub id: String,
    pub name: String,
    pub description: String,
    pub enabled: bool,
    pub files: Vec<String>,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillInput {
    pub id: Option<String>,
    pub name: String,
    pub description: String,
    pub instructions: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillImport {
    pub added: Vec<String>,
    pub replaced: Vec<String>,
    /// Folders whose `SKILL.md` could not be used.
    pub refused: Vec<String>,
    /// Files that are not text, too large, or may hold a secret.
    pub skipped_files: usize,
}

#[derive(Debug)]
struct SkillFolder {
    name: String,
    description: String,
    instructions: String,
    files: Vec<(String, String)>,
    skipped: usize,
}

fn invalid(message: &str) -> CommandError {
    CommandError::new("invalid_skill", message)
}

fn not_found() -> CommandError {
    CommandError::new("skill_not_found", "The skill no longer exists.")
}

fn one_line(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn check(name: &str, description: &str, instructions: &str) -> CommandResult<(String, String)> {
    let name = one_line(name);
    let description = one_line(description);
    if name.is_empty()
        || name.chars().count() > MAX_NAME_CHARS
        || name.chars().any(char::is_control)
    {
        return Err(invalid("A skill needs a name of at most 64 characters."));
    }
    if description.is_empty() || description.chars().count() > MAX_DESCRIPTION_CHARS {
        return Err(invalid(
            "A skill needs a description of at most 1024 characters that says when to use it.",
        ));
    }
    if instructions.trim().is_empty() || instructions.chars().count() > MAX_INSTRUCTIONS_CHARS {
        return Err(invalid(
            "A skill needs instructions of at most 100000 characters.",
        ));
    }
    Ok((name, description))
}

/// The `key: value` lines between two `---` lines. Skills use only this small part of YAML.
fn split_front_matter(text: &str) -> (Vec<(String, String)>, String) {
    let text = text.trim_start_matches('\u{FEFF}').replace("\r\n", "\n");
    let Some(rest) = text.strip_prefix("---\n") else {
        return (Vec::new(), text);
    };
    let Some(end) = rest.find("\n---") else {
        return (Vec::new(), text);
    };
    let body = rest[end + 4..]
        .split_once('\n')
        .map_or("", |(_, body)| body)
        .to_string();
    let mut fields: Vec<(String, String)> = Vec::new();
    for line in rest[..end].lines() {
        let indented = line.starts_with([' ', '\t']);
        if indented {
            if let Some((_, value)) = fields.last_mut() {
                value.push(' ');
                value.push_str(line.trim());
            }
        } else if let Some((key, value)) = line.split_once(':') {
            let value = value.trim();
            let value = if matches!(value, "|" | ">" | "|-" | ">-" | "|+" | ">+") {
                ""
            } else {
                value
            };
            fields.push((key.trim().to_lowercase(), value.to_string()));
        }
    }
    for (_, value) in &mut fields {
        let trimmed = value.trim();
        let bare = ['"', '\'']
            .into_iter()
            .find_map(|quote| trimmed.strip_prefix(quote)?.strip_suffix(quote));
        *value = bare.unwrap_or(trimmed).to_string();
    }
    (fields, body)
}

fn read_text(path: &Path) -> Option<String> {
    let size = fs::symlink_metadata(path).ok()?;
    if !size.is_file() || size.len() > MAX_FILE_BYTES {
        return None;
    }
    let text = String::from_utf8(fs::read(path).ok()?).ok()?;
    (!text.contains('\0')).then_some(text)
}

struct Collected {
    files: Vec<(String, String)>,
    bytes: usize,
    entries: usize,
    skipped: usize,
}

fn collect_files(folder: &Path, prefix: &str, depth: usize, found: &mut Collected) {
    let Ok(entries) = fs::read_dir(folder) else {
        found.skipped += 1;
        return;
    };
    let mut entries: Vec<_> = entries.flatten().collect();
    entries.sort_by_key(|entry| entry.file_name());
    for entry in entries {
        found.entries += 1;
        if found.entries > MAX_ENTRIES {
            return;
        }
        let Ok(name) = entry.file_name().into_string() else {
            found.skipped += 1;
            continue;
        };
        let relative = format!("{prefix}{name}");
        if name.starts_with('.') || name == "node_modules" || relative == SKILL_FILE {
            continue;
        }
        // Links are not followed: they may lead anywhere on the computer.
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_dir() && depth < MAX_DEPTH {
            collect_files(&entry.path(), &format!("{relative}/"), depth + 1, found);
            continue;
        }
        let text = (kind.is_file() && !crate::files::is_sensitive_file(&name))
            .then(|| read_text(&entry.path()))
            .flatten();
        match text {
            Some(text)
                if found.files.len() < MAX_FILES
                    && found.bytes + text.len() <= MAX_ALL_FILES_BYTES =>
            {
                found.bytes += text.len();
                found.files.push((relative, text));
            }
            _ => found.skipped += 1,
        }
    }
}

fn read_skill_folder(folder: &Path) -> CommandResult<SkillFolder> {
    let text = read_text(&folder.join(SKILL_FILE))
        .ok_or_else(|| invalid("The folder has no readable SKILL.md."))?;
    let (fields, instructions) = split_front_matter(&text);
    let field = |key: &str| {
        fields
            .iter()
            .find(|(name, _)| name == key)
            .map(|(_, value)| value.clone())
    };
    let folder_name = folder
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default();
    let name = field("name")
        .filter(|name| !name.is_empty())
        .unwrap_or(folder_name);
    let description: String = field("description")
        .unwrap_or_default()
        .chars()
        .take(MAX_DESCRIPTION_CHARS)
        .collect();
    let (name, description) = check(&name, &description, &instructions)?;
    let mut found = Collected {
        files: Vec::new(),
        bytes: 0,
        entries: 0,
        skipped: 0,
    };
    collect_files(folder, "", 0, &mut found);
    Ok(SkillFolder {
        name,
        description,
        instructions,
        files: found.files,
        skipped: found.skipped,
    })
}

fn find_id(connection: &Connection, name: &str) -> CommandResult<Option<String>> {
    Ok(connection
        .query_row(
            "SELECT id FROM skills WHERE name = ?1",
            params![name],
            |row| row.get(0),
        )
        .optional()?)
}

/// Returns true when the skill replaced one with the same name.
fn store_folder(transaction: &Transaction<'_>, skill: &SkillFolder) -> CommandResult<bool> {
    let old = find_id(transaction, &skill.name)?;
    let id = match &old {
        Some(id) => id.clone(),
        None => new_id(transaction)?,
    };
    let now = now_millis();
    transaction.execute(
        "INSERT INTO skills (id, name, description, instructions, enabled, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)
         ON CONFLICT(id) DO UPDATE SET description = excluded.description,
            instructions = excluded.instructions, updated_at = excluded.updated_at",
        params![id, skill.name, skill.description, skill.instructions, now],
    )?;
    transaction.execute("DELETE FROM skill_files WHERE skill_id = ?1", params![id])?;
    for (path, content) in &skill.files {
        transaction.execute(
            "INSERT INTO skill_files (skill_id, path, content) VALUES (?1, ?2, ?3)",
            params![id, path, content],
        )?;
    }
    Ok(old.is_some())
}

fn new_id(connection: &Connection) -> CommandResult<String> {
    let count: i64 = connection.query_row("SELECT COUNT(*) FROM skills", [], |row| row.get(0))?;
    if count >= MAX_SKILLS {
        return Err(invalid("There are already 200 skills. Remove some first."));
    }
    Ok(Uuid::new_v4().to_string())
}

/// A folder with a `SKILL.md`, or a folder of such folders. Nothing is saved yet.
fn read_folders(folder: &Path) -> CommandResult<(Vec<SkillFolder>, SkillImport)> {
    let folders = if folder.join(SKILL_FILE).is_file() {
        vec![folder.to_path_buf()]
    } else {
        let mut inner: Vec<_> = fs::read_dir(folder)?
            .flatten()
            .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
            .map(|entry| entry.path())
            .filter(|path| path.join(SKILL_FILE).is_file())
            .collect();
        inner.sort();
        inner
    };
    if folders.is_empty() {
        return Err(CommandError::new(
            "skill_folder_empty",
            "Neither this folder nor the folders in it have a SKILL.md.",
        ));
    }
    let single = folders.len() == 1;
    let mut result = SkillImport {
        added: Vec::new(),
        replaced: Vec::new(),
        refused: Vec::new(),
        skipped_files: 0,
    };
    let mut skills: Vec<SkillFolder> = Vec::new();
    for folder in folders {
        match read_skill_folder(&folder) {
            // The first of two skills with one name stays.
            Ok(skill)
                if !skills
                    .iter()
                    .any(|other| other.name.eq_ignore_ascii_case(&skill.name)) =>
            {
                skills.push(skill);
            }
            Err(error) if single => return Err(error),
            _ => result.refused.push(
                folder
                    .file_name()
                    .map(|name| name.to_string_lossy().into_owned())
                    .unwrap_or_default(),
            ),
        }
    }
    Ok((skills, result))
}

fn already_there(database: &Database, skills: &[SkillFolder]) -> CommandResult<Vec<String>> {
    database.with_connection(|connection| {
        let mut names = Vec::new();
        for skill in skills {
            if find_id(connection, &skill.name)?.is_some() {
                names.push(skill.name.clone());
            }
        }
        Ok(names)
    })
}

fn store_folders(
    database: &Database,
    skills: &[SkillFolder],
    mut result: SkillImport,
) -> CommandResult<SkillImport> {
    database.with_immediate_transaction(|transaction| {
        for skill in skills {
            result.skipped_files += skill.skipped;
            if store_folder(transaction, skill)? {
                result.replaced.push(skill.name.clone());
            } else {
                result.added.push(skill.name.clone());
            }
        }
        Ok(())
    })?;
    Ok(result)
}

fn list(connection: &Connection) -> CommandResult<Vec<Skill>> {
    let mut files: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();
    let mut statement =
        connection.prepare("SELECT skill_id, path FROM skill_files ORDER BY path")?;
    for row in statement.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))? {
        let (id, path): (String, String) = row?;
        files.entry(id).or_default().push(path);
    }
    let mut statement = connection.prepare(
        "SELECT id, name, description, enabled, updated_at FROM skills ORDER BY name, id",
    )?;
    let skills = statement
        .query_map([], |row| {
            let id: String = row.get(0)?;
            Ok(Skill {
                files: files.remove(&id).unwrap_or_default(),
                id,
                name: row.get(1)?,
                description: row.get(2)?,
                enabled: row.get(3)?,
                updated_at: row.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(skills)
}

fn save(database: &Database, input: SkillInput) -> CommandResult<()> {
    let (name, description) = check(&input.name, &input.description, &input.instructions)?;
    database.with_immediate_transaction(|transaction| {
        if find_id(transaction, &name)?.is_some_and(|id| Some(&id) != input.id.as_ref()) {
            return Err(CommandError::new(
                "skill_name_taken",
                "Another skill already has this name.",
            ));
        }
        let now = now_millis();
        let Some(id) = &input.id else {
            transaction.execute(
                "INSERT INTO skills
                    (id, name, description, instructions, enabled, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)",
                params![
                    new_id(transaction)?,
                    name,
                    description,
                    input.instructions,
                    now
                ],
            )?;
            return Ok(());
        };
        let changed = transaction.execute(
            "UPDATE skills SET name = ?2, description = ?3, instructions = ?4, updated_at = ?5
             WHERE id = ?1",
            params![id, name, description, input.instructions, now],
        )?;
        if changed == 0 {
            return Err(not_found());
        }
        Ok(())
    })
}

/// What the `read_skill` tool answers: the instructions, or one file of the skill.
pub(crate) fn read_for_model(
    connection: &Connection,
    name: &str,
    file: Option<&str>,
    start: usize,
) -> CommandResult<String> {
    let found: Option<(String, String)> = connection
        .query_row(
            "SELECT id, instructions FROM skills WHERE name = ?1 AND enabled = 1",
            params![name.trim()],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    let (id, instructions) = found.ok_or_else(|| {
        CommandError::new(
            "skill_not_found",
            "There is no enabled skill with this name.",
        )
    })?;
    let mut statement =
        connection.prepare("SELECT path FROM skill_files WHERE skill_id = ?1 ORDER BY path")?;
    let files: Vec<String> = statement
        .query_map(params![id], |row| row.get(0))?
        .collect::<Result<_, _>>()?;
    let text = match file.map(|file| file.trim().trim_start_matches("./").replace('\\', "/")) {
        None => instructions,
        Some(file) if file.is_empty() || file == SKILL_FILE => instructions,
        Some(file) => connection
            .query_row(
                "SELECT content FROM skill_files WHERE skill_id = ?1 AND path = ?2",
                params![id, file],
                |row| row.get(0),
            )
            .optional()?
            .ok_or_else(|| {
                CommandError::new(
                    "skill_file_not_found",
                    format!(
                        "The skill has no such file. Its files: {}",
                        files.join(", ")
                    ),
                )
            })?,
    };
    let total = text.chars().count();
    let mut part: String = text.chars().skip(start).take(READ_CHARS).collect();
    let end = (start + READ_CHARS).min(total);
    if end < total {
        part.push_str(&format!(
            "\n[Characters {start}-{end} of {total}. Read on with \"start\": {end}.]"
        ));
    }
    if file.is_none() && start == 0 && !files.is_empty() {
        part.push_str(&format!(
            "\n[Files of this skill, readable with read_skill: {}]",
            files.join(", ")
        ));
    }
    Ok(part)
}

#[tauri::command]
pub fn list_skills(state: tauri::State<'_, crate::AppState>) -> CommandResult<Vec<Skill>> {
    state.db.with_connection(list)
}

#[tauri::command]
pub fn get_skill_instructions(
    state: tauri::State<'_, crate::AppState>,
    id: String,
) -> CommandResult<String> {
    state.db.with_connection(|connection| {
        connection
            .query_row(
                "SELECT instructions FROM skills WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()?
            .ok_or_else(not_found)
    })
}

#[tauri::command]
pub fn save_skill(
    state: tauri::State<'_, crate::AppState>,
    input: SkillInput,
) -> CommandResult<()> {
    save(&state.db, input)
}

#[tauri::command]
pub async fn import_skills(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, crate::AppState>,
) -> CommandResult<Option<SkillImport>> {
    let Some(folder) = crate::native_dialog::pick_skill_folder(&window).await? else {
        return Ok(None);
    };
    let (mut skills, result) = read_folders(&folder)?;
    let old = already_there(&state.db, &skills)?;
    if !old.is_empty() {
        match crate::native_dialog::confirm_skill_replacement(&window, &old).await {
            Ok(()) => {}
            Err(error) if error.code == "approval_declined" => {
                skills.retain(|skill| !old.contains(&skill.name));
            }
            Err(error) => return Err(error),
        }
    }
    store_folders(&state.db, &skills, result).map(Some)
}

#[tauri::command]
pub fn set_skill_enabled(
    state: tauri::State<'_, crate::AppState>,
    id: String,
    enabled: bool,
) -> CommandResult<()> {
    state.db.with_connection(|connection| {
        match connection.execute(
            "UPDATE skills SET enabled = ?2 WHERE id = ?1",
            params![id, enabled],
        )? {
            0 => Err(not_found()),
            _ => Ok(()),
        }
    })
}

#[tauri::command]
pub fn remove_skill(state: tauri::State<'_, crate::AppState>, id: String) -> CommandResult<()> {
    state.db.with_connection(|connection| {
        connection.execute("DELETE FROM skills WHERE id = ?1", params![id])?;
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn import(database: &Database, folder: &Path) -> CommandResult<SkillImport> {
        let (skills, result) = read_folders(folder)?;
        store_folders(database, &skills, result)
    }

    fn write(folder: &Path, path: &str, content: &[u8]) {
        let path = folder.join(path);
        fs::create_dir_all(path.parent().expect("parent")).expect("folder");
        fs::write(path, content).expect("file");
    }

    #[test]
    fn reads_the_front_matter_of_common_skills() {
        let (fields, body) = split_front_matter(
            "---\r\nname: \"pdf\"\r\ndescription: >\r\n  Fill in forms:\r\n  and merge files\r\nlicense: MIT\r\n---\r\n\r\n# PDF\r\n---\r\n",
        );
        assert_eq!(fields[0], ("name".to_string(), "pdf".to_string()));
        assert_eq!(fields[1].1, "Fill in forms: and merge files");
        assert_eq!(body, "\n# PDF\n---\n");
        assert_eq!(split_front_matter("# Only text").1, "# Only text");
    }

    #[test]
    fn imports_a_skill_with_its_text_files_only() {
        let database = Database::open_in_memory().expect("database");
        let folder = tempfile::tempdir().expect("folder");
        write(
            folder.path(),
            "SKILL.md",
            b"---\nname: review\ndescription: Use for reviews.\n---\nLook twice.",
        );
        write(folder.path(), "notes/list.md", b"- one");
        write(folder.path(), ".env", b"KEY=1");
        write(folder.path(), "keys/id_rsa", b"private");
        write(folder.path(), "logo.png", &[0, 159, 146, 150]);

        let first = import(&database, folder.path()).expect("import");
        assert_eq!(first.added, ["review"]);
        assert_eq!(first.skipped_files, 2);
        let (skills, _) = read_folders(folder.path()).expect("read");
        assert_eq!(
            already_there(&database, &skills).expect("names"),
            ["review"]
        );
        let again = import(&database, folder.path()).expect("import again");
        assert_eq!(again.replaced, ["review"]);

        database
            .with_connection(|connection| {
                let skills = list(connection)?;
                assert_eq!(skills.len(), 1);
                assert_eq!(skills[0].files, ["notes/list.md"]);
                let text = read_for_model(connection, "review", None, 0)?;
                assert!(text.starts_with("Look twice."));
                assert!(text.contains("notes/list.md"));
                let file = read_for_model(connection, "review", Some("./notes/list.md"), 0)?;
                assert_eq!(file, "- one");
                for file in [".env", "../secret", "keys/id_rsa"] {
                    let error =
                        read_for_model(connection, "review", Some(file), 0).expect_err(file);
                    assert_eq!(error.code, "skill_file_not_found");
                }
                connection.execute("UPDATE skills SET enabled = 0", [])?;
                assert!(read_for_model(connection, "review", None, 0).is_err());
                Ok(())
            })
            .expect("read");
    }

    #[test]
    fn imports_a_folder_of_skills_and_names_the_bad_ones() {
        let database = Database::open_in_memory().expect("database");
        let folder = tempfile::tempdir().expect("folder");
        write(
            folder.path(),
            "good/SKILL.md",
            b"---\ndescription: Good.\n---\nDo it.",
        );
        write(folder.path(), "bad/SKILL.md", b"No description here");
        write(
            folder.path(),
            "twin/SKILL.md",
            b"---\nname: Good\ndescription: Other.\n---\nDo that.",
        );
        let result = import(&database, folder.path()).expect("import");
        assert_eq!(result.added, ["good"]);
        assert_eq!(result.refused, ["bad", "twin"]);
        let empty = tempfile::tempdir().expect("folder");
        assert_eq!(
            import(&database, empty.path()).expect_err("empty").code,
            "skill_folder_empty"
        );
    }

    #[test]
    fn a_long_skill_is_read_in_parts_and_a_name_is_used_once() {
        let database = Database::open_in_memory().expect("database");
        let input = |name: &str| SkillInput {
            id: None,
            name: name.to_string(),
            description: "Long".to_string(),
            instructions: "я".repeat(READ_CHARS + 5),
        };
        save(&database, input("long")).expect("save");
        assert_eq!(
            save(&database, input(" long ")).expect_err("taken").code,
            "skill_name_taken"
        );
        assert_eq!(
            save(&database, input("")).expect_err("no name").code,
            "invalid_skill"
        );
        database
            .with_connection(|connection| {
                assert!(
                    read_for_model(connection, "long", None, 0)?
                        .contains(&format!("\"start\": {READ_CHARS}"))
                );
                assert_eq!(
                    read_for_model(connection, "long", None, READ_CHARS)?,
                    "яяяяя"
                );
                Ok(())
            })
            .expect("read");
    }
}
