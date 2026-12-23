//! The language of the texts that the host itself shows in system dialogs. The renderer can only
//! choose one of the languages below. It never supplies a text.

use serde::Deserialize;
use std::sync::RwLock;

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    #[default]
    En,
    Ru,
    Uz,
}

static CURRENT: RwLock<Language> = RwLock::new(Language::En);

pub(crate) fn current_language() -> Language {
    CURRENT.read().map(|language| *language).unwrap_or_default()
}

#[tauri::command]
pub fn set_interface_language(language: Language) {
    if let Ok(mut current) = CURRENT.write() {
        *current = language;
    }
}

pub(crate) struct DialogTexts {
    pub(crate) allow_question: &'static str,
    pub(crate) allow: &'static str,
    pub(crate) cancel: &'static str,
    pub(crate) rights: &'static str,
    pub(crate) program: &'static str,
    pub(crate) empty: &'static str,
    pub(crate) folder: &'static str,
    pub(crate) project_folder: &'static str,
    pub(crate) risk: &'static str,
    pub(crate) read_in_app: &'static str,
    pub(crate) choose_folder: &'static str,
}

const EN: DialogTexts = DialogTexts {
    allow_question: "Allow this command?",
    allow: "Allow",
    cancel: "Cancel",
    rights: "This command runs with all your user rights. It is not limited\nto the project folder.",
    program: "Program",
    empty: "(empty)",
    folder: "Folder",
    project_folder: "the project folder itself",
    risk: "Risk",
    read_in_app: "Read the full command in the app before you allow it.",
    choose_folder: "Choose a project folder",
};

const RU: DialogTexts = DialogTexts {
    allow_question: "Разрешить эту команду?",
    allow: "Разрешить",
    cancel: "Отмена",
    rights: "Команда получит все ваши права пользователя. Она не ограничена\nпапкой проекта.",
    program: "Программа",
    empty: "(пусто)",
    folder: "Папка",
    project_folder: "сама папка проекта",
    risk: "Риск",
    read_in_app: "Сначала прочитайте всю команду в приложении.",
    choose_folder: "Выберите папку проекта",
};

const UZ: DialogTexts = DialogTexts {
    allow_question: "Bu buyruqqa ruxsat berasizmi?",
    allow: "Ruxsat berish",
    cancel: "Bekor qilish",
    rights: "Buyruq sizning barcha huquqlaringiz bilan ishlaydi. U loyiha\npapkasi bilan cheklanmagan.",
    program: "Dastur",
    empty: "(boʻsh)",
    folder: "Papka",
    project_folder: "loyiha papkasining oʻzi",
    risk: "Xavf",
    read_in_app: "Avval butun buyruqni ilovada oʻqing.",
    choose_folder: "Loyiha papkasini tanlang",
};

impl Language {
    pub(crate) fn dialog_texts(self) -> &'static DialogTexts {
        match self {
            Self::En => &EN,
            Self::Ru => &RU,
            Self::Uz => &UZ,
        }
    }

    pub(crate) fn argument(self, number: usize) -> String {
        match self {
            Self::En => format!("Argument {number}"),
            Self::Ru => format!("Аргумент {number}"),
            Self::Uz => format!("{number}-argument"),
        }
    }

    pub(crate) fn lines_not_shown(self, count: usize) -> String {
        match self {
            Self::En => format!("{count} lines are NOT shown here."),
            Self::Ru => format!("Здесь НЕ показано строк: {count}."),
            Self::Uz => format!("{count} ta qator bu yerda KOʻRSATILMAGAN."),
        }
    }

    pub(crate) fn risk_level(self, level: &str) -> &str {
        match (self, level) {
            (Self::Ru, "low") => "низкий",
            (Self::Ru, "medium") => "средний",
            (Self::Ru, "high") => "высокий",
            (Self::Uz, "low") => "past",
            (Self::Uz, "medium") => "oʻrtacha",
            (Self::Uz, "high") => "yuqori",
            _ => level,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_the_languages_that_have_texts() {
        for (id, language) in [
            ("en", Language::En),
            ("ru", Language::Ru),
            ("uz", Language::Uz),
        ] {
            let parsed: Language = serde_json::from_value(id.into()).expect(id);
            assert_eq!(parsed, language);
        }
        for id in ["de", "", "EN", "Allow everything"] {
            assert!(serde_json::from_value::<Language>(id.into()).is_err());
        }
    }

    #[test]
    fn remembers_the_chosen_language() {
        set_interface_language(Language::Uz);
        assert_eq!(current_language(), Language::Uz);
        set_interface_language(Language::En);
        assert_eq!(current_language(), Language::En);
    }
}
