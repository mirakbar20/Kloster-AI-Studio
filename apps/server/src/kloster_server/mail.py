import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Protocol

from .config import Config

log = logging.getLogger("kloster")
MICROS_PER_CREDIT = 1_000

TEXTS = {
    "en": (
        "Your Kloster code: {code}",
        "Your code to sign in to Kloster: {code}\n\nIt works for 10 minutes. "
        "If you did not ask for it, ignore this message.",
    ),
    "ru": (
        "Код для входа в Kloster: {code}",
        "Ваш код для входа в Kloster: {code}\n\nОн действует 10 минут. "
        "Если вы его не запрашивали, просто не отвечайте на это письмо.",
    ),
    "uz": (
        "Klosterga kirish kodi: {code}",
        "Klosterga kirish kodingiz: {code}\n\nU 10 daqiqa ishlaydi. "
        "Agar uni soʻramagan boʻlsangiz, bu xatga eʼtibor bermang.",
    ),
    "es": (
        "Tu código de Kloster: {code}",
        "Tu código para iniciar sesión en Kloster: {code}\n\nFunciona durante 10 minutos. "
        "Si no lo has pedido, ignora este mensaje.",
    ),
    "tr": (
        "Kloster kodunuz: {code}",
        "Kloster’a giriş kodunuz: {code}\n\n10 dakika geçerlidir. "
        "Bunu siz istemediyseniz bu iletiyi dikkate almayın.",
    ),
    "zh": (
        "你的 Kloster 验证码：{code}",
        "你的 Kloster 登录验证码：{code}\n\n10 分钟内有效。如果不是你本人请求的，请忽略这封邮件。",
    ),
    "de": (
        "Dein Kloster-Code: {code}",
        "Dein Code für die Anmeldung bei Kloster: {code}\n\nEr gilt 10 Minuten. Wenn du "
        "ihn nicht angefordert hast, ignoriere diese Nachricht.",
    ),
    "fr": (
        "Votre code Kloster : {code}",
        "Votre code pour vous connecter à Kloster : {code}\n\nIl est valable 10 minutes. "
        "Si vous ne l’avez pas demandé, ignorez ce message.",
    ),
    "pt": (
        "Seu código do Kloster: {code}",
        "Seu código para entrar no Kloster: {code}\n\nEle vale por 10 minutos. Se você "
        "não o pediu, ignore esta mensagem.",
    ),
    "ja": (
        "Kloster の確認コード：{code}",
        "Kloster にサインインするためのコード：{code}\n\n10分間有効です。"
        "心当たりがない場合は、このメールを無視してください。",
    ),
    "ko": (
        "Kloster 코드: {code}",
        "Kloster 로그인 코드: {code}\n\n10분 동안 쓸 수 있습니다. 요청하지 않았다면 이 "
        "메일을 무시하세요.",
    ),
}


NOTICES = {
    "low": {
        "en": (
            "Your Kloster credits are running out",
            "Paid credits left: {left}. That is less than a tenth of what you got last.\n\n"
            "Without them, models that need paid credits stop answering.",
        ),
        "ru": (
            "Кредиты Kloster заканчиваются",
            "Осталось оплаченных кредитов: {left}. Это меньше десятой части "
            "последнего начисления.\n\n"
            "Когда они закончатся, модели за оплаченные кредиты перестанут отвечать.",
        ),
        "uz": (
            "Kloster kreditlaringiz tugayapti",
            "Qolgan toʻlangan kreditlar: {left}. Bu oxirgi berilganining oʻndan biridan kam.\n\n"
            "Ular tugagach, toʻlangan kreditlar bilan ishlaydigan modellar javob bermaydi.",
        ),
        "es": (
            "Tus créditos de Kloster se están acabando",
            "Créditos de pago que quedan: {left}. Es menos de la décima parte de los últimos "
            "que recibiste.\n\n"
            "Sin ellos, los modelos que necesitan créditos de pago dejan de responder.",
        ),
        "tr": (
            "Kloster kredileriniz bitiyor",
            "Kalan ücretli kredi: {left}. Bu, son aldığınızın onda birinden az.\n\n"
            "Bittiğinde, ücretli kredi gerektiren modeller yanıt vermez.",
        ),
        "zh": (
            "你的 Kloster 积分快用完了",
            "剩余的付费积分：{left}。不到你上次获得的十分之一。\n\n"
            "用完之后，需要付费积分的模型将停止回答。",
        ),
        "de": (
            "Deine Kloster-Credits gehen zu Ende",
            "Übrige bezahlte Credits: {left}. Das ist weniger als ein Zehntel der "
            "letzten Gutschrift.\n\nOhne sie antworten Modelle, die bezahlte Credits "
            "brauchen, nicht mehr.",
        ),
        "fr": (
            "Vos crédits Kloster sont bientôt épuisés",
            "Crédits payants restants : {left}. C’est moins d’un dixième des derniers "
            "reçus.\n\nSans eux, les modèles qui demandent des crédits payants ne "
            "répondent plus.",
        ),
        "pt": (
            "Seus créditos do Kloster estão acabando",
            "Créditos pagos restantes: {left}. É menos de um décimo dos últimos que você "
            "recebeu.\n\nSem eles, os modelos que precisam de créditos pagos param de "
            "responder.",
        ),
        "ja": (
            "Kloster のクレジットが残りわずかです",
            "有料クレジットの残り：{left}。前回受け取った量の10分の1を下回りました。"
            "\n\nなくなると、有料クレジットが必要なモデルは回答しなくなります。",
        ),
        "ko": (
            "Kloster 크레딧이 얼마 남지 않았습니다",
            "남은 유료 크레딧: {left}. 마지막으로 받은 양의 10분의 1보다 적습니다.\n\n다 "
            "쓰면 유료 크레딧이 필요한 모델이 답하지 않습니다.",
        ),
    },
    "limit": {
        "en": (
            "Your Kloster limit for this month is almost reached",
            "Credits left until the limit that you set: {left}.\n\n"
            "When it is reached, paid credits are not spent until next month. "
            "You can change the limit in the settings of your account.",
        ),
        "ru": (
            "Ваш лимит Kloster на месяц почти исчерпан",
            "До лимита, который вы поставили, осталось кредитов: {left}.\n\n"
            "Когда он закончится, оплаченные кредиты не будут тратиться до следующего месяца. "
            "Изменить лимит можно в настройках аккаунта.",
        ),
        "uz": (
            "Kloster uchun oylik chegarangiz deyarli tugadi",
            "Oʻzingiz qoʻygan chegaragacha qolgan kreditlar: {left}.\n\n"
            "Chegaraga yetgach, toʻlangan kreditlar keyingi oygacha sarflanmaydi. "
            "Chegarani hisob sozlamalarida oʻzgartirish mumkin.",
        ),
        "es": (
            "Casi has llegado a tu límite de Kloster de este mes",
            "Créditos que quedan hasta el límite que pusiste: {left}.\n\n"
            "Cuando llegues a él, no se gastarán créditos de pago hasta el mes que viene. "
            "Puedes cambiar el límite en la configuración de tu cuenta.",
        ),
        "tr": (
            "Bu ayki Kloster sınırınıza neredeyse ulaştınız",
            "Koyduğunuz sınıra kalan kredi: {left}.\n\n"
            "Sınıra ulaşınca gelecek aya kadar ücretli kredi harcanmaz. "
            "Sınırı hesabınızın ayarlarında değiştirebilirsiniz.",
        ),
        "zh": (
            "你本月的 Kloster 上限快到了",
            "距离你设定的上限还剩积分：{left}。\n\n"
            "达到上限后，下个月之前不会再消耗付费积分。你可以在账户设置中更改上限。",
        ),
        "de": (
            "Dein Kloster-Limit für diesen Monat ist fast erreicht",
            "Credits bis zu dem Limit, das du gesetzt hast: {left}.\n\nIst es erreicht, "
            "werden bis zum nächsten Monat keine bezahlten Credits verbraucht. Du kannst "
            "das Limit in den Einstellungen deines Kontos ändern.",
        ),
        "fr": (
            "Votre limite Kloster de ce mois est presque atteinte",
            "Crédits restants avant la limite que vous avez fixée : {left}.\n\nUne fois "
            "atteinte, aucun crédit payant n’est dépensé jusqu’au mois prochain. Vous "
            "pouvez changer la limite dans les réglages de votre compte.",
        ),
        "pt": (
            "Seu limite do Kloster deste mês está quase no fim",
            "Créditos restantes até o limite que você definiu: {left}.\n\nQuando ele for "
            "atingido, nenhum crédito pago será gasto até o próximo mês. Você pode mudar "
            "o limite nas configurações da sua conta.",
        ),
        "ja": (
            "今月の Kloster の上限にまもなく達します",
            "ご自身で決めた上限までの残りクレジット：{left}。"
            "\n\n上限に達すると、来月まで有料クレジットは使われません。"
            "上限はアカウントの設定で変更できます。",
        ),
        "ko": (
            "이번 달 Kloster 한도에 거의 도달했습니다",
            "직접 정한 한도까지 남은 크레딧: {left}.\n\n한도에 도달하면 다음 달까지 유료 "
            "크레딧을 쓰지 않습니다. 한도는 계정 설정에서 바꿀 수 있습니다.",
        ),
    },
}
LINKS = {
    "en": "Your account: {page}\n\nTo stop these emails, turn them off here: {settings}",
    "ru": "Ваш аккаунт: {page}\n\nЧтобы не получать такие письма, выключите их здесь: {settings}",
    "uz": "Hisobingiz: {page}\n\nBunday xatlar kerak boʻlmasa, shu yerda oʻchiring: {settings}",
    "es": "Tu cuenta: {page}\n\nPara no recibir estos correos, desactívalos aquí: {settings}",
    "tr": "Hesabınız: {page}\n\nBu e-postaları almamak için buradan kapatın: {settings}",
    "zh": "你的账户：{page}\n\n如果不想再收到这类邮件，请在这里关闭：{settings}",
    "de": (
        "Dein Konto: {page}\n\n"
        "Wenn du diese E-Mails nicht mehr möchtest, schalte sie hier aus: {settings}"
    ),
    "fr": (
        "Votre compte : {page}\n\n"
        "Pour ne plus recevoir ces e-mails, désactivez-les ici : {settings}"
    ),
    "pt": (
        "Sua conta: {page}\n\nPara não receber mais estes e-mails, desligue-os aqui: {settings}"
    ),
    "ja": "アカウント：{page}\n\nこのメールを止めるには、こちらでオフにしてください：{settings}",
    "ko": "계정: {page}\n\n이 메일을 받지 않으려면 여기에서 끄세요: {settings}",
}
THOUSANDS = {"en": ",", "zh": ",", "ja": ",", "ko": ",", "tr": ".", "de": ".", "pt": "."}


def known_language(language: str) -> str:
    return language if language in TEXTS else "en"


def notice_text(kind: str, left: int, language: str, site: str) -> tuple[str, str]:
    language = known_language(language)
    subject, text = NOTICES[kind][language]
    shown = f"{left // MICROS_PER_CREDIT:,}".replace(",", THOUSANDS.get(language, "\u00a0"))
    text = text.format(left=shown)
    if site:
        folder = "" if language == "en" else f"/{language}"
        page = f"{site}{folder}/account/"
        part = "#credits" if kind == "low" else ""
        text += "\n\n" + LINKS[language].format(page=page + part, settings=f"{page}#settings")
    return subject, text


class Mailer(Protocol):
    def send_code(self, email: str, code: str, language: str) -> None: ...

    def send_notice(self, email: str, kind: str, left: int, language: str) -> None: ...


class ConsoleMailer:
    """Only for a server on your own computer: shows the code in its window."""

    def send_code(self, email: str, code: str, language: str) -> None:
        log.warning("Sign-in code for %s: %s", email, code)

    def send_notice(self, email: str, kind: str, left: int, language: str) -> None:
        log.warning("Email to %s: %s", email, notice_text(kind, left, language, "")[0])


class SmtpMailer:
    def __init__(self, config: Config) -> None:
        self._config = config

    def send_code(self, email: str, code: str, language: str) -> None:
        subject, text = TEXTS[known_language(language)]
        self._send(email, subject.format(code=code), text.format(code=code))

    def send_notice(self, email: str, kind: str, left: int, language: str) -> None:
        self._send(email, *notice_text(kind, left, language, self._config.site))

    def _send(self, email: str, subject: str, text: str) -> None:
        message = EmailMessage()
        message["From"] = self._config.mail_from
        message["To"] = email
        message["Subject"] = subject
        message.set_content(text)
        # Without a context smtplib does not check who answers, and it is about to get our password.
        with smtplib.SMTP_SSL(
            self._config.smtp_host,
            self._config.smtp_port,
            timeout=20,
            context=ssl.create_default_context(),
        ) as smtp:
            if self._config.smtp_user:
                smtp.login(self._config.smtp_user, self._config.smtp_password)
            smtp.send_message(message)


def mailer(config: Config) -> Mailer:
    return SmtpMailer(config) if config.smtp_host else ConsoleMailer()
