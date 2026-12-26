import asyncio
import contextlib
import json
import logging
import smtplib
from collections.abc import AsyncIterator
from typing import Any

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from . import accounts, credits, owner, payments
from .catalog import Catalog
from .config import Config
from .db import Database
from .errors import Refusal
from .gateway import MAX_BODY, Gateway, refusal_response
from .mail import Mailer, mailer
from .plans import CREDIT, DAILY_FREE, FIRST_DAY_GIFT, PACK_PRICE, PACK_VALUE, PLANS

log = logging.getLogger("kloster")
TIDY_SECONDS = 60
PAYMENT_SECONDS = 10


class CodeRequest(BaseModel):
    email: str = Field(max_length=300)
    language: str = Field(default="en", max_length=10)


class SignIn(BaseModel):
    email: str = Field(max_length=300)
    code: str = Field(max_length=20)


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


def create_app(config: Config, mail: Mailer | None = None) -> FastAPI:
    database = Database(config.database_url)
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
                await gateway.tidy()
                await asyncio.to_thread(forget_old)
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

    @app.exception_handler(Refusal)
    async def refused(_: Request, refusal: Refusal) -> JSONResponse:
        return refusal_response(refusal)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, __: RequestValidationError) -> JSONResponse:
        return refusal_response(Refusal(400, "request_invalid", "The request is not valid."))

    @app.get("/health")
    def health() -> dict[str, bool]:
        with database.transaction() as conn:
            conn.execute("SELECT 1")
        return {"ok": True}

    @app.get("/v1/plans")
    def plans() -> dict[str, Any]:
        return {
            "plans": [vars(plan) for plan in PLANS.values()],
            "pack": {"price": PACK_PRICE, "credits": PACK_VALUE // CREDIT},
            "free": {"daily": DAILY_FREE, "gift": FIRST_DAY_GIFT},
        }

    @app.post("/v1/sign-in/code", status_code=204)
    def send_code(wanted: CodeRequest, request: Request) -> Response:
        email = accounts.clean_email(wanted.email)
        address = accounts.address_of(request, config.address_header)
        with database.transaction() as conn:
            code = accounts.new_code(conn, config.secret, email, address)
        try:
            sender.send_code(email, code, wanted.language)
        except (OSError, smtplib.SMTPException) as error:
            log.error("The mail server failed: %s", type(error).__name__)
            raise Refusal(502, "mail_failed", "The code could not be sent.") from error
        return Response(status_code=204)

    @app.post("/v1/sign-in")
    def sign_in(answer: SignIn) -> dict[str, str]:
        email = accounts.clean_email(answer.email)
        with database.transaction() as conn:
            right = accounts.check_code(conn, config.secret, email, answer.code)
        if not right:
            raise Refusal(400, "code_wrong", "The code is wrong or too old.")
        with database.transaction() as conn:
            user_id = accounts.user_for(conn, config.secret, email)
            return {"token": accounts.open_session(conn, user_id, "app")}

    @app.post("/v1/sign-out", status_code=204)
    def sign_out(request: Request) -> Response:
        with database.transaction() as conn:
            accounts.close_session(conn, accounts.bearer(request))
        return Response(status_code=204)

    @app.get("/v1/account")
    def account(request: Request) -> dict[str, Any]:
        with database.transaction() as conn:
            user = accounts.session_user(conn, accounts.bearer(request), "app")
            return {
                **credits.balance(conn, user["id"]),
                "payments": shop.on,
                "subscription": payments.subscription_of(conn, user["id"]),
            }

    @app.delete("/v1/account", status_code=204)
    def delete_account(request: Request) -> Response:
        with database.transaction() as conn:
            user = accounts.session_user(conn, accounts.bearer(request), "app")
        if user["blocked"]:
            # Otherwise they would only have to sign up again. The owner can still delete it.
            raise Refusal(403, "account_blocked", "This account is blocked.")
        shop.delete_account(int(user["id"]))
        return Response(status_code=204)

    @app.get("/v1/models")
    async def models() -> dict[str, Any]:
        return {"data": [model.shown() for model in (await catalog.models()).values()]}

    def signed_in(token: str) -> int:
        with database.transaction() as conn:
            return int(accounts.session_user(conn, token, "app")["id"])

    @app.post("/v1/chat/completions")
    async def chat(request: Request) -> Response:
        user_id = await asyncio.to_thread(signed_in, accounts.bearer(request))
        return await gateway.chat(user_id, await read_body(request))

    app.include_router(payments.router(shop))
    app.include_router(owner.router(config, database, sender, shop))
    return app
