use super::Cancellation;
use super::errors::{http_error, network_error};
use super::parsers::{
    ParsedChunk, parse_anthropic_event, parse_gemini_chunk, parse_non_streaming_anthropic,
    parse_non_streaming_gemini, parse_non_streaming_openai, parse_openai_chunk,
};
use super::payloads::{anthropic_payload, gemini_payload, openai_payload};
use super::sse::SseDecoder;
use super::types::{AiEvent, ProviderId, StreamOutcome, StreamRequest};
use crate::error::{CommandError, CommandResult};
use futures_util::StreamExt;
use reqwest::{Client, RequestBuilder};
use secrecy::{ExposeSecret, SecretString};
use std::time::Duration;
use url::Url;

/// Full-lifecycle bound for a provider request, covering dispatch, response headers, response
/// body consumption, and the complete SSE stream. A timeout returns `provider_timeout` without
/// automatic retry and without claiming the provider rolled the request back.
pub(crate) const DEFAULT_REQUEST_TIMEOUT: Duration = Duration::from_secs(180);

fn uses_tools(request: &StreamRequest) -> bool {
    request
        .tools
        .as_ref()
        .is_some_and(|tools| !tools.is_empty())
}

fn cancelled_outcome() -> StreamOutcome {
    StreamOutcome {
        stop_reason: Some("cancelled".to_string()),
        ..StreamOutcome::default()
    }
}

fn request_timeout_error() -> CommandError {
    CommandError::new(
        "provider_timeout",
        "The provider request timed out; its outcome may be unknown.",
    )
}

/// Runs one provider request under `DEFAULT_REQUEST_TIMEOUT`.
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
    stream_chat_with_timeout(
        http,
        request,
        base_url,
        key,
        cancellation,
        DEFAULT_REQUEST_TIMEOUT,
        emit,
    )
    .await
}

pub(crate) async fn stream_chat_with_timeout<F>(
    http: &Client,
    request: &StreamRequest,
    base_url: &str,
    key: Option<&SecretString>,
    cancellation: &Cancellation,
    request_timeout: Duration,
    emit: F,
) -> CommandResult<StreamOutcome>
where
    F: Fn(AiEvent) -> CommandResult<()> + Send,
{
    if cancellation.is_cancelled() {
        return Ok(cancelled_outcome());
    }

    match tokio::time::timeout(
        request_timeout,
        run_lifecycle(http, request, base_url, key, cancellation, emit),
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
    emit: F,
) -> CommandResult<StreamOutcome>
where
    F: Fn(AiEvent) -> CommandResult<()> + Send,
{
    if cancellation.is_cancelled() {
        return Ok(cancelled_outcome());
    }

    let request_builder = build_http_request(http, request, base_url, key)?;
    let response = tokio::select! {
        biased;
        _ = cancellation.notified() => return Ok(cancelled_outcome()),
        result = request_builder.send() => result.map_err(|_| network_error(request.provider))?,
    };
    let status = response.status();

    if !status.is_success() {
        let Some(body) = read_text_cancellable(response, cancellation).await else {
            return Ok(cancelled_outcome());
        };
        let body = body.unwrap_or_default();
        return Err(http_error(request.provider, status, &body, key));
    }

    if uses_tools(request) {
        let Some(body) = read_text_cancellable(response, cancellation).await else {
            return Ok(cancelled_outcome());
        };
        let body = body.map_err(|_| network_error(request.provider))?;
        let chunk = match request.provider {
            ProviderId::Openai | ProviderId::OpenaiCompatible => {
                parse_non_streaming_openai(request.provider, &body, key)?
            }
            ProviderId::Anthropic => parse_non_streaming_anthropic(request.provider, &body, key)?,
            ProviderId::Google => parse_non_streaming_gemini(request.provider, &body, key)?,
        };

        emit_texts(&emit, &chunk)?;
        let mut outcome = StreamOutcome {
            stop_reason: chunk.stop_reason,
            input_tokens: chunk.input_tokens,
            output_tokens: chunk.output_tokens,
            tool_calls: chunk.tool_calls,
        };
        emit_usage(&emit, &outcome)?;

        if outcome.stop_reason.is_none() {
            outcome.stop_reason = Some("completed".to_string());
        }

        return Ok(outcome);
    }

    let is_event_stream = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value.contains("text/event-stream"));

    if !is_event_stream {
        let Some(body) = read_text_cancellable(response, cancellation).await else {
            return Ok(cancelled_outcome());
        };
        let body = body.map_err(|_| network_error(request.provider))?;

        let chunk = match request.provider {
            ProviderId::Openai | ProviderId::OpenaiCompatible => {
                parse_non_streaming_openai(request.provider, &body, key)?
            }
            _ => {
                return Err(CommandError::new(
                    "provider_stream_error",
                    format!(
                        "{} did not return an event stream.",
                        request.provider.display_name()
                    ),
                ));
            }
        };

        emit_texts(&emit, &chunk)?;
        let mut outcome = StreamOutcome {
            stop_reason: chunk.stop_reason,
            input_tokens: chunk.input_tokens,
            output_tokens: chunk.output_tokens,
            ..StreamOutcome::default()
        };
        emit_usage(&emit, &outcome)?;

        if outcome.stop_reason.is_none() {
            outcome.stop_reason = Some("completed".to_string());
        }

        return Ok(outcome);
    }

    let mut stream = response.bytes_stream();
    let mut decoder = SseDecoder::default();
    let mut outcome = StreamOutcome::default();
    let mut terminated = false;

    'stream: loop {
        if cancellation.is_cancelled() {
            emit_usage(&emit, &outcome)?;
            return Ok(cancelled_outcome());
        }

        let next = tokio::select! {
            biased;
            _ = cancellation.notified() => {
                emit_usage(&emit, &outcome)?;
                return Ok(cancelled_outcome());
            }
            chunk = stream.next() => chunk,
        };

        let Some(chunk) = next else {
            break;
        };

        let bytes = chunk.map_err(|_| {
            CommandError::new(
                "provider_stream_error",
                "The provider stream was interrupted before completion.",
            )
        })?;

        for data in decoder.push(&bytes)? {
            if handle_event_data(request.provider, &data, key, &emit, &mut outcome)? {
                terminated = true;
                break 'stream;
            }

            if cancellation.is_cancelled() {
                emit_usage(&emit, &outcome)?;
                return Ok(cancelled_outcome());
            }
        }
    }

    if !terminated {
        if let Some(data) = decoder.finish() {
            handle_event_data(request.provider, &data, key, &emit, &mut outcome)?;
        }
    }

    emit_usage(&emit, &outcome)?;

    if outcome.stop_reason.is_none() {
        outcome.stop_reason = Some("stream_ended".to_string());
    }

    Ok(outcome)
}

async fn read_text_cancellable(
    response: reqwest::Response,
    cancellation: &Cancellation,
) -> Option<Result<String, reqwest::Error>> {
    tokio::select! {
        biased;
        _ = cancellation.notified() => None,
        result = response.text() => Some(result),
    }
}

fn build_http_request(
    http: &Client,
    request: &StreamRequest,
    base_url: &str,
    key: Option<&SecretString>,
) -> CommandResult<RequestBuilder> {
    let base = base_url.trim_end_matches('/');
    let accept = if uses_tools(request) {
        "application/json"
    } else {
        "text/event-stream"
    };

    match request.provider {
        ProviderId::Openai | ProviderId::OpenaiCompatible => {
            let mut builder = http
                .post(format!("{base}/chat/completions"))
                .header(reqwest::header::ACCEPT, accept)
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .json(&openai_payload(request));

            if let Some(key) = key {
                builder = builder.bearer_auth(key.expose_secret());
            }

            Ok(builder)
        }
        ProviderId::Anthropic => {
            let key = key.ok_or_else(|| {
                CommandError::new(
                    "provider_not_configured",
                    "Connect Anthropic with an API key first.",
                )
            })?;

            Ok(http
                .post(format!("{base}/messages"))
                .header(reqwest::header::ACCEPT, accept)
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .header("x-api-key", key.expose_secret())
                .header("anthropic-version", "2023-06-01")
                .json(&anthropic_payload(request)))
        }
        ProviderId::Google => {
            let key = key.ok_or_else(|| {
                CommandError::new(
                    "provider_not_configured",
                    "Connect Google Gemini with an API key first.",
                )
            })?;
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

            let method = if uses_tools(request) {
                "generateContent"
            } else {
                "streamGenerateContent"
            };
            let mut url = Url::parse(&format!("{base}/models/{model}:{method}")).map_err(|_| {
                CommandError::new("invalid_base_url", "The Gemini endpoint is invalid.")
            })?;
            url.query_pairs_mut()
                .append_pair("key", key.expose_secret());

            if !uses_tools(request) {
                url.query_pairs_mut().append_pair("alt", "sse");
            }

            Ok(http
                .post(url)
                .header(reqwest::header::ACCEPT, accept)
                .header(reqwest::header::CONTENT_TYPE, "application/json")
                .json(&gemini_payload(request)))
        }
    }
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
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
    emit: &F,
    outcome: &mut StreamOutcome,
) -> CommandResult<bool>
where
    F: Fn(AiEvent) -> CommandResult<()>,
{
    if data.trim() == "[DONE]" {
        return Ok(true);
    }

    let chunk = match provider {
        ProviderId::Openai | ProviderId::OpenaiCompatible => {
            parse_openai_chunk(provider, data, key)?
        }
        ProviderId::Anthropic => parse_anthropic_event(provider, data, key)?,
        ProviderId::Google => parse_gemini_chunk(provider, data, key)?,
    };

    emit_texts(emit, &chunk)?;

    if chunk.input_tokens.is_some() {
        outcome.input_tokens = chunk.input_tokens;
    }

    if chunk.output_tokens.is_some() {
        outcome.output_tokens = chunk.output_tokens;
    }

    if chunk.stop_reason.is_some() {
        outcome.stop_reason = chunk.stop_reason;
    }

    Ok(chunk.done)
}
