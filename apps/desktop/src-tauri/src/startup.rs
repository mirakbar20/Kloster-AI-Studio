//! What the person sees when the app cannot open its data. Without this the app would just vanish.

use crate::error::CommandError;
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
