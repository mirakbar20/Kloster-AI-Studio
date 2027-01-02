//! What the person sees when the app cannot open its data. Without this the app would just vanish.

use crate::database_key::VaultKeyStore;
use crate::error::CommandError;
use crate::recovery::{self, Choice, Questions};
use std::path::Path;
use tauri::{App, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

/// The chosen language is stored in the interface, which is not there yet, so the text has all three.
fn failure_text(error: &CommandError, folder: &Path) -> String {
    let [uzbek, russian, english] = match error.code.as_str() {
        "database_newer" => [
            "Maʼlumotlaringizni Klosterning yangiroq versiyasi yozgan. Eng yangi versiyani oʻrnating.",
            "Ваши данные записала более новая версия Kloster. Установите последнюю версию.",
            "A newer version of Kloster wrote your data. Install the newest version.",
        ],
        "database_copy_failed" => [
            "Yangilanishdan oldin maʼlumotlar nusxasini saqlab boʻlmadi. Diskda joy boʻshating va Klosterni qayta oching.",
            "Не удалось сохранить копию данных перед обновлением. Освободите место на диске и откройте Kloster снова.",
            "Could not save a copy of your data before the update. Free some disk space and open Kloster again.",
        ],
        _ => [
            "Kloster maʼlumotlarini ocha olmadi. Kompyuterni qayta yoqib koʻring. Yordam bermasa, pastdagi kodni bizga yuboring.",
            "Kloster не смог открыть свои данные. Перезагрузите компьютер. Если не поможет, пришлите нам код ниже.",
            "Kloster could not open its data. Restart the computer. If that does not help, send us the code below.",
        ],
    };

    format!(
        "{uzbek} Hech narsa oʻchirilmadi.\n\n{russian} Ничего не удалено.\n\n{english} Nothing was deleted.\n\n{}\n{}",
        error.code,
        folder.display()
    )
}

/// Opens the data and hands it to the app, or asks or tells the person why it cannot.
pub(crate) fn start(app: &App, folder: &Path) {
    let keys = VaultKeyStore::new(app.config().identifier.clone());
    let error = match crate::open_state(folder, &keys) {
        Ok(state) => {
            app.manage(state);
            return;
        }
        Err(error) => error,
    };
    if !matches!(
        error.code.as_str(),
        "database_key_missing" | "database_key_wrong" | "database_key_unavailable"
    ) {
        report_failure(app, &error, folder);
        return;
    }

    crate::problems::note_failed_start(&error);
    let window = app.get_webview_window("main");
    if let Some(window) = &window {
        let _ = window.hide();
    }
    let mut dialogs = Dialogs {
        code: error.code.clone(),
        folder,
    };
    if error.code == "database_key_unavailable" {
        dialogs.tell(recovery::texts().unavailable);
        app.handle().exit(1);
        return;
    }
    let opened = recovery::recover(&folder.join(crate::DATABASE_FILE), &keys, &mut dialogs)
        .and_then(|go_on| {
            if go_on {
                crate::open_state(folder, &keys).map(Some)
            } else {
                Ok(None)
            }
        });
    match opened {
        Ok(Some(state)) => {
            app.manage(state);
            if let Some(window) = &window {
                // The page may have asked for data while there was none.
                let _ = window.eval("window.location.reload()");
                let _ = window.show();
            }
        }
        Ok(None) => app.handle().exit(1),
        Err(error) => report_failure(app, &error, folder),
    }
}

/// The windows of the system about the key. They open before the page of the app has loaded.
struct Dialogs<'a> {
    code: String,
    folder: &'a Path,
}

impl Dialogs<'_> {
    fn message(&self, text: &str) -> rfd::MessageDialog {
        rfd::MessageDialog::new()
            .set_title("Kloster AI Studio")
            .set_level(rfd::MessageLevel::Warning)
            .set_description(format!(
                "{text}\n\n{}\n{}",
                self.code,
                self.folder.display()
            ))
    }

    fn tell(&self, text: &str) {
        self.message(text)
            .set_buttons(rfd::MessageButtons::OkCustom(
                recovery::texts().close.to_string(),
            ))
            .show();
    }
}

impl Questions for Dialogs<'_> {
    fn ask(&mut self) -> Choice {
        let texts = recovery::texts();
        let reason = if self.code == "database_key_wrong" {
            texts.wrong
        } else {
            texts.missing
        };
        loop {
            let answer = self
                .message(&format!("{reason}\n\n{}", texts.choices))
                .set_buttons(rfd::MessageButtons::YesNoCancelCustom(
                    texts.use_file.to_string(),
                    texts.start_empty.to_string(),
                    texts.close.to_string(),
                ))
                .show();
            match answer {
                rfd::MessageDialogResult::Custom(label) if label == texts.use_file => {
                    // Closing the file window brings the question back.
                    if let Some(file) = rfd::FileDialog::new()
                        .set_title(texts.pick_file)
                        .pick_file()
                    {
                        return Choice::UseFile(file);
                    }
                }
                rfd::MessageDialogResult::Custom(label) if label == texts.start_empty => {
                    return Choice::StartEmpty;
                }
                _ => return Choice::Close,
            }
        }
    }

    fn say_wrong_file(&mut self) {
        self.tell(recovery::texts().wrong_file);
    }
}

/// Shows the message in place of the window, and ends the app when the person has read it.
pub(crate) fn report_failure(app: &App, error: &CommandError, folder: &Path) {
    eprintln!("Kloster could not start: {error}");
    crate::problems::note_failed_start(error);

    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
    let handle = app.handle().clone();
    app.dialog()
        .message(failure_text(error, folder))
        .title("Kloster AI Studio")
        .kind(MessageDialogKind::Error)
        .show(move |_| handle.exit(1));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_in_three_languages_that_nothing_is_lost_and_names_the_code() {
        for code in ["database_newer", "database_copy_failed", "database_error"] {
            let text = failure_text(
                &CommandError::new(code, "SQL text that helps nobody"),
                Path::new("/data/kloster"),
            );
            for part in [
                "Hech narsa oʻchirilmadi.",
                "Ничего не удалено.",
                "Nothing was deleted.",
                code,
                "/data/kloster",
            ] {
                assert!(text.contains(part), "{part} in {text}");
            }
            assert!(!text.contains("SQL text"));
        }
    }
}
