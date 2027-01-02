import asyncio
import contextlib
import hmac
import json
import logging
from collections.abc import AsyncIterator
from functools import partial
from typing import Any

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response

from . import accounts, notices, owner, payments, profile, providers, web
from .catalog import Catalog
from .config import Config
from .db import Database
from .errors import Refusal
from .gateway import MAX_BODY, Gateway
from .mail import Mailer, mailer

log = logging.getLogger("kloster")
TIDY_SECONDS = 60
PAYMENT_SECONDS = 10


async def read_body(request: Request) -> dict[str, Any]:
    text = bytearray()
    async for chunk in request.stream():
        text += chunk
        if len(text) > MAX_BODY:
            raise Refusal(413, "request_too_large", "The request is too large.")
    try:
        body = json.loads(bytes(text))
    except (ValueError, RecursionError):
        body = None
    if not isinstance(body, dict):
        raise Refusal(400, "request_invalid", "The request is not valid.")
    return body


def answer_refusals(app: FastAPI) -> None:
    @app.exception_handler(Refusal)
    async def refused(_: Request, refusal: Refusal) -> JSONResponse:
        return refusal.response()

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, __: RequestValidationError) -> JSONResponse:
        return Refusal(400, "request_invalid", "The request is not valid.").response()


def add_models(app: FastAPI, database: Database, gateway: Gateway, catalog: Catalog) -> None:
    @app.get("/v1/plans")
    def plans() -> dict[str, Any]:
        return payments.offers()

    @app.get("/v1/models")
    async def models() -> dict[str, Any]:
        return {"data": [model.shown() for model in (await catalog.models()).values()]}

    def signed_in(token: str) -> int:
        accounts.note_use(database, token)
        with database.transaction() as conn:
            return int(accounts.session_user(conn, token, "app")["id"])

    @app.post("/v1/chat/completions")
    async def chat(request: Request) -> Response:
        user_id = await asyncio.to_thread(signed_in, accounts.bearer(request))
        return await gateway.chat(user_id, await read_body(request))


def create_app(config: Config, mail: Mailer | None = None) -> FastAPI:
    database = Database(config.database_url, config.sleeps)
    sender = mail or mailer(config)
    http = httpx.AsyncClient(limits=httpx.Limits(max_connections=500))
    catalog = Catalog(http, config.openrouter_url)
    gateway = Gateway(config, database, http, catalog)
    shop = payments.Payments(config, database)

    def forget_old() -> None:
        with database.transaction() as conn:
            accounts.forget_old(conn)

    async def keep_tidy() -> None:
        while True:
            try:
                if config.models:
                    await gateway.tidy()
                await asyncio.to_thread(forget_old)
                await asyncio.to_thread(notices.send_waiting, database, sender)
            except Exception:
                log.exception("Tidying up failed")
            await asyncio.sleep(TIDY_SECONDS)

    async def look_for_payments() -> None:
        while True:
            try:
                await asyncio.to_thread(shop.look_for_payments)
            except Exception:
                log.exception("Looking for payments failed")
            await asyncio.sleep(PAYMENT_SECONDS)

    @contextlib.asynccontextmanager
    async def life(_: FastAPI) -> AsyncIterator[None]:
        await asyncio.to_thread(database.open)
        running = []
        if config.sleeps:
            await asyncio.to_thread(forget_old)
        else:
            running = [asyncio.create_task(keep_tidy()), asyncio.create_task(look_for_payments())]
        try:
            yield
        finally:
            for task in running:
                task.cancel()
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(gateway.finish_tasks(), 25)
            await http.aclose()
            shop.close()
            await asyncio.to_thread(database.close)

    app = FastAPI(title="Kloster", lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.gateway = gateway
    app.state.database = database
    app.state.shop = shop

    answer_refusals(app)

    @app.get("/health")
    def health() -> dict[str, bool]:
        with database.transaction() as conn:
            conn.execute("SELECT 1")
        return {"ok": True}

    if config.cron_secret:

        @app.get("/v1/tidy", status_code=204)
        def tidy(request: Request) -> Response:
            told = accounts.bearer(request).encode()
            if not hmac.compare_digest(told, config.cron_secret.encode()):
                raise Refusal(401, "signed_out", "This is not for you.")
            forget_old()
            return Response(status_code=204)

    @app.post("/v1/sign-in/code", status_code=204)
    def send_code(wanted: accounts.CodeRequest, request: Request) -> Response:
        accounts.send_code(database, config, sender, wanted, request)
        return Response(status_code=204)

    @app.post("/v1/sign-in")
    def sign_in(answer: accounts.SignIn) -> dict[str, str]:
        return {"token": accounts.sign_in(database, config, answer, "app")}

    @app.post("/v1/sign-out", status_code=204)
    def sign_out(request: Request) -> Response:
        with database.transaction() as conn:
            accounts.close_session(conn, accounts.bearer(request))
        return Response(status_code=204)

    @app.get("/v1/account")
    def account(request: Request) -> dict[str, Any]:
        token = accounts.bearer(request)
        accounts.note_use(database, token)
        return shop.account(token, "app")

    @app.get("/v1/profile")
    def show_profile(request: Request) -> dict[str, Any]:
        token = accounts.bearer(request)
        with database.transaction() as conn:
            return profile.face(conn, accounts.session_user(conn, token, "app"))

    @app.delete("/v1/account", status_code=204)
    def delete_account(request: Request) -> Response:
        shop.delete_own_account(accounts.bearer(request), "app")
        return Response(status_code=204)

    if config.models:
        add_models(app, database, gateway, catalog)
        app.include_router(payments.router(shop))
    app.include_router(providers.router(config, database, http, partial(web.keep_session, config)))
    app.include_router(owner.router(config, database, sender, shop))
    if config.site:
        site = web.create_web(config, database, sender, shop)
        answer_refusals(site)
        app.mount(web.PREFIX, site)
    return app
