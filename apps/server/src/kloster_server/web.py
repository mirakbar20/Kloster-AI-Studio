"""The account page of the website: the same account as in the app, without the models.

The website is another address than this server, so a browser asks whether it may read the answers.
Only the one configured website may, and only here: never the owner's page or the app's part.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from typing import Any
from uuid import UUID

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from starlette.middleware.cors import CORSMiddleware

from . import accounts, history, notices, profile, providers
from .config import Config
from .db import Conn, Database
from .errors import Refusal
from .mail import Mailer, known_language
from .payments import Payments, offers

COOKIE = "kloster_web"
PREFIX = "/v1/web"
METHODS = ("GET", "POST", "DELETE")


class Wanted(BaseModel):
    item: str = Field(max_length=20)
    language: str = Field(default="en", max_length=10)


class Place(BaseModel):
    language: str = Field(default="en", max_length=10)


class Profile(BaseModel):
    name: str = Field(max_length=200)


class Settings(BaseModel):
    # In micro-dollars. Nothing means no limit.
    month_limit: int | None = Field(ge=1_000, le=1_000_000_000_000)
    mail: bool
    language: str = Field(default="en", max_length=10)


def keep_session(config: Config, answer: Response, token: str) -> None:
    answer.set_cookie(
        COOKIE,
        token,
        max_age=accounts.SESSION_DAYS["web"] * 86_400,
        path=PREFIX,
        secure=config.public,
        httponly=True,
        samesite="strict",
    )


def create_web(config: Config, database: Database, sender: Mailer, shop: Payments) -> FastAPI:
    web = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @web.middleware("http")
    async def own_site(request: Request, call_next: Any) -> Response:
        """A page of another website must not be able to use the cookie."""
        if request.headers.get("origin") != config.site:
            refusal = Refusal(403, "wrong_origin", "Open the page of Kloster.")
            return refusal.response()
        answer: Response = await call_next(request)
        answer.headers["Cache-Control"] = "no-store"
        return answer

    # Added last, so it runs first: refusals need its headers too.
    web.add_middleware(
        CORSMiddleware,
        allow_origins=[config.site],
        allow_credentials=True,
        allow_methods=METHODS,
        allow_headers=["Content-Type"],
    )

    def token_of(request: Request) -> str:
        return request.cookies.get(COOKIE, "")

    def signed_out() -> Response:
        answer = Response(status_code=204)
        answer.delete_cookie(
            COOKIE, path=PREFIX, secure=config.public, httponly=True, samesite="strict"
        )
        return answer

    @web.get("/sign-in/ways")
    def ways() -> dict[str, Any]:
        return providers.ways(config)

    @web.post("/sign-in/code", status_code=204)
    def send_code(wanted: accounts.CodeRequest, request: Request) -> Response:
        accounts.send_code(database, config, sender, wanted, request)
        return Response(status_code=204)

    @web.post("/sign-in", status_code=204)
    def sign_in(answer: accounts.SignIn, request: Request) -> Response:
        token = accounts.sign_in(
            database, config, answer, "web", request.headers.get("user-agent", "")
        )
        done = Response(status_code=204)
        keep_session(config, done, token)
        return done

    @web.post("/sign-out", status_code=204)
    def sign_out(request: Request) -> Response:
        with database.transaction() as conn:
            accounts.close_session(conn, token_of(request))
        return signed_out()

    @web.get("/account")
    def account(request: Request) -> dict[str, Any]:
        accounts.note_use(database, token_of(request))
        return shop.account(token_of(request), "web")

    @contextmanager
    def person(request: Request) -> Iterator[tuple[Conn, int]]:
        with database.transaction() as conn:
            yield conn, int(accounts.session_user(conn, token_of(request), "web")["id"])

    @web.get("/devices")
    def devices(request: Request) -> dict[str, Any]:
        with person(request) as (conn, user_id):
            return {"devices": history.devices(conn, user_id, token_of(request))}

    @web.delete("/devices", status_code=204)
    def sign_out_others(request: Request) -> Response:
        with person(request) as (conn, user_id):
            history.sign_out_others(conn, user_id, token_of(request))
        return Response(status_code=204)

    @web.delete("/devices/{name}", status_code=204)
    def sign_out_device(name: UUID, request: Request) -> Response:
        with person(request) as (conn, user_id):
            history.sign_out_device(conn, user_id, name)
        return Response(status_code=204)

    @web.get("/profile")
    def show_profile(request: Request) -> dict[str, Any]:
        with person(request) as (conn, user_id):
            return profile.read(conn, user_id)

    @web.post("/profile", status_code=204)
    def save_profile(wanted: Profile, request: Request) -> Response:
        with person(request) as (conn, user_id):
            profile.save_name(conn, user_id, wanted.name)
        return Response(status_code=204)

    @web.delete("/profile/picture", status_code=204)
    def remove_picture(request: Request) -> Response:
        with person(request) as (conn, user_id):
            profile.remove_picture(conn, user_id)
        return Response(status_code=204)

    @web.get("/data")
    def data(request: Request) -> dict[str, Any]:
        with person(request) as (conn, user_id):
            return profile.copy(conn, user_id)

    @web.post("/ways/{way}")
    def connect_way(way: str, place: Place, request: Request) -> Response:
        """Only the page of the account can start this. The cookie ties the end to this browser, so
        nobody can be led to connect their Google to the account of somebody else."""
        with person(request) as (conn, user_id):
            session = accounts.session_name(conn, user_id, token_of(request))
        page, cookie = providers.begin(config, way, place.language, session=session)
        answer = JSONResponse({"url": page})
        providers.keep_start(config, answer, cookie)
        return answer

    @web.delete("/ways/{way}", status_code=204)
    def disconnect_way(way: str, request: Request) -> Response:
        with person(request) as (conn, user_id):
            profile.disconnect(conn, config, user_id, way)
        return Response(status_code=204)

    @web.delete("/account", status_code=204)
    def delete_account(request: Request) -> Response:
        shop.delete_own_account(token_of(request), "web")
        return signed_out()

    if not config.models:
        return web

    @web.get("/plans")
    def plans() -> dict[str, Any]:
        return offers()

    @web.post("/settings", status_code=204)
    def save_settings(wanted: Settings, request: Request) -> Response:
        with person(request) as (conn, user_id):
            notices.save_settings(
                conn, user_id, wanted.month_limit, wanted.mail, known_language(wanted.language)
            )
        return Response(status_code=204)

    @web.get("/usage")
    def usage(request: Request, days: int = 30, offset: int = 0) -> dict[str, Any]:
        with person(request) as (conn, user_id):
            return history.usage(conn, user_id, days, offset)

    @web.get("/requests")
    def requests(request: Request, before: datetime | None = None) -> dict[str, Any]:
        with person(request) as (conn, user_id):
            return history.requests(conn, user_id, before)

    @web.get("/money")
    def money(request: Request) -> dict[str, Any]:
        with person(request) as (conn, user_id):
            return history.money(conn, user_id)

    @web.post("/checkout")
    def checkout(wanted: Wanted, request: Request) -> dict[str, str]:
        back = providers.account_page(config, wanted.language)
        return {"url": shop.checkout(token_of(request), wanted.item, "web", back)}

    @web.post("/portal")
    def portal(place: Place, request: Request) -> dict[str, str]:
        return {
            "url": shop.portal(
                token_of(request), "web", providers.account_page(config, place.language)
            )
        }

    return web
