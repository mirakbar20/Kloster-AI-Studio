use super::types::ProviderId;
use crate::error::CommandError;
use reqwest::StatusCode;
use secrecy::{ExposeSecret, SecretString};
use serde_json::Value;

pub fn redact_secret(text: &str, key: Option<&SecretString>) -> String {
    let mut redacted = text.to_string();

    if let Some(key) = key {
        let secret = key.expose_secret();
        if !secret.is_empty() {
            redacted = redacted.replace(secret, "[redacted]");
        }
    }

    let normalized: String = redacted
        .chars()
        .map(|character| {
            if character.is_control() && character != '\n' && character != '\t' {
                ' '
            } else {
                character
            }
        })
        .collect();

    normalized.trim().chars().take(500).collect()
}

pub fn extract_error_message(body: &str) -> Option<String> {
    let value: Value = serde_json::from_str(body).ok()?;

    value
        .pointer("/error/message")
        .or_else(|| value.pointer("/response/error/message"))
        .and_then(Value::as_str)
        .or_else(|| value.get("message").and_then(Value::as_str))
        .or_else(|| value.get("error").and_then(Value::as_str))
        .map(str::to_string)
        .filter(|message| !message.trim().is_empty())
}

/// OpenRouter answers 404 when none of the companies behind a model accepts tools.
fn refuses_tools(message: &str) -> bool {
    let lower = message.to_ascii_lowercase();

    lower.contains("tool")
        && (lower.contains("not support")
            || lower.contains("unsupported")
            || lower.contains("no endpoints found that support"))
}

/// The account has no money or prepaid use left. Waiting, as with a rate limit, does not help.
fn is_out_of_credit(status: StatusCode, body: &str) -> bool {
    status == StatusCode::PAYMENT_REQUIRED
        || body.contains("insufficient_quota")
        || body.contains("credit balance is too low")
}

pub fn network_error(provider: ProviderId) -> CommandError {
    CommandError::new(
        "provider_unreachable",
        format!(
            "Could not reach {}. Check the network connection and endpoint.",
            provider.display_name()
        ),
    )
}

pub fn http_error(
    provider: ProviderId,
    status: StatusCode,
    body: &str,
    key: Option<&SecretString>,
) -> CommandError {
    if provider == ProviderId::Kloster
        && let Some(refusal) = super::kloster::refusal(body)
    {
        return refusal;
    }

    let detail = extract_error_message(body)
        .map(|message| redact_secret(&message, key))
        .filter(|message| !message.is_empty());

    if is_out_of_credit(status, body) {
        return CommandError::new(
            "provider_no_credit",
            format!(
                "There is no credit left on the {} account.",
                provider.display_name()
            ),
        );
    }

    if matches!(status.as_u16(), 400 | 404 | 422) && detail.as_deref().is_some_and(refuses_tools) {
        return CommandError::new(
            "provider_tools_unsupported",
            format!(
                "{} rejected native tool calling; retry with the JSON action fallback.",
                provider.display_name()
            ),
        );
    }

    if provider == ProviderId::Ollama
        && status.is_server_error()
        && detail
            .as_deref()
            .is_some_and(|message| message.to_ascii_lowercase().contains("memory"))
    {
        return CommandError::new(
            "ollama_no_memory",
            "This computer does not have enough free memory for the model.",
        );
    }

    match status.as_u16() {
        300..=399 => CommandError::new(
            "provider_redirect_blocked",
            format!(
                "{} redirected the request to another address. Redirects are not followed; enter the final address instead.",
                provider.display_name()
            ),
        ),
        401 => CommandError::new(
            "provider_auth_failed",
            "The provider rejected the API key. Check the key and try again.",
        ),
        403 => CommandError::new(
            "provider_access_denied",
            "The provider refused access. The region, account, or key may not be allowed to use it.",
        ),
        429 => CommandError::new(
            "provider_rate_limited",
            "The provider rate limit was reached. Try again shortly.",
        ),
        404 => CommandError::new(
            "provider_endpoint_error",
            format!(
                "{} returned 404. Check the model or endpoint.",
                provider.display_name()
            ),
        ),
        500..=599 => CommandError::new(
            "provider_unavailable",
            format!("{} is temporarily unavailable.", provider.display_name()),
        ),
        _ => {
            let message = detail.unwrap_or_else(|| "The provider returned an error.".to_string());
            CommandError::new(
                "provider_error",
                format!("{}: {message}", provider.display_name()),
            )
        }
    }
}

pub fn stream_error(provider: ProviderId, body: &str, key: Option<&SecretString>) -> CommandError {
    // OpenRouter reports a failure of the company behind it inside an answer with status 200, and
    // Kloster passes it on.
    if matches!(provider, ProviderId::Openrouter | ProviderId::Kloster) {
        let status = serde_json::from_str::<Value>(body)
            .ok()
            .and_then(|value| value.pointer("/error/code").and_then(Value::as_u64))
            .and_then(|code| StatusCode::from_u16(u16::try_from(code).ok()?).ok())
            .filter(|status| status.is_client_error() || status.is_server_error());

        // There the account is ours, so its money and key are not the person's problem.
        if provider == ProviderId::Kloster
            && status.is_some_and(|status| matches!(status.as_u16(), 401..=403))
        {
            return http_error(provider, StatusCode::BAD_GATEWAY, "", key);
        }

        if let Some(status) = status {
            return http_error(provider, status, body, key);
        }
    }

    let detail = extract_error_message(body)
        .map(|message| redact_secret(&message, key))
        .filter(|message| !message.is_empty())
        .unwrap_or_else(|| "The provider stream returned malformed data.".to_string());

    CommandError::new(
        "provider_stream_error",
        format!("{} stream error: {detail}", provider.display_name()),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn secret(value: &str) -> SecretString {
        SecretString::from(value.to_string())
    }

    #[test]
    fn redacts_the_api_key_and_truncates() {
        let key = secret("sk-secret-value");
        let message = redact_secret("bad key sk-secret-value rejected", Some(&key));
        assert!(!message.contains("sk-secret-value"));
        assert!(message.contains("[redacted]"));

        let long = "x".repeat(1000);
        assert_eq!(redact_secret(&long, None).chars().count(), 500);
    }

    #[test]
    fn extracts_provider_error_messages() {
        assert_eq!(
            extract_error_message(r#"{"error":{"message":"bad request"}}"#).as_deref(),
            Some("bad request")
        );
        assert_eq!(
            extract_error_message(r#"{"message":"compatible failure"}"#).as_deref(),
            Some("compatible failure")
        );
        assert_eq!(extract_error_message("not json"), None);
    }

    #[test]
    fn maps_http_errors_without_leaking_secrets() {
        let key = secret("test-key-123");
        let auth = http_error(
            ProviderId::Openai,
            StatusCode::UNAUTHORIZED,
            r#"{"error":{"message":"invalid test-key-123"}}"#,
            Some(&key),
        );
        assert_eq!(auth.code, "provider_auth_failed");
        assert!(!auth.message.contains("test-key-123"));

        let denied = http_error(
            ProviderId::Openai,
            StatusCode::FORBIDDEN,
            r#"{"error":{"message":"Country, region, or territory not supported"}}"#,
            Some(&key),
        );
        assert_eq!(denied.code, "provider_access_denied");

        let other = http_error(
            ProviderId::Openai,
            StatusCode::BAD_REQUEST,
            r#"{"error":{"message":"bad test-key-123"}}"#,
            Some(&key),
        );
        assert_eq!(other.code, "provider_error");
        assert!(!other.message.contains("test-key-123"));
        assert!(other.message.contains("[redacted]"));

        let unsupported = http_error(
            ProviderId::Openai,
            StatusCode::BAD_REQUEST,
            r#"{"error":{"message":"tools are not supported for this model"}}"#,
            Some(&key),
        );
        assert_eq!(unsupported.code, "provider_tools_unsupported");

        let no_endpoint = http_error(
            ProviderId::Openrouter,
            StatusCode::NOT_FOUND,
            r#"{"error":{"message":"No endpoints found that support tool use.","code":404}}"#,
            Some(&key),
        );
        assert_eq!(no_endpoint.code, "provider_tools_unsupported");
    }

    #[test]
    fn reads_the_status_that_openrouter_puts_inside_an_answer() {
        let code = |body| stream_error(ProviderId::Openrouter, body, None).code;

        assert_eq!(
            code(r#"{"error":{"message":"Insufficient credits","code":402}}"#),
            "provider_no_credit"
        );
        assert_eq!(
            code(r#"{"error":{"message":"Rate limited","code":429}}"#),
            "provider_rate_limited"
        );
        assert_eq!(
            code(r#"{"error":{"message":"Broken","code":"server_error"}}"#),
            "provider_stream_error"
        );
    }

    #[test]
    fn tells_an_empty_account_from_a_rate_limit() {
        let code = |provider, status, body| http_error(provider, status, body, None).code;

        assert_eq!(
            code(
                ProviderId::Openai,
                StatusCode::TOO_MANY_REQUESTS,
                r#"{"error":{"message":"You exceeded your current quota.","code":"insufficient_quota"}}"#,
            ),
            "provider_no_credit"
        );
        assert_eq!(
            code(
                ProviderId::Anthropic,
                StatusCode::BAD_REQUEST,
                r#"{"error":{"message":"Your credit balance is too low to access the API."}}"#,
            ),
            "provider_no_credit"
        );
        assert_eq!(
            code(
                ProviderId::OpenaiCompatible,
                StatusCode::PAYMENT_REQUIRED,
                ""
            ),
            "provider_no_credit"
        );
        assert_eq!(
            code(
                ProviderId::Google,
                StatusCode::TOO_MANY_REQUESTS,
                r#"{"error":{"message":"You exceeded your current quota."}}"#,
            ),
            "provider_rate_limited"
        );
    }
}
