"""Talks to Dodo Payments, the shop that sells our plans and pays the taxes."""

import base64
import binascii
import hashlib
import hmac
import re
import time
from typing import Any
from urllib.parse import urlsplit

import httpx

from .errors import Refusal

URLS = {"test": "https://test.dodopayments.com", "live": "https://live.dodopayments.com"}
PAGES = "dodopayments.com"
NAME = re.compile(r"[A-Za-z0-9_-]{1,100}")
SIGNATURE_SECONDS = 300


class DodoError(Exception):
    """Dodo Payments did not answer as expected. The text never has data of a person in it."""


def signed(secret: str, headers: Any, body: bytes) -> bool:
    """Checks a notification the way standardwebhooks.com describes it."""
    name, moment = headers.get("webhook-id", ""), headers.get("webhook-timestamp", "")
    try:
        key = base64.b64decode(secret.removeprefix("whsec_"), validate=True)
        fresh = abs(time.time() - int(moment)) <= SIGNATURE_SECONDS
    except (binascii.Error, ValueError):
        return False
    if not (key and name and fresh):
        return False
    text = f"{name}.{moment}.".encode() + body
    right = base64.b64encode(hmac.new(key, text, hashlib.sha256).digest())
    given = [part.split(",", 1) for part in headers.get("webhook-signature", "").split()]
    return any(
        len(part) == 2 and part[0] == "v1" and hmac.compare_digest(part[1].encode(), right)
        for part in given
    )


class Dodo:
    def __init__(self, url: str, key: str) -> None:
        self._http = httpx.Client(
            base_url=url, headers={"Authorization": f"Bearer {key}"}, timeout=10
        )

    def close(self) -> None:
        self._http.close()

    def call(self, method: str, path: str, body: Any = None) -> dict[str, Any]:
        kind = path.split("/")[1]
        try:
            answer = self._http.request(method, path, json=body)
            data = answer.json() if answer.is_success else None
        except (httpx.HTTPError, ValueError) as error:
            raise DodoError(f"{method} {kind}: {type(error).__name__}") from error
        if not isinstance(data, dict):
            raise DodoError(f"{method} {kind}: status {answer.status_code}")
        return data

    def get(self, kind: str, name: str) -> dict[str, Any]:
        if not NAME.fullmatch(name):
            raise DodoError(f"GET {kind}: the id is not valid")
        return self.call("GET", f"/{kind}/{name}")


def page(address: object) -> str:
    """The app opens this address in a browser, so it has to be a page of Dodo Payments."""
    parts = urlsplit(address if isinstance(address, str) else "")
    host = parts.hostname or ""
    if parts.scheme != "https" or not (host == PAGES or host.endswith(f".{PAGES}")):
        raise Refusal(502, "payment_failed", "The payment page could not be opened.")
    return parts.geturl()
