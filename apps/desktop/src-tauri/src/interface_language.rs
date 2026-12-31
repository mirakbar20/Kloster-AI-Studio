//! The language of the texts that the host itself shows in system dialogs. The renderer can only
//! choose one of the languages below. It never supplies a text.

use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::RwLock;
use tauri::Manager;

/// The choice is kept in a file of its own, for the windows that open before the page has loaded.
const SAVED_FILE: &str = "interface-language";

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    #[default]
    En,
    Ru,
    Uz,
    Es,
    Tr,
    Zh,
    De,
    Fr,
    Pt,
    Ja,
    Ko,
}

static CURRENT: RwLock<Language> = RwLock::new(Language::En);

pub(crate) fn current_language() -> Language {
    CURRENT.read().map(|language| *language).unwrap_or_default()
}

#[tauri::command]
pub fn set_interface_language(app: tauri::AppHandle, language: Language) {
    set_current(language);
    if let Ok(folder) = app.path().app_data_dir() {
        // Without the file only the windows before the page are in English.
        let _ = save_language(&folder, language);
    }
}

fn set_current(language: Language) {
    if let Ok(mut current) = CURRENT.write() {
        *current = language;
    }
}

fn save_language(folder: &Path, language: Language) -> std::io::Result<()> {
    std::fs::write(folder.join(SAVED_FILE), serde_json::to_string(&language)?)
}

fn saved_language(folder: &Path) -> Option<Language> {
    let text = std::fs::read_to_string(folder.join(SAVED_FILE)).ok()?;
    serde_json::from_str(&text).ok()
}

pub(crate) fn use_saved_language(folder: &Path) {
    if let Some(language) = saved_language(folder) {
        set_current(language);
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

const DE: DialogTexts = DialogTexts {
    allow_question: "Diesen Befehl erlauben?",
    allow: "Erlauben",
    cancel: "Abbrechen",
    rights: "Dieser Befehl läuft mit all deinen Benutzerrechten. Er ist nicht\nauf den Projektordner beschränkt.",
    program: "Programm",
    empty: "(leer)",
    folder: "Ordner",
    project_folder: "der Projektordner selbst",
    risk: "Risiko",
    read_in_app: "Lies den ganzen Befehl in der App, bevor du ihn erlaubst.",
    choose_folder: "Projektordner wählen",
    start_server_question: "Diesen MCP-Server starten?",
    start_server_rights: "Dieses Programm läuft mit all deinen Benutzerrechten. Es startet\nohne Nachfrage wieder, wenn eine Aufgabe es braucht.",
    values: "Werte, die es bekommt",
    mcp_question: "Diese MCP-Aktion erlauben?",
    mcp_rights: "Der MCP-Server tut das mit dem Zugriff, den du ihm gegeben hast.\nKloster kann es nicht begrenzen oder rückgängig machen.",
    mcp_server: "MCP-Server",
    mcp_action: "Aktion",
    mcp_data: "Daten",
    read_all_in_app: "Lies alles in der App, bevor du es erlaubst.",
    choose_skill_folder: "Skill-Ordner wählen",
    save_chat: "Unterhaltung speichern",
    you: "Du",
    changed_files: "Geänderte Dateien",
    replace_skills_question: "Diese Skills ersetzen?",
    replace_skills_note: "Skills mit diesen Namen gibt es schon. Ihr Text und ihre Dateien werden ersetzt. Wenn du abbrichst, werden nur neue Skills hinzugefügt.",
    link_question: "Diesen Link öffnen?",
    link_note: "Der Link stammt aus einer Antwort des Modells. Die Seite öffnet\nsich in deinem Browser, und die Website sieht die ganze Adresse.",
    page_question: "Darf Kloster diese Seite lesen?",
    page_note: "Kloster öffnet die Seite von deinem Computer aus, ohne deine\nAnmeldungen. Die Website sieht die ganze Adresse, und das\nModell bekommt den Text der Seite.",
    link_site: "Website",
    link_address: "Adresse",
    link_open: "Öffnen",
    signed_in_page: "Fertig. Du kannst diese Seite schließen und zu Kloster AI Studio zurückkehren.",
    not_signed_in_page: "Du bist nicht angemeldet. Schließ diese Seite und kehr zu Kloster AI Studio zurück.",
};

const FR: DialogTexts = DialogTexts {
    allow_question: "Autoriser cette commande ?",
    allow: "Autoriser",
    cancel: "Annuler",
    rights: "Cette commande s’exécute avec tous vos droits d’utilisateur.\nElle n’est pas limitée au dossier du projet.",
    program: "Programme",
    empty: "(vide)",
    folder: "Dossier",
    project_folder: "le dossier du projet lui-même",
    risk: "Risque",
    read_in_app: "Lisez d’abord toute la commande dans l’application.",
    choose_folder: "Choisir un dossier de projet",
    start_server_question: "Démarrer ce serveur MCP ?",
    start_server_rights: "Ce programme s’exécute avec tous vos droits d’utilisateur.\nIl redémarre sans demander dès qu’une tâche en a besoin.",
    values: "Valeurs qu’il reçoit",
    mcp_question: "Autoriser cette action MCP ?",
    mcp_rights: "Le serveur MCP fait cela avec l’accès que vous lui avez donné.\nKloster ne peut ni le limiter ni l’annuler.",
    mcp_server: "Serveur MCP",
    mcp_action: "Action",
    mcp_data: "Données",
    read_all_in_app: "Lisez tout dans l’application avant d’autoriser.",
    choose_skill_folder: "Choisir un dossier de compétence",
    save_chat: "Enregistrer la conversation",
    you: "Vous",
    changed_files: "Fichiers modifiés",
    replace_skills_question: "Remplacer ces compétences ?",
    replace_skills_note: "Des compétences portent déjà ces noms. Leur texte et leurs fichiers seront remplacés. Si vous annulez, seules les nouvelles sont ajoutées.",
    link_question: "Ouvrir ce lien ?",
    link_note: "Le lien vient d’une réponse du modèle. La page s’ouvre dans\nvotre navigateur, et le site voit l’adresse entière.",
    page_question: "Autoriser Kloster à lire cette page ?",
    page_note: "Kloster ouvre la page depuis votre ordinateur, sans vos\nconnexions aux sites. Le site voit l’adresse entière, et le\nmodèle reçoit le texte de la page.",
    link_site: "Site",
    link_address: "Adresse",
    link_open: "Ouvrir",
    signed_in_page: "C’est fait. Vous pouvez fermer cette page et revenir à Kloster AI Studio.",
    not_signed_in_page: "Vous n’êtes pas connecté. Fermez cette page et revenez à Kloster AI Studio.",
};

const PT: DialogTexts = DialogTexts {
    allow_question: "Permitir este comando?",
    allow: "Permitir",
    cancel: "Cancelar",
    rights: "Este comando roda com todos os seus direitos de usuário.\nEle não fica limitado à pasta do projeto.",
    program: "Programa",
    empty: "(vazio)",
    folder: "Pasta",
    project_folder: "a própria pasta do projeto",
    risk: "Risco",
    read_in_app: "Leia o comando inteiro no aplicativo antes de permitir.",
    choose_folder: "Escolha uma pasta de projeto",
    start_server_question: "Iniciar este servidor MCP?",
    start_server_rights: "Este programa roda com todos os seus direitos de usuário.\nEle inicia de novo, sem perguntar, quando uma tarefa precisa.",
    values: "Valores que ele recebe",
    mcp_question: "Permitir esta ação MCP?",
    mcp_rights: "O servidor MCP faz isto com o acesso que você deu a ele.\nO Kloster não pode limitar nem desfazer.",
    mcp_server: "Servidor MCP",
    mcp_action: "Ação",
    mcp_data: "Dados",
    read_all_in_app: "Leia tudo no aplicativo antes de permitir.",
    choose_skill_folder: "Escolha uma pasta de habilidade",
    save_chat: "Salvar a conversa",
    you: "Você",
    changed_files: "Arquivos alterados",
    replace_skills_question: "Substituir estas habilidades?",
    replace_skills_note: "Já existem habilidades com estes nomes. O texto e os arquivos delas serão substituídos. Se você cancelar, só as novas serão adicionadas.",
    link_question: "Abrir este link?",
    link_note: "O link vem de uma resposta do modelo. A página abre no seu\nnavegador, e o site vê o endereço inteiro.",
    page_question: "Permitir que o Kloster leia esta página?",
    page_note: "O Kloster abre a página do seu computador, sem os seus logins.\nO site vê o endereço inteiro, e o modelo recebe o texto\nda página.",
    link_site: "Site",
    link_address: "Endereço",
    link_open: "Abrir",
    signed_in_page: "Pronto. Você pode fechar esta página e voltar ao Kloster AI Studio.",
    not_signed_in_page: "Você não entrou. Feche esta página e volte ao Kloster AI Studio.",
};

const JA: DialogTexts = DialogTexts {
    allow_question: "このコマンドを許可しますか？",
    allow: "許可",
    cancel: "キャンセル",
    rights: "このコマンドは、あなたのユーザー権限をすべて持って動きます。\n範囲はプロジェクトフォルダーに限られません。",
    program: "プログラム",
    empty: "（空）",
    folder: "フォルダー",
    project_folder: "プロジェクトフォルダー自体",
    risk: "リスク",
    read_in_app: "許可する前に、アプリでコマンド全体を読んでください。",
    choose_folder: "プロジェクトフォルダーを選択",
    start_server_question: "この MCP サーバーを起動しますか？",
    start_server_rights: "このプログラムは、あなたのユーザー権限をすべて持って動きます。\n今後はタスクに必要なとき、確認なしで起動します。",
    values: "渡される値",
    mcp_question: "この MCP の操作を許可しますか？",
    mcp_rights: "MCP サーバーは、あなたが与えたアクセス権でこれを行います。\nKloster は制限することも、元に戻すこともできません。",
    mcp_server: "MCP サーバー",
    mcp_action: "操作",
    mcp_data: "データ",
    read_all_in_app: "許可する前に、アプリで全体を読んでください。",
    choose_skill_folder: "スキルのフォルダーを選択",
    save_chat: "会話を保存",
    you: "あなた",
    changed_files: "変更されたファイル",
    replace_skills_question: "これらのスキルを置き換えますか？",
    replace_skills_note: "同じ名前のスキルがすでにあります。テキストとファイルが置き換えられます。キャンセルすると、新しいスキルだけを追加します。",
    link_question: "このリンクを開きますか？",
    link_note: "このリンクはモデルの回答にあったものです。ページはブラウザで\n開き、サイトにはアドレス全体が見えます。",
    page_question: "Kloster にこのページを読ませますか？",
    page_note: "Kloster は、あなたのサインイン情報を使わずに、この\nコンピューターからページを開きます。サイトにはアドレス全体が\n見え、モデルにはページのテキストが渡ります。",
    link_site: "サイト",
    link_address: "アドレス",
    link_open: "開く",
    signed_in_page: "完了しました。このページを閉じて、Kloster AI Studio に戻ってください。",
    not_signed_in_page: "サインインしていません。このページを閉じて、Kloster AI Studio に戻ってください。",
};

const KO: DialogTexts = DialogTexts {
    allow_question: "이 명령을 허용할까요?",
    allow: "허용",
    cancel: "취소",
    rights: "이 명령은 사용자 권한을 모두 가지고 실행됩니다.\n프로젝트 폴더로 제한되지 않습니다.",
    program: "프로그램",
    empty: "(비어 있음)",
    folder: "폴더",
    project_folder: "프로젝트 폴더 자체",
    risk: "위험",
    read_in_app: "허용하기 전에 앱에서 명령 전체를 읽으세요.",
    choose_folder: "프로젝트 폴더 고르기",
    start_server_question: "이 MCP 서버를 시작할까요?",
    start_server_rights: "이 프로그램은 사용자 권한을 모두 가지고 실행됩니다.\n이후에는 작업에 필요할 때마다 묻지 않고 시작됩니다.",
    values: "전달되는 값",
    mcp_question: "이 MCP 동작을 허용할까요?",
    mcp_rights: "MCP 서버는 사용자가 준 접근 권한으로 이 일을 합니다.\nKloster는 이를 제한하거나 되돌릴 수 없습니다.",
    mcp_server: "MCP 서버",
    mcp_action: "동작",
    mcp_data: "데이터",
    read_all_in_app: "허용하기 전에 앱에서 전체를 읽으세요.",
    choose_skill_folder: "스킬 폴더 고르기",
    save_chat: "대화 저장",
    you: "나",
    changed_files: "변경된 파일",
    replace_skills_question: "이 스킬을 바꿀까요?",
    replace_skills_note: "같은 이름의 스킬이 이미 있습니다. 텍스트와 파일이 바뀝니다. 취소하면 새 스킬만 추가합니다.",
    link_question: "이 링크를 열까요?",
    link_note: "이 링크는 모델의 답변에 있던 것입니다. 페이지는 브라우저에서\n열리며, 사이트는 주소 전체를 봅니다.",
    page_question: "Kloster가 이 페이지를 읽게 할까요?",
    page_note: "Kloster는 로그인 정보 없이 이 컴퓨터에서 페이지를 엽니다.\n사이트는 주소 전체를 보고, 모델은 페이지의 텍스트를 받습니다.",
    link_site: "사이트",
    link_address: "주소",
    link_open: "열기",
    signed_in_page: "완료되었습니다. 이 페이지를 닫고 Kloster AI Studio로 돌아가세요.",
    not_signed_in_page: "로그인하지 않았습니다. 이 페이지를 닫고 Kloster AI Studio로 돌아가세요.",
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
            Self::De => &DE,
            Self::Fr => &FR,
            Self::Pt => &PT,
            Self::Ja => &JA,
            Self::Ko => &KO,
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
            Self::De => format!("Argument {number}"),
            Self::Fr => format!("Argument {number}"),
            Self::Pt => format!("Argumento {number}"),
            Self::Ja => format!("引数 {number}"),
            Self::Ko => format!("인수 {number}"),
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
            Self::De => format!("{count} Zeilen werden hier NICHT gezeigt."),
            Self::Fr => format!("{count} lignes ne sont PAS affichées ici."),
            Self::Pt => format!("{count} linhas NÃO são mostradas aqui."),
            Self::Ja => format!("ここには {count} 行が表示されていません。"),
            Self::Ko => format!("여기에 {count}줄이 표시되지 않았습니다."),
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
            (Self::De, "low") => "gering",
            (Self::De, "medium") => "mittel",
            (Self::De, "high") => "hoch",
            (Self::Fr, "low") => "faible",
            (Self::Fr, "medium") => "moyen",
            (Self::Fr, "high") => "élevé",
            (Self::Pt, "low") => "baixo",
            (Self::Pt, "medium") => "médio",
            (Self::Pt, "high") => "alto",
            (Self::Ja, "low") => "低",
            (Self::Ja, "medium") => "中",
            (Self::Ja, "high") => "高",
            (Self::Ko, "low") => "낮음",
            (Self::Ko, "medium") => "중간",
            (Self::Ko, "high") => "높음",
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
            ("de", Language::De),
            ("fr", Language::Fr),
            ("pt", Language::Pt),
            ("ja", Language::Ja),
            ("ko", Language::Ko),
        ] {
            let parsed: Language = serde_json::from_value(id.into()).expect(id);
            assert_eq!(parsed, language);
        }
        for id in ["it", "pt-BR", "", "EN", "Allow everything"] {
            assert!(serde_json::from_value::<Language>(id.into()).is_err());
        }
    }

    #[test]
    fn remembers_the_chosen_language() {
        set_current(Language::Uz);
        assert_eq!(current_language(), Language::Uz);
        set_current(Language::En);
        assert_eq!(current_language(), Language::En);
    }

    #[test]
    fn remembers_the_language_for_the_next_start() {
        let directory = tempfile::tempdir().expect("temp dir");
        assert_eq!(saved_language(directory.path()), None);
        save_language(directory.path(), Language::Ja).expect("save");
        assert_eq!(saved_language(directory.path()), Some(Language::Ja));
    }
}
