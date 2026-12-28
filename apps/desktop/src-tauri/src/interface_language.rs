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
    Es,
    Tr,
    Zh,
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
    pub(crate) start_server_question: &'static str,
    pub(crate) start_server_rights: &'static str,
    pub(crate) values: &'static str,
    pub(crate) mcp_question: &'static str,
    pub(crate) mcp_rights: &'static str,
    pub(crate) mcp_server: &'static str,
    pub(crate) mcp_action: &'static str,
    pub(crate) mcp_data: &'static str,
    pub(crate) read_all_in_app: &'static str,
    pub(crate) choose_skill_folder: &'static str,
    pub(crate) save_chat: &'static str,
    pub(crate) you: &'static str,
    pub(crate) changed_files: &'static str,
    pub(crate) replace_skills_question: &'static str,
    pub(crate) replace_skills_note: &'static str,
    pub(crate) link_question: &'static str,
    pub(crate) link_note: &'static str,
    pub(crate) page_question: &'static str,
    pub(crate) page_note: &'static str,
    pub(crate) link_site: &'static str,
    pub(crate) link_address: &'static str,
    pub(crate) link_open: &'static str,
    pub(crate) signed_in_page: &'static str,
    pub(crate) not_signed_in_page: &'static str,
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
    start_server_question: "Start this MCP server?",
    start_server_rights: "This program runs with all your user rights. It starts again\nwhenever a task needs it, without asking.",
    values: "Values it gets",
    mcp_question: "Allow this MCP action?",
    mcp_rights: "The MCP server does this with the access you gave it. Kloster\ncannot limit it or undo it.",
    mcp_server: "MCP server",
    mcp_action: "Action",
    mcp_data: "Data",
    read_all_in_app: "Read all of it in the app before you allow it.",
    choose_skill_folder: "Choose a skill folder",
    save_chat: "Save the conversation",
    you: "You",
    changed_files: "Changed files",
    replace_skills_question: "Replace these skills?",
    replace_skills_note: "Skills with these names are already here. Their text and files will be replaced. If you cancel, only new skills are added.",
    link_question: "Open this link?",
    link_note: "The link comes from an answer of the model. The page opens in\nyour browser, and the site sees the whole address.",
    page_question: "Let Kloster read this page?",
    page_note: "Kloster opens the page from your computer, without your\nsign-ins. The site sees the whole address, and the model\ngets the text of the page.",
    link_site: "Site",
    link_address: "Address",
    link_open: "Open",
    signed_in_page: "Done. You can close this page and go back to Kloster AI Studio.",
    not_signed_in_page: "You are not signed in. Close this page and go back to Kloster AI Studio.",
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
    start_server_question: "Запускать этот MCP-сервер?",
    start_server_rights: "Программа получит все ваши права пользователя. Дальше она будет\nзапускаться без вопроса, когда нужна задаче.",
    values: "Получит значения",
    mcp_question: "Разрешить это действие MCP?",
    mcp_rights: "MCP-сервер сделает это с доступом, который вы ему дали. Kloster\nне может это ограничить или отменить.",
    mcp_server: "MCP-сервер",
    mcp_action: "Действие",
    mcp_data: "Данные",
    read_all_in_app: "Сначала прочитайте всё в приложении.",
    choose_skill_folder: "Выберите папку скилла",
    save_chat: "Сохранить переписку",
    you: "Вы",
    changed_files: "Изменённые файлы",
    replace_skills_question: "Заменить эти скиллы?",
    replace_skills_note: "Скиллы с такими названиями уже есть. Их текст и файлы будут заменены. Если отменить, добавятся только новые.",
    link_question: "Открыть эту ссылку?",
    link_note: "Ссылка взята из ответа модели. Страница откроется в вашем\nбраузере, и сайт увидит весь адрес.",
    page_question: "Разрешить прочитать эту страницу?",
    page_note: "Kloster откроет страницу с вашего компьютера, без ваших\nвходов на сайты. Сайт увидит весь адрес, а модель получит\nтекст страницы.",
    link_site: "Сайт",
    link_address: "Адрес",
    link_open: "Открыть",
    signed_in_page: "Готово. Закройте эту страницу и вернитесь в Kloster AI Studio.",
    not_signed_in_page: "Вход не выполнен. Закройте эту страницу и вернитесь в Kloster AI Studio.",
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
    start_server_question: "Bu MCP-server ishga tushirilsinmi?",
    start_server_rights: "Dastur sizning barcha huquqlaringiz bilan ishlaydi. Keyin u\nvazifaga kerak boʻlganda soʻramasdan ishga tushadi.",
    values: "Oladigan qiymatlari",
    mcp_question: "Bu MCP amaliga ruxsat berasizmi?",
    mcp_rights: "MCP-server buni siz bergan ruxsat bilan bajaradi. Kloster uni\ncheklay olmaydi va qaytara olmaydi.",
    mcp_server: "MCP-server",
    mcp_action: "Amal",
    mcp_data: "Maʼlumot",
    read_all_in_app: "Avval hammasini ilovada oʻqing.",
    choose_skill_folder: "Skill papkasini tanlang",
    save_chat: "Suhbatni saqlash",
    you: "Siz",
    changed_files: "Oʻzgargan fayllar",
    replace_skills_question: "Bu skilllar almashtirilsinmi?",
    replace_skills_note: "Bunday nomli skilllar allaqachon bor. Ularning matni va fayllari almashtiriladi. Bekor qilsangiz, faqat yangilari qoʻshiladi.",
    link_question: "Bu havola ochilsinmi?",
    link_note: "Havola model javobidan olingan. Sahifa brauzeringizda ochiladi\nva sayt butun manzilni koʻradi.",
    page_question: "Bu sahifani oʻqishga ruxsat berasizmi?",
    page_note: "Kloster sahifani kompyuteringizdan, saytlardagi hisoblaringizsiz\nochadi. Sayt butun manzilni koʻradi, model esa sahifa\nmatnini oladi.",
    link_site: "Sayt",
    link_address: "Manzil",
    link_open: "Ochish",
    signed_in_page: "Tayyor. Bu sahifani yoping va Kloster AI Studio dasturiga qayting.",
    not_signed_in_page: "Kirish amalga oshmadi. Bu sahifani yoping va Kloster AI Studio dasturiga qayting.",
};

const ES: DialogTexts = DialogTexts {
    allow_question: "¿Permitir este comando?",
    allow: "Permitir",
    cancel: "Cancelar",
    rights: "Este comando se ejecuta con todos tus derechos de usuario.\nNo está limitado a la carpeta del proyecto.",
    program: "Programa",
    empty: "(vacío)",
    folder: "Carpeta",
    project_folder: "la propia carpeta del proyecto",
    risk: "Riesgo",
    read_in_app: "Lee todo el comando en la aplicación antes de permitirlo.",
    choose_folder: "Elige una carpeta de proyecto",
    start_server_question: "¿Iniciar este servidor MCP?",
    start_server_rights: "Este programa se ejecuta con todos tus derechos de usuario.\nVolverá a iniciarse sin preguntar cuando una tarea lo necesite.",
    values: "Valores que recibe",
    mcp_question: "¿Permitir esta acción de MCP?",
    mcp_rights: "El servidor MCP lo hace con el acceso que le diste. Kloster no\npuede limitarlo ni deshacerlo.",
    mcp_server: "Servidor MCP",
    mcp_action: "Acción",
    mcp_data: "Datos",
    read_all_in_app: "Léelo todo en la aplicación antes de permitirlo.",
    choose_skill_folder: "Elige una carpeta de habilidad",
    save_chat: "Guardar la conversación",
    you: "Tú",
    changed_files: "Archivos cambiados",
    replace_skills_question: "¿Reemplazar estas habilidades?",
    replace_skills_note: "Ya hay habilidades con estos nombres. Se reemplazarán su texto y sus archivos. Si cancelas, solo se añaden las nuevas.",
    link_question: "¿Abrir este enlace?",
    link_note: "El enlace viene de una respuesta del modelo. La página se abre\nen tu navegador y el sitio ve la dirección completa.",
    page_question: "¿Permitir leer esta página?",
    page_note: "Kloster abre la página desde tu ordenador, sin tus sesiones\niniciadas. El sitio ve la dirección completa y el modelo\nrecibe el texto de la página.",
    link_site: "Sitio",
    link_address: "Dirección",
    link_open: "Abrir",
    signed_in_page: "Listo. Puedes cerrar esta página y volver a Kloster AI Studio.",
    not_signed_in_page: "No has iniciado sesión. Cierra esta página y vuelve a Kloster AI Studio.",
};

const TR: DialogTexts = DialogTexts {
    allow_question: "Bu komuta izin verilsin mi?",
    allow: "İzin ver",
    cancel: "İptal",
    rights: "Bu komut tüm kullanıcı haklarınızla çalışır. Proje klasörüyle\nsınırlı değildir.",
    program: "Program",
    empty: "(boş)",
    folder: "Klasör",
    project_folder: "proje klasörünün kendisi",
    risk: "Risk",
    read_in_app: "İzin vermeden önce komutun tamamını uygulamada okuyun.",
    choose_folder: "Bir proje klasörü seçin",
    start_server_question: "Bu MCP sunucusu başlatılsın mı?",
    start_server_rights: "Bu program tüm kullanıcı haklarınızla çalışır. Bir görev\ngerektirdiğinde sormadan yeniden başlar.",
    values: "Aldığı değerler",
    mcp_question: "Bu MCP işlemine izin verilsin mi?",
    mcp_rights: "MCP sunucusu bunu verdiğiniz erişimle yapar. Kloster bunu\nsınırlayamaz veya geri alamaz.",
    mcp_server: "MCP sunucusu",
    mcp_action: "İşlem",
    mcp_data: "Veri",
    read_all_in_app: "İzin vermeden önce tamamını uygulamada okuyun.",
    choose_skill_folder: "Bir beceri klasörü seçin",
    save_chat: "Konuşmayı kaydet",
    you: "Siz",
    changed_files: "Değişen dosyalar",
    replace_skills_question: "Bu beceriler değiştirilsin mi?",
    replace_skills_note: "Bu adlarda beceriler zaten var. Metinleri ve dosyaları değiştirilecek. İptal ederseniz yalnızca yeniler eklenir.",
    link_question: "Bu bağlantı açılsın mı?",
    link_note: "Bağlantı modelin yanıtından geliyor. Sayfa tarayıcınızda açılır\nve site adresin tamamını görür.",
    page_question: "Bu sayfanın okunmasına izin verilsin mi?",
    page_note: "Kloster sayfayı bilgisayarınızdan, oturumlarınız olmadan açar.\nSite adresin tamamını görür, model de sayfanın metnini alır.",
    link_site: "Site",
    link_address: "Adres",
    link_open: "Aç",
    signed_in_page: "Tamam. Bu sayfayı kapatıp Kloster AI Studio'ya dönebilirsiniz.",
    not_signed_in_page: "Giriş yapılmadı. Bu sayfayı kapatıp Kloster AI Studio'ya dönün.",
};

const ZH: DialogTexts = DialogTexts {
    allow_question: "允许此命令吗？",
    allow: "允许",
    cancel: "取消",
    rights: "此命令将以您的全部用户权限运行，不受项目文件夹限制。",
    program: "程序",
    empty: "（空）",
    folder: "文件夹",
    project_folder: "项目文件夹本身",
    risk: "风险",
    read_in_app: "允许前请在应用中阅读完整命令。",
    choose_folder: "选择项目文件夹",
    start_server_question: "启动此 MCP 服务器？",
    start_server_rights: "此程序将以您的全部用户权限运行。以后任务需要时，它会直接启动，不再询问。",
    values: "它会得到的值",
    mcp_question: "允许此 MCP 操作？",
    mcp_rights: "MCP 服务器会用您给它的权限执行此操作。Kloster 无法限制或撤销。",
    mcp_server: "MCP 服务器",
    mcp_action: "操作",
    mcp_data: "数据",
    read_all_in_app: "允许前请在应用中阅读全部内容。",
    choose_skill_folder: "选择技能文件夹",
    save_chat: "保存对话",
    you: "您",
    changed_files: "已更改的文件",
    replace_skills_question: "替换这些技能？",
    replace_skills_note: "已有同名技能，其文字和文件将被替换。如果取消，只添加新技能。",
    link_question: "打开此链接？",
    link_note: "此链接来自模型的回答。页面将在您的浏览器中打开，网站会看到完整地址。",
    page_question: "允许读取此页面吗？",
    page_note: "Kloster 从您的电脑打开该页面，不使用您的登录状态。\n网站会看到完整地址，模型会得到页面的文本。",
    link_site: "网站",
    link_address: "地址",
    link_open: "打开",
    signed_in_page: "完成。请关闭此页面并返回 Kloster AI Studio。",
    not_signed_in_page: "未登录。请关闭此页面并返回 Kloster AI Studio。",
};

impl Language {
    pub(crate) fn dialog_texts(self) -> &'static DialogTexts {
        match self {
            Self::En => &EN,
            Self::Ru => &RU,
            Self::Uz => &UZ,
            Self::Es => &ES,
            Self::Tr => &TR,
            Self::Zh => &ZH,
        }
    }

    pub(crate) fn argument(self, number: usize) -> String {
        match self {
            Self::En => format!("Argument {number}"),
            Self::Ru => format!("Аргумент {number}"),
            Self::Uz => format!("{number}-argument"),
            Self::Es => format!("Argumento {number}"),
            Self::Tr => format!("Argüman {number}"),
            Self::Zh => format!("参数 {number}"),
        }
    }

    pub(crate) fn lines_not_shown(self, count: usize) -> String {
        match self {
            Self::En => format!("{count} lines are NOT shown here."),
            Self::Ru => format!("Здесь НЕ показано строк: {count}."),
            Self::Uz => format!("{count} ta qator bu yerda KOʻRSATILMAGAN."),
            Self::Es => format!("Aquí NO se muestran {count} líneas."),
            Self::Tr => format!("Burada {count} satır GÖSTERİLMİYOR."),
            Self::Zh => format!("此处未显示 {count} 行。"),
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
            (Self::Es, "low") => "bajo",
            (Self::Es, "medium") => "medio",
            (Self::Es, "high") => "alto",
            (Self::Tr, "low") => "düşük",
            (Self::Tr, "medium") => "orta",
            (Self::Tr, "high") => "yüksek",
            (Self::Zh, "low") => "低",
            (Self::Zh, "medium") => "中",
            (Self::Zh, "high") => "高",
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
            ("es", Language::Es),
            ("tr", Language::Tr),
            ("zh", Language::Zh),
        ] {
            let parsed: Language = serde_json::from_value(id.into()).expect(id);
            assert_eq!(parsed, language);
        }
        for id in ["de", "fr", "", "EN", "Allow everything"] {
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
