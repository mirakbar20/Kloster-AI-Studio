use super::Cancellation;
use super::assembly::{AssembledTurn, TurnAssembler};
use super::errors::{http_error, network_error};
use super::ollama;
use super::openai_responses::{parse_response_event, responses_payload};
use super::parsers::{
    ParsedChunk, parse_anthropic_event, parse_gemini_chunk, parse_non_streaming_openai,
    parse_openai_chunk,
};
use super::payloads::{anthropic_payload, chat_completions_payload, gemini_payload};
use super::sse::SseDecoder;
use super::turns::{MAX_TURN_CHARS, ProviderTurn, rejects_replayed_turns};
use super::types::{AiEvent, AnswerEnd, ProviderId, StreamOutcome, StreamRequest, ToolCall};
use crate::error::{CommandError, CommandResult};
use futures_util::StreamExt;
use reqwest::{Client, RequestBuilder};
use secrecy::{ExposeSecret, SecretString};
use serde_json::{Value, json};
use std::borrow::Cow;
use std::time::Duration;
use url::Url;

/// How long one provider request may take. A timeout returns `provider_timeout` without an
/// automatic retry and without claiming the provider rolled the request back.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct RequestTimeouts {
    /// Dispatch, response headers and the complete body or stream.
    pub total: Duration,
    /// The longest silence from a provider that is streaming its answer.
    pub idle: Duration,
}

impl RequestTimeouts {
    /// A streamed answer proves it is alive with every event, so it may run long. An answer that
    /// arrives in one piece gives no sign until it is ready.
    pub(crate) fn for_request(request: &StreamRequest) -> Self {
        if is_streamed(request) {
            Self {
                total: Duration::from_secs(30 * 60),
                idle: Duration::from_secs(5 * 60),
            }
        } else {
            Self {
                total: Duration::from_secs(10 * 60),
                idle: Duration::from_secs(10 * 60),
            }
        }
    }
}

/// Limits on what a provider or custom endpoint can make the app hold in memory.
const MAX_RESPONSE_BYTES: usize = 16 * 1024 * 1024;
const MAX_ERROR_BYTES: usize = 64 * 1024;
const MAX_STREAM_BYTES: usize = 64 * 1024 * 1024;

fn response_too_large(provider: ProviderId) -> CommandError {
    CommandError::new(
        "provider_response_too_large",
        format!(
            "{} sent a response that is too large.",
            provider.display_name()
        ),
    )
}

/// Reads at most `limit` bytes. The flag tells whether the body went past the limit.
async fn read_capped_body(
    response: reqwest::Response,
    limit: usize,
) -> Result<(String, bool), reqwest::Error> {
    let mut body = Vec::new();
    let mut stream = response.bytes_stream();

    while let Some(chunk) = stream.next().await {
        let chunk = chunk?;
        let remaining = limit - body.len();
        if chunk.len() > remaining {
            body.extend_from_slice(&chunk[..remaining]);
            return Ok((String::from_utf8_lossy(&body).into_owned(), true));
        }
        body.extend_from_slice(&chunk);
    }

    Ok((String::from_utf8_lossy(&body).into_owned(), false))
}

pub(crate) async fn read_limited_text(
    response: reqwest::Response,
    provider: ProviderId,
) -> CommandResult<String> {
    match read_capped_body(response, MAX_RESPONSE_BYTES).await {
        Ok((body, false)) => Ok(body),
        Ok((_, true)) => Err(response_too_large(provider)),
        Err(_) => Err(network_error(provider)),
    }
}

/// Error bodies only feed a short message, so a long one is cut instead of rejected.
pub(crate) async fn read_error_text(response: reqwest::Response) -> String {
    read_capped_body(response, MAX_ERROR_BYTES)
        .await
        .map(|(body, _)| body)
        .unwrap_or_default()
}

/// Custom servers disagree on how to stream tool calls, so those answers come in one piece. From
/// OpenRouter they do too, because only then the signed reasoning arrives ready to be sent back.
fn is_streamed(request: &StreamRequest) -> bool {
    !matches!(
        request.provider,
        ProviderId::OpenaiCompatible | ProviderId::Openrouter | ProviderId::Kloster
    ) || !request.has_tools()
}

fn cancelled_outcome() -> StreamOutcome {
    StreamOutcome {
        stop_reason: Some("cancelled".to_string()),
        end: AnswerEnd::Cancelled,
        ..StreamOutcome::default()
    }
}

fn request_timeout_error() -> CommandError {
    CommandError::new(
        "provider_timeout",
        "The provider request timed out; its outcome may be unknown.",
    )
}

fn interrupted_stream_error() -> CommandError {
    CommandError::new(
        "provider_stream_error",
        "The provider stream was interrupted before completion.",
    )
}

/// Runs one provider request under `RequestTimeouts::for_request`.
///
/// Cancellation is checked before dispatch, so cancellation before dispatch sends no request.
/// Once dispatch may have happened, cancellation is raced against the send future, non-streaming
/// body reads, and the SSE loop; all cancellation paths return the existing cancelled
/// `StreamOutcome` without retrying. Cancellation after possible dispatch therefore does not prove
/// the provider skipped the request; the durable attempt remains failed or interrupted.
pub async fn stream_chat<F>(
    http: &Client,
    request: &StreamRequest,
    base_url: &str,
    key: Option<&SecretString>,
    cancellation: &Cancellation,
    emit: F,
) -> CommandResult<StreamOutcome>
where
    F: Fn(AiEvent) -> CommandResult<()> + Send,
{
    stream_chat_with_timeouts(
        http,
        request,
        base_url,
        key,
        cancellation,
        RequestTimeouts::for_request(request),
        emit,
    )
    .await
}

pub(crate) async fn stream_chat_with_timeouts<F>(
    http: &Client,
    request: &StreamRequest,
    base_url: &str,
    key: Option<&SecretString>,
    cancellation: &Cancellation,
    timeouts: RequestTimeouts,
    emit: F,
) -> CommandResult<StreamOutcome>
where
    F: Fn(AiEvent) -> CommandResult<()> + Send,
{
    if cancellation.is_cancelled() {
        return Ok(cancelled_outcome());
    }

    match tokio::time::timeout(
        timeouts.total,
        run_lifecycle(
            http,
            request,
            base_url,
            key,
            cancellation,
            timeouts.idle,
            emit,
        ),
    )
    .await
    {
        Ok(result) => result,
        Err(_) => Err(request_timeout_error()),
    }
}

async fn run_lifecycle<F>(
    http: &Client,
    request: &StreamRequest,
    base_url: &str,
    key: Option<&SecretString>,
    cancellation: &Cancellation,
    idle: Duration,
    emit: F,
) -> CommandResult<StreamOutcome>
where
    F: Fn(AiEvent) -> CommandResult<()> + Send,
{
    let mut request = Cow::Borrowed(request);
    let mut replay_rejected = false;

    loop {
        let (builder, prefix) = build_http_request(http, &request, base_url, key)?;
        let response = tokio::select! {
            biased;
            _ = cancellation.notified() => return Ok(cancelled_outcome()),
            result = tokio::time::timeout(idle, builder.send()) => result
                .map_err(|_| request_timeout_error())?
                .map_err(|_| network_error(request.provider))?,
        };
        let status = response.status();

        if status.is_success() {
            let mut outcome = if is_streamed(&request) {
                read_stream(response, &request, key, cancellation, idle, prefix, &emit).await?
            } else {
                read_whole_answer(response, &request, key, cancellation, &emit).await?
            };
            outcome.replay_rejected = replay_rejected;
            return Ok(outcome);
        }

        let Some(body) = until_cancelled(read_error_text(response), cancellation).await else {
            return Ok(cancelled_outcome());
        };
        if request.provider_turns.is_empty() || !rejects_replayed_turns(status, &body) {
            return Err(http_error(request.provider, status, &body, key));
        }

        request.to_mut().provider_turns.clear();
        replay_rejected = true;
    }
}

async fn read_whole_answer<F>(
    response: reqwest::Response,
    request: &StreamRequest,
    key: Option<&SecretString>,
    cancellation: &Cancellation,
    emit: &F,
) -> CommandResult<StreamOutcome>
where
    F: Fn(AiEvent) -> CommandResult<()> + Send,
{
    let Some(body) =
        until_cancelled(read_limited_text(response, request.provider), cancellation).await
    else {
        return Ok(cancelled_outcome());
    };
    let body = body?;
    let chunk = parse_non_streaming_openai(request.provider, &body, key)?;

    emit_texts(emit, &chunk)?;
    let end = AnswerEnd::from_stop_reason(chunk.stop_reason.as_deref());
    let provider_turn = (end == AnswerEnd::Complete)
        .then(|| recorded_message(request, &body, &chunk.tool_calls))
        .flatten();
    let outcome = StreamOutcome {
        stop_reason: chunk.stop_reason.or_else(|| Some("completed".to_string())),
        input_tokens: chunk.input_tokens,
        output_tokens: chunk.output_tokens,
        end,
        tool_calls: finished_calls(end, chunk.tool_calls),
        provider_turn,
        ..StreamOutcome::default()
    };
    emit_usage(emit, &outcome)?;

    Ok(outcome)
}

/// The message with its reasoning, which has to go back unchanged next to the tool calls. OpenRouter
/// calls it `reasoning_details`; DeepSeek, Kimi and others call it `reasoning_content`.
fn recorded_message(
    request: &StreamRequest,
    body: &str,
    calls: &[ToolCall],
) -> Option<ProviderTurn> {
    let answer: Value = serde_json::from_str(body).ok()?;
    let message = answer.pointer("/choices/0/message")?;
    let field = if matches!(
        request.provider,
        ProviderId::Openrouter | ProviderId::Kloster
    ) {
        "reasoning_details"
    } else {
        "reasoning_content"
    };
    let reasoning = message.get(field)?;
    let raw_calls = message.get("tool_calls")?.as_array()?;

    // The ids are matched by position, so a call that was skipped would shift them.
    if !(reasoning.as_array().is_some_and(|parts| !parts.is_empty())
        || reasoning.as_str().is_some_and(|text| !text.is_empty()))
        || raw_calls.len() != calls.len()
        || raw_calls.iter().any(|call| {
            call.get("id")
                .and_then(Value::as_str)
                .is_none_or(str::is_empty)
        })
    {
        return None;
    }

    let turn = AssembledTurn {
        items: vec![json!({
            "role": "assistant",
            "content": message.get("content").cloned().unwrap_or(Value::Null),
            "tool_calls": raw_calls,
            field: reasoning,
        })],
        tool_calls: calls.to_vec(),
    };

    recorded_turn(request, &turn, None)
}

/// A tool call from an unfinished answer may be missing half of a file, so none of them is run.
fn finished_calls<T>(end: AnswerEnd, calls: Vec<T>) -> Vec<T> {
    if end == AnswerEnd::Complete {
        calls
    } else {
        Vec::new()
    }
}

/// Ollama sends one JSON object per line, all others send server-sent events.
enum Decoder {
    Events(SseDecoder),
    Lines(ollama::LineDecoder),
}

impl Decoder {
    fn for_provider(provider: ProviderId) -> Self {
        if provider == ProviderId::Ollama {
            Self::Lines(ollama::LineDecoder::default())
        } else {
            Self::Events(SseDecoder::default())
        }
    }

    fn push(&mut self, bytes: &[u8]) -> CommandResult<Vec<String>> {
        match self {
            Self::Events(decoder) => decoder.push(bytes),
            Self::Lines(decoder) => decoder.push(bytes),
        }
    }

    fn finish(&mut self) -> Option<String> {
        match self {
            Self::Events(decoder) => decoder.finish(),
            Self::Lines(decoder) => decoder.finish(),
        }
    }
}

async fn read_stream<F>(
    response: reqwest::Response,
    request: &StreamRequest,
    key: Option<&SecretString>,
    cancellation: &Cancellation,
    idle: Duration,
    prefix: Option<String>,
    emit: &F,
) -> CommandResult<StreamOutcome>
where
    F: Fn(AiEvent) -> CommandResult<()> + Send,
{
    let is_event_stream = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value.contains("text/event-stream"));

    if !is_event_stream && request.provider != ProviderId::Ollama {
        if request.provider == ProviderId::OpenaiCompatible {
            return read_whole_answer(response, request, key, cancellation, emit).await;
        }
        return Err(CommandError::new(
            "provider_stream_error",
            format!(
                "{} did not return an event stream.",
                request.provider.display_name()
            ),
        ));
    }

    let mut stream = response.bytes_stream();
    let mut decoder = Decoder::for_provider(request.provider);
    let mut assembler = request
        .has_tools()
        .then(|| TurnAssembler::new(request.provider))
        .flatten();
    let mut outcome = StreamOutcome::default();
    let mut terminated = false;
    let mut received = 0usize;

    'stream: loop {
        if cancellation.is_cancelled() {
            emit_usage(emit, &outcome)?;
            return Ok(cancelled_outcome());
        }

        let next = tokio::select! {
            biased;
            _ = cancellation.notified() => {
                emit_usage(emit, &outcome)?;
                return Ok(cancelled_outcome());
            }
            chunk = tokio::time::timeout(idle, stream.next()) => {
                chunk.map_err(|_| request_timeout_error())?
            }
        };

        let Some(chunk) = next else {
            break;
        };

        let bytes = chunk.map_err(|_| interrupted_stream_error())?;

        received += bytes.len();
        if received > MAX_STREAM_BYTES {
            return Err(response_too_large(request.provider));
        }

        for data in decoder.push(&bytes)? {
            if handle_event_data(request, &data, key, emit, &mut assembler, &mut outcome)? {
                terminated = true;
                break 'stream;
            }

            if cancellation.is_cancelled() {
                emit_usage(emit, &outcome)?;
                return Ok(cancelled_outcome());
            }
        }
    }

    if !terminated {
        if let Some(data) = decoder.finish() {
            handle_event_data(request, &data, key, emit, &mut assembler, &mut outcome)?;
        }
    }

    emit_usage(emit, &outcome)?;

    if outcome.stop_reason.is_none() {
        // The official APIs always say how an answer ended, so without that it was cut on the way.
        if request.provider != ProviderId::OpenaiCompatible {
            return Err(interrupted_stream_error());
        }
        outcome.stop_reason = Some("stream_ended".to_string());
    }

    outcome.end = AnswerEnd::from_stop_reason(outcome.stop_reason.as_deref());

    outcome.tool_calls = finished_calls(outcome.end, std::mem::take(&mut outcome.tool_calls));

    if outcome.end == AnswerEnd::Complete {
        if let Some(turn) = assembler.map(TurnAssembler::finish) {
            outcome.provider_turn = recorded_turn(request, &turn, prefix);
            outcome.tool_calls = turn.tool_calls;
        }
    }

    Ok(outcome)
}

fn recorded_turn(
    request: &StreamRequest,
    turn: &AssembledTurn,
    prefix: Option<String>,
) -> Option<ProviderTurn> {
    let size = turn
        .items
        .iter()
        .map(|item| item.to_string().len())
        .sum::<usize>();

    (!turn.tool_calls.is_empty() && size <= MAX_TURN_CHARS).then(|| ProviderTurn {
        provider: request.provider,
        model: request.model.trim().to_string(),
        call_ids: turn.tool_calls.iter().map(|call| call.id.clone()).collect(),
        items: turn.items.clone(),
        prefix,
    })
}

async fn until_cancelled<T>(
    work: impl Future<Output = T>,
    cancellation: &Cancellation,
) -> Option<T> {
    tokio::select! {
        biased;
        _ = cancellation.notified() => None,
        result = work => Some(result),
    }
}

/// The request to send, with the digest Anthropic turns are recorded under.
fn build_http_request(
    http: &Client,
    request: &StreamRequest,
    base_url: &str,
    key: Option<&SecretString>,
) -> CommandResult<(RequestBuilder, Option<String>)> {
    let base = base_url.trim_end_matches('/');
    let accept = if is_streamed(request) {
        "text/event-stream"
    } else {
        "application/json"
    };
    let post = |url: String| {
        http.post(url)
            .header(reqwest::header::ACCEPT, accept)
            .header(reqwest::header::CONTENT_TYPE, "application/json")
    };

    match request.provider {
        ProviderId::Openai => {
            let key = required_key(request.provider, key)?;

            Ok((
                post(format!("{base}/responses"))
                    .bearer_auth(key.expose_secret())
                    .json(&responses_payload(request)),
                None,
            ))
        }
        ProviderId::Openrouter | ProviderId::Kloster => {
            let key = required_key(request.provider, key)?;

            Ok((
                post(format!("{base}/chat/completions"))
                    .bearer_auth(key.expose_secret())
                    .json(&chat_completions_payload(request)),
                None,
            ))
        }
        ProviderId::Ollama => Ok((
            post(format!("{base}/api/chat")).json(&ollama::chat_payload(request)),
            None,
        )),
        ProviderId::OpenaiCompatible => {
            let mut builder =
                post(format!("{base}/chat/completions")).json(&chat_completions_payload(request));

            if let Some(key) = key {
                builder = builder.bearer_auth(key.expose_secret());
            }

            Ok((builder, None))
        }
        ProviderId::Anthropic => {
            let key = required_key(request.provider, key)?;
            let (payload, prefix) = anthropic_payload(request);

            Ok((
                post(format!("{base}/messages"))
                    .header("x-api-key", key.expose_secret())
                    .header("anthropic-version", "2023-06-01")
                    .json(&payload),
                Some(prefix),
            ))
        }
        ProviderId::Google => {
            let key = required_key(request.provider, key)?;
            let model = request
                .model
                .trim()
                .strip_prefix("models/")
                .unwrap_or(request.model.trim());

            if model.is_empty()
                || !model.chars().all(|character| {
                    character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_')
                })
            {
                return Err(CommandError::new(
                    "invalid_request",
                    "The selected Gemini model id is not valid.",
                ));
            }

            let mut url = Url::parse(&format!("{base}/models/{model}:streamGenerateContent"))
                .map_err(|_| {
                    CommandError::new("invalid_base_url", "The Gemini endpoint is invalid.")
                })?;
            url.query_pairs_mut().append_pair("alt", "sse");

            Ok((
                post(url.into())
                    .header("x-goog-api-key", key.expose_secret())
                    .json(&gemini_payload(request)),
                None,
            ))
        }
    }
}

fn required_key(provider: ProviderId, key: Option<&SecretString>) -> CommandResult<&SecretString> {
    key.ok_or_else(|| {
        CommandError::new(
            "provider_not_configured",
            format!("Connect {} with an API key first.", provider.display_name()),
        )
    })
}

fn emit_texts<F>(emit: &F, chunk: &ParsedChunk) -> CommandResult<()>
where
    F: Fn(AiEvent) -> CommandResult<()>,
{
    for text in &chunk.texts {
        emit(AiEvent::TextDelta { text: text.clone() })?;
    }

    Ok(())
}

fn emit_usage<F>(emit: &F, outcome: &StreamOutcome) -> CommandResult<()>
where
    F: Fn(AiEvent) -> CommandResult<()>,
{
    if outcome.input_tokens.is_some() || outcome.output_tokens.is_some() {
        emit(AiEvent::Usage {
            input_tokens: outcome.input_tokens,
            output_tokens: outcome.output_tokens,
        })?;
    }

    Ok(())
}

fn handle_event_data<F>(
    request: &StreamRequest,
    data: &str,
    key: Option<&SecretString>,
    emit: &F,
    assembler: &mut Option<TurnAssembler>,
    outcome: &mut StreamOutcome,
) -> CommandResult<bool>
where
    F: Fn(AiEvent) -> CommandResult<()>,
{
    if data.trim() == "[DONE]" {
        return Ok(true);
    }

    let provider = request.provider;
    let chunk = match provider {
        ProviderId::Openai => parse_response_event(provider, data, key)?,
        ProviderId::Openrouter | ProviderId::Kloster | ProviderId::OpenaiCompatible => {
            parse_openai_chunk(provider, data, key)?
        }
        ProviderId::Anthropic => parse_anthropic_event(provider, data, key)?,
        ProviderId::Google => parse_gemini_chunk(provider, data, key)?,
        ProviderId::Ollama => ollama::parse_chunk(data)?,
    };

    if let Some(assembler) = assembler {
        if let Ok(event) = serde_json::from_str(data) {
            assembler.push(&event);
        }
    }

    emit_texts(emit, &chunk)?;

    if chunk.input_tokens.is_some() {
        outcome.input_tokens = chunk.input_tokens;
    }

    if chunk.output_tokens.is_some() {
        outcome.output_tokens = chunk.output_tokens;
    }

    outcome.tool_calls.extend(chunk.tool_calls);

    if chunk.stop_reason.is_some() {
        outcome.stop_reason = chunk.stop_reason;
    }

    Ok(chunk.done)
}
