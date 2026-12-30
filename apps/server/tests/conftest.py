import base64
import hashlib
import hmac
import json
import os
import socket
import threading
import time
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import httpx
import psycopg
import pytest
import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response, StreamingResponse
from psycopg.rows import dict_row

from kloster_server.accounts import forget_old
from kloster_server.app import create_app
from kloster_server.config import Config

KEY = "sk-or-test-not-real"
OWNER = "owner@example.com"
CHEAP = "deepseek/cheap"
DEAR = "anthropic/dear"
SITE = "https://www.kloster.example"


def entry(model_id: str, prompt: str, completion: str, **more: Any) -> dict[str, Any]:
    return {
        "id": model_id,
        "name": model_id,
        "context_length": 200_000,
        "architecture": {"input_modalities": ["text"], "output_modalities": ["text"]},
        "pricing": {"prompt": prompt, "completion": completion, **more.pop("pricing", {})},
        "top_provider": {"max_completion_tokens": 64_000},
        "supported_parameters": ["tools", "max_tokens"],
        **more,
    }


MODELS = [
    entry(CHEAP, "0.00000005", "0.0000002"),
    entry(
        DEAR,
        "0.000005",
        "0.000025",
        pricing={"input_cache_write": "0.00000625"},
        reasoning={
            "mandatory": True,
            "supported_efforts": ["max", "high", "medium", "low", "new-one"],
            "default_effort": "medium",
        },
    ),
    entry("company/free:free", "0", "0"),
    entry("company/slow:batch", "0.000001", "0.000001"),
    entry("company/song", "0.000001", "0.000001", pricing={"request": "0.08"}),
    entry("company/no-tools", "0.000001", "0.000001", supported_parameters=["max_tokens"]),
    entry("openrouter/auto", "-1", "-1"),
]


class FakeOpenRouter:
    """Answers like OpenRouter does. `mode` picks what goes wrong."""

    def __init__(self) -> None:
        self.app = FastAPI()
        self.reset()
        self.app.get("/models")(lambda: {"data": MODELS})
        self.app.get("/generation")(self.generation)
        self.app.post("/chat/completions")(self.chat)

    def reset(self) -> None:
        self.mode = "ok"
        self.cost = 0.001
        self.seen: list[dict[str, Any]] = []
        self.keys: list[str | None] = []
        self.gate = threading.Event()
        self.gate.set()
        self.price_known = True

    def generation(self, id: str) -> JSONResponse:
        if not self.price_known:
            return JSONResponse({"error": {"code": 404}}, 404)
        data = {"id": id, "total_cost": self.cost, "tokens_prompt": 5, "tokens_completion": 2}
        return JSONResponse({"data": data})

    async def chat(self, request: Request) -> Any:
        body = await request.json()
        self.seen.append(body)
        self.keys.append(request.headers.get("authorization"))
        name = f"gen-{len(self.seen)}"
        if self.mode.isdigit():
            error = {"code": int(self.mode), "message": "Refused by the fake server"}
            return JSONResponse({"error": error, "user_id": "org_secret"}, int(self.mode))
        if self.mode == "longest":
            # The dearest answer that the request allows.
            self.cost = body["max_tokens"] * body["provider"]["max_price"]["completion"] / 1e6
        usage = {
            "prompt_tokens": 100,
            "completion_tokens": 20,
            "prompt_tokens_details": {"cached_tokens": 40},
            "cost": self.cost,
        }
        headers = {"X-Generation-Id": name}
        if not body["stream"]:
            message = {"role": "assistant", "content": "Salom, dunyo"}
            answer = {
                "id": name,
                "choices": [{"message": message, "finish_reason": "stop"}],
                "usage": usage,
            }
            return JSONResponse(answer, headers=headers)

        def events() -> Iterator[str]:
            yield ": OPENROUTER PROCESSING\n\n"
            for word in ("Salom, ", "дунё"):
                piece = {"id": name, "choices": [{"delta": {"content": word}}]}
                yield f"data: {json.dumps(piece, ensure_ascii=False)}\n\n"
            self.gate.wait(20)
            if self.mode == "cut":
                return
            last = [{"delta": {"content": ""}, "finish_reason": "stop"}]
            yield f"data: {json.dumps({'id': name, 'choices': last, 'usage': usage})}\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(events(), media_type="text/event-stream", headers=headers)


WEBHOOK_SECRET = "whsec_" + base64.b64encode(b"k" * 32).decode()
PRODUCTS = tuple((item, f"pdt_{item}") for item in ("start", "pro", "max", "ultra", "pack"))


class FakeDodo:
    """Answers like the test mode of Dodo Payments. Only the fields that the server reads."""

    def __init__(self) -> None:
        self.app = FastAPI()
        self.reset()
        self.app.post("/checkouts")(self.open)
        self.app.get("/checkouts/{name}")(lambda name: self.find(self.sessions, name))
        self.app.get("/payments/{name}")(lambda name: self.find(self.payments, name))
        self.app.get("/subscriptions/{name}")(lambda name: self.find(self.subscriptions, name))
        self.app.post("/customers/{name}/customer-portal/session")(self.portal)

    def reset(self) -> None:
        self.down = False
        self.page = "https://test.checkout.dodopayments.com/session/"
        self.asked: list[dict[str, Any]] = []
        self.portals: list[str] = []
        self.sessions: dict[str, Any] = {}
        self.payments: dict[str, Any] = {}
        self.subscriptions: dict[str, Any] = {}

    def portal(self, name: str, return_url: str = "") -> dict[str, str]:
        self.portals.append(return_url)
        return {"link": f"https://test.customer.dodopayments.com/{name}"}

    def find(self, kind: dict[str, Any], name: str) -> JSONResponse:
        if self.down or name not in kind:
            return JSONResponse({"code": "NOT_FOUND"}, 503 if self.down else 404)
        return JSONResponse(kind[name])

    async def open(self, request: Request) -> JSONResponse:
        body = await request.json()
        self.asked.append(body)
        if self.down:
            return JSONResponse({"code": "INTERNAL"}, 500)
        name = f"cks_{uuid.uuid4().hex}"
        self.sessions[name] = {"id": name, "payment_id": None, "payment_status": None}
        return JSONResponse({"session_id": name, "checkout_url": self.page + name})

    def pay(self, *, quantity: int = 1) -> str:
        """The person pays on the page that was opened last."""
        body, name = self.asked[-1], list(self.sessions)[-1]
        product = body["product_cart"][0]["product_id"]
        payment = self.charge(body["metadata"], product, quantity=quantity)
        self.payments[payment]["checkout_session_id"] = name
        self.sessions[name] |= {"payment_id": payment, "payment_status": "succeeded"}
        return payment

    def charge(
        self, metadata: dict[str, str], product: str, *, about: str = "", quantity: int = 1
    ) -> str:
        name = f"pay_{uuid.uuid4().hex}"
        plan = product != "pdt_pack"
        start = datetime.now(UTC)
        if about:
            start = datetime.fromisoformat(self.subscriptions[about]["next_billing_date"])
        end = (start + timedelta(days=30)).isoformat()
        if plan and not about:
            about = f"sub_{uuid.uuid4().hex}"
        if plan:
            self.subscriptions[about] = {
                "subscription_id": about,
                "product_id": product,
                "status": "active",
                "cancel_at_next_billing_date": False,
                "next_billing_date": end,
                "metadata": metadata,
            }
        period = {"subscription_id": about, "ends_at": end, "proration_factor": "1"}
        self.payments[name] = {
            "payment_id": name,
            "status": "succeeded",
            "subscription_id": about or None,
            "service_periods": [period] if plan else [],
            "product_cart": None if plan else [{"product_id": product, "quantity": quantity}],
            "customer": {"customer_id": "cus_1", "email": "typed@elsewhere.example"},
            "metadata": metadata,
            "disputes": [],
            "refund_status": None,
            "is_update_payment_method": False,
            "total_amount": 560,
            "tax": 60,
            "currency": "USD",
        }
        return name


PICTURE = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)


class FakeProviders:
    """Stands in for Google and GitHub. `person` is who agrees on their page."""

    def __init__(self) -> None:
        self.app = FastAPI()
        self.reset()
        self.app.get("/google/page")(self.agree)
        self.app.get("/github/authorize")(self.agree)
        self.app.post("/google/token")(self.google_token)
        self.app.post("/github/access_token")(self.github_token)
        self.app.get("/github/user")(self.user)
        self.app.get("/github/user/emails")(self.emails)
        self.app.get("/picture")(self.picture)

    def reset(self) -> None:
        self.person: dict[str, Any] = {"id": 1, "email": "ali@example.com", "verified": True}
        self.name: str | None = "Ali Valiyev"
        self.image = PICTURE
        self.pictures = 0
        self.claims: dict[str, Any] = {}
        self.refuses = False
        self.down = False
        self.codes: dict[str, dict[str, str]] = {}
        self.asked: list[dict[str, str]] = []

    def picture(self) -> Response:
        self.pictures += 1
        # The type is wrong on purpose: only the bytes count.
        return Response(self.image, media_type="text/html")

    def agree(self, request: Request) -> RedirectResponse:
        query = dict(request.query_params)
        self.asked.append(query)
        result = {"error": "access_denied"}
        if not self.refuses:
            code = uuid.uuid4().hex
            self.codes[code] = query
            result = {"code": code}
        back = urlencode({**result, "state": query["state"]})
        return RedirectResponse(f"{query['redirect_uri']}?{back}", 302)

    async def redeem(self, request: Request, secret: str) -> dict[str, str] | None:
        """Checks what the real ones check: the client, the address, and the secret of the start."""
        form = {key: str(value) for key, value in (await request.form()).items()}
        started = self.codes.pop(form["code"], None)
        if started is None or self.down:
            return None
        digest = hashlib.sha256(form["code_verifier"].encode()).digest()
        right = (
            form["client_id"] == started["client_id"]
            and form["client_secret"] == secret
            and form["redirect_uri"] == started["redirect_uri"]
            and base64.urlsafe_b64encode(digest).rstrip(b"=").decode() == started["code_challenge"]
        )
        return started if right else None

    async def google_token(self, request: Request) -> JSONResponse:
        started = await self.redeem(request, "google-secret")
        if started is None:
            return JSONResponse({"error": "invalid_grant"}, 400)
        claims = {
            "iss": "https://accounts.google.com",
            "aud": started["client_id"],
            "sub": str(self.person["id"]),
            "email": self.person["email"],
            "email_verified": self.person["verified"],
            "nonce": started["nonce"],
            "name": self.name,
            "picture": f"{request.base_url}picture",
            "exp": int(time.time()) + 3600,
            **self.claims,
        }
        body = base64.urlsafe_b64encode(json.dumps(claims).encode()).rstrip(b"=").decode()
        return JSONResponse({"access_token": "google-token", "id_token": f"e30.{body}.x"})

    async def github_token(self, request: Request) -> JSONResponse:
        if await self.redeem(request, "github-secret") is None:
            return JSONResponse({"error": "bad_verification_code"})
        return JSONResponse({"access_token": "github-token", "token_type": "bearer"})

    def user(self, request: Request) -> JSONResponse:
        if request.headers["authorization"] != "Bearer github-token":
            return JSONResponse({}, 401)
        return JSONResponse(
            {
                "id": self.person["id"],
                "login": "somebody",
                "name": self.name,
                "email": None,
                "avatar_url": f"{request.base_url}picture",
            }
        )

    def emails(self, request: Request) -> JSONResponse:
        if request.headers["authorization"] != "Bearer github-token":
            return JSONResponse({}, 401)
        email, verified = self.person["email"], self.person["verified"]
        return JSONResponse(
            [
                {"email": "second@example.com", "primary": False, "verified": True},
                {"email": email, "primary": True, "verified": verified},
            ]
        )


class Mail:
    def __init__(self) -> None:
        self.sent: list[tuple[str, str, str]] = []
        self.notices: list[tuple[str, str, int, str]] = []
        self.broken = False

    def send_code(self, email: str, code: str, language: str) -> None:
        self.sent.append((email, code, language))

    def send_notice(self, email: str, kind: str, left: int, language: str) -> None:
        if self.broken:
            raise OSError("No mail server.")
        self.notices.append((email, kind, left, language))


def free_port(port: int = 0) -> int:
    with socket.socket() as free:
        free.bind(("127.0.0.1", port))
        return int(free.getsockname()[1])


class Running:
    def __init__(self, app: Any, port: int = 0) -> None:
        port = free_port(port)
        self.url = f"http://127.0.0.1:{port}"
        self.server = uvicorn.Server(
            uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning")
        )
        self.thread = threading.Thread(target=self.server.run, daemon=True)
        self.thread.start()
        until = time.monotonic() + 20
        while not self.server.started:
            if time.monotonic() > until or not self.thread.is_alive():
                raise RuntimeError("The server did not start.")
            time.sleep(0.02)

    def stop(self) -> None:
        self.server.should_exit = True
        self.thread.join(30)


class World:
    """The whole system: the server, a fake OpenRouter, a real database, and a mailbox."""

    def __init__(
        self,
        database_url: str,
        fake: FakeOpenRouter,
        fake_url: str,
        port: int = 0,
        dodo_url: str = "",
        site: str = SITE,
        provider_url: str = "",
        host: str = "127.0.0.1",
        models: bool = True,
        public: bool = False,
        **settings: Any,
    ) -> None:
        if not port:
            port = free_port()
        self.database_url = database_url
        self.fake = fake
        self.mail = Mail()
        config = Config(
            database_url=database_url,
            openrouter_key=KEY if models else "",
            secret="s" * 40,
            owners=frozenset({OWNER}),
            public=public,
            site=site,
            openrouter_url=fake_url,
            address=f"http://{host}:{port}" if provider_url else "",
            google_client="google-client" if provider_url else "",
            google_secret="google-secret" if provider_url else "",
            github_client="github-client" if provider_url else "",
            github_secret="github-secret" if provider_url else "",
            provider_url=provider_url,
            **settings
            or {
                "dodo_key": "dodo-test-not-real" if dodo_url else "",
                "dodo_webhook_secret": WEBHOOK_SECRET if dodo_url else "",
                "dodo_products": PRODUCTS if dodo_url else (),
                "dodo_url": dodo_url,
            },
        )
        app = create_app(config, self.mail)
        app.state.gateway.price_delays = (0.05, 0.2)
        self.gateway = app.state.gateway
        self.shop = app.state.shop
        self.database = app.state.database
        self.dodo = FakeDodo()
        self.providers = FakeProviders()
        self.running = Running(app, port)
        self.http = httpx.Client(base_url=self.running.url, timeout=30)

    def forget_old(self) -> None:
        with psycopg.connect(self.database_url, row_factory=dict_row) as conn:
            forget_old(conn)

    def notify(self, kind: str, secret: str = WEBHOOK_SECRET, **data: Any) -> httpx.Response:
        """A notification signed like Dodo Payments signs it."""
        body = json.dumps({"type": kind, "data": data}).encode()
        name, moment = f"msg_{uuid.uuid4().hex}", str(int(time.time()))
        key = base64.b64decode(secret.removeprefix("whsec_"))
        mac = hmac.new(key, f"{name}.{moment}.".encode() + body, hashlib.sha256).digest()
        headers = {
            "webhook-id": name,
            "webhook-timestamp": moment,
            "webhook-signature": f"v1,{base64.b64encode(mac).decode()}",
        }
        return self.http.post("/v1/payments/dodo", content=body, headers=headers)

    def buy(self, who: dict[str, str], item: str) -> httpx.Response:
        return self.http.post("/v1/checkout", json={"item": item}, headers=who)

    def account(self, who: dict[str, str]) -> dict[str, Any]:
        return self.http.get("/v1/account", headers=who).json()

    def sql(self, query: str, *values: object) -> list[dict[str, Any]]:
        with psycopg.connect(self.database_url, row_factory=dict_row, autocommit=True) as conn:
            done = conn.execute(query, values)
            return done.fetchall() if done.description else []

    def sign_in(self, email: str = "ali@example.com") -> dict[str, str]:
        assert self.http.post("/v1/sign-in/code", json={"email": email}).status_code == 204
        code = self.mail.sent[-1][1]
        answer = self.http.post("/v1/sign-in", json={"email": email, "code": code})
        assert answer.status_code == 200, answer.text
        return {"Authorization": f"Bearer {answer.json()['token']}"}

    def give(self, email: str, dollars: float) -> None:
        self.sql(
            """INSERT INTO grants (user_id, source, free, amount)
               SELECT id, 'test:' || gen_random_uuid(), false, %s FROM users WHERE email = %s""",
            int(dollars * 1_000_000),
            email,
        )

    def ask(self, who: dict[str, str], model: str = CHEAP, **more: Any) -> httpx.Response:
        body = {"model": model, "messages": [{"role": "user", "content": "Salom"}], **more}
        return self.http.post("/v1/chat/completions", json=body, headers=who)

    def settled(self) -> list[dict[str, Any]]:
        """Waits until no request is running."""
        until = time.monotonic() + 15
        while self.sql("SELECT 1 FROM requests WHERE status IN ('open', 'pending')"):
            assert time.monotonic() < until, self.sql("SELECT * FROM requests")
            time.sleep(0.02)
        return self.sql("SELECT * FROM requests ORDER BY id")

    def check_books(self) -> None:
        """Every credit that is held or spent belongs to a request."""
        wrong = self.sql(
            """SELECT g.id FROM grants g LEFT JOIN parts p ON p.grant_id = g.id
               LEFT JOIN requests r ON r.id = p.request_id GROUP BY g.id
               HAVING g.spent <> COALESCE(sum(p.spent), 0) OR g.held <> COALESCE(
                 sum(p.held) FILTER (WHERE r.status IN ('open', 'pending')), 0)"""
        )
        assert wrong == []
        assert not self.sql(
            """SELECT r.id FROM requests r LEFT JOIN parts p ON p.request_id = r.id
               WHERE r.status = 'settled' GROUP BY r.id
               HAVING r.cost <> r.unpaid + COALESCE(sum(p.spent), 0)"""
        )


@pytest.fixture(scope="session")
def database_url(tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    given = os.environ.get("TEST_DATABASE_URL")
    if given:
        yield given
        return
    import pixeltable_pgserver

    server = pixeltable_pgserver.get_server(Path(tmp_path_factory.mktemp("postgres")))
    yield server.get_uri()
    server.cleanup()


@pytest.fixture(scope="session")
def session_world(database_url: str) -> Iterator[World]:
    fake = FakeOpenRouter()
    upstream = Running(fake.app)
    shop = FakeDodo()
    shop_running = Running(shop.app)
    providers = FakeProviders()
    providers_running = Running(providers.app)
    world = World(
        database_url,
        fake,
        upstream.url,
        dodo_url=shop_running.url,
        provider_url=providers_running.url,
    )
    world.dodo = shop
    world.providers = providers
    yield world
    world.http.close()
    world.running.stop()
    upstream.stop()
    shop_running.stop()
    providers_running.stop()


@pytest.fixture
def world(session_world: World) -> Iterator[World]:
    session_world.fake.reset()
    session_world.dodo.reset()
    session_world.providers.reset()
    session_world.mail.sent.clear()
    session_world.mail.notices.clear()
    session_world.mail.broken = False
    session_world.http.cookies.clear()
    session_world.sql(
        "TRUNCATE users, login_codes, owner_actions, deleted_mailboxes RESTART IDENTITY CASCADE"
    )
    session_world.sql(
        "UPDATE controls SET paused = false, free_limit = 50000000, total_limit = 100000000"
    )
    yield session_world
    session_world.fake.gate.set()
    session_world.settled()
    session_world.check_books()
