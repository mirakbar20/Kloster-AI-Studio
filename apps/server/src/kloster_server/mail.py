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
    },
}
LINKS = {
    "en": "Your account: {page}\n\nTo stop these emails, turn them off here: {settings}",
    "ru": "Ваш аккаунт: {page}\n\nЧтобы не получать такие письма, выключите их здесь: {settings}",
    "uz": "Hisobingiz: {page}\n\nBunday xatlar kerak boʻlmasa, shu yerda oʻchiring: {settings}",
    "es": "Tu cuenta: {page}\n\nPara no recibir estos correos, desactívalos aquí: {settings}",
    "tr": "Hesabınız: {page}\n\nBu e-postaları almamak için buradan kapatın: {settings}",
    "zh": "你的账户：{page}\n\n如果不想再收到这类邮件，请在这里关闭：{settings}",
}
THOUSANDS = {"en": ",", "zh": ",", "tr": "."}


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
