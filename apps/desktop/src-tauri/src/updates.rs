//! New versions of the app. The host asks GitHub Releases for the newest version, and it downloads and
//! installs one only after the person asked for it. Every package must carry a signature made with the
//! project's update key, for the very version that was offered.

use crate::AppState;
use crate::error::{CommandError, CommandResult};
use crate::single_instance;
use serde::Serialize;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::ipc::Channel;
use tauri::utils::config::BundleType;
use tauri::utils::platform::bundle_type;
use tauri::{AppHandle, Config, State};
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};

const CHECK_TIMEOUT: Duration = Duration::from_secs(20);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(30 * 60);
const MAX_NOTES_CHARS: usize = 4_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum UpdateMode {
    /// This copy cannot know about new versions: it was built without the update key, or not packaged.
    Off,
    /// The person installs the new package. For a .deb, the app would have to ask for the password of
    /// the computer, and it must never handle that one.
    Announce,
    Install,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub mode: UpdateMode,
    pub current_version: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AvailableUpdate {
    pub version: String,
    pub notes: Option<String>,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    /// Whole percent, or nothing when the server does not say how large the package is.
    pub percent: Option<u8>,
}

#[derive(Default)]
pub struct UpdateState {
    offered: Mutex<Option<Update>>,
    installing: AtomicBool,
}

struct InstallGuard<'a>(&'a AtomicBool);

impl<'a> InstallGuard<'a> {
    fn claim(installing: &'a AtomicBool) -> CommandResult<Self> {
        if installing.swap(true, Ordering::SeqCst) {
            return Err(CommandError::new(
                "update_already_running",
                "The update is already being installed.",
            ));
        }
        Ok(Self(installing))
    }
}

impl Drop for InstallGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

fn updater_setting<'a>(config: &'a Config, key: &str) -> Option<&'a serde_json::Value> {
    config.plugins.0.get("updater")?.get(key)
}

/// Whether this build knows the key that signs updates. Without it nothing could be checked.
pub(crate) fn has_update_key(config: &Config) -> bool {
    updater_setting(config, "pubkey")
        .and_then(serde_json::Value::as_str)
        .is_some_and(|key| !key.trim().is_empty())
}

fn update_mode(has_key: bool, bundle: Option<BundleType>) -> UpdateMode {
    match (has_key, bundle) {
        (false, _) | (_, None) => UpdateMode::Off,
        (true, Some(BundleType::Deb | BundleType::Rpm)) => UpdateMode::Announce,
        (true, Some(_)) => UpdateMode::Install,
    }
}

fn current_mode(app: &AppHandle) -> UpdateMode {
    if tauri::is_dev() {
        return UpdateMode::Off;
    }
    update_mode(has_update_key(app.config()), bundle_type())
}

/// How this copy was installed, for a problem report.
pub(crate) fn package_name() -> &'static str {
    match bundle_type() {
        Some(BundleType::Nsis) => "nsis",
        Some(BundleType::App) => "app",
        Some(BundleType::Dmg) => "dmg",
        Some(BundleType::AppImage) => "appimage",
        Some(BundleType::Deb) => "deb",
        _ => "none",
    }
}

fn short_notes(notes: Option<&str>) -> Option<String> {
    let text: String = notes?
        .trim()
        .chars()
        .filter(|character| *character == '\n' || !character.is_control())
        .take(MAX_NOTES_CHARS)
        .collect();
    (!text.is_empty()).then_some(text)
}

fn check_failed() -> CommandError {
    CommandError::new(
        "update_check_failed",
        "Could not check for a new version. Check the internet connection and try again.",
    )
}

fn install_error(error: &UpdaterError) -> CommandError {
    match error {
        UpdaterError::Minisign(_)
        | UpdaterError::Base64(_)
        | UpdaterError::SignatureUtf8(_)
        | UpdaterError::SignedVersionMismatch { .. }
        | UpdaterError::MissingSignedVersion => CommandError::new(
            "update_not_trusted",
            "The downloaded update is not signed by Kloster. It was not installed.",
        ),
        UpdaterError::Reqwest(_) | UpdaterError::Network(_) => CommandError::new(
            "update_download_failed",
            "The update could not be downloaded. Check the internet connection and try again.",
        ),
        _ => CommandError::new(
            "update_install_failed",
            "The update could not be installed. The version you have still works.",
        ),
    }
}

fn ensure_nothing_runs(state: &AppState) -> CommandResult<()> {
    if state.ai.is_streaming()
        || state.processes.is_running()
        || state.durable_commands.is_running()
    {
        return Err(CommandError::new(
            "update_busy",
            "A model is answering or a command is running. Let it finish or stop it, then update.",
        ));
    }
    Ok(())
}

#[tauri::command]
pub fn get_update_info(app: AppHandle) -> UpdateInfo {
    UpdateInfo {
        mode: current_mode(&app),
        current_version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
pub async fn check_for_update(
    app: AppHandle,
    updates: State<'_, UpdateState>,
) -> CommandResult<Option<AvailableUpdate>> {
    if current_mode(&app) == UpdateMode::Off {
        return Ok(None);
    }

    let updater = app
        .updater_builder()
        .timeout(CHECK_TIMEOUT)
        .build()
        .map_err(|_| check_failed())?;
    let found = match updater.check().await {
        Ok(found) => found,
        // The release has no package for this system.
        Err(UpdaterError::TargetNotFound(_) | UpdaterError::TargetsNotFound(_)) => None,
        Err(_) => return Err(check_failed()),
    };

    let available = found.as_ref().map(|update| AvailableUpdate {
        version: update.version.clone(),
        notes: short_notes(update.body.as_deref()),
    });
    *updates
        .offered
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner()) = found;
    Ok(available)
}

/// Installs the version that the person saw, and starts the app again. It returns only on an error.
#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    state: State<'_, AppState>,
    updates: State<'_, UpdateState>,
    version: String,
    on_progress: Channel<UpdateProgress>,
) -> CommandResult<()> {
    if current_mode(&app) != UpdateMode::Install {
        return Err(CommandError::new(
            "update_not_supported",
            "This copy of Kloster cannot update itself.",
        ));
    }
    let _guard = InstallGuard::claim(&updates.installing)?;
    let mut update = updates
        .offered
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone()
        .filter(|update| update.version == version)
        .ok_or_else(|| {
            CommandError::new(
                "update_changed",
                "Another version is available now. Check again before you update.",
            )
        })?;
    ensure_nothing_runs(&state)?;

    let plain_http_allowed = updater_setting(app.config(), "dangerousInsecureTransportProtocol")
        .and_then(serde_json::Value::as_bool)
        .unwrap_or(false);
    if update.download_url.scheme() != "https" && !plain_http_allowed {
        return Err(CommandError::new(
            "update_not_trusted",
            "The update does not come over a protected connection. It was not installed.",
        ));
    }

    update.timeout = Some(DOWNLOAD_TIMEOUT);
    let mut received = 0u64;
    let mut last_percent = None;
    let package = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                let percent = total
                    .filter(|total| *total > 0)
                    .map(|total| (received.min(total) * 100 / total) as u8);
                if percent != last_percent {
                    last_percent = percent;
                    let _ = on_progress.send(UpdateProgress { percent });
                }
            },
            || {},
        )
        .await
        .map_err(|error| install_error(&error))?;

    // The download can take minutes, and the person can go on working meanwhile.
    ensure_nothing_runs(&state)?;
    // On Windows this starts the installer and ends the app. The installer opens it again.
    tauri::async_runtime::spawn_blocking(move || update.install(package))
        .await
        .map_err(|_| {
            CommandError::new(
                "update_install_failed",
                "The update could not be installed. The version you have still works.",
            )
        })?
        .map_err(|error| install_error(&error))?;

    // The new process starts before this one has ended, and it must not take it for a second window.
    single_instance::release_application_lock();
    app.restart()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(updater: serde_json::Value) -> Config {
        serde_json::from_value(serde_json::json!({
            "identifier": "ai.kloster.test",
            "plugins": { "updater": updater },
        }))
        .expect("config")
    }

    #[test]
    fn updates_are_off_without_a_key_or_a_package() {
        assert!(!has_update_key(&config(
            serde_json::json!({ "pubkey": " " })
        )));
        assert!(!has_update_key(&config(serde_json::json!({}))));
        assert!(has_update_key(&config(
            serde_json::json!({ "pubkey": "key" })
        )));
        assert_eq!(update_mode(false, Some(BundleType::Nsis)), UpdateMode::Off);
        assert_eq!(update_mode(true, None), UpdateMode::Off);
    }

    #[test]
    fn a_system_package_is_announced_and_never_installed() {
        assert_eq!(
            update_mode(true, Some(BundleType::Deb)),
            UpdateMode::Announce
        );
        assert_eq!(
            update_mode(true, Some(BundleType::Rpm)),
            UpdateMode::Announce
        );
        for bundle in [BundleType::Nsis, BundleType::App, BundleType::AppImage] {
            assert_eq!(update_mode(true, Some(bundle)), UpdateMode::Install);
        }
    }

    #[test]
    fn the_shipped_configuration_asks_only_github_and_checks_the_signed_version() {
        let shipped: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).expect("tauri.conf.json");
        let updater = &shipped["plugins"]["updater"];
        assert_eq!(
            updater["endpoints"],
            serde_json::json!([
                "https://github.com/mirakbar20/Kloster-AI-Studio/releases/latest/download/latest.json"
            ])
        );
        assert_eq!(updater["requireSignedVersion"], true);
        for setting in [
            "allowDowngrades",
            "dangerousInsecureTransportProtocol",
            "dangerousAcceptInvalidCerts",
            "dangerousAcceptInvalidHostnames",
        ] {
            assert!(updater.get(setting).is_none(), "{setting} must stay unset");
        }
    }

    #[test]
    fn notes_are_plain_and_short() {
        assert_eq!(short_notes(None), None);
        assert_eq!(short_notes(Some(" \n ")), None);
        assert_eq!(
            short_notes(Some("One\u{1b}[31m\nTwo\r\n")),
            Some("One[31m\nTwo".to_string())
        );
        let long = "ў".repeat(MAX_NOTES_CHARS + 10);
        assert_eq!(
            short_notes(Some(&long)).map(|notes| notes.chars().count()),
            Some(MAX_NOTES_CHARS)
        );
    }

    #[test]
    fn a_wrong_signature_is_told_apart_from_a_lost_connection() {
        assert_eq!(
            install_error(&UpdaterError::MissingSignedVersion).code,
            "update_not_trusted"
        );
        assert_eq!(
            install_error(&UpdaterError::Network("status 500".to_string())).code,
            "update_download_failed"
        );
        assert_eq!(
            install_error(&UpdaterError::InvalidUpdaterFormat).code,
            "update_install_failed"
        );
    }

    #[test]
    fn only_one_installation_runs_at_a_time() {
        let installing = AtomicBool::new(false);
        let first = InstallGuard::claim(&installing).expect("first");
        assert_eq!(
            InstallGuard::claim(&installing)
                .err()
                .map(|error| error.code),
            Some("update_already_running".to_string())
        );
        drop(first);
        assert!(InstallGuard::claim(&installing).is_ok());
    }
}
