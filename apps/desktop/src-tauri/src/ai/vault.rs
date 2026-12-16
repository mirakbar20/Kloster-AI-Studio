use super::types::ProviderId;
use crate::error::{CommandError, CommandResult};
use secrecy::SecretString;

const SERVICE: &str = "ai.kloster.studio";
const MAX_KEY_BYTES: usize = 8192;

fn vault_entry(provider: ProviderId) -> CommandResult<keyring::Entry> {
    keyring::Entry::new(SERVICE, &format!("provider-key:{}", provider.as_str())).map_err(|_| {
        CommandError::new(
            "vault_error",
            "The operating system credential vault is unavailable.",
        )
    })
}

pub fn get_provider_key(provider: ProviderId) -> CommandResult<Option<SecretString>> {
    match vault_entry(provider)?.get_password() {
        Ok(password) => Ok(Some(SecretString::from(password))),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err(CommandError::new(
            "vault_error",
            "Could not read the provider key from the OS credential vault.",
        )),
    }
}

pub fn set_provider_key(provider: ProviderId, raw_key: &str) -> CommandResult<()> {
    let key = raw_key.trim();

    if key.is_empty() {
        return Err(CommandError::new("invalid_api_key", "Enter an API key."));
    }

    if key.len() > MAX_KEY_BYTES {
        return Err(CommandError::new(
            "invalid_api_key",
            "The API key is too long.",
        ));
    }

    if key.chars().any(char::is_control) {
        return Err(CommandError::new(
            "invalid_api_key",
            "The API key contains unsupported control characters.",
        ));
    }

    vault_entry(provider)?.set_password(key).map_err(|_| {
        CommandError::new(
            "vault_error",
            "Could not store the provider key in the OS credential vault.",
        )
    })
}

pub fn delete_provider_key(provider: ProviderId) -> CommandResult<()> {
    match vault_entry(provider)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err(CommandError::new(
            "vault_error",
            "Could not remove the provider key from the OS credential vault.",
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_empty_or_control_keys_before_touching_the_vault() {
        let empty = set_provider_key(ProviderId::Openai, "   ").expect_err("empty key");
        assert_eq!(empty.code, "invalid_api_key");

        let control = set_provider_key(ProviderId::Openai, "abc\n123").expect_err("control char");
        assert_eq!(control.code, "invalid_api_key");

        let long = "x".repeat(MAX_KEY_BYTES + 1);
        let too_long = set_provider_key(ProviderId::Openai, &long).expect_err("long key");
        assert_eq!(too_long.code, "invalid_api_key");
    }

    #[test]
    #[ignore = "writes a self-test entry to the real OS credential vault; run manually"]
    fn os_credential_vault_round_trip() {
        let entry =
            keyring::Entry::new(SERVICE, "kloster-vault-selftest").expect("self-test entry");

        entry
            .set_password("selftest-value")
            .expect("store self-test");
        assert_eq!(
            entry.get_password().expect("read self-test"),
            "selftest-value"
        );
        entry.delete_credential().expect("delete self-test");
        assert!(matches!(entry.get_password(), Err(keyring::Error::NoEntry)));
    }
}
