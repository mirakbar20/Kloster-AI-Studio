"""Signing in with Google or GitHub.

The browser goes from our address to the provider and back to our address, so neither the website
nor the app ever sees a secret or a token of the provider. What was started is kept in a signed
cookie: only the browser that started can finish. The app gets a code at its own address on the
computer and changes it into a token with a secret that never left the app (RFC 8252, RFC 7636).
"""

import asyncio
import base64
import binascii
import hashlib
import hmac
import json
import logging
import re
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Any
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse, Response
from pydantic import BaseModel, Field

from . import accounts, profile
from .config import Config
from .db import Conn, Database
from .errors import Refusal
from .mail import known_language

log = logging.getLogger("kloster")
COOKIE = "kloster_sign_in"
PATH = "/v1/sign-in/with"
START_SECONDS = 600
APP_CODE_MINUTES = 5
STATE = re.compile(r"[A-Za-z0-9_-]{32,128}")
CHALLENGE = re.compile(r"[A-Za-z0-9_-]{43}")
HEADERS = {"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"}


class SignInProblem(Exception):
    """Its text is a word from our own list. The website and the app know what to say about it."""


@dataclass(frozen=True)
class Person:
    """Whom a company says it is. The number stays, everything else can change there."""

    subject: str
    email: str
    name: str
    picture: str


class AppCode(BaseModel):
    code: str = Field(max_length=100)
    verifier: str = Field(max_length=200)
    system: str = Field(default="", max_length=20)


def account_page(config: Config, language: str) -> str:
    language = known_language(language)
    folder = "" if language == "en" else f"/{language}"
    return f"{config.site}{folder}/account/"


def ways(config: Config) -> dict[str, Any]:
    return {
        "ways": [name for name, client, _ in config.sign_in_clients if client],
        "email": config.codes,
    }


def _challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def _derived(secret: str, purpose: str, text: str) -> str:
    return hmac.new(secret.encode(), f"{purpose}:{text}".encode(), hashlib.sha256).hexdigest()


def _packed(secret: str, started: dict[str, Any]) -> str:
    text = base64.urlsafe_b64encode(json.dumps(started).encode()).decode()
    return f"{text}.{_derived(secret, 'sign-in', text)}"


def _unpacked(secret: str, cookie: str) -> dict[str, Any] | None:
    text, _, signature = cookie.partition(".")
    right = _derived(secret, "sign-in", text)
    if not hmac.compare_digest(signature.encode(), right.encode()):
        return None
    started: dict[str, Any] = json.loads(base64.urlsafe_b64decode(text))
    return started if started["until"] > time.time() else None


async def _asked(request: Any) -> Any:
    """The answer of the provider. Its text can hold a token, so it is never logged."""
    try:
        answer = await request
        data = answer.json() if answer.is_success else None
    except (httpx.HTTPError, ValueError) as error:
        log.error("A sign-in provider failed: %s", type(error).__name__)
        raise SignInProblem("failed") from error
    if data is None:
        log.error("A sign-in provider answered with status %s", answer.status_code)
        raise SignInProblem("failed")
    return data


class Google:
    def __init__(self, config: Config) -> None:
        test = config.provider_url
        self.page = (
            f"{test}/google/page" if test else "https://accounts.google.com/o/oauth2/v2/auth"
        )
        self.token = f"{test}/google/token" if test else "https://oauth2.googleapis.com/token"
        self.scope = "openid email profile"

    async def person(
        self, http: httpx.AsyncClient, token: dict[str, Any], client: str, nonce: str
    ) -> Person:
        """The token came straight from Google over TLS, so its signature adds nothing (OpenID
        Connect Core 3.1.3.7). Whom it is for still has to be checked."""
        try:
            body = str(token["id_token"]).split(".")[1]
            claims = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
            right = (
                claims["iss"] in ("https://accounts.google.com", "accounts.google.com")
                and claims["aud"] == client
                and claims["nonce"] == nonce
                and claims["exp"] > time.time()
            )
            subject, email = str(claims["sub"]), claims.get("email")
            verified = claims.get("email_verified") in (True, "true")
            name, picture = str(claims.get("name") or ""), str(claims.get("picture") or "")
        except (KeyError, IndexError, TypeError, ValueError, binascii.Error) as error:
            raise SignInProblem("failed") from error
        if not right or not subject:
            raise SignInProblem("failed")
        if not email or not verified:
            raise SignInProblem("unverified")
        return Person(subject, str(email), name, picture)


class GitHub:
    def __init__(self, config: Config) -> None:
        test = config.provider_url
        site = f"{test}/github" if test else "https://github.com/login/oauth"
        self.page = f"{site}/authorize"
        self.token = f"{site}/access_token"
        self.api = f"{test}/github" if test else "https://api.github.com"
        self.scope = "user:email"

    async def person(
        self, http: httpx.AsyncClient, token: dict[str, Any], client: str, nonce: str
    ) -> Person:
        headers = {
            "Authorization": f"Bearer {token['access_token']}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2026-03-10",
            "User-Agent": "Kloster",
        }
        user, emails = await asyncio.gather(
            _asked(http.get(f"{self.api}/user", headers=headers, timeout=10)),
            _asked(http.get(f"{self.api}/user/emails", headers=headers, timeout=10)),
        )
        try:
            subject = str(int(user["id"]))
            name = str(user.get("name") or user.get("login") or "")
            picture = str(user.get("avatar_url") or "")
            email = next(
                (str(one["email"]) for one in emails if one["primary"] and one["verified"]), ""
            )
        except (KeyError, TypeError, ValueError) as error:
            raise SignInProblem("failed") from error
        if not email or email.lower().endswith("noreply.github.com"):
            raise SignInProblem("unverified")
        return Person(subject, email, name, picture)


def _known(conn: Conn, provider: str, subject: str) -> int | None:
    row = conn.execute(
        "SELECT user_id FROM identities WHERE provider = %s AND subject = %s", (provider, subject)
    ).fetchone()
    return int(row["user_id"]) if row else None


def _lock(conn: Conn, provider: str, subject: str) -> None:
    conn.execute(
        "SELECT pg_advisory_xact_lock(hashtextextended(%s, 4))", (f"{provider}:{subject}",)
    )


def _attach(
    conn: Conn, user_id: int, provider: str, person: Person, picture: profile.Picture | None
) -> None:
    conn.execute(
        """INSERT INTO identities (provider, subject, user_id) VALUES (%s, %s, %s)
           ON CONFLICT (user_id, provider)
           DO UPDATE SET subject = excluded.subject, created_at = now()""",
        (provider, person.subject, user_id),
    )
    profile.fill(conn, user_id, person.name, picture)


def user_of(
    conn: Conn, secret: str, provider: str, person: Person, picture: profile.Picture | None
) -> int:
    """The account that this person used before, or the one of the confirmed email.

    Whoever can read the mailbox can sign in with a code anyway, so the email may lead to an
    account that exists. The newest person of a provider replaces an older one at the same account:
    a mailbox can get a new owner.
    """
    _lock(conn, provider, person.subject)
    known = _known(conn, provider, person.subject)
    if known is not None:
        return known
    user_id = accounts.user_for(conn, secret, person.email)
    _attach(conn, user_id, provider, person, picture)
    return user_id


def connect(
    conn: Conn, session: str, provider: str, person: Person, picture: profile.Picture | None
) -> None:
    """Adds a way in to the account of the browser that asked for it while it was signed in."""
    _lock(conn, provider, person.subject)
    user = conn.execute(
        """SELECT u.id FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.name = %s AND s.kind = 'web' AND s.expires_at > now() AND u.deleted_at IS NULL
           FOR UPDATE OF u""",
        (session,),
    ).fetchone()
    if user is None:
        raise SignInProblem("failed")
    known = _known(conn, provider, person.subject)
    if known is None:
        _attach(conn, user["id"], provider, person, picture)
    elif known != user["id"]:
        raise SignInProblem("taken")


def change_code(database: Database, answer: AppCode) -> str:
    """Changes the code from the browser into the token of the app. A code works for one try."""
    with database.transaction() as conn:
        row = conn.execute(
            """DELETE FROM app_codes WHERE code_hash = %s
               RETURNING user_id, challenge,
                         created_at > now() - make_interval(mins => %s) AS fresh""",
            (accounts.token_hash(answer.code), APP_CODE_MINUTES),
        ).fetchone()
        right = (
            row is not None
            and row["fresh"]
            and hmac.compare_digest(row["challenge"], _challenge(answer.verifier))
        )
        if row is not None and right:
            device = accounts.device_of(answer.system, "")
            return accounts.open_session(conn, row["user_id"], "app", device)
    raise Refusal(400, "code_wrong", "The code is wrong or too old.")


def _companies(config: Config) -> dict[str, Google | GitHub]:
    return {"google": Google(config), "github": GitHub(config)}


def _client_of(config: Config, provider: str) -> tuple[str, str]:
    for name, client, secret in config.sign_in_clients:
        if client and name == provider:
            return client, secret
    raise Refusal(404, "way_unknown", "Signing in this way is not possible.")


def _callback(config: Config, provider: str) -> str:
    return f"{config.address}{PATH}/{provider}/callback"


def begin(
    config: Config,
    provider: str,
    language: str,
    *,
    port: int = 0,
    app_state: str = "",
    challenge: str = "",
    session: str = "",
) -> tuple[str, str]:
    """The page of the company, and the cookie for the browser that goes there. With a session, the
    company is added to its account instead of signing in."""
    client, _ = _client_of(config, provider)
    company = _companies(config)[provider]
    own_state = secrets.token_urlsafe(32)
    started = {
        "provider": provider,
        "state": own_state,
        "language": known_language(language),
        "port": port,
        "app_state": app_state,
        "challenge": challenge,
        "session": session,
        "until": int(time.time()) + START_SECONDS,
    }
    query = {
        "client_id": client,
        "redirect_uri": _callback(config, provider),
        "response_type": "code",
        "scope": company.scope,
        "state": own_state,
        "code_challenge": _challenge(_derived(config.secret, "verifier", own_state)),
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    if provider == "google":
        query["nonce"] = _derived(config.secret, "nonce", own_state)
    return f"{company.page}?{urlencode(query)}", _packed(config.secret, started)


def keep_start(config: Config, answer: Response, cookie: str) -> None:
    # Lax, because the provider sends the browser back from another website.
    answer.set_cookie(
        COOKIE,
        cookie,
        max_age=START_SECONDS,
        path=PATH,
        secure=config.public,
        httponly=True,
        samesite="lax",
    )


def router(
    config: Config,
    database: Database,
    http: httpx.AsyncClient,
    keep_web_session: Callable[[Response, str], None],
) -> APIRouter:
    routes = APIRouter()
    providers = _companies(config)

    def back(started: dict[str, Any] | None, **result: str) -> Response:
        """Back to where the person came from, with a code for the app or a word about a problem."""
        if started and started["port"]:
            query = urlencode({**result, "state": started["app_state"]})
            place = f"http://127.0.0.1:{started['port']}/callback?{query}"
        elif config.site:
            place = account_page(config, started["language"] if started else "en")
            place += f"?{urlencode({'sign_in': result['error']})}" if "error" in result else ""
            place += "#profile" if started and started["session"] else ""
        else:
            raise Refusal(400, "sign_in_failed", "Start signing in again.")
        answer = RedirectResponse(place, 303, headers=HEADERS)
        answer.delete_cookie(COOKIE, path=PATH, secure=config.public, httponly=True, samesite="lax")
        return answer

    @routes.get("/v1/sign-in/ways")
    def shown_ways() -> dict[str, Any]:
        return ways(config)

    @routes.get(PATH + "/{provider}")
    def start(
        provider: str,
        language: str = "en",
        port: int = 0,
        state: str = "",
        challenge: str = "",
    ) -> Response:
        """With a port it is the app that waits on this computer. Without one it is the website."""
        _client_of(config, provider)
        if port:
            right = bool(
                1024 <= port <= 65_535 and STATE.fullmatch(state) and CHALLENGE.fullmatch(challenge)
            )
        else:
            right = bool(config.site)
        if not right:
            raise Refusal(400, "request_invalid", "The request is not valid.")
        page, cookie = begin(
            config, provider, language, port=port, app_state=state, challenge=challenge
        )
        answer = RedirectResponse(page, 303, headers=HEADERS)
        keep_start(config, answer, cookie)
        return answer

    def is_new(provider: str, person: Person) -> bool:
        with database.transaction() as conn:
            return _known(conn, provider, person.subject) is None

    def enter(
        started: dict[str, Any], person: Person, picture: profile.Picture | None, browser: str
    ) -> str:
        """A code for the app, the token of a session of the website, or nothing when the browser
        was signed in before."""
        with database.transaction() as conn:
            if started["session"]:
                connect(conn, started["session"], started["provider"], person, picture)
                return ""
            user_id = user_of(conn, config.secret, started["provider"], person, picture)
            conn.execute(
                "UPDATE users SET language = %s WHERE id = %s", (started["language"], user_id)
            )
            if not started["port"]:
                return accounts.open_session(conn, user_id, "web", accounts.device_of("", browser))
            code = secrets.token_urlsafe(32)
            conn.execute(
                "INSERT INTO app_codes (code_hash, user_id, challenge) VALUES (%s, %s, %s)",
                (accounts.token_hash(code), user_id, started["challenge"]),
            )
            return code

    async def identify(provider: str, code: str, state: str) -> Person:
        client, secret = _client_of(config, provider)
        token = await _asked(
            http.post(
                providers[provider].token,
                data={
                    "client_id": client,
                    "client_secret": secret,
                    "code": code,
                    "code_verifier": _derived(config.secret, "verifier", state),
                    "grant_type": "authorization_code",
                    "redirect_uri": _callback(config, provider),
                },
                headers={"Accept": "application/json"},
                timeout=10,
            )
        )
        # GitHub reports a wrong code with the status 200.
        if not isinstance(token, dict) or not token.get("access_token"):
            log.error("A sign-in provider gave no token")
            raise SignInProblem("failed")
        nonce = _derived(config.secret, "nonce", state)
        person = await providers[provider].person(http, token, client, nonce)
        try:
            return replace(person, email=accounts.clean_email(person.email))
        except Refusal as refusal:
            raise SignInProblem("unverified") from refusal

    @routes.get(PATH + "/{provider}/callback")
    async def finish(
        provider: str, request: Request, code: str = "", state: str = "", error: str = ""
    ) -> Response:
        _client_of(config, provider)
        started = _unpacked(config.secret, request.cookies.get(COOKIE, ""))
        if (
            started is None
            or started["provider"] != provider
            or not hmac.compare_digest(started["state"].encode(), state.encode())
        ):
            # Nothing here tells who started, so this never goes to the app.
            return back(None, error="failed")
        if error or not code:
            return back(started, error="cancelled" if error == "access_denied" else "failed")
        try:
            person = await identify(provider, code, state)
            new = await asyncio.to_thread(is_new, provider, person)
            picture = None
            if new:
                picture = await profile.fetch_picture(http, person.picture, config.provider_url)
            browser = request.headers.get("user-agent", "")
            result = await asyncio.to_thread(enter, started, person, picture, browser)
        except SignInProblem as problem:
            return back(started, error=str(problem))
        if started["port"]:
            return back(started, code=result)
        answer = back(started)
        if result:
            keep_web_session(answer, result)
        return answer

    @routes.post("/v1/sign-in/app")
    def sign_in_app(answer: AppCode) -> dict[str, str]:
        return {"token": change_code(database, answer)}

    return routes
