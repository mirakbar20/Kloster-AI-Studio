//! The texts of the windows about the key of the history, in every language of the interface.

use super::RecoveryTexts;
use crate::interface_language::Language;

pub(super) fn texts(language: Language) -> &'static RecoveryTexts {
    match language {
        Language::En => &EN,
        Language::Ru => &RU,
        Language::Uz => &UZ,
        Language::Es => &ES,
        Language::Tr => &TR,
        Language::Zh => &ZH,
        Language::De => &DE,
        Language::Fr => &FR,
        Language::Pt => &PT,
        Language::Ja => &JA,
        Language::Ko => &KO,
    }
}

const EN: RecoveryTexts = RecoveryTexts {
    save_title: "Save the recovery file",
    missing: "The key of your history is not in the password store of this computer. This happens after a new installation of the system or a move to another computer.",
    wrong: "The key in the password store does not open your history, or the file is damaged.",
    unavailable: "Kloster cannot reach the password store that holds the key of your history. Unlock it, then open Kloster again.",
    choices: "Open the history with your recovery file, or start an empty one. Nothing is deleted: the old history stays in the folder below.",
    use_file: "Open recovery file",
    start_empty: "Start empty",
    close: "Close",
    pick_file: "Choose your recovery file",
    wrong_file: "This file does not open your history.",
};

const RU: RecoveryTexts = RecoveryTexts {
    save_title: "Сохранить файл восстановления",
    missing: "Ключа от вашей истории нет в хранилище паролей этого компьютера. Так бывает после переустановки системы или переноса на другой компьютер.",
    wrong: "Ключ из хранилища паролей не открывает вашу историю, или файл повреждён.",
    unavailable: "Kloster не может открыть хранилище паролей, где лежит ключ от вашей истории. Разблокируйте его и откройте Kloster снова.",
    choices: "Откройте историю файлом восстановления или начните пустую. Ничего не удаляется: старая история остаётся в папке ниже.",
    use_file: "Открыть файл",
    start_empty: "Начать пустую",
    close: "Закрыть",
    pick_file: "Выберите файл восстановления",
    wrong_file: "Этот файл не открывает вашу историю.",
};

const UZ: RecoveryTexts = RecoveryTexts {
    save_title: "Tiklash faylini saqlash",
    missing: "Tarixingiz kaliti bu kompyuterning parollar omborida yoʻq. Bu tizim qayta oʻrnatilganda yoki boshqa kompyuterga koʻchirilganda boʻladi.",
    wrong: "Parollar omboridagi kalit tarixingizni ochmayapti yoki fayl buzilgan.",
    unavailable: "Kloster tarixingiz kaliti saqlanadigan parollar omborini ocha olmayapti. Uning qulfini oching va Klosterni qayta oching.",
    choices: "Tarixni tiklash fayli bilan oching yoki boʻsh tarix boshlang. Hech narsa oʻchirilmaydi: eski tarix quyidagi papkada qoladi.",
    use_file: "Faylni ochish",
    start_empty: "Boʻsh boshlash",
    close: "Yopish",
    pick_file: "Tiklash faylini tanlang",
    wrong_file: "Bu fayl tarixingizni ochmaydi.",
};

const ES: RecoveryTexts = RecoveryTexts {
    save_title: "Guardar el archivo de recuperación",
    missing: "La clave de tu historial no está en el almacén de contraseñas de este equipo. Pasa al reinstalar el sistema o al cambiar de equipo.",
    wrong: "La clave del almacén de contraseñas no abre tu historial, o el archivo está dañado.",
    unavailable: "Kloster no puede acceder al almacén de contraseñas que guarda la clave de tu historial. Desbloquéalo y vuelve a abrir Kloster.",
    choices: "Abre el historial con tu archivo de recuperación o empieza uno vacío. No se borra nada: el historial anterior queda en la carpeta de abajo.",
    use_file: "Abrir archivo",
    start_empty: "Empezar vacío",
    close: "Cerrar",
    pick_file: "Elige tu archivo de recuperación",
    wrong_file: "Este archivo no abre tu historial.",
};

const TR: RecoveryTexts = RecoveryTexts {
    save_title: "Kurtarma dosyasını kaydet",
    missing: "Geçmişinizin anahtarı bu bilgisayarın parola deposunda yok. Sistem yeniden kurulduğunda veya başka bir bilgisayara geçildiğinde böyle olur.",
    wrong: "Parola deposundaki anahtar geçmişinizi açmıyor veya dosya bozuk.",
    unavailable: "Kloster, geçmişinizin anahtarını tutan parola deposuna erişemiyor. Kilidini açın ve Kloster'ı yeniden açın.",
    choices: "Geçmişi kurtarma dosyanızla açın veya boş bir geçmiş başlatın. Hiçbir şey silinmez: eski geçmiş aşağıdaki klasörde kalır.",
    use_file: "Dosya aç",
    start_empty: "Boş başla",
    close: "Kapat",
    pick_file: "Kurtarma dosyanızı seçin",
    wrong_file: "Bu dosya geçmişinizi açmıyor.",
};

const ZH: RecoveryTexts = RecoveryTexts {
    save_title: "保存恢复文件",
    missing: "此电脑的密码库中没有您历史记录的密钥。重装系统或换到另一台电脑后会出现这种情况。",
    wrong: "密码库中的密钥无法打开您的历史记录，或者文件已损坏。",
    unavailable: "Kloster 无法访问保存历史记录密钥的密码库。请解锁密码库，然后重新打开 Kloster。",
    choices: "请用恢复文件打开历史记录，或者从空白记录开始。不会删除任何内容：旧的历史记录保留在下面的文件夹中。",
    use_file: "打开恢复文件",
    start_empty: "从空白开始",
    close: "关闭",
    pick_file: "选择您的恢复文件",
    wrong_file: "此文件无法打开您的历史记录。",
};

const DE: RecoveryTexts = RecoveryTexts {
    save_title: "Wiederherstellungsdatei speichern",
    missing: "Der Schlüssel zu deinem Verlauf ist nicht im Passwortspeicher dieses Computers. Das passiert nach einer Neuinstallation des Systems oder beim Umzug auf einen anderen Computer.",
    wrong: "Der Schlüssel im Passwortspeicher öffnet deinen Verlauf nicht, oder die Datei ist beschädigt.",
    unavailable: "Kloster erreicht den Passwortspeicher mit dem Schlüssel zu deinem Verlauf nicht. Entsperre ihn und öffne Kloster erneut.",
    choices: "Öffne den Verlauf mit deiner Wiederherstellungsdatei oder beginne einen leeren. Nichts wird gelöscht: Der alte Verlauf bleibt im Ordner unten.",
    use_file: "Datei öffnen",
    start_empty: "Leer beginnen",
    close: "Schließen",
    pick_file: "Wähle deine Wiederherstellungsdatei",
    wrong_file: "Diese Datei öffnet deinen Verlauf nicht.",
};

const FR: RecoveryTexts = RecoveryTexts {
    save_title: "Enregistrer le fichier de récupération",
    missing: "La clé de votre historique n’est pas dans le coffre de mots de passe de cet ordinateur. Cela arrive après une réinstallation du système ou un changement d’ordinateur.",
    wrong: "La clé du coffre de mots de passe n’ouvre pas votre historique, ou le fichier est endommagé.",
    unavailable: "Kloster n’atteint pas le coffre de mots de passe qui contient la clé de votre historique. Déverrouillez-le, puis rouvrez Kloster.",
    choices: "Ouvrez l’historique avec votre fichier de récupération ou commencez-en un vide. Rien n’est supprimé : l’ancien historique reste dans le dossier ci-dessous.",
    use_file: "Ouvrir le fichier",
    start_empty: "Commencer à vide",
    close: "Fermer",
    pick_file: "Choisissez votre fichier de récupération",
    wrong_file: "Ce fichier n’ouvre pas votre historique.",
};

const PT: RecoveryTexts = RecoveryTexts {
    save_title: "Salvar o arquivo de recuperação",
    missing: "A chave do seu histórico não está no cofre de senhas deste computador. Isso acontece depois de reinstalar o sistema ou mudar de computador.",
    wrong: "A chave do cofre de senhas não abre o seu histórico, ou o arquivo está danificado.",
    unavailable: "O Kloster não consegue acessar o cofre de senhas que guarda a chave do seu histórico. Desbloqueie-o e abra o Kloster de novo.",
    choices: "Abra o histórico com o seu arquivo de recuperação ou comece um vazio. Nada é apagado: o histórico antigo fica na pasta abaixo.",
    use_file: "Abrir arquivo",
    start_empty: "Começar vazio",
    close: "Fechar",
    pick_file: "Escolha o seu arquivo de recuperação",
    wrong_file: "Este arquivo não abre o seu histórico.",
};

const JA: RecoveryTexts = RecoveryTexts {
    save_title: "復元ファイルを保存",
    missing: "このコンピューターのパスワード保管庫に、履歴の鍵がありません。システムの再インストールや別のコンピューターへの移行後に起こります。",
    wrong: "パスワード保管庫の鍵では履歴を開けないか、ファイルが壊れています。",
    unavailable: "履歴の鍵が入っているパスワード保管庫にアクセスできません。ロックを解除してから Kloster を開き直してください。",
    choices: "復元ファイルで履歴を開くか、空の履歴で始めてください。何も削除されません。以前の履歴は下のフォルダーに残ります。",
    use_file: "復元ファイルを開く",
    start_empty: "空で始める",
    close: "閉じる",
    pick_file: "復元ファイルを選択",
    wrong_file: "このファイルでは履歴を開けません。",
};

const KO: RecoveryTexts = RecoveryTexts {
    save_title: "복구 파일 저장",
    missing: "이 컴퓨터의 암호 저장소에 기록의 키가 없습니다. 시스템을 다시 설치했거나 다른 컴퓨터로 옮긴 경우에 생깁니다.",
    wrong: "암호 저장소의 키로 기록이 열리지 않거나 파일이 손상되었습니다.",
    unavailable: "Kloster가 기록의 키가 있는 암호 저장소에 접근할 수 없습니다. 잠금을 해제한 뒤 Kloster를 다시 여세요.",
    choices: "복구 파일로 기록을 열거나 빈 기록으로 시작하세요. 아무것도 삭제되지 않으며 이전 기록은 아래 폴더에 남습니다.",
    use_file: "복구 파일 열기",
    start_empty: "빈 상태로 시작",
    close: "닫기",
    pick_file: "복구 파일 선택",
    wrong_file: "이 파일로는 기록이 열리지 않습니다.",
};
