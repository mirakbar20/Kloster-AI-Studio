use super::types::ProviderId;
use crate::db::{Database, delete_setting, get_setting, set_setting};
use crate::error::{CommandError, CommandResult};
use serde::Serialize;
use url::{Host, Url};

fn base_url_key(provider: ProviderId) -> String {
    format!("ai.provider.{}.base_url", provider.as_str())
}

pub fn models_cache_key(provider: ProviderId) -> String {
    format!("ai.models_cache.{}", provider.as_str())
}

fn is_loopback_host(url: &Url) -> bool {
    match url.host() {
        Some(Host::Domain(domain)) => {
            let domain = domain.trim_end_matches('.');
            domain.eq_ignore_ascii_case("localhost")
                || domain.to_ascii_lowercase().ends_with(".localhost")
        }
        Some(Host::Ipv4(address)) => address.is_loopback(),
        Some(Host::Ipv6(address)) => address.to_canonical().is_loopback(),
        None => false,
    }
}

/// A literal address on the user's own network. Names are excluded because they can resolve anywhere.
fn is_private_address(url: &Url) -> bool {
    match url.host() {
        Some(Host::Ipv4(address)) => address.is_private(),
        Some(Host::Ipv6(address)) => (address.segments()[0] & 0xfe00) == 0xfc00,
        _ => false,
    }
}

/// Unencrypted HTTP is acceptable for a server on this computer. On the local network it may carry
/// prompts, but never a stored API key.
pub fn ensure_key_transport(base_url: &str, has_key: bool) -> CommandResult<()> {
    let encrypted_or_local =
        Url::parse(base_url).is_ok_and(|url| url.scheme() == "https" || is_loopback_host(&url));

    if has_key && !encrypted_or_local {
        return Err(CommandError::new(
            "insecure_endpoint",
            "The API key is not sent over unencrypted HTTP to another computer. Use an https address, or disconnect this provider and add it again without a key.",
        ));
    }

    Ok(())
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

    if url.scheme() == "http" && !is_loopback_host(&url) && !is_private_address(&url) {
        return Err(CommandError::new(
            "invalid_base_url",
            "Unencrypted http is only allowed for this computer or a private network address. Use https.",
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
        // Validated again on use: an address saved by an earlier version may no longer be allowed.
        ProviderId::OpenaiCompatible => stored_base_url(database, provider)?
            .filter(|value| !value.trim().is_empty())
            .ok_or_else(|| {
                CommandError::new(
                    "provider_not_configured",
                    "Set the base URL for the OpenAI-compatible endpoint first.",
                )
            })
            .and_then(|value| normalize_base_url(&value)),
        ProviderId::Kloster => super::kloster::required_base_url().map(str::to_string),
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

const OLLAMA_CONNECTED: &str = "ai.provider.ollama.connected";

/// Ollama has neither a key nor an address to save, so the choice to use it is kept by itself.
pub fn ollama_connected(database: &Database) -> CommandResult<bool> {
    Ok(database
        .with_connection(|connection| get_setting(connection, OLLAMA_CONNECTED))?
        .is_some())
}

pub fn set_ollama_connected(database: &Database, connected: bool) -> CommandResult<()> {
    database.with_connection(|connection| {
        if connected {
            set_setting(connection, OLLAMA_CONNECTED, "true")
        } else {
            delete_setting(connection, OLLAMA_CONNECTED)
        }
    })
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedBaseUrl {
    pub base_url: Option<String>,
    pub key_removed: bool,
}

fn same_origin(left: &str, right: &str) -> bool {
    match (Url::parse(left), Url::parse(right)) {
        (Ok(left), Ok(right)) => left.origin() == right.origin(),
        _ => false,
    }
}

/// Saves a new endpoint. A stored key belongs to the server it was entered for, so it is removed
/// before the address starts pointing at a different scheme, host, or port.
pub fn change_base_url(
    database: &Database,
    provider: ProviderId,
    raw: Option<&str>,
    has_key: impl FnOnce() -> CommandResult<bool>,
    remove_key: impl FnOnce() -> CommandResult<()>,
) -> CommandResult<SavedBaseUrl> {
    let next = raw
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(normalize_base_url)
        .transpose()?;
    let previous = stored_base_url(database, provider)?;
    let keeps_server = match (&previous, &next) {
        (Some(previous), Some(next)) => same_origin(previous, next),
        _ => false,
    };
    let key_removed = provider == ProviderId::OpenaiCompatible && !keeps_server && has_key()?;

    if key_removed {
        remove_key()?;
    }

    Ok(SavedBaseUrl {
        base_url: save_base_url(database, provider, next.as_deref())?,
        key_removed,
    })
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
    fn plain_http_is_limited_to_local_servers_and_never_carries_a_key_off_the_computer() {
        for (value, allowed, key_allowed) in [
            ("http://localhost:11434/v1", true, true),
            ("http://127.0.0.1:8080", true, true),
            ("http://[::1]:8080", true, true),
            ("http://192.168.1.5/v1", true, false),
            ("http://10.0.0.7/v1", true, false),
            ("http://[fd00::1]/v1", true, false),
            ("https://api.example.com/v1", true, true),
            ("http://api.example.com/v1", false, false),
            ("http://localhost.example.com/v1", false, false),
            ("http://8.8.8.8/v1", false, false),
            ("http://169.254.169.254/latest", false, false),
        ] {
            assert_eq!(normalize_base_url(value).is_ok(), allowed, "{value}");
            assert_eq!(
                ensure_key_transport(value, true).is_ok(),
                key_allowed,
                "{value}"
            );
            assert!(ensure_key_transport(value, false).is_ok());
        }
    }

    #[test]
    fn a_previously_saved_public_http_address_is_refused_on_use() {
        let database = Database::open_in_memory().expect("database");
        database
            .with_connection(|connection| {
                set_setting(
                    connection,
                    &base_url_key(ProviderId::OpenaiCompatible),
                    "http://api.example.com/v1",
                )
            })
            .expect("legacy value");

        assert_eq!(
            resolve_base_url(&database, ProviderId::OpenaiCompatible)
                .expect_err("must refuse")
                .code,
            "invalid_base_url"
        );
    }

    #[test]
    fn changing_the_server_removes_the_stored_key_first() {
        let database = Database::open_in_memory().expect("database");
        let removed = std::cell::Cell::new(0);
        let change = |value: &str| {
            change_base_url(
                &database,
                ProviderId::OpenaiCompatible,
                Some(value),
                || Ok(true),
                || {
                    removed.set(removed.get() + 1);
                    Ok(())
                },
            )
        };

        assert!(
            change("https://good.example/v1")
                .expect("first")
                .key_removed
        );
        assert_eq!(removed.get(), 1);
        assert!(!change("https://good.example/v2").expect("same").key_removed);
        assert_eq!(removed.get(), 1);
        for other in [
            "https://evil.example/v1",
            "https://evil.example:8443/v1",
            "http://localhost:11434/v1",
        ] {
            assert!(change(other).expect("other server").key_removed, "{other}");
        }
        assert_eq!(removed.get(), 4);

        assert!(change("http://evil.example/v1").is_err());
        assert_eq!(
            removed.get(),
            4,
            "an invalid address must not touch the key"
        );

        let failed = change_base_url(
            &database,
            ProviderId::OpenaiCompatible,
            Some("https://evil.example/v1"),
            || Ok(true),
            || Err(CommandError::new("vault_error", "fixture")),
        );
        assert_eq!(failed.expect_err("vault failure").code, "vault_error");
        assert_eq!(
            stored_base_url(&database, ProviderId::OpenaiCompatible).expect("stored"),
            Some("http://localhost:11434/v1".to_string())
        );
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
