//! A small client for the Model Context Protocol: a program on this computer that speaks JSON lines,
//! or a server that speaks Streamable HTTP. What a server sends is untrusted text.

use crate::ai::sse::SseDecoder;
use crate::error::{CommandError, CommandResult};
use crate::output_redaction::redact_sensitive_output;
use crate::process::build_process;
use crate::process::process_tree::{self, ProcessTreeChild};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::collections::{HashMap, VecDeque};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex, MutexGuard, Weak};
use std::thread;
use std::time::{Duration, Instant};

const PROTOCOL_VERSION: &str = "2025-06-18";
const KNOWN_VERSIONS: &[&str] = &["2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"];
/// `npx` and `uvx` download the server when it starts for the first time.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(120);
const POLL: Duration = Duration::from_millis(50);
const MAX_MESSAGE_BYTES: usize = 4 * 1024 * 1024;
const MAX_TOOL_PAGES: usize = 20;
pub(crate) const MAX_TOOLS: usize = 200;
const MAX_TOOL_NAME_CHARS: usize = 128;
const MAX_DESCRIPTION_CHARS: usize = 4_000;
const MAX_SCHEMA_BYTES: usize = 32 * 1024;
const ERROR_LINES: usize = 12;
const MAX_ERROR_CHARS: usize = 1_000;

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct McpTool {
    pub name: String,
    pub description: String,
    pub input_schema: Value,
}

#[derive(Clone, PartialEq)]
pub(crate) enum McpEndpoint {
    Program {
        command: String,
        arguments: Vec<String>,
    },
    Address(String),
}

/// Holds secrets, so it has no `Debug`.
pub(crate) struct McpServerConfig {
    pub(crate) id: String,
    pub(crate) endpoint: McpEndpoint,
    /// Environment variables of a program, or headers for an address.
    pub(crate) secrets: Vec<(String, String)>,
    /// `McpRuntime::epoch` from before this was read. An older one is out of date.
    pub(crate) epoch: u64,
}

#[derive(Debug, Clone, PartialEq)]
pub(crate) enum McpError {
    /// The server never received the request.
    NotSent(String),
    /// The server answered with an error.
    Refused(String),
    /// The request was sent, and nobody knows what the server did with it.
    Lost(String),
    TimedOut,
    Cancelled,
    /// The server forgot this session and carried out nothing.
    SessionExpired,
}

impl McpError {
    pub(crate) fn message(&self) -> String {
        match self {
            Self::NotSent(message) | Self::Refused(message) | Self::Lost(message) => {
                message.clone()
            }
            Self::TimedOut => "The MCP server did not answer in time.".to_string(),
            Self::Cancelled => "The request to the MCP server was stopped.".to_string(),
            Self::SessionExpired => "The MCP server ended the session.".to_string(),
        }
    }

    pub(crate) fn into_command_error(self) -> CommandError {
        let code = match self {
            Self::TimedOut => "mcp_timeout",
            Self::Cancelled => "run_cancelled",
            _ => "mcp_connect_failed",
        };
        CommandError::new(code, self.message())
    }
}

type Reply = Result<Value, McpError>;

/// The values to hide. `Bearer abc` is also a secret without its first word.
fn secret_values(secrets: &[(String, String)]) -> Vec<String> {
    secrets
        .iter()
        .flat_map(|(_, value)| {
            std::iter::once(value.clone()).chain(value.split(' ').map(str::to_string))
        })
        .collect()
}

/// Removes the saved values themselves, also where they do not look like a secret.
fn without_secrets(text: &str, secrets: &[String]) -> String {
    let mut clean = text.to_string();
    for secret in secrets.iter().filter(|secret| secret.len() >= 6) {
        clean = clean.replace(secret.as_str(), "[REDACTED]");
    }
    redact_sensitive_output(&clean)
}

fn short(text: &str, limit: usize) -> String {
    if text.chars().count() <= limit {
        return text.to_string();
    }
    text.chars().take(limit).chain(['…']).collect()
}

/// Turns one JSON-RPC answer into a result.
fn read_reply(message: &Value) -> Reply {
    if let Some(error) = message.get("error").filter(|error| !error.is_null()) {
        let text = error
            .get("message")
            .and_then(Value::as_str)
            .unwrap_or("The MCP server reported an error.");
        return Err(McpError::Refused(text.to_string()));
    }
    Ok(message.get("result").cloned().unwrap_or(Value::Null))
}

#[derive(Default)]
struct Waiting {
    closed: bool,
    replies: HashMap<u64, Sender<Reply>>,
}

struct ProgramLink {
    process: Arc<Mutex<ProcessTreeChild>>,
    /// A thread of its own writes, so that a server that does not read cannot block the app.
    writer: Sender<String>,
    waiting: Arc<Mutex<Waiting>>,
    errors: Arc<Mutex<VecDeque<String>>>,
}

impl ProgramLink {
    fn start(
        command: &str,
        arguments: &[String],
        secrets: &[(String, String)],
        runtime: &McpRuntime,
    ) -> Result<Self, McpError> {
        let not_started = |message: String| McpError::NotSent(message);
        let folder = home_folder();
        let (mut process, _) = build_process(command, arguments, &folder, 0)
            .map_err(|error| not_started(error.message))?;
        process
            .envs(secrets.iter().map(|(name, value)| (name, value)))
            .stdin(Stdio::piped());
        let mut child = process
            .spawn()
            .map_err(|error| not_started(format!("Could not start the MCP server: {error}")))?;
        let stdin = child.stdin.take();
        let stdout = child.stdout.take();
        let stderr = child.stderr.take();
        let process = Arc::new(Mutex::new(ProcessTreeChild::new(child)));
        if !runtime.keep_track(&process) {
            process_tree::terminate_now(&process);
            return Err(not_started("Kloster is closing.".to_string()));
        }
        let (Some(mut stdin), Some(stdout), Some(stderr)) = (stdin, stdout, stderr) else {
            process_tree::terminate_now(&process);
            return Err(not_started(
                "The MCP server has no input or output.".to_string(),
            ));
        };

        let (writer, lines) = mpsc::channel::<String>();
        thread::spawn(move || {
            for line in lines {
                if stdin
                    .write_all(line.as_bytes())
                    .and_then(|()| stdin.write_all(b"\n"))
                    .and_then(|()| stdin.flush())
                    .is_err()
                {
                    return;
                }
            }
        });

        let errors = Arc::new(Mutex::new(VecDeque::new()));
        let last_errors = Arc::clone(&errors);
        let hidden = secret_values(secrets);
        thread::spawn(move || {
            let mut reader = BufReader::new(stderr);
            while let Some(line) = read_line(&mut reader) {
                let line = without_secrets(String::from_utf8_lossy(&line).trim_end(), &hidden);
                let mut last = lock(&last_errors);
                if last.len() == ERROR_LINES {
                    last.pop_front();
                }
                last.push_back(short(&line, 300));
            }
        });

        let waiting = Arc::new(Mutex::new(Waiting::default()));
        let answers = Arc::clone(&waiting);
        let answer_writer = writer.clone();
        thread::spawn(move || {
            let mut reader = BufReader::new(stdout);
            while let Some(line) = read_line(&mut reader) {
                // Some servers print a greeting. A line that is not a message is skipped.
                if let Ok(message) = serde_json::from_slice::<Value>(&line) {
                    receive(&message, &answers, &answer_writer);
                }
            }
            let mut waiting = lock(&answers);
            waiting.closed = true;
            waiting.replies.clear();
        });

        Ok(Self {
            process,
            writer,
            waiting,
            errors,
        })
    }

    fn send(&self, message: &Value) -> bool {
        self.writer.send(message.to_string()).is_ok()
    }

    fn request(&self, id: u64, message: &Value) -> Result<Receiver<Reply>, McpError> {
        let (sender, receiver) = mpsc::channel();
        {
            let mut waiting = lock(&self.waiting);
            if waiting.closed {
                return Err(McpError::NotSent("The MCP server has stopped.".to_string()));
            }
            waiting.replies.insert(id, sender);
        }
        if !self.send(message) {
            return Err(McpError::NotSent("The MCP server has stopped.".to_string()));
        }
        Ok(receiver)
    }
}

impl Drop for ProgramLink {
    fn drop(&mut self) {
        process_tree::terminate_now(&self.process);
        let _ = process_tree::wait_for_child_exit(
            &self.process,
            Instant::now() + Duration::from_millis(500),
        );
        process_tree::close_process_tree(&self.process);
    }
}

fn home_folder() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)
        .filter(|folder| folder.is_dir())
        .unwrap_or_else(std::env::temp_dir)
}

/// One line without its end. `None` ends the connection: the stream closed, or the line has no end.
fn read_line<R: BufRead>(reader: &mut R) -> Option<Vec<u8>> {
    let mut line = Vec::new();
    let count = reader
        .take(MAX_MESSAGE_BYTES as u64)
        .read_until(b'\n', &mut line)
        .ok()?;
    if count == 0 || (count == MAX_MESSAGE_BYTES && line.last() != Some(&b'\n')) {
        return None;
    }
    Some(line)
}

fn receive(message: &Value, waiting: &Mutex<Waiting>, writer: &Sender<String>) {
    if message.get("method").is_some() {
        if let Some(answer) = answer_to_server(message) {
            let _ = writer.send(answer.to_string());
        }
        return;
    }
    let Some(id) = message.get("id").and_then(Value::as_u64) else {
        return;
    };
    if let Some(sender) = lock(waiting).replies.remove(&id) {
        let _ = sender.send(read_reply(message));
    }
}

/// A server may ask the app something. Kloster offers it nothing beyond an answer to a ping.
fn answer_to_server(message: &Value) -> Option<Value> {
    let id = message.get("id").filter(|id| !id.is_null())?;
    Some(if message["method"] == "ping" {
        json!({ "jsonrpc": "2.0", "id": id, "result": {} })
    } else {
        json!({ "jsonrpc": "2.0", "id": id,
            "error": { "code": -32601, "message": "Not supported by this client." } })
    })
}

#[derive(Clone)]
struct AddressLink {
    http: reqwest::Client,
    address: String,
    headers: Vec<(String, String)>,
    session: Arc<Mutex<Option<String>>>,
    version: Arc<Mutex<String>>,
}

impl AddressLink {
    fn new(address: &str, headers: &[(String, String)]) -> Result<Self, McpError> {
        let http = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_secs(15))
            .user_agent(concat!("KlosterAIStudio/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|_| McpError::NotSent("Could not start the network client.".to_string()))?;
        Ok(Self {
            http,
            address: address.to_string(),
            headers: headers.to_vec(),
            session: Arc::default(),
            version: Arc::new(Mutex::new(PROTOCOL_VERSION.to_string())),
        })
    }

    async fn post(&self, id: Option<u64>, message: Value) -> Reply {
        let mut request = self
            .http
            .post(&self.address)
            .header("Accept", "application/json, text/event-stream")
            .header("MCP-Protocol-Version", lock(&self.version).clone())
            .json(&message);
        for (name, value) in &self.headers {
            request = request.header(name, value);
        }
        let session = lock(&self.session).clone();
        if let Some(session) = &session {
            request = request.header("Mcp-Session-Id", session);
        }

        // The error itself is not shown: it repeats the address.
        let response = request.send().await.map_err(|error| {
            if error.is_connect() || error.is_builder() {
                McpError::NotSent("Could not reach the MCP server. Check the address.".to_string())
            } else {
                McpError::Lost("The connection to the MCP server broke off.".to_string())
            }
        })?;
        let status = response.status();
        if status == reqwest::StatusCode::NOT_FOUND && session.is_some() {
            return Err(McpError::SessionExpired);
        }
        if status.is_redirection() {
            return Err(McpError::Refused(
                "The MCP server sent the request to another address. Enter that address instead."
                    .to_string(),
            ));
        }
        if matches!(status.as_u16(), 401 | 403) {
            return Err(McpError::Refused(format!(
                "The MCP server refused access (HTTP {}). Add the header with your key, for example Authorization. Sign-in through a browser is not supported yet.",
                status.as_u16()
            )));
        }
        if status.is_server_error() {
            return Err(McpError::Lost(format!(
                "The MCP server failed (HTTP {}).",
                status.as_u16()
            )));
        }
        if !status.is_success() {
            return Err(McpError::Refused(format!(
                "The MCP server did not accept the request (HTTP {}).",
                status.as_u16()
            )));
        }
        if let Some(value) = response
            .headers()
            .get("mcp-session-id")
            .and_then(|value| value.to_str().ok())
            .filter(|value| value.len() <= 1_024)
        {
            *lock(&self.session) = Some(value.to_string());
        }
        let Some(id) = id else {
            return Ok(Value::Null);
        };

        let streamed = response
            .headers()
            .get("content-type")
            .and_then(|value| value.to_str().ok())
            .is_some_and(|value| value.starts_with("text/event-stream"));
        let lost = || McpError::Lost("The MCP server broke off its answer.".to_string());
        let is_answer =
            |message: &Value| message.get("method").is_none() && message["id"].as_u64() == Some(id);
        let mut body = response.bytes_stream();
        let mut decoder = SseDecoder::default();
        let mut whole = Vec::new();
        let mut received = 0;
        while let Some(chunk) = body.next().await {
            let chunk = chunk.map_err(|_| lost())?;
            received += chunk.len();
            if received > MAX_MESSAGE_BYTES {
                return Err(McpError::Lost(
                    "The answer of the MCP server is too large.".to_string(),
                ));
            }
            if !streamed {
                whole.extend_from_slice(&chunk);
                continue;
            }
            for event in decoder.push(&chunk).map_err(|_| lost())? {
                if let Ok(message) = serde_json::from_str::<Value>(&event)
                    && is_answer(&message)
                {
                    return read_reply(&message);
                }
            }
        }
        let rest = if streamed {
            decoder
                .finish()
                .and_then(|event| serde_json::from_str::<Value>(&event).ok())
        } else {
            serde_json::from_slice::<Value>(&whole).ok()
        };
        match rest {
            Some(message) if is_answer(&message) => read_reply(&message),
            _ => Err(McpError::Lost(
                "The MCP server answered in a form that is not MCP.".to_string(),
            )),
        }
    }
}

enum Link {
    Program(ProgramLink),
    Address(AddressLink),
}

pub(crate) struct McpSession {
    link: Link,
    next_id: AtomicU64,
    secrets: Vec<String>,
    endpoint: McpEndpoint,
    given: Vec<(String, String)>,
}

#[derive(Debug)]
pub(crate) struct McpAnswer {
    pub(crate) text: String,
    pub(crate) failed: bool,
}

impl McpSession {
    fn open(
        config: &McpServerConfig,
        cancel: &AtomicBool,
        runtime: &McpRuntime,
    ) -> Result<Self, McpError> {
        let link = match &config.endpoint {
            McpEndpoint::Program { command, arguments } => Link::Program(ProgramLink::start(
                command,
                arguments,
                &config.secrets,
                runtime,
            )?),
            McpEndpoint::Address(address) => {
                Link::Address(AddressLink::new(address, &config.secrets)?)
            }
        };
        let session = Self {
            link,
            next_id: AtomicU64::new(1),
            secrets: secret_values(&config.secrets),
            endpoint: config.endpoint.clone(),
            given: config.secrets.clone(),
        };
        session
            .greet(cancel)
            .map_err(|error| session.explain(error))?;
        Ok(session)
    }

    fn greet(&self, cancel: &AtomicBool) -> Result<(), McpError> {
        let answer = self.request(
            "initialize",
            json!({
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {},
                "clientInfo": { "name": "Kloster AI Studio", "version": env!("CARGO_PKG_VERSION") },
            }),
            CONNECT_TIMEOUT,
            cancel,
        )?;
        let version = answer["protocolVersion"].as_str().unwrap_or_default();
        if !KNOWN_VERSIONS.contains(&version) {
            return Err(McpError::Refused(
                "The server speaks a version of MCP that Kloster does not know.".to_string(),
            ));
        }
        let ready = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" });
        match &self.link {
            Link::Program(program) => {
                program.send(&ready);
                Ok(())
            }
            Link::Address(address) => {
                *lock(&address.version) = version.to_string();
                let link = address.clone();
                let task = tauri::async_runtime::spawn(async move { link.post(None, ready).await });
                tauri::async_runtime::block_on(async {
                    tokio::time::timeout(Duration::from_secs(30), task).await
                })
                .map_err(|_| McpError::TimedOut)?
                .map_err(|_| McpError::Lost("The MCP request stopped.".to_string()))?
                .map(|_| ())
            }
        }
    }

    /// Adds what the program printed about its own failure.
    fn explain(&self, error: McpError) -> McpError {
        let Link::Program(program) = &self.link else {
            return error;
        };
        if matches!(error, McpError::Cancelled) {
            return error;
        }
        let printed = lock(&program.errors)
            .iter()
            .filter(|line| !line.is_empty())
            .cloned()
            .collect::<Vec<_>>()
            .join("\n");
        if printed.is_empty() {
            return error;
        }
        McpError::Refused(format!(
            "{}\n{}",
            error.message(),
            short(&printed, MAX_ERROR_CHARS)
        ))
    }

    /// Whether this connection still works and leads to where the settings point now.
    fn serves(&self, config: &McpServerConfig) -> bool {
        self.endpoint == config.endpoint && self.given == config.secrets && self.is_open()
    }

    fn is_open(&self) -> bool {
        match &self.link {
            Link::Program(program) => !lock(&program.waiting).closed,
            Link::Address(_) => true,
        }
    }

    /// An error text comes from the server, and it may repeat the key that it did not accept.
    fn request(
        &self,
        method: &str,
        params: Value,
        timeout: Duration,
        cancel: &AtomicBool,
    ) -> Reply {
        let clean = |text: String| short(&without_secrets(&text, &self.secrets), MAX_ERROR_CHARS);
        self.exchange(method, params, timeout, cancel)
            .map_err(|error| match error {
                McpError::NotSent(text) => McpError::NotSent(clean(text)),
                McpError::Refused(text) => McpError::Refused(clean(text)),
                McpError::Lost(text) => McpError::Lost(clean(text)),
                other => other,
            })
    }

    fn exchange(
        &self,
        method: &str,
        params: Value,
        timeout: Duration,
        cancel: &AtomicBool,
    ) -> Reply {
        let id = self.next_id.fetch_add(1, Ordering::SeqCst);
        let message = json!({ "jsonrpc": "2.0", "id": id, "method": method, "params": params });
        let mut task = None;
        let receiver = match &self.link {
            Link::Program(program) => program.request(id, &message)?,
            Link::Address(address) => {
                let (sender, receiver) = mpsc::channel();
                let link = address.clone();
                task = Some(tauri::async_runtime::spawn(async move {
                    let _ = sender.send(link.post(Some(id), message).await);
                }));
                receiver
            }
        };

        let deadline = Instant::now() + timeout;
        let problem = loop {
            match receiver.recv_timeout(POLL) {
                Ok(reply) => return reply,
                Err(RecvTimeoutError::Disconnected) => {
                    return Err(McpError::Lost(
                        "The MCP server stopped before it answered.".to_string(),
                    ));
                }
                Err(RecvTimeoutError::Timeout) if cancel.load(Ordering::SeqCst) => {
                    break McpError::Cancelled;
                }
                Err(RecvTimeoutError::Timeout) if Instant::now() >= deadline => {
                    break McpError::TimedOut;
                }
                Err(RecvTimeoutError::Timeout) => {}
            }
        };
        if let Some(task) = task {
            task.abort();
        }
        if let Link::Program(program) = &self.link {
            lock(&program.waiting).replies.remove(&id);
        }
        Err(problem)
    }

    fn list_tools(&self, cancel: &AtomicBool) -> Result<Vec<McpTool>, McpError> {
        let mut tools = Vec::new();
        let mut cursor: Option<String> = None;
        for _ in 0..MAX_TOOL_PAGES {
            let params = cursor
                .as_ref()
                .map_or_else(|| json!({}), |cursor| json!({ "cursor": cursor }));
            let page = self.request("tools/list", params, Duration::from_secs(30), cancel)?;
            for tool in page["tools"].as_array().into_iter().flatten() {
                if let Some(tool) = read_tool(tool)
                    && tools.len() < MAX_TOOLS
                {
                    tools.push(tool);
                }
            }
            cursor = page["nextCursor"].as_str().map(str::to_string);
            if cursor.is_none() || tools.len() >= MAX_TOOLS {
                break;
            }
        }
        Ok(tools)
    }

    pub(crate) fn call(
        &self,
        tool: &str,
        arguments: &Map<String, Value>,
        timeout: Duration,
        cancel: &AtomicBool,
    ) -> Result<McpAnswer, McpError> {
        let result = self.request(
            "tools/call",
            json!({ "name": tool, "arguments": arguments }),
            timeout,
            cancel,
        )?;
        Ok(McpAnswer {
            text: without_secrets(&answer_text(&result), &self.secrets),
            failed: result["isError"] == true,
        })
    }
}

fn read_tool(value: &Value) -> Option<McpTool> {
    let name = value["name"].as_str()?;
    if name.is_empty()
        || name.chars().count() > MAX_TOOL_NAME_CHARS
        || name.chars().any(|character| character.is_control())
    {
        return None;
    }
    let schema = value
        .get("inputSchema")
        .filter(|schema| schema.is_object() && schema.to_string().len() <= MAX_SCHEMA_BYTES)
        .cloned()
        .unwrap_or_else(|| json!({ "type": "object" }));
    Some(McpTool {
        name: name.to_string(),
        description: short(
            value["description"].as_str().unwrap_or_default().trim(),
            MAX_DESCRIPTION_CHARS,
        ),
        input_schema: schema,
    })
}

fn answer_text(result: &Value) -> String {
    let mut parts = Vec::new();
    for item in result["content"].as_array().into_iter().flatten() {
        let kind = item["type"].as_str().unwrap_or("unknown");
        parts.push(match kind {
            "text" => item["text"].as_str().unwrap_or_default().to_string(),
            "resource" => item["resource"]["text"].as_str().map_or_else(
                || format!("[file not shown: {}]", item["resource"]["uri"]),
                str::to_string,
            ),
            "resource_link" => format!("[link: {}]", item["uri"].as_str().unwrap_or_default()),
            _ => format!("[{kind} not shown]"),
        });
    }
    if parts.is_empty()
        && let Some(structured) = result.get("structuredContent")
    {
        return structured.to_string();
    }
    parts.join("\n")
}

#[derive(Default)]
struct Connections {
    open: HashMap<String, Arc<McpSession>>,
    /// Goes up when a server is changed, turned off, or removed.
    epochs: HashMap<String, u64>,
    /// Every program that was started, also while it connects or answers a call.
    programs: Vec<Weak<Mutex<ProcessTreeChild>>>,
    closing: bool,
}

/// The open connections. A server starts when it is first needed and stops with the app.
#[derive(Default)]
pub struct McpRuntime {
    connections: Mutex<Connections>,
}

impl McpRuntime {
    /// Read this before the settings of the server, so that a later change is noticed.
    pub(crate) fn epoch(&self, id: &str) -> u64 {
        lock(&self.connections)
            .epochs
            .get(id)
            .copied()
            .unwrap_or_default()
    }

    /// False when the app closes and the program must not stay.
    fn keep_track(&self, process: &Arc<Mutex<ProcessTreeChild>>) -> bool {
        let mut connections = lock(&self.connections);
        connections
            .programs
            .retain(|program| program.strong_count() > 0);
        connections.programs.push(Arc::downgrade(process));
        !connections.closing
    }

    /// Keeps a new connection, unless the server was changed while it was being made.
    fn keep(&self, config: &McpServerConfig, session: &Arc<McpSession>) -> Result<(), McpError> {
        let old = {
            let mut connections = lock(&self.connections);
            let epoch = connections.epochs.get(&config.id).copied();
            if connections.closing || epoch.unwrap_or_default() != config.epoch {
                return Err(McpError::NotSent(
                    "The settings of the MCP server were changed meanwhile.".to_string(),
                ));
            }
            connections
                .open
                .insert(config.id.clone(), Arc::clone(session))
        };
        drop(old);
        Ok(())
    }

    /// Connects anew and asks for the tools. The connection stays open when `keep` is set.
    pub(crate) fn check(
        &self,
        config: &McpServerConfig,
        keep: bool,
    ) -> CommandResult<Vec<McpTool>> {
        let cancel = AtomicBool::new(false);
        let session =
            McpSession::open(config, &cancel, self).map_err(McpError::into_command_error)?;
        let tools = session
            .list_tools(&cancel)
            .map_err(|error| session.explain(error).into_command_error())?;
        if keep {
            self.keep(config, &Arc::new(session))
                .map_err(McpError::into_command_error)?;
        }
        Ok(tools)
    }

    pub(crate) fn session(
        &self,
        config: &McpServerConfig,
        cancel: &AtomicBool,
    ) -> Result<Arc<McpSession>, McpError> {
        if cancel.load(Ordering::SeqCst) {
            return Err(McpError::Cancelled);
        }
        let open = lock(&self.connections).open.get(&config.id).cloned();
        if let Some(session) = open.filter(|session| session.serves(config)) {
            return Ok(session);
        }
        let session = Arc::new(McpSession::open(config, cancel, self)?);
        self.keep(config, &session)?;
        Ok(session)
    }

    /// Ends the connection. A program on this computer is stopped with everything it started.
    pub(crate) fn disconnect(&self, id: &str) {
        let old = lock(&self.connections).open.remove(id);
        drop(old);
    }

    /// Ends the connection, and also one that is still being made with the old settings.
    pub(crate) fn forget(&self, id: &str) {
        *lock(&self.connections)
            .epochs
            .entry(id.to_string())
            .or_default() += 1;
        self.disconnect(id);
    }

    pub(crate) fn close_all(&self) {
        let (open, programs) = {
            let mut connections = lock(&self.connections);
            connections.closing = true;
            (
                std::mem::take(&mut connections.open),
                std::mem::take(&mut connections.programs),
            )
        };
        for program in programs.iter().filter_map(Weak::upgrade) {
            process_tree::terminate_now(&program);
        }
        drop(open);
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use std::net::TcpListener;

    /// A server with two tools. `wait` never answers, and `stop` ends the program.
    pub(crate) const FAKE_SERVER: &str = r#"
const send = (message) => process.stdout.write(JSON.stringify(message) + '\n');
console.log('Fake server is ready');
if (process.argv[2] === 'broken') { console.error('no key ' + process.env.FAKE_KEY); process.exit(1); }
let count = 0;
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  const answer = (result) => send({ jsonrpc: '2.0', id, result });
  if (method === 'initialize') answer({ protocolVersion: params.protocolVersion, capabilities: { tools: {} } });
  if (method === 'tools/list') answer(params.cursor
    ? { tools: [{ name: 'wait' }] }
    : { tools: [{ name: 'echo', description: 'Says it back', inputSchema: { type: 'object', properties: { text: { type: 'string' } } } }], nextCursor: 'two' });
  if (method !== 'tools/call') return;
  if (params.name === 'echo') answer({ content: [{ type: 'text', text: ++count + ':' + params.arguments.text + ':' + process.env.FAKE_KEY }] });
  if (params.name === 'fail') answer({ content: [{ type: 'text', text: 'No such page' }], isError: true });
  if (params.name === 'leak') send({ jsonrpc: '2.0', id, error: { code: -1, message: 'x'.repeat(990) + ' bad key ' + process.env.FAKE_KEY } });
  if (params.name === 'stop') process.exit(0);
});
"#;

    pub(crate) fn fake_program(folder: &std::path::Path, extra: &[&str]) -> McpEndpoint {
        let file = folder.join("server.cjs");
        std::fs::write(&file, FAKE_SERVER).expect("server file");
        McpEndpoint::Program {
            command: "node".to_string(),
            arguments: std::iter::once(file.to_string_lossy().into_owned())
                .chain(extra.iter().map(|value| value.to_string()))
                .collect(),
        }
    }

    fn config(endpoint: McpEndpoint) -> McpServerConfig {
        McpServerConfig {
            id: "one".to_string(),
            endpoint,
            secrets: vec![("FAKE_KEY".to_string(), "hunter-value-42".to_string())],
            epoch: 0,
        }
    }

    fn text(value: &str) -> Map<String, Value> {
        Map::from_iter([("text".to_string(), json!(value))])
    }

    #[test]
    fn a_program_lists_its_tools_and_keeps_its_session() {
        let folder = tempfile::tempdir().expect("folder");
        let runtime = McpRuntime::default();
        let config = config(fake_program(folder.path(), &[]));
        let tools = runtime.check(&config, true).expect("tools");
        assert_eq!(
            tools.iter().map(|tool| &tool.name).collect::<Vec<_>>(),
            ["echo", "wait"]
        );

        let go = AtomicBool::new(false);
        let limit = Duration::from_secs(20);
        let session = runtime.session(&config, &go).expect("session");
        let first = session
            .call("echo", &text("hi"), limit, &go)
            .expect("answer");
        assert_eq!(first.text, "1:hi:[REDACTED]");
        let same = runtime.session(&config, &go).expect("session");
        assert!(
            same.call("echo", &text("hi"), limit, &go)
                .expect("answer")
                .text
                .starts_with("2:")
        );
        assert!(
            same.call("fail", &text(""), limit, &go)
                .expect("answer")
                .failed
        );
        assert_eq!(
            same.call("wait", &text(""), Duration::from_millis(120), &go)
                .expect_err("silent"),
            McpError::TimedOut
        );
        assert_eq!(
            same.call("wait", &text(""), limit, &AtomicBool::new(true))
                .expect_err("stopped"),
            McpError::Cancelled
        );

        assert!(matches!(
            same.call("stop", &text(""), limit, &go).expect_err("gone"),
            McpError::Lost(_)
        ));
        let restarted = runtime.session(&config, &go).expect("a new start");
        assert!(
            restarted
                .call("echo", &text("x"), limit, &go)
                .expect("answer")
                .text
                .starts_with("1:")
        );
    }

    #[test]
    fn a_program_that_fails_says_why_without_the_key() {
        let folder = tempfile::tempdir().expect("folder");
        let error = McpRuntime::default()
            .check(&config(fake_program(folder.path(), &["broken"])), true)
            .expect_err("broken");
        assert_eq!(error.code, "mcp_connect_failed");
        assert!(error.message.contains("no key"), "{}", error.message);
        assert!(
            !error.message.contains("hunter-value-42"),
            "{}",
            error.message
        );
    }

    #[test]
    fn an_error_answer_does_not_repeat_the_key() {
        let folder = tempfile::tempdir().expect("folder");
        let runtime = McpRuntime::default();
        let go = AtomicBool::new(false);
        let error = runtime
            .session(&config(fake_program(folder.path(), &[])), &go)
            .expect("session")
            .call("leak", &text(""), Duration::from_secs(20), &go)
            .expect_err("refused");
        assert!(matches!(error, McpError::Refused(_)));
        assert!(!error.message().contains("hunter"), "{}", error.message());
    }

    #[test]
    fn a_changed_server_never_gets_a_call_through_the_old_connection() {
        let folder = tempfile::tempdir().expect("folder");
        let runtime = McpRuntime::default();
        let go = AtomicBool::new(false);
        let old = config(fake_program(folder.path(), &[]));
        let first = runtime.session(&old, &go).expect("session");

        let mut changed = config(fake_program(folder.path(), &["other"]));
        let second = runtime.session(&changed, &go).expect("new connection");
        assert!(!Arc::ptr_eq(&first, &second));

        runtime.forget("one");
        assert!(matches!(
            runtime.session(&changed, &go).err(),
            Some(McpError::NotSent(_))
        ));
        assert!(lock(&runtime.connections).open.is_empty());
        changed.epoch = runtime.epoch("one");
        assert!(runtime.session(&changed, &go).is_ok());
    }

    #[test]
    fn closing_the_app_stops_a_program_that_is_still_in_use() {
        let folder = tempfile::tempdir().expect("folder");
        let runtime = McpRuntime::default();
        let go = AtomicBool::new(false);
        let config = config(fake_program(folder.path(), &[]));
        let used = runtime.session(&config, &go).expect("session");
        runtime.close_all();
        assert!(matches!(
            used.call("wait", &text(""), Duration::from_secs(20), &go),
            Err(McpError::Lost(_) | McpError::NotSent(_))
        ));
        assert!(runtime.session(&config, &go).is_err());
    }

    #[test]
    fn a_shell_is_not_a_server() {
        for command in ["cmd", "bash", "powershell"] {
            let endpoint = McpEndpoint::Program {
                command: command.to_string(),
                arguments: Vec::new(),
            };
            assert!(
                McpRuntime::default()
                    .check(&config(endpoint), true)
                    .is_err()
            );
        }
    }

    /// Answers each request in turn and returns the requests.
    fn http_server(answers: Vec<String>) -> (String, thread::JoinHandle<Vec<String>>) {
        let listener = TcpListener::bind("127.0.0.1:0").expect("listener");
        let address = format!("http://{}/mcp", listener.local_addr().expect("address"));
        let server = thread::spawn(move || {
            answers
                .into_iter()
                .map(|answer| {
                    let (mut stream, _) = listener.accept().expect("request");
                    let mut reader = BufReader::new(stream.try_clone().expect("stream"));
                    let (mut head, mut length) = (String::new(), 0);
                    loop {
                        let mut line = String::new();
                        reader.read_line(&mut line).expect("line");
                        let lower = line.to_lowercase();
                        if let Some(value) = lower.strip_prefix("content-length:") {
                            length = value.trim().parse().expect("length");
                        }
                        if line == "\r\n" {
                            break;
                        }
                        head.push_str(&lower);
                    }
                    let mut body = vec![0; length];
                    reader.read_exact(&mut body).expect("body");
                    stream.write_all(answer.as_bytes()).expect("answer");
                    head + &String::from_utf8_lossy(&body)
                })
                .collect()
        });
        (address, server)
    }

    fn reply(kind: &str, extra: &str, body: &str) -> String {
        format!(
            "HTTP/1.1 200 OK\r\nContent-Type: {kind}\r\n{extra}Content-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        )
    }

    #[test]
    fn an_address_works_with_json_and_with_a_stream() {
        let (address, server) = http_server(vec![
            reply(
                "application/json",
                "Mcp-Session-Id: s-1\r\n",
                r#"{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-03-26"}}"#,
            ),
            "HTTP/1.1 202 Accepted\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".to_string(),
            reply(
                "text/event-stream",
                "",
                "data: {\"jsonrpc\":\"2.0\",\"method\":\"notifications/progress\"}\n\ndata: {\"jsonrpc\":\"2.0\",\"id\":2,\"result\":{\"tools\":[{\"name\":\"find\"}]}}\n\n",
            ),
        ]);
        let mut config = config(McpEndpoint::Address(address));
        config.secrets = vec![("Authorization".to_string(), "Bearer abcdefgh".to_string())];
        let tools = McpRuntime::default().check(&config, true).expect("tools");
        assert_eq!(tools[0].name, "find");
        let requests = server.join().expect("server");
        assert!(requests[0].contains("authorization: bearer abcdefgh"));
        assert!(requests[2].contains("mcp-session-id: s-1"));
        assert!(requests[2].contains("mcp-protocol-version: 2025-03-26"));
    }

    #[test]
    fn an_address_that_needs_a_key_says_so() {
        let (address, server) = http_server(vec![
            "HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                .to_string(),
        ]);
        let error = McpRuntime::default()
            .check(&config(McpEndpoint::Address(address)), true)
            .expect_err("no access");
        assert!(error.message.contains("Authorization"));
        server.join().expect("server");
    }
}
