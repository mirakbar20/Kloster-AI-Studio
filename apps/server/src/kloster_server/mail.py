import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Protocol

from .config import Config

log = logging.getLogger("kloster")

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


class Mailer(Protocol):
    def send_code(self, email: str, code: str, language: str) -> None: ...


class ConsoleMailer:
    """Only for a server on your own computer: shows the code in its window."""

    def send_code(self, email: str, code: str, language: str) -> None:
        log.warning("Sign-in code for %s: %s", email, code)


class SmtpMailer:
    def __init__(self, config: Config) -> None:
        self._config = config

    def send_code(self, email: str, code: str, language: str) -> None:
        subject, text = TEXTS.get(language, TEXTS["en"])
        message = EmailMessage()
        message["From"] = self._config.mail_from
        message["To"] = email
        message["Subject"] = subject.format(code=code)
        message.set_content(text.format(code=code))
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
