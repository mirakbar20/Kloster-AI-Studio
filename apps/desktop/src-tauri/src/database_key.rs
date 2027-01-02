//! The key of the encrypted database. It lives in the password store of the system and in a recovery
//! file that the person saves. It never goes to the renderer, a log, or the database itself.

use crate::error::{CommandError, CommandResult};
use secrecy::{ExposeSecret, SecretString};

const KEY_BYTES: usize = 32;
const VAULT_USER: &str = "database-key";
const RECOVERY_PREFIX: &str = "key: ";

#[derive(Clone)]
pub(crate) struct DatabaseKey(SecretString);

impl std::fmt::Debug for DatabaseKey {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("DatabaseKey(..)")
    }
}

impl DatabaseKey {
    pub(crate) fn generate() -> CommandResult<Self> {
        let mut bytes = [0_u8; KEY_BYTES];
        getrandom::fill(&mut bytes).map_err(|_| unavailable())?;
        Ok(Self(SecretString::from(hex::encode(bytes))))
    }

    pub(crate) fn from_hex(text: &str) -> Option<Self> {
        let text = text.trim();
        (text.len() == KEY_BYTES * 2 && text.bytes().all(|byte| byte.is_ascii_hexdigit()))
            .then(|| Self(SecretString::from(text.to_ascii_lowercase())))
    }

    /// The form in which SQLCipher takes a key as it is, without deriving one from a password.
    pub(crate) fn sql_value(&self) -> SecretString {
        SecretString::from(format!("x'{}'", self.0.expose_secret()))
    }

    pub(crate) fn matches(&self, other: &Self) -> bool {
        self.0.expose_secret() == other.0.expose_secret()
    }

    /// The text of a recovery file.
    pub(crate) fn recovery_text(&self) -> SecretString {
        SecretString::from(format!(
            "Kloster AI Studio recovery key\n\
             Anyone who has this file and a copy of your data can read your history.\n\
             {RECOVERY_PREFIX}{}\n",
            self.0.expose_secret()
        ))
    }

    pub(crate) fn from_recovery_text(text: &str) -> Option<Self> {
        text.lines()
            .find_map(|line| line.trim().strip_prefix(RECOVERY_PREFIX))
            .and_then(Self::from_hex)
    }
}

pub(crate) trait KeyStore {
    /// `None` only when the store works and has no key.
    fn load(&self) -> CommandResult<Option<DatabaseKey>>;
    fn save(&self, key: &DatabaseKey) -> CommandResult<()>;
}

/// The password store of the system. The service is the identifier of the app, so that a test build
/// never touches the key of the installed one.
pub(crate) struct VaultKeyStore {
    service: String,
}

impl VaultKeyStore {
    pub(crate) fn new(service: impl Into<String>) -> Self {
        Self {
            service: service.into(),
        }
    }

    fn entry(&self) -> CommandResult<keyring::Entry> {
        keyring::Entry::new(&self.service, VAULT_USER).map_err(|_| unavailable())
    }
}

impl KeyStore for VaultKeyStore {
    fn load(&self) -> CommandResult<Option<DatabaseKey>> {
        let value = if cfg!(target_os = "macos") {
            security_tool::read(&self.service)?
        } else {
            match self.entry()?.get_password() {
                Ok(value) => Some(SecretString::from(value)),
                Err(keyring::Error::NoEntry) => None,
                Err(_) => return Err(unavailable()),
            }
        };
        // A value that is not a key is not replaced: something else wrote it.
        value
            .map(|value| DatabaseKey::from_hex(value.expose_secret()).ok_or_else(unavailable))
            .transpose()
    }

    fn save(&self, key: &DatabaseKey) -> CommandResult<()> {
        if cfg!(target_os = "macos") {
            return security_tool::write(&self.service, &key.0);
        }
        self.entry()?
            .set_password(key.0.expose_secret())
            .map_err(|_| unavailable())
    }
}

/// On macOS the Keychain lets only the program that saved an item read it without a question. An app
/// without a developer certificate is a different program after every update, so it would ask for the
/// password of the Mac each time. The system's own `security` tool saves and reads the key instead.
mod security_tool {
    use super::*;
    use std::io::Write;
    use std::process::{Command, Stdio};

    const TOOL: &str = "/usr/bin/security";
    const NOT_FOUND: i32 = 44;

    pub(super) fn read(service: &str) -> CommandResult<Option<SecretString>> {
        let output = Command::new(TOOL)
            .args([
                "find-generic-password",
                "-s",
                service,
                "-a",
                VAULT_USER,
                "-w",
            ])
            .output()
            .map_err(|_| unavailable())?;
        match output.status.code() {
            Some(0) => String::from_utf8(output.stdout)
                .map(|value| Some(SecretString::from(value)))
                .map_err(|_| unavailable()),
            Some(NOT_FOUND) => Ok(None),
            _ => Err(unavailable()),
        }
    }

    /// The key goes through the input of the tool: arguments of a process can be seen by others.
    pub(super) fn write(service: &str, key: &SecretString) -> CommandResult<()> {
        let mut child = Command::new(TOOL)
            .arg("-i")
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|_| unavailable())?;
        let line = SecretString::from(format!(
            "add-generic-password -U -s \"{service}\" -a {VAULT_USER} -w {}\n",
            key.expose_secret()
        ));
        let sent = child
            .stdin
            .take()
            .is_some_and(|mut input| input.write_all(line.expose_secret().as_bytes()).is_ok());
        let ended = child.wait().is_ok_and(|status| status.success());
        if sent && ended {
            Ok(())
        } else {
            Err(unavailable())
        }
    }

    #[cfg(test)]
    pub(super) fn delete(service: &str) -> bool {
        Command::new(TOOL)
            .args(["delete-generic-password", "-s", service, "-a", VAULT_USER])
            .output()
            .is_ok_and(|output| output.status.success())
    }
}

fn unavailable() -> CommandError {
    CommandError::new(
        "database_key_unavailable",
        "The password store of the system is unavailable.",
    )
}

/// The key in the store, or a new one that was saved and read back.
pub(crate) fn key_for_new_database(store: &dyn KeyStore) -> CommandResult<DatabaseKey> {
    if let Some(key) = store.load()? {
        return Ok(key);
    }
    let key = DatabaseKey::generate()?;
    store.save(&key)?;
    match store.load()? {
        Some(saved) if saved.matches(&key) => Ok(key),
        _ => Err(unavailable()),
    }
}

#[cfg(test)]
pub(crate) mod testing {
    use super::*;
    use std::sync::Mutex;

    /// A password store in memory, so that tests never touch the real one.
    #[derive(Default)]
    pub(crate) struct MemoryKeyStore {
        pub(crate) key: Mutex<Option<DatabaseKey>>,
        pub(crate) broken: bool,
    }

    impl MemoryKeyStore {
        pub(crate) fn holding(key: DatabaseKey) -> Self {
            Self {
                key: Mutex::new(Some(key)),
                broken: false,
            }
        }

        pub(crate) fn broken() -> Self {
            Self {
                key: Mutex::new(None),
                broken: true,
            }
        }
    }

    impl KeyStore for MemoryKeyStore {
        fn load(&self) -> CommandResult<Option<DatabaseKey>> {
            if self.broken {
                return Err(unavailable());
            }
            Ok(self.key.lock().expect("key").clone())
        }

        fn save(&self, key: &DatabaseKey) -> CommandResult<()> {
            if self.broken {
                return Err(unavailable());
            }
            *self.key.lock().expect("key") = Some(key.clone());
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::testing::MemoryKeyStore;
    use super::*;

    #[test]
    fn a_recovery_file_gives_the_same_key_back() {
        let key = DatabaseKey::generate().expect("key");
        let text = key.recovery_text();
        let read = DatabaseKey::from_recovery_text(&text.expose_secret().replace('\n', "\r\n"))
            .expect("read");
        assert!(read.matches(&key));
        for not_a_key in ["", "key: 1234", "Kloster", &"a".repeat(64)] {
            assert!(DatabaseKey::from_recovery_text(not_a_key).is_none());
        }
        assert_eq!(format!("{key:?}"), "DatabaseKey(..)");
    }

    #[test]
    #[ignore = "writes a self-test entry to the real OS credential vault; run manually"]
    fn os_credential_vault_round_trip_of_the_database_key() {
        let store = VaultKeyStore::new("ai.kloster.studio.selftest");
        let key = key_for_new_database(&store).expect("make");
        assert!(store.load().expect("read").expect("there").matches(&key));
        if cfg!(target_os = "macos") {
            assert!(security_tool::delete(&store.service));
        } else {
            store
                .entry()
                .expect("entry")
                .delete_credential()
                .expect("delete");
        }
        assert!(store.load().expect("read").is_none());
    }

    #[test]
    fn a_key_is_made_once_and_then_kept() {
        let store = MemoryKeyStore::default();
        let first = key_for_new_database(&store).expect("first");
        let second = key_for_new_database(&store).expect("second");
        assert!(first.matches(&second));
        assert!(!first.matches(&DatabaseKey::generate().expect("other")));
        assert!(key_for_new_database(&MemoryKeyStore::broken()).is_err());
    }
}
