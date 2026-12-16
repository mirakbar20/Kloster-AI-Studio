use super::types::ProviderId;
use crate::db::{Database, delete_setting, get_setting, set_setting};
use crate::error::{CommandError, CommandResult};
use url::Url;

fn base_url_key(provider: ProviderId) -> String {
    format!("ai.provider.{}.base_url", provider.as_str())
}

pub fn models_cache_key(provider: ProviderId) -> String {
    format!("ai.models_cache.{}", provider.as_str())
}

pub fn normalize_base_url(raw: &str) -> CommandResult<String> {
    let trimmed = raw.trim().trim_end_matches('/');

    if trimmed.is_empty() {
        return Err(CommandError::new(
            "invalid_base_url",
            "Enter a base URL for the OpenAI-compatible endpoint.",
        ));
    }

    let url = Url::parse(trimmed).map_err(|_| {
        CommandError::new(
            "invalid_base_url",
            "The base URL is not a valid absolute URL.",
        )
    })?;

    if !matches!(url.scheme(), "http" | "https") {
        return Err(CommandError::new(
            "invalid_base_url",
            "The base URL must use http or https.",
        ));
    }

    if url.host_str().is_none() {
        return Err(CommandError::new(
            "invalid_base_url",
            "The base URL needs a host.",
        ));
    }

    if !url.username().is_empty() || url.password().is_some() {
        return Err(CommandError::new(
            "invalid_base_url",
            "Do not embed credentials in the base URL; use the API key field.",
        ));
    }

    if url.query().is_some() || url.fragment().is_some() {
        return Err(CommandError::new(
            "invalid_base_url",
            "The base URL must not include a query string or fragment.",
        ));
    }

    Ok(trimmed.to_string())
}

pub fn resolve_base_url(database: &Database, provider: ProviderId) -> CommandResult<String> {
    match provider {
        ProviderId::OpenaiCompatible => stored_base_url(database, provider)?
            .filter(|value| !value.trim().is_empty())
            .ok_or_else(|| {
                CommandError::new(
                    "provider_not_configured",
                    "Set the base URL for the OpenAI-compatible endpoint first.",
                )
            }),
        _ => Ok(provider
            .default_base_url()
            .expect("built-in providers have a default base URL")
            .to_string()),
    }
}

pub fn stored_base_url(database: &Database, provider: ProviderId) -> CommandResult<Option<String>> {
    if provider != ProviderId::OpenaiCompatible {
        return Ok(provider.default_base_url().map(str::to_string));
    }

    database.with_connection(|connection| get_setting(connection, &base_url_key(provider)))
}

pub fn save_base_url(
    database: &Database,
    provider: ProviderId,
    raw: Option<&str>,
) -> CommandResult<Option<String>> {
    if provider != ProviderId::OpenaiCompatible {
        return Err(CommandError::new(
            "invalid_provider",
            "This provider uses a fixed endpoint.",
        ));
    }

    match raw.map(str::trim).filter(|value| !value.is_empty()) {
        Some(value) => {
            let normalized = normalize_base_url(value)?;
            database.with_connection(|connection| {
                set_setting(connection, &base_url_key(provider), &normalized)
            })?;
            Ok(Some(normalized))
        }
        None => {
            database.with_connection(|connection| {
                delete_setting(connection, &base_url_key(provider))
            })?;
            Ok(None)
        }
    }
}

#[cfg(test)]
pub fn provider_has_base_url(database: &Database, provider: ProviderId) -> CommandResult<bool> {
    if provider != ProviderId::OpenaiCompatible {
        return Ok(true);
    }

    Ok(database
        .with_connection(|connection| get_setting(connection, &base_url_key(provider)))?
        .is_some_and(|value| !value.trim().is_empty()))
}

pub fn clear_provider_cache(database: &Database, provider: ProviderId) -> CommandResult<()> {
    database.with_connection(|connection| delete_setting(connection, &models_cache_key(provider)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_valid_base_urls() {
        assert_eq!(
            normalize_base_url(" https://example.com/v1/ ").expect("valid"),
            "https://example.com/v1"
        );
        assert_eq!(
            normalize_base_url("http://localhost:11434/v1").expect("local"),
            "http://localhost:11434/v1"
        );
    }

    #[test]
    fn rejects_invalid_base_urls() {
        for value in [
            "",
            "example.com",
            "ftp://example.com",
            "https://user:secret@example.com",
            "https://example.com/v1?token=1",
            "https://example.com/v1#fragment",
        ] {
            let error = normalize_base_url(value).expect_err("must reject");
            assert_eq!(error.code, "invalid_base_url");
        }
    }

    #[test]
    fn base_urls_are_scoped_to_openai_compatible() {
        let database = Database::open_in_memory().expect("database");

        let error = save_base_url(&database, ProviderId::Openai, Some("https://example.com"))
            .expect_err("fixed provider");
        assert_eq!(error.code, "invalid_provider");

        assert_eq!(
            save_base_url(
                &database,
                ProviderId::OpenaiCompatible,
                Some("http://localhost:11434/v1")
            )
            .expect("save"),
            Some("http://localhost:11434/v1".to_string())
        );
        assert!(provider_has_base_url(&database, ProviderId::OpenaiCompatible).expect("status"));

        save_base_url(&database, ProviderId::OpenaiCompatible, None).expect("clear");
        assert!(!provider_has_base_url(&database, ProviderId::OpenaiCompatible).expect("status"));
    }
}
