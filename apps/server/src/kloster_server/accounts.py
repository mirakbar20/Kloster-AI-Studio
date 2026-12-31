"""Accounts, and signing in with a code from an email.

Codes and tokens are stored only as hashes.
"""

import hashlib
import hmac
import logging
import re
import secrets
import smtplib
from datetime import UTC, datetime, timedelta
from ipaddress import IPv6Address, ip_address, ip_network

from fastapi import Request
from pydantic import BaseModel, Field

from . import credits
from .config import Config
from .db import Conn, Database, Row
from .errors import Refusal
from .mail import Mailer, known_language

log = logging.getLogger("kloster")
CODE_MINUTES = 10
MAX_ATTEMPTS = 5
CODES_PER_MAILBOX = 3
CODES_PER_ADDRESS = 10
# How long a deleted mailbox is remembered, as a hash, so that it gets no new free credits.
REMEMBER_DAYS = 30
SESSION_DAYS = {"app": 90, "owner": 1, "web": 30}
SYSTEMS = ("windows", "macos", "linux", "android", "ios")
# The first match wins: Edge, Opera, and Yandex also call themselves Chrome, and Chrome calls itself
# Safari. Android calls itself Linux, and an iPhone says that it is like a Mac.
SYSTEM_MARKS = (
    ("Android", "android"),
    ("iPhone", "ios"),
    ("iPad", "ios"),
    ("Windows", "windows"),
    ("Mac OS X", "macos"),
    ("Linux", "linux"),
)
BROWSER_MARKS = (
    ("YaBrowser/", "yandex"),
    ("OPR/", "opera"),
    ("Edg", "edge"),
    ("Firefox/", "firefox"),
    ("FxiOS/", "firefox"),
    ("Chrome/", "chrome"),
    ("CriOS/", "chrome"),
    ("Safari/", "safari"),
)
EMAIL = re.compile(r"[^@\s<>\",;:\\]{1,64}@([a-z0-9-]{1,63}\.)+[a-z0-9-]{2,63}")


class CodeRequest(BaseModel):
    email: str = Field(max_length=300)
    language: str = Field(default="en", max_length=10)


class SignIn(BaseModel):
    email: str = Field(max_length=300)
    code: str = Field(max_length=20)
    # The app names the system it runs on. A browser tells it in its own header.
    system: str = Field(default="", max_length=20)


def address_of(request: Request, header: str) -> str:
    """Who asks, for the limit of codes. Only a header that the proxy always overwrites is safe."""
    named = request.headers.get(header, "").strip() if header else ""
    try:
        address = ip_address(named)
    except ValueError:
        return request.client.host if request.client else ""
    if isinstance(address, IPv6Address):
        # One home gets a whole /64, so a single address of it says nothing.
        return str(ip_network((address, 64), strict=False))
    return str(address)


def clean_email(value: str) -> str:
    email = value.strip().lower()
    if len(email) > 254 or not EMAIL.fullmatch(email):
        raise Refusal(400, "email_invalid", "This does not look like an email address.")
    return email


def mailbox_of(email: str) -> str:
    name, _, domain = email.partition("@")
    name = name.split("+", 1)[0]
    if domain in ("gmail.com", "googlemail.com"):
        name, domain = name.replace(".", ""), "gmail.com"
    return f"{name}@{domain}"


def _code_hash(secret: str, email: str, code: str) -> str:
    return hmac.new(secret.encode(), f"{email}:{code}".encode(), hashlib.sha256).hexdigest()


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _mailbox_hash(secret: str, mailbox: str) -> str:
    return hmac.new(secret.encode(), f"mailbox:{mailbox}".encode(), hashlib.sha256).hexdigest()


def forget_old(conn: Conn) -> None:
    # A server that sleeps does this once a day, and the policy promises two days (ADR-0034).
    conn.execute("DELETE FROM login_codes WHERE created_at < now() - interval '12 hours'")
    conn.execute("DELETE FROM app_codes WHERE created_at < now() - interval '1 hour'")
    # The policy promises that an ended sign-in goes, also when nobody signs in after it.
    conn.execute("DELETE FROM sessions WHERE expires_at < now()")
    conn.execute(
        "DELETE FROM deleted_mailboxes WHERE created_at < now() - make_interval(days => %s)",
        (REMEMBER_DAYS,),
    )


def new_code(conn: Conn, secret: str, email: str, address: str, language: str = "en") -> str:
    mailbox = mailbox_of(email)
    conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 1))", (mailbox,))
    conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 2))", (address,))
    recent = credits.one(
        conn,
        """SELECT count(*) FILTER (WHERE mailbox = %s
                    AND created_at > now() - interval '15 minutes') AS mailbox,
                  count(*) FILTER (WHERE address = %s
                    AND created_at > now() - interval '1 hour') AS address
           FROM login_codes""",
        (mailbox, address),
    )
    if recent["mailbox"] >= CODES_PER_MAILBOX or recent["address"] >= CODES_PER_ADDRESS:
        raise Refusal(429, "too_many_codes", "Too many codes were asked for. Try again later.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    conn.execute(
        """INSERT INTO login_codes (email, mailbox, address, code_hash, language)
           VALUES (%s, %s, %s, %s, %s)""",
        (email, mailbox, address, _code_hash(secret, email, code), known_language(language)),
    )
    return code


def check_code(conn: Conn, secret: str, email: str, code: str) -> bool:
    """Counts the try, so the caller has to keep this transaction even when the code is wrong."""
    row = conn.execute(
        """SELECT id, code_hash, attempts, used,
                  created_at > now() - make_interval(mins => %s) AS fresh
           FROM login_codes WHERE email = %s ORDER BY id DESC LIMIT 1 FOR UPDATE""",
        (CODE_MINUTES, email),
    ).fetchone()
    if row is None or row["used"] or not row["fresh"] or row["attempts"] >= MAX_ATTEMPTS:
        return False
    right = hmac.compare_digest(row["code_hash"], _code_hash(secret, email, code.strip()))
    conn.execute(
        "UPDATE login_codes SET attempts = attempts + 1, used = %s WHERE id = %s",
        (right, row["id"]),
    )
    return right


def user_for(conn: Conn, secret: str, email: str) -> int:
    mailbox = mailbox_of(email)
    conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 3))", (mailbox,))
    user = conn.execute("SELECT id FROM users WHERE email = %s", (email,)).fetchone()
    if user is None:
        user = credits.one(
            conn,
            """INSERT INTO users (email, mailbox, free_credits)
               VALUES (%s, %s, NOT EXISTS (SELECT 1 FROM users WHERE mailbox = %s)
                 AND NOT EXISTS (SELECT 1 FROM deleted_mailboxes WHERE mailbox_hash = %s
                                 AND created_at > now() - make_interval(days => %s)))
               RETURNING id""",
            (email, mailbox, mailbox, _mailbox_hash(secret, mailbox), REMEMBER_DAYS),
        )
    return int(user["id"])


def device_of(system: str, browser: str) -> tuple[str, str]:
    """The system and the browser as words from our own list. What was sent is never kept."""
    if system in SYSTEMS:
        return system, ""
    return (
        next((name for mark, name in SYSTEM_MARKS if mark in browser), ""),
        next((name for mark, name in BROWSER_MARKS if mark in browser), ""),
    )


def open_session(conn: Conn, user_id: int, kind: str, device: tuple[str, str] = ("", "")) -> str:
    token = f"kl_{secrets.token_urlsafe(32)}"
    conn.execute("DELETE FROM sessions WHERE expires_at < now()")
    conn.execute(
        """INSERT INTO sessions (token_hash, user_id, kind, expires_at, system, browser)
           VALUES (%s, %s, %s, %s, %s, %s)""",
        (
            token_hash(token),
            user_id,
            kind,
            datetime.now(UTC) + timedelta(days=SESSION_DAYS[kind]),
            *device,
        ),
    )
    return token


def session_user(conn: Conn, token: str, kind: str) -> Row:
    user = conn.execute(
        """SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = %s AND s.kind = %s AND s.expires_at > now()""",
        (token_hash(token), kind),
    ).fetchone()
    if user is None:
        raise Refusal(401, "signed_out", "Sign in to Kloster again.")
    return user


def session_name(conn: Conn, user_id: int, token: str) -> str:
    row = credits.one(
        conn,
        "SELECT name FROM sessions WHERE user_id = %s AND token_hash = %s",
        (user_id, token_hash(token)),
    )
    return str(row["name"])


def note_use(database: Database, token: str) -> None:
    """Remembers the day a device was used. Its own transaction, so that it never waits for the lock
    of a person while it holds the row that deleting the account wants to remove."""
    with database.transaction() as conn:
        conn.execute(
            """UPDATE sessions SET last_day = CURRENT_DATE
               WHERE token_hash = %s AND last_day < CURRENT_DATE""",
            (token_hash(token),),
        )


def send_code(
    database: Database, config: Config, sender: Mailer, wanted: CodeRequest, request: Request
) -> None:
    if not config.codes:
        raise Refusal(404, "way_unknown", "Signing in this way is not possible.")
    email = clean_email(wanted.email)
    address = address_of(request, config.address_header)
    with database.transaction() as conn:
        code = new_code(conn, config.secret, email, address, wanted.language)
    try:
        sender.send_code(email, code, wanted.language)
    except (OSError, smtplib.SMTPException) as error:
        log.error("The mail server failed: %s", type(error).__name__)
        raise Refusal(502, "mail_failed", "The code could not be sent.") from error


def sign_in(
    database: Database, config: Config, answer: SignIn, kind: str, browser: str = ""
) -> str:
    """Returns the token of a new session."""
    email = clean_email(answer.email)
    with database.transaction() as conn:
        right = check_code(conn, config.secret, email, answer.code)
    if not right:
        raise Refusal(400, "code_wrong", "The code is wrong or too old.")
    with database.transaction() as conn:
        user_id = user_for(conn, config.secret, email)
        conn.execute(
            """UPDATE users SET language = c.language FROM
                 (SELECT language FROM login_codes WHERE email = %s ORDER BY id DESC LIMIT 1) c
               WHERE users.id = %s""",
            (email, user_id),
        )
        return open_session(conn, user_id, kind, device_of(answer.system, browser))


def bearer(request: Request) -> str:
    kind, _, token = request.headers.get("authorization", "").partition(" ")
    if kind.lower() != "bearer" or not token:
        raise Refusal(401, "signed_out", "Sign in to Kloster.")
    return token.strip()


def close_session(conn: Conn, token: str) -> None:
    conn.execute("DELETE FROM sessions WHERE token_hash = %s", (token_hash(token),))


def lock_for_deletion(conn: Conn, user_id: int) -> Row:
    """Locks the mailbox first, as signing up does, and then the person."""
    user = conn.execute(
        "SELECT mailbox FROM users WHERE id = %s AND deleted_at IS NULL", (user_id,)
    ).fetchone()
    if user is not None:
        conn.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 3))", (user["mailbox"],))
        user = conn.execute(
            "SELECT * FROM users WHERE id = %s AND deleted_at IS NULL FOR UPDATE", (user_id,)
        ).fetchone()
    if user is None:
        raise Refusal(401, "signed_out", "Sign in to Kloster again.")
    return user


def erase(conn: Conn, secret: str, user: Row) -> None:
    """Removes the person and leaves numbers without a name: costs, credits, and payments.

    The records of codes stay for their hours. Without them the limit of codes would start anew.
    """
    user_id, email = user["id"], user["email"]
    conn.execute(
        """INSERT INTO deleted_mailboxes (mailbox_hash)
           SELECT %s WHERE EXISTS (SELECT 1 FROM grants
                                   WHERE user_id = %s AND starts_with(source, 'gift:'))
           ON CONFLICT (mailbox_hash) DO UPDATE SET created_at = now()""",
        (_mailbox_hash(secret, user["mailbox"]), user_id),
    )
    conn.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))
    conn.execute("DELETE FROM identities WHERE user_id = %s", (user_id,))
    conn.execute("DELETE FROM pictures WHERE user_id = %s", (user_id,))
    conn.execute("DELETE FROM app_codes WHERE user_id = %s", (user_id,))
    conn.execute("DELETE FROM notices WHERE user_id = %s", (user_id,))
    conn.execute(
        """UPDATE grants SET expires_at = now()
           WHERE user_id = %s AND (expires_at IS NULL OR expires_at > now())""",
        (user_id,),
    )
    conn.execute(
        """UPDATE requests SET generation_id = NULL
           WHERE user_id = %s AND status NOT IN ('open', 'pending')""",
        (user_id,),
    )
    conn.execute("UPDATE payments SET customer_id = '' WHERE user_id = %s", (user_id,))
    nobody = f"deleted-{user_id}"
    # The email stands at the start or at the end of a note. Another email can end with this one.
    conn.execute(
        """UPDATE owner_actions SET action = replace(action, %(email)s, %(nobody)s)
           WHERE starts_with(action, %(email)s || ':')
              OR right(action, length(%(email)s) + 1) = ' ' || %(email)s""",
        {"email": email, "nobody": nobody},
    )
    conn.execute(
        """UPDATE users SET email = %s, mailbox = %s, name = '', free_credits = false,
                  plan = 'free', plan_until = NULL, month_limit = NULL, language = 'en',
                  deleted_at = now() WHERE id = %s""",
        (nobody, nobody, user_id),
    )
