//! The MCP servers that the person added. The database holds what is needed to reach a server and the
//! names of its secrets. The values are only in the credential vault of the operating system.

use crate::ai::config::ensure_key_transport;
use crate::command_policy::{is_shell_program, launches_shell};
use crate::db::{Database, now_millis};
use crate::error::{CommandError, CommandResult};
use crate::mcp_client::{McpEndpoint, McpRuntime, McpServerConfig, McpTool};
use crate::native_dialog::{ServerApproval, confirm_mcp_server};
use crate::process::validate_arguments;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;
use url::Url;
use uuid::Uuid;

const VAULT_SERVICE: &str = "ai.kloster.studio";
const MAX_SERVERS: i64 = 50;
const MAX_NAME_CHARS: usize = 64;
const MAX_SECRETS: usize = 30;
const MAX_SECRET_BYTES: usize = 8192;
const MAX_COMMAND_CHARS: usize = 1_000;
const MAX_ADDRESS_CHARS: usize = 2_000;
const MAX_CALL_CHARS: usize = 100_000;
const MAX_DESCRIPTION_CHARS: usize = 20_000;

/// Headers that belong to the connection itself.
const RESERVED_HEADERS: &[&str] = &[
    "accept",
    "connection",
    "content-length",
    "content-type",
    "host",
    "mcp-protocol-version",
    "mcp-session-id",
    "transfer-encoding",
];

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct McpServer {
    pub id: String,
    pub name: String,
    /// The program of a local server. Empty for an address.
    pub command: String,
    pub arguments: Vec<String>,
    /// The address of a remote server. Empty for a program.
    pub url: String,
    pub secret_names: Vec<String>,
    pub enabled: bool,
    pub tools: Vec<McpTool>,
    pub checked_at: Option<i64>,
}

/// A typed value, or no value to keep the saved one. It has no `Debug`, because it holds a secret.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SecretInput {
    pub name: String,
    pub value: Option<String>,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpServerInput {
    pub id: Option<String>,
    pub name: String,
    #[serde(default)]
    pub command: String,
    #[serde(default)]
    pub arguments: Vec<String>,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub secrets: Vec<SecretInput>,
}

fn invalid(message: impl Into<String>) -> CommandError {
    CommandError::new("invalid_mcp_server", message)
}

fn not_found() -> CommandError {
    CommandError::new("mcp_server_not_found", "The MCP server no longer exists.")
}

fn vault_error() -> CommandError {
    CommandError::new(
        "vault_error",
        "The operating system credential vault is unavailable.",
    )
}

fn vault_entry(server: &str, name: &str) -> CommandResult<keyring::Entry> {
    keyring::Entry::new(VAULT_SERVICE, &format!("mcp:{server}:{name}")).map_err(|_| vault_error())
}

fn save_secret(server: &str, name: &str, value: &str) -> CommandResult<()> {
    vault_entry(server, name)?
        .set_password(value)
        .map_err(|error| match error {
            keyring::Error::TooLong(..) => {
                invalid("A value is too long for the password vault of this computer.")
            }
            _ => vault_error(),
        })
}

fn read_secret(server: &str, name: &str) -> CommandResult<String> {
    vault_entry(server, name)?
        .get_password()
        .map_err(|error| match error {
            keyring::Error::NoEntry => CommandError::new(
                "mcp_secret_missing",
                format!("The value of {name} is not in the password vault. Enter it again."),
            ),
            _ => vault_error(),
        })
}

fn delete_secret(server: &str, name: &str) -> CommandResult<()> {
    match vault_entry(server, name)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err(vault_error()),
    }
}

/// `cmd /c npx …` is how other apps start such servers on Windows. Kloster needs no shell for it.
fn without_shell(command: String, arguments: Vec<String>) -> (String, Vec<String>) {
    let shell = matches!(command.to_lowercase().as_str(), "cmd" | "cmd.exe");
    match arguments.as_slice() {
        [flag, program, rest @ ..] if shell && flag.eq_ignore_ascii_case("/c") => {
            (program.clone(), rest.to_vec())
        }
        _ => (command, arguments),
    }
}

fn check_name(name: &str) -> CommandResult<()> {
    let allowed = |character: char| character.is_alphanumeric() || " ._-".contains(character);
    if name.is_empty() || name.chars().count() > MAX_NAME_CHARS || !name.chars().all(allowed) {
        return Err(invalid(
            "The name can have up to 64 letters, digits, spaces, dots, and dashes.",
        ));
    }
    Ok(())
}

fn check_program(command: &str, arguments: &[String]) -> CommandResult<()> {
    if command.is_empty()
        || command.chars().count() > MAX_COMMAND_CHARS
        || command.chars().any(char::is_control)
    {
        return Err(invalid("Enter the program that starts the server."));
    }
    if command.contains(['/', '\\']) && !Path::new(command).is_absolute() {
        return Err(invalid(
            "Enter the name of a program or its full path, not a part of a path.",
        ));
    }
    let file = command.rsplit(['/', '\\']).next().unwrap_or(command);
    if is_shell_program(file) || launches_shell(command, arguments) {
        return Err(invalid(
            "A shell such as cmd, bash, or PowerShell cannot be a server. Enter the program itself.",
        ));
    }
    validate_arguments(arguments).map_err(|error| invalid(error.message))
}

fn check_address(raw: &str, has_secrets: bool) -> CommandResult<()> {
    let wrong = |message: &str| Err(CommandError::new("invalid_mcp_address", message));
    let Ok(url) = Url::parse(raw) else {
        return wrong("The address must look like https://example.com/mcp.");
    };
    if raw.chars().count() > MAX_ADDRESS_CHARS
        || !matches!(url.scheme(), "http" | "https")
        || url.host_str().is_none()
        || url.fragment().is_some()
    {
        return wrong("The address must look like https://example.com/mcp.");
    }
    let secret_query = url.query_pairs().any(|(name, _)| {
        let name = name.to_lowercase();
        ["key", "token", "secret", "password", "auth"]
            .iter()
            .any(|word| name.contains(word))
    });
    if secret_query || !url.username().is_empty() || url.password().is_some() {
        return wrong("Do not put a key or password into the address. Add it as a header.");
    }
    let mut origin = url.clone();
    origin.set_query(None);
    crate::ai::config::normalize_base_url(origin.as_str())
        .map_err(|error| CommandError::new("invalid_mcp_address", error.message))?;
    ensure_key_transport(raw, has_secrets)
}

/// These put foreign code into a program or decide which program starts. The system dialog shows
/// only their names, so the person could not see what they do.
fn changes_the_program(variable: &str) -> bool {
    ["ld_", "dyld_", "npm_config_"]
        .iter()
        .any(|start| variable.starts_with(start))
        || matches!(
            variable,
            "comspec"
                | "path"
                | "pathext"
                | "node_options"
                | "node_path"
                | "pythonpath"
                | "pythonhome"
                | "pythonstartup"
                | "perl5opt"
                | "perl5lib"
                | "rubyopt"
                | "rubylib"
                | "java_tool_options"
                | "jdk_java_options"
                | "bash_env"
        )
}

fn check_secrets(secrets: &[SecretInput], program: bool) -> CommandResult<()> {
    if secrets.len() > MAX_SECRETS {
        return Err(invalid("A server can have at most 30 values."));
    }
    let mut seen = HashSet::new();
    for SecretInput { name, value } in secrets {
        let lower = name.to_lowercase();
        let good = if program {
            let mut characters = name.chars();
            characters
                .next()
                .is_some_and(|first| first.is_ascii_alphabetic() || first == '_')
                && characters.all(|next| next.is_ascii_alphanumeric() || next == '_')
                && !changes_the_program(&lower)
        } else {
            reqwest::header::HeaderName::from_bytes(name.as_bytes()).is_ok()
                && !RESERVED_HEADERS.contains(&lower.as_str())
        };
        if !good || name.len() > 128 {
            return Err(invalid(format!("The name \"{name}\" cannot be used.")));
        }
        if !seen.insert(lower) {
            return Err(invalid(format!("The name {name} is there twice.")));
        }
        if let Some(value) = value
            && (value.is_empty()
                || value.len() > MAX_SECRET_BYTES
                || value.contains(['\0', '\r', '\n'])
                || (!program && reqwest::header::HeaderValue::from_str(value).is_err()))
        {
            return Err(invalid(format!("The value of {name} cannot be used.")));
        }
    }
    Ok(())
}

const SELECT: &str = "SELECT id, name, command, arguments_json, url, secret_names_json, enabled,
        tools_json, checked_at
 FROM mcp_servers";

fn from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<McpServer> {
    let list = |index: usize| -> rusqlite::Result<Vec<String>> {
        Ok(serde_json::from_str(&row.get::<_, String>(index)?).unwrap_or_default())
    };
    Ok(McpServer {
        id: row.get(0)?,
        name: row.get(1)?,
        command: row.get(2)?,
        arguments: list(3)?,
        url: row.get(4)?,
        secret_names: list(5)?,
        enabled: row.get(6)?,
        tools: serde_json::from_str(&row.get::<_, String>(7)?).unwrap_or_default(),
        checked_at: row.get(8)?,
    })
}

fn list(connection: &Connection) -> CommandResult<Vec<McpServer>> {
    let mut statement = connection.prepare(&format!("{SELECT} ORDER BY name, id"))?;
    let servers = statement
        .query_map([], from_row)?
        .collect::<Result<_, _>>()?;
    Ok(servers)
}

fn find(connection: &Connection, id: &str) -> CommandResult<McpServer> {
    connection
        .query_row(&format!("{SELECT} WHERE id = ?1"), params![id], from_row)
        .optional()?
        .ok_or_else(not_found)
}

/// Everything needed to connect, with the secrets from the vault.
pub(crate) fn load_config(
    database: &Database,
    runtime: &McpRuntime,
    id: &str,
) -> CommandResult<McpServerConfig> {
    let epoch = runtime.epoch(id);
    let server = database.with_connection(|connection| find(connection, id))?;
    if !server.enabled {
        return Err(CommandError::new(
            "mcp_server_disabled",
            "The MCP server is turned off in the settings.",
        ));
    }
    config_of(&server, epoch)
}

fn config_of(server: &McpServer, epoch: u64) -> CommandResult<McpServerConfig> {
    let secrets = server
        .secret_names
        .iter()
        .map(|name| Ok((name.clone(), read_secret(&server.id, name)?)))
        .collect::<CommandResult<_>>()?;
    Ok(McpServerConfig {
        id: server.id.clone(),
        endpoint: if server.url.is_empty() {
            McpEndpoint::Program {
                command: server.command.clone(),
                arguments: server.arguments.clone(),
            }
        } else {
            McpEndpoint::Address(server.url.clone())
        },
        secrets,
        epoch,
    })
}

struct Checked {
    server: McpServer,
    old: Option<McpServer>,
    secrets: Vec<SecretInput>,
}

fn check_input(database: &Database, input: McpServerInput) -> CommandResult<Checked> {
    let name = input.name.split_whitespace().collect::<Vec<_>>().join(" ");
    let url = input.url.trim().to_string();
    let (command, arguments) = without_shell(input.command.trim().to_string(), input.arguments);
    let program = url.is_empty();
    check_name(&name)?;
    check_secrets(&input.secrets, program)?;
    if program {
        check_program(&command, &arguments)?;
    } else {
        check_address(&url, !input.secrets.is_empty())?;
    }

    let old = database.with_connection(|connection| {
        let taken: Option<String> = connection
            .query_row(
                "SELECT id FROM mcp_servers WHERE name = ?1",
                params![name],
                |row| row.get(0),
            )
            .optional()?;
        if taken.is_some() && taken != input.id {
            return Err(CommandError::new(
                "mcp_name_taken",
                "Another MCP server already has this name.",
            ));
        }
        let count: i64 =
            connection.query_row("SELECT COUNT(*) FROM mcp_servers", [], |row| row.get(0))?;
        match &input.id {
            Some(id) => find(connection, id).map(Some),
            None if count >= MAX_SERVERS => Err(invalid("There are already 50 servers.")),
            None => Ok(None),
        }
    })?;

    // A saved secret belongs to the place it was typed for.
    let same_place = old.as_ref().is_some_and(|old| {
        old.url == url && old.url.is_empty() == program && (!program || old.command == command)
    });
    for secret in input.secrets.iter().filter(|secret| secret.value.is_none()) {
        let saved = old
            .as_ref()
            .is_some_and(|old| old.secret_names.contains(&secret.name));
        if !saved || !same_place {
            return Err(CommandError::new(
                "mcp_secret_missing",
                format!("Enter the value of {}.", secret.name),
            ));
        }
    }

    Ok(Checked {
        server: McpServer {
            id: input.id.unwrap_or_else(|| Uuid::new_v4().to_string()),
            name,
            command: if program { command } else { String::new() },
            arguments: if program { arguments } else { Vec::new() },
            url,
            secret_names: input
                .secrets
                .iter()
                .map(|secret| secret.name.clone())
                .collect(),
            enabled: old.as_ref().is_none_or(|old| old.enabled),
            tools: Vec::new(),
            checked_at: None,
        },
        old,
        secrets: input.secrets,
    })
}

/// Whether something changed that decides which code runs on this computer, or what it gets.
fn needs_approval(checked: &Checked) -> bool {
    let new = &checked.server;
    new.url.is_empty()
        && (checked.secrets.iter().any(|secret| secret.value.is_some())
            || checked.old.as_ref().is_none_or(|old| {
                old.command != new.command
                    || old.arguments != new.arguments
                    || old.secret_names != new.secret_names
            }))
}

fn store(database: &Database, checked: &Checked) -> CommandResult<()> {
    let server = &checked.server;
    for secret in &checked.secrets {
        if let Some(value) = &secret.value {
            save_secret(&server.id, &secret.name, value)?;
        }
    }
    let now = now_millis();
    database.with_connection(|connection| {
        connection.execute(
            "INSERT INTO mcp_servers (id, name, command, arguments_json, url, secret_names_json,
                enabled, tools_json, checked_at, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, '[]', NULL, ?8, ?8)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, command = excluded.command,
                arguments_json = excluded.arguments_json, url = excluded.url,
                secret_names_json = excluded.secret_names_json, updated_at = excluded.updated_at",
            params![
                server.id,
                server.name,
                server.command,
                serde_json::to_string(&server.arguments)?,
                server.url,
                serde_json::to_string(&server.secret_names)?,
                server.enabled,
                now
            ],
        )?;
        Ok(())
    })?;
    let gone = checked
        .old
        .iter()
        .flat_map(|old| &old.secret_names)
        .filter(|name| {
            !server.secret_names.iter().any(|new| {
                // The vault of Windows does not tell `key` from `KEY`.
                new == *name || (cfg!(windows) && new.eq_ignore_ascii_case(name))
            })
        });
    for name in gone {
        delete_secret(&server.id, name)?;
    }
    Ok(())
}

/// Connects and remembers the tools. Tasks see this list without starting the server.
fn refresh(database: &Database, runtime: &McpRuntime, id: &str) -> CommandResult<McpServer> {
    let epoch = runtime.epoch(id);
    let server = database.with_connection(|connection| find(connection, id))?;
    let result =
        config_of(&server, epoch).and_then(|config| runtime.check(&config, server.enabled));
    let tools = match &result {
        Ok(tools) => serde_json::to_string(tools)?,
        Err(_) => "[]".to_string(),
    };
    let checked_at = result.is_ok().then(now_millis);
    let current = database.with_connection(|connection| {
        // The answer belongs to the old settings when they were changed meanwhile.
        let current = runtime.epoch(id) == epoch;
        if current {
            connection.execute(
                "UPDATE mcp_servers SET tools_json = ?2, checked_at = ?3 WHERE id = ?1",
                params![id, tools, checked_at],
            )?;
        }
        Ok(current)
    })?;
    if !current {
        return database.with_connection(|connection| find(connection, id));
    }
    result?;
    database.with_connection(|connection| find(connection, id))
}

/// A tool call that the model proposed, checked against the servers that are turned on.
#[derive(Debug, Clone)]
pub(crate) struct McpCall {
    pub(crate) server_id: String,
    pub(crate) server: String,
    pub(crate) tool: String,
    pub(crate) arguments: String,
}

fn enabled_server(connection: &Connection, name: &str) -> CommandResult<McpServer> {
    let mut servers = list(connection)?;
    servers.retain(|server| server.enabled);
    let found = servers
        .iter()
        .position(|server| server.name.eq_ignore_ascii_case(name.trim()));
    match found {
        Some(index) => Ok(servers.swap_remove(index)),
        None => Err(CommandError::new(
            "mcp_server_not_found",
            format!(
                "No MCP server with this name is turned on. Available: {}",
                servers
                    .iter()
                    .map(|server| server.name.as_str())
                    .collect::<Vec<_>>()
                    .join(", ")
            ),
        )),
    }
}

fn known_tool<'a>(server: &'a McpServer, name: &str) -> CommandResult<&'a McpTool> {
    server
        .tools
        .iter()
        .find(|tool| tool.name == name)
        .ok_or_else(|| {
            let names: Vec<_> = server.tools.iter().map(|tool| tool.name.as_str()).collect();
            CommandError::new(
                "mcp_tool_not_found",
                format!(
                    "The MCP server {} has no such tool. Its tools: {}",
                    server.name,
                    names.join(", ")
                ),
            )
        })
}

/// Models that cannot send a free object send it as text.
pub(crate) fn call_arguments(value: Option<&Value>) -> CommandResult<Map<String, Value>> {
    let wrong = || {
        CommandError::new(
            "invalid_tool_arguments",
            "\"arguments\" must be a JSON object, or a string that holds one.",
        )
    };
    match value {
        None | Some(Value::Null) => Ok(Map::new()),
        Some(Value::Object(object)) => Ok(object.clone()),
        Some(Value::String(text)) if text.trim().is_empty() => Ok(Map::new()),
        Some(Value::String(text)) => serde_json::from_str(text).map_err(|_| wrong()),
        Some(_) => Err(wrong()),
    }
}

pub(crate) fn prepare_call(
    connection: &Connection,
    server: &str,
    tool: &str,
    arguments: Option<&Value>,
) -> CommandResult<McpCall> {
    let server = enabled_server(connection, server)?;
    let tool = known_tool(&server, tool)?.name.clone();
    let arguments = Value::Object(call_arguments(arguments)?).to_string();
    if arguments.chars().count() > MAX_CALL_CHARS {
        return Err(CommandError::new(
            "invalid_tool_arguments",
            "The arguments are too large.",
        ));
    }
    Ok(McpCall {
        server_id: server.id,
        server: server.name,
        tool,
        arguments,
    })
}

/// What the `describe_mcp_tool` tool answers. It comes from the saved list and starts nothing.
pub(crate) fn describe_for_model(
    connection: &Connection,
    server: &str,
    tool: &str,
) -> CommandResult<String> {
    let server = enabled_server(connection, server)?;
    let tool = known_tool(&server, tool)?;
    let text = json!({
        "server": server.name,
        "tool": tool.name,
        "description": tool.description,
        "arguments": tool.input_schema,
    })
    .to_string();
    Ok(text.chars().take(MAX_DESCRIPTION_CHARS).collect())
}

async fn in_background<T: Send + 'static>(
    work: impl FnOnce() -> CommandResult<T> + Send + 'static,
) -> CommandResult<T> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|_| CommandError::new("mcp_connect_failed", "The MCP connection stopped."))?
}

#[tauri::command]
pub fn list_mcp_servers(state: tauri::State<'_, crate::AppState>) -> CommandResult<Vec<McpServer>> {
    state.db.with_connection(list)
}

/// Saves the server. A program that runs on this computer is shown in a system dialog first.
#[tauri::command]
pub async fn save_mcp_server(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, crate::AppState>,
    input: McpServerInput,
) -> CommandResult<McpServer> {
    let database = Arc::clone(&state.db);
    let runtime = state.mcp();
    let checked = check_input(&database, input)?;
    if needs_approval(&checked) {
        confirm_mcp_server(
            &window,
            ServerApproval {
                command: &checked.server.command,
                arguments: &checked.server.arguments,
                variables: &checked.server.secret_names,
            },
        )
        .await?;
    }
    in_background(move || {
        store(&database, &checked)?;
        runtime.forget(&checked.server.id);
        database.with_connection(|connection| {
            // The tools of the old place say nothing about the new one.
            connection.execute(
                "UPDATE mcp_servers SET tools_json = '[]', checked_at = NULL WHERE id = ?1",
                params![checked.server.id],
            )?;
            find(connection, &checked.server.id)
        })
    })
    .await
}

#[tauri::command]
pub async fn check_mcp_server(
    state: tauri::State<'_, crate::AppState>,
    id: String,
) -> CommandResult<McpServer> {
    let database = Arc::clone(&state.db);
    let runtime = state.mcp();
    in_background(move || refresh(&database, &runtime, &id)).await
}

#[tauri::command]
pub async fn set_mcp_server_enabled(
    state: tauri::State<'_, crate::AppState>,
    id: String,
    enabled: bool,
) -> CommandResult<()> {
    let database = Arc::clone(&state.db);
    let runtime = state.mcp();
    in_background(move || {
        let changed = database.with_connection(|connection| {
            Ok(connection.execute(
                "UPDATE mcp_servers SET enabled = ?2 WHERE id = ?1",
                params![id, enabled],
            )?)
        })?;
        if !enabled {
            runtime.forget(&id);
        }
        if changed == 0 {
            Err(not_found())
        } else {
            Ok(())
        }
    })
    .await
}

#[tauri::command]
pub async fn remove_mcp_server(
    state: tauri::State<'_, crate::AppState>,
    id: String,
) -> CommandResult<()> {
    let database = Arc::clone(&state.db);
    let runtime = state.mcp();
    in_background(move || {
        let server = database.with_connection(|connection| find(connection, &id))?;
        runtime.forget(&id);
        // The secrets go first, so that a failure leaves the server in the list to try again.
        for name in &server.secret_names {
            delete_secret(&id, name)?;
        }
        database.with_connection(|connection| {
            connection.execute("DELETE FROM mcp_servers WHERE id = ?1", params![id])?;
            Ok(())
        })
    })
    .await
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    fn input(command: &str, arguments: &[&str]) -> McpServerInput {
        McpServerInput {
            id: None,
            name: "files".to_string(),
            command: command.to_string(),
            arguments: arguments.iter().map(|value| value.to_string()).collect(),
            url: String::new(),
            secrets: Vec::new(),
        }
    }

    fn address(url: &str, secrets: &[(&str, Option<&str>)]) -> McpServerInput {
        McpServerInput {
            url: url.to_string(),
            secrets: secrets
                .iter()
                .map(|(name, value)| SecretInput {
                    name: name.to_string(),
                    value: value.map(str::to_string),
                })
                .collect(),
            ..input("", &[])
        }
    }

    fn refusal(database: &Database, input: McpServerInput) -> String {
        check_input(database, input).err().expect("refused").code
    }

    /// Adds a server without a dialog, as if the person had allowed it, and reads its tools.
    pub(crate) fn add_for_test(
        database: &Database,
        runtime: &McpRuntime,
        name: &str,
        endpoint: McpEndpoint,
    ) -> McpServer {
        let mut input = match endpoint {
            McpEndpoint::Program { command, arguments } => McpServerInput {
                command,
                arguments,
                ..input("", &[])
            },
            McpEndpoint::Address(url) => address(&url, &[]),
        };
        input.name = name.to_string();
        let checked = check_input(database, input).expect("input");
        store(database, &checked).expect("store");
        refresh(database, runtime, &checked.server.id).expect("tools")
    }

    #[test]
    fn a_program_is_shown_before_it_is_saved_and_a_shell_is_refused() {
        let database = Database::open_in_memory().expect("database");
        let checked =
            check_input(&database, input("cmd", &["/c", "npx", "-y", "files"])).expect("npx");
        assert_eq!(checked.server.command, "npx");
        assert_eq!(checked.server.arguments, ["-y", "files"]);
        assert!(needs_approval(&checked));
        store(&database, &checked).expect("store");

        let mut same = input("npx", &["-y", "files"]);
        same.id = Some(checked.server.id.clone());
        same.name = "Files 2".to_string();
        assert!(!needs_approval(
            &check_input(&database, same.clone()).expect("same")
        ));
        same.arguments.push("C:/".to_string());
        assert!(needs_approval(
            &check_input(&database, same).expect("changed")
        ));

        assert_eq!(refusal(&database, input("npx", &[])), "mcp_name_taken");
        for command in [
            "cmd",
            "bash",
            "powershell.exe",
            "C:\\Windows\\System32\\cmd.exe",
            "",
            "bin/server",
        ] {
            let mut input = input(command, &["-c", "x"]);
            input.name = "other".to_string();
            assert_eq!(refusal(&database, input), "invalid_mcp_server", "{command}");
        }
    }

    #[test]
    fn an_address_keeps_keys_out_of_the_database_and_off_open_networks() {
        let database = Database::open_in_memory().expect("database");
        let key = [("Authorization", Some("Bearer x"))];
        assert!(check_input(&database, address("https://a.example/mcp?project=1", &key)).is_ok());
        assert!(check_input(&database, address("http://localhost:3000/mcp", &key)).is_ok());
        for (url, code) in [
            ("https://a.example/mcp?api_key=1", "invalid_mcp_address"),
            ("https://me:pass@a.example/mcp", "invalid_mcp_address"),
            ("http://a.example/mcp", "invalid_mcp_address"),
            ("http://192.168.1.5/mcp", "insecure_endpoint"),
            ("file:///etc/passwd", "invalid_mcp_address"),
            ("a.example", "invalid_mcp_address"),
        ] {
            assert_eq!(refusal(&database, address(url, &key)), code, "{url}");
        }
        let mut program = input("npx", &["-y", "files"]);
        program.secrets = address("", &[("NODE_OPTIONS", Some("--require evil.js"))]).secrets;
        assert_eq!(refusal(&database, program), "invalid_mcp_server");
        assert_eq!(
            refusal(&database, input("npx", &["x"; 65])),
            "invalid_mcp_server"
        );
        for secrets in [
            [("Host", Some("x"))],
            [("Bad Name", Some("x"))],
            [("X-Key", Some("a\nb"))],
        ] {
            assert_eq!(
                refusal(&database, address("https://a.example/mcp", &secrets)),
                "invalid_mcp_server"
            );
        }
    }

    #[test]
    fn a_saved_secret_does_not_move_to_another_address() {
        let database = Database::open_in_memory().expect("database");
        database
            .with_connection(|connection| {
                connection.execute(
                    "INSERT INTO mcp_servers (id, name, command, arguments_json, url,
                        secret_names_json, enabled, tools_json, created_at, updated_at)
                     VALUES ('one', 'files', '', '[]', 'https://a.example/mcp',
                        '[\"Authorization\"]', 1, '[]', 1, 1)",
                    [],
                )?;
                Ok(())
            })
            .expect("server");
        let keep = |url: &str| {
            let mut input = address(url, &[("Authorization", None)]);
            input.id = Some("one".to_string());
            input
        };
        assert!(check_input(&database, keep("https://a.example/mcp")).is_ok());
        assert_eq!(
            refusal(&database, keep("https://b.example/mcp")),
            "mcp_secret_missing"
        );
    }

    #[test]
    fn calls_are_checked_against_the_tools_that_the_server_has() {
        let database = Database::open_in_memory().expect("database");
        let runtime = McpRuntime::default();
        let folder = tempfile::tempdir().expect("folder");
        let server = add_for_test(
            &database,
            &runtime,
            "Notes",
            crate::mcp_client::tests::fake_program(folder.path(), &[]),
        );
        assert_eq!(server.tools.len(), 2);
        database
            .with_connection(|connection| {
                let call = prepare_call(
                    connection,
                    "notes",
                    "echo",
                    Some(&json!("{\"text\":\"a\"}")),
                )?;
                assert_eq!(call.arguments, "{\"text\":\"a\"}");
                let code = |server: &str, tool: &str, arguments: Value| {
                    prepare_call(connection, server, tool, Some(&arguments))
                        .expect_err("refused")
                        .code
                };
                assert_eq!(code("other", "echo", json!({})), "mcp_server_not_found");
                assert_eq!(code("notes", "drop", json!({})), "mcp_tool_not_found");
                assert_eq!(
                    code("notes", "echo", json!("[1]")),
                    "invalid_tool_arguments"
                );
                assert!(describe_for_model(connection, "notes", "echo")?.contains("Says it back"));
                connection.execute("UPDATE mcp_servers SET enabled = 0", [])?;
                assert_eq!(code("notes", "echo", json!({})), "mcp_server_not_found");
                Ok(())
            })
            .expect("calls");
        assert_eq!(
            load_config(&database, &runtime, &server.id)
                .err()
                .expect("off")
                .code,
            "mcp_server_disabled"
        );
    }
}
