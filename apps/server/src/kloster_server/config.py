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


def _needed(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise ConfigError(f"Set {name}.")
    return value


def load() -> Config:
    public = os.environ.get("KLOSTER_PUBLIC", "") == "1"
    config = Config(
        database_url=_needed("DATABASE_URL"),
        openrouter_key=_needed("OPENROUTER_API_KEY"),
        secret=_needed("KLOSTER_SECRET"),
        owners=frozenset(
            address.strip().lower()
            for address in os.environ.get("KLOSTER_OWNERS", "").split(",")
            if address.strip()
        ),
        public=public,
        address_header=os.environ.get("KLOSTER_ADDRESS_HEADER", "").strip(),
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
    )
    if len(config.secret) < 32:
        raise ConfigError("KLOSTER_SECRET needs at least 32 characters.")
    if public and not (config.smtp_host and config.mail_from):
        raise ConfigError("A public server needs SMTP_HOST and MAIL_FROM to send sign-in codes.")
    if config.site:
        parts = urlsplit(config.site)
        origin = f"{parts.scheme}://{parts.netloc}"
        if parts.scheme not in ("https", "http") or not parts.netloc or origin != config.site:
            raise ConfigError("KLOSTER_SITE is an address such as https://www.example.com.")
        if public and parts.scheme != "https":
            raise ConfigError("KLOSTER_SITE of a public server starts with https://.")
    if config.dodo_mode not in ("test", "live"):
        raise ConfigError("DODO_MODE is test or live.")
    if public and config.dodo_key and not config.dodo_webhook_secret:
        raise ConfigError("A public server needs DODO_WEBHOOK_SECRET to hear about renewals.")
    return config
