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
    },
}
LINKS = {
    "en": "Your account: {page}\n\nTo stop these emails, turn them off here: {settings}",
    "ru": "Ваш аккаунт: {page}\n\nЧтобы не получать такие письма, выключите их здесь: {settings}",
    "uz": "Hisobingiz: {page}\n\nBunday xatlar kerak boʻlmasa, shu yerda oʻchiring: {settings}",
}


def known_language(language: str) -> str:
    return language if language in TEXTS else "en"


def notice_text(kind: str, left: int, language: str, site: str) -> tuple[str, str]:
    language = known_language(language)
    subject, text = NOTICES[kind][language]
    shown = f"{left // MICROS_PER_CREDIT:,}"
    if language != "en":
        shown = shown.replace(",", "\u00a0")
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
