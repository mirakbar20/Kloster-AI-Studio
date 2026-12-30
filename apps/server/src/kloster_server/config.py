"""Settings from the environment. Secrets are never printed."""

import os
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from .plans import PACK, PLANS

SOLD = (*(plan.id for plan in PLANS.values() if plan.price), PACK)


class ConfigError(Exception):
    pass


@dataclass(frozen=True)
class Config:
    database_url: str = field(repr=False)
    openrouter_key: str = field(repr=False)
    secret: str = field(repr=False)
    owners: frozenset[str]
    public: bool
    # The header in which the proxy in front of a public server writes the address of the visitor.
    address_header: str = ""
    # The host stops the server between requests, so nothing can run in the background (ADR-0034).
    sleeps: bool = False
    # What the host sends with the daily call that removes old records. Empty: there is no call.
    cron_secret: str = field(default="", repr=False)
    # The website whose account page may use this server. Empty: there is no such page.
    site: str = ""
    openrouter_url: str = "https://openrouter.ai/api/v1"
    smtp_host: str = ""
    smtp_port: int = 465
    smtp_user: str = ""
    smtp_password: str = field(default="", repr=False)
    mail_from: str = ""
    dodo_key: str = field(default="", repr=False)
    dodo_webhook_secret: str = field(default="", repr=False)
    dodo_mode: str = "test"
    # Pairs of what we sell and the id of its product at Dodo Payments.
    dodo_products: tuple[tuple[str, str], ...] = ()
    # Only for tests: another address instead of the one of the mode.
    dodo_url: str = ""
    # The address of this server as a browser sees it. Google and GitHub send people back to it.
    address: str = ""
    google_client: str = ""
    google_secret: str = field(default="", repr=False)
    github_client: str = ""
    github_secret: str = field(default="", repr=False)
    # Only for tests: one address that stands in for Google and GitHub.
    provider_url: str = ""

    @property
    def models(self) -> bool:
        """Without a key for models the server only keeps accounts (ADR-0032)."""
        return bool(self.openrouter_key)

    @property
    def codes(self) -> bool:
        """Whether people can sign in with a code from an email. A server on your own computer
        shows the code in its window instead."""
        return bool(self.smtp_host) or not self.public

    @property
    def sign_in_clients(self) -> tuple[tuple[str, str, str], ...]:
        return (
            ("google", self.google_client, self.google_secret),
            ("github", self.github_client, self.github_secret),
        )


def _needed(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise ConfigError(f"Set {name}.")
    return value


def _check_origin(name: str, address: str, public: bool) -> None:
    if not address:
        return
    parts = urlsplit(address)
    origin = f"{parts.scheme}://{parts.netloc}"
    if parts.scheme not in ("https", "http") or not parts.netloc or origin != address:
        raise ConfigError(f"{name} is an address such as https://www.example.com.")
    if public and parts.scheme != "https":
        raise ConfigError(f"{name} of a public server starts with https://.")


def load() -> Config:
    public = os.environ.get("KLOSTER_PUBLIC", "") == "1"
    config = Config(
        database_url=_needed("DATABASE_URL"),
        openrouter_key=os.environ.get("OPENROUTER_API_KEY", "").strip(),
        secret=_needed("KLOSTER_SECRET"),
        owners=frozenset(
            address.strip().lower()
            for address in os.environ.get("KLOSTER_OWNERS", "").split(",")
            if address.strip()
        ),
        public=public,
        address_header=os.environ.get("KLOSTER_ADDRESS_HEADER", "").strip(),
        cron_secret=os.environ.get("CRON_SECRET", "").strip(),
        site=os.environ.get("KLOSTER_SITE", "").strip(),
        openrouter_url=os.environ.get("OPENROUTER_URL", Config.openrouter_url).rstrip("/"),
        smtp_host=os.environ.get("SMTP_HOST", ""),
        smtp_port=int(os.environ.get("SMTP_PORT", "465")),
        smtp_user=os.environ.get("SMTP_USER", ""),
        smtp_password=os.environ.get("SMTP_PASSWORD", ""),
        mail_from=os.environ.get("MAIL_FROM", ""),
        dodo_key=os.environ.get("DODO_API_KEY", "").strip(),
        dodo_webhook_secret=os.environ.get("DODO_WEBHOOK_SECRET", "").strip(),
        dodo_mode=os.environ.get("DODO_MODE", "").strip() or "test",
        dodo_products=tuple(
            (item, product)
            for item in SOLD
            if (product := os.environ.get(f"DODO_PRODUCT_{item.upper()}", "").strip())
        ),
        address=os.environ.get("KLOSTER_ADDRESS", "").strip(),
        google_client=os.environ.get("GOOGLE_CLIENT_ID", "").strip(),
        google_secret=os.environ.get("GOOGLE_CLIENT_SECRET", "").strip(),
        github_client=os.environ.get("GITHUB_CLIENT_ID", "").strip(),
        github_secret=os.environ.get("GITHUB_CLIENT_SECRET", "").strip(),
    )
    if len(config.secret) < 32:
        raise ConfigError("KLOSTER_SECRET needs at least 32 characters.")
    if config.cron_secret and len(config.cron_secret) < 32:
        raise ConfigError("CRON_SECRET needs at least 32 characters.")
    if public and config.models and not config.smtp_host:
        raise ConfigError("A public server with models needs SMTP_HOST and MAIL_FROM.")
    if public and config.smtp_host and not config.mail_from:
        raise ConfigError("SMTP_HOST needs MAIL_FROM.")
    if (
        public
        and not config.smtp_host
        and not any(client for _, client, _ in config.sign_in_clients)
    ):
        raise ConfigError("People need a way to sign in: set SMTP_HOST, or Google, or GitHub.")
    if config.dodo_key and not config.models:
        raise ConfigError(
            "Without OPENROUTER_API_KEY there is nothing to sell. Leave out DODO_API_KEY."
        )
    _check_origin("KLOSTER_SITE", config.site, public)
    _check_origin("KLOSTER_ADDRESS", config.address, public)
    for name, client, secret in config.sign_in_clients:
        if bool(client) != bool(secret):
            raise ConfigError(
                f"Set both {name.upper()}_CLIENT_ID and {name.upper()}_CLIENT_SECRET."
            )
        if client and not config.address:
            raise ConfigError("Signing in with Google or GitHub needs KLOSTER_ADDRESS.")
    if config.dodo_mode not in ("test", "live"):
        raise ConfigError("DODO_MODE is test or live.")
    if public and config.dodo_key and not config.dodo_webhook_secret:
        raise ConfigError("A public server needs DODO_WEBHOOK_SECRET to hear about renewals.")
    return config
