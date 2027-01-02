"""The person of an account: name, picture, ways to sign in, and a copy of what is kept."""

import asyncio
import base64
import logging
import re
import unicodedata
from typing import Any
from urllib.parse import urlsplit

import httpx

from . import credits
from .config import Config
from .db import Conn, Row
from .errors import Refusal

log = logging.getLogger("kloster")
NAME_LENGTH = 60
PICTURE_BYTES = 300_000
PICTURE_SECONDS = 6
Picture = tuple[str, bytes]


def clean_name(value: str) -> str:
    """One line without control characters. Every script and sign is welcome."""
    kept = "".join(" " if unicodedata.category(c) in ("Cc", "Cs") else c for c in value)
    return " ".join(kept.split())[:NAME_LENGTH].strip()


def kind_of(content: bytes) -> str | None:
    """What the bytes are. The name and the type that somebody sends say nothing."""
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if content.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if content.startswith((b"GIF87a", b"GIF89a")):
        return "gif"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "webp"
    return None


def picture_address(url: str, test: str = "") -> str:
    """The address of a small copy, or nothing when it does not belong to Google or GitHub."""
    if test and url.startswith(f"{test}/"):
        return url
    try:
        parts = urlsplit(url)
    except ValueError:
        return ""
    # Comparing the whole place refuses a port, a user, and every other host.
    if parts.scheme != "https":
        return ""
    if re.fullmatch(r"[a-z0-9-]+\.googleusercontent\.com", parts.netloc):
        return re.sub(r"=s\d+-c$", "=s256-c", url)
    if parts.netloc == "avatars.githubusercontent.com":
        return f"https://{parts.netloc}{parts.path}?s=256"
    return ""


async def fetch_picture(http: httpx.AsyncClient, url: str, test: str = "") -> Picture | None:
    """A picture is never a reason to refuse signing in, so every problem means no picture."""
    address = picture_address(url, test)
    if not address:
        return None
    content = b""
    try:
        async with (
            asyncio.timeout(PICTURE_SECONDS),
            http.stream("GET", address, follow_redirects=False) as answer,
        ):
            if answer.status_code != 200:
                return None
            async for piece in answer.aiter_bytes():
                content += piece
                if len(content) > PICTURE_BYTES:
                    return None
    except (httpx.HTTPError, httpx.InvalidURL, TimeoutError) as error:
        log.warning("A profile picture did not come: %s", type(error).__name__)
        return None
    kind = kind_of(content)
    return (kind, content) if kind else None


def fill(conn: Conn, user_id: int, name: str, picture: Picture | None) -> None:
    """Fills only what is empty: what the person wrote or has already stays."""
    conn.execute(
        "UPDATE users SET name = %s WHERE id = %s AND name = ''", (clean_name(name), user_id)
    )
    if picture:
        conn.execute(
            """INSERT INTO pictures (user_id, kind, content) VALUES (%s, %s, %s)
               ON CONFLICT (user_id) DO NOTHING""",
            (user_id, *picture),
        )


def _picture(conn: Conn, user_id: int) -> str | None:
    """As text for the page, which may load pictures from no other address."""
    row = conn.execute(
        "SELECT kind, content FROM pictures WHERE user_id = %s", (user_id,)
    ).fetchone()
    if row is None:
        return None
    return f"data:image/{row['kind']};base64,{base64.b64encode(row['content']).decode()}"


def read(conn: Conn, user_id: int) -> dict[str, Any]:
    user = credits.one(conn, "SELECT name, created_at FROM users WHERE id = %s", (user_id,))
    ways = conn.execute(
        "SELECT provider FROM identities WHERE user_id = %s ORDER BY provider", (user_id,)
    ).fetchall()
    return {
        "name": user["name"],
        "picture": _picture(conn, user_id),
        "since": user["created_at"],
        "ways": [way["provider"] for way in ways],
    }


def face(conn: Conn, user: Row) -> dict[str, Any]:
    """What the app shows of a person."""
    return {"name": user["name"], "picture": _picture(conn, user["id"])}


def save_name(conn: Conn, user_id: int, name: str) -> None:
    conn.execute("UPDATE users SET name = %s WHERE id = %s", (clean_name(name), user_id))


def remove_picture(conn: Conn, user_id: int) -> None:
    conn.execute("DELETE FROM pictures WHERE user_id = %s", (user_id,))


def disconnect(conn: Conn, config: Config, user_id: int, way: str) -> None:
    """Takes Google or GitHub off the account, but never the last way in."""
    # The lock keeps two tabs from taking off both ways at the same time.
    conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user_id,))
    working = [name for name, client, _ in config.sign_in_clients if client and name != way]
    other = conn.execute(
        "SELECT 1 FROM identities WHERE user_id = %s AND provider = ANY(%s)", (user_id, working)
    ).fetchone()
    if not config.codes and other is None:
        raise Refusal(409, "last_way", "This is the only way into the account.")
    conn.execute("DELETE FROM identities WHERE user_id = %s AND provider = %s", (user_id, way))


def copy(conn: Conn, user_id: int) -> dict[str, Any]:
    """What is kept about a person, for the person. Hashes of codes and tokens open doors or say
    nothing, so they stay out."""

    def rows(query: str) -> list[dict[str, Any]]:
        return conn.execute(query, (user_id,)).fetchall()

    return {
        "account": rows(
            """SELECT email, name, created_at, language, plan, plan_until, month_limit, mail
               FROM users WHERE id = %s"""
        )[0],
        "picture": _picture(conn, user_id),
        "ways": rows(
            """SELECT provider, subject AS number, created_at FROM identities
               WHERE user_id = %s ORDER BY created_at"""
        ),
        "devices": rows(
            """SELECT kind, system, browser, created_at, last_day FROM sessions
               WHERE user_id = %s AND expires_at > now() ORDER BY created_at"""
        ),
        "payments": rows(
            """SELECT id, item, amount, tax, currency, status, created_at FROM payments
               WHERE user_id = %s ORDER BY created_at"""
        ),
        "credits": rows(
            """SELECT source, amount, spent, expires_at, created_at FROM grants
               WHERE user_id = %s ORDER BY created_at, id"""
        ),
        "requests": rows(
            """SELECT created_at, model, status, cost, input_tokens, output_tokens FROM requests
               WHERE user_id = %s ORDER BY created_at, id"""
        ),
    }
