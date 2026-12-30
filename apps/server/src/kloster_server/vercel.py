"""The server on Vercel, which stops it between requests. Only accounts work there (ADR-0034)."""

import logging
import os
from dataclasses import replace

from fastapi import FastAPI

from .app import create_app
from .config import ConfigError, load


def hosted() -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    # httpx writes every address it calls.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    os.environ["KLOSTER_PUBLIC"] = "1"
    # Vercel always writes this header itself, so a visitor cannot invent an address.
    os.environ["KLOSTER_ADDRESS_HEADER"] = "X-Vercel-Forwarded-For"
    config = load()
    if config.models:
        raise ConfigError("Models need a server that never sleeps. Leave out OPENROUTER_API_KEY.")
    if not config.cron_secret:
        raise ConfigError("Set CRON_SECRET, or old records are not removed on time.")
    return create_app(replace(config, sleeps=True))
