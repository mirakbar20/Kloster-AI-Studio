"""The owner's page: what the models cost, the shared limits, and the people."""

import logging
import secrets
import smtplib
from decimal import Decimal, InvalidOperation
from importlib import resources
from typing import Annotated, Any
from urllib.parse import urlsplit

from fastapi import APIRouter, Form, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from jinja2 import Environment, PackageLoader, select_autoescape

from . import accounts, credits
from .config import Config
from .db import Conn, Database
from .errors import Refusal
from .mail import Mailer
from .payments import Payments
from .plans import DOLLAR, PLANS

log = logging.getLogger("kloster")
COOKIE = "kloster_owner"
HEADERS = {
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; style-src 'self'; form-action 'self'; "
    "frame-ancestors 'none'; base-uri 'none'",
    "Referrer-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
}
MOST = 100_000 * DOLLAR


def dollars(value: object) -> str:
    amount = Decimal(int(str(value or 0))) / DOLLAR
    return f"${amount:,.2f}" if amount >= 1 or amount == 0 else f"${amount:.4f}"


def micros(text: str) -> int:
    try:
        amount = Decimal(text.strip().replace(",", ".").removeprefix("$"))
    except InvalidOperation:
        amount = Decimal(-1)
    if not amount.is_finite() or amount < 0 or amount * DOLLAR > MOST:
        raise Refusal(400, "amount_invalid", "Введите сумму в долларах, например 50.")
    return int(amount * DOLLAR)


def overview(conn: Conn, search: str) -> dict[str, Any]:
    total, free = credits.month_totals(conn)
    counted = credits.COUNTED
    month = credits.THIS_MONTH
    days = conn.execute(
        f"""SELECT (r.created_at AT TIME ZONE 'UTC')::date AS day, count(*) AS requests,
                   count(DISTINCT r.user_id) AS people, sum({counted})::bigint AS cost
            FROM requests r WHERE r.created_at > now() - interval '14 days'
            GROUP BY day ORDER BY day DESC"""  # noqa: S608
    ).fetchall()
    models = conn.execute(
        f"""SELECT r.model, count(*) AS requests, sum(r.input_tokens)::bigint AS input,
                   sum(r.output_tokens)::bigint AS output, sum({counted})::bigint AS cost
            FROM requests r WHERE r.created_at >= {month}
            GROUP BY r.model ORDER BY cost DESC LIMIT 30"""  # noqa: S608
    ).fetchall()
    people = conn.execute(
        f"""SELECT u.id, u.email, u.plan, u.plan_until, u.blocked, u.created_at,
                   (SELECT COALESCE(sum({counted}), 0) FROM requests r
                    WHERE r.user_id = u.id AND r.created_at >= {month})::bigint AS cost,
                   (SELECT COALESCE(sum(g.amount - g.held - g.spent), 0) FROM grants g
                    WHERE g.user_id = u.id
                      AND (g.expires_at IS NULL OR g.expires_at > now()))::bigint AS "left"
            FROM users u WHERE strpos(u.email, %s) > 0 AND u.deleted_at IS NULL
            ORDER BY cost DESC, u.id DESC LIMIT 50""",  # noqa: S608
        (search,),
    ).fetchall()
    return {
        "controls": credits.one(conn, "SELECT * FROM controls"),
        "total": total,
        "free": free,
        "days": days,
        "models": models,
        "people": people,
        "counts": credits.one(
            conn,
            """SELECT count(*) AS people, count(*) FILTER (WHERE plan <> 'free'
                      AND plan_until > now()) AS paying
               FROM users WHERE deleted_at IS NULL""",
        ),
        "trouble": credits.one(
            conn,
            f"""SELECT count(*) FILTER (WHERE status = 'lost') AS lost,
                       COALESCE(sum(unpaid), 0)::bigint AS unpaid
                FROM requests WHERE created_at >= {month}""",  # noqa: S608
        ),
        "actions": conn.execute(
            "SELECT owner, action, created_at FROM owner_actions ORDER BY id DESC LIMIT 20"
        ).fetchall(),
        "payments": conn.execute(
            """SELECT p.*, u.email FROM payments p JOIN users u ON u.id = p.user_id
               ORDER BY p.created_at DESC, p.id LIMIT 30"""
        ).fetchall(),
        "search": search,
        "plans": [plan for plan in PLANS.values() if plan.credits],
    }


def router(config: Config, database: Database, sender: Mailer, shop: Payments) -> APIRouter:
    routes = APIRouter(prefix="/owner")
    pages = Environment(loader=PackageLoader("kloster_server"), autoescape=select_autoescape())
    pages.filters["dollars"] = dollars
    pages.globals["with_models"] = config.models
    # A form that is sent twice gives credits once.
    pages.globals["form_id"] = lambda: secrets.token_hex(8)
    style = resources.files(__package__).joinpath("templates/owner.css").read_text("utf-8")

    def page(name: str, status: int = 200, **values: Any) -> HTMLResponse:
        text = pages.get_template(name).render(**values)
        return HTMLResponse(text, status_code=status, headers=HEADERS)

    def own_form(request: Request) -> None:
        """A form on another website must not be able to use the owner's cookie."""
        site = request.headers.get("sec-fetch-site")
        origin = urlsplit(request.headers.get("origin", "")).netloc
        same = site == "same-origin" if site else origin == request.headers.get("host")
        if not same:
            raise Refusal(403, "wrong_origin", "Откройте страницу заново.")

    def owner_of(conn: Conn, request: Request) -> str:
        user = accounts.session_user(conn, request.cookies.get(COOKIE, ""), "owner")
        if user["email"] not in config.owners:
            raise Refusal(401, "signed_out", "Войдите заново.")
        return str(user["email"])

    def note(conn: Conn, owner: str, action: str) -> None:
        conn.execute("INSERT INTO owner_actions (owner, action) VALUES (%s, %s)", (owner, action))

    def back() -> RedirectResponse:
        return RedirectResponse("/owner", 303, headers=HEADERS)

    @routes.get("/style.css")
    def css() -> Response:
        return Response(style, media_type="text/css", headers=HEADERS)

    @routes.get("")
    def home(request: Request, search: str = "") -> Response:
        try:
            with database.transaction() as conn:
                owner = owner_of(conn, request)
                values = overview(conn, search.strip().lower()[:100])
        except Refusal:
            return page("sign_in.html", email="")
        return page("owner.html", owner=owner, **values)

    @routes.post("/code")
    def code(request: Request, email: Annotated[str, Form(max_length=300)]) -> Response:
        own_form(request)
        address = accounts.address_of(request, config.address_header)
        try:
            email = accounts.clean_email(email)
            if email in config.owners:
                with database.transaction() as conn:
                    value = accounts.new_code(conn, config.secret, email, address)
                sender.send_code(email, value, "ru")
        except Refusal as refusal:
            return page("sign_in.html", refusal.status, email="", problem="Код не отправлен.")
        except (OSError, smtplib.SMTPException) as error:
            log.error("The mail server failed: %s", type(error).__name__)
            return page("sign_in.html", 502, email="", problem="Почта сейчас не работает.")
        return page("sign_in.html", email=email)

    @routes.post("/sign-in")
    def sign_in(
        request: Request,
        email: Annotated[str, Form(max_length=300)],
        code: Annotated[str, Form(max_length=20)],
    ) -> Response:
        own_form(request)
        email = email.strip().lower()
        right = False
        if email in config.owners:
            with database.transaction() as conn:
                right = accounts.check_code(conn, config.secret, email, code)
        if not right:
            return page("sign_in.html", 400, email=email, problem="Код неверный или устарел.")
        with database.transaction() as conn:
            token = accounts.open_session(
                conn, accounts.user_for(conn, config.secret, email), "owner"
            )
            note(conn, email, "Вход")
        answer = back()
        answer.set_cookie(
            COOKIE,
            token,
            max_age=accounts.SESSION_DAYS["owner"] * 86_400,
            path="/owner",
            secure=config.public,
            httponly=True,
            samesite="strict",
        )
        return answer

    @routes.post("/sign-out")
    def sign_out(request: Request) -> Response:
        own_form(request)
        with database.transaction() as conn:
            accounts.close_session(conn, request.cookies.get(COOKIE, ""))
        answer = back()
        answer.delete_cookie(COOKIE, path="/owner")
        return answer

    @routes.post("/pause")
    def pause(request: Request, paused: Annotated[bool, Form()]) -> Response:
        own_form(request)
        with database.transaction() as conn:
            owner = owner_of(conn, request)
            conn.execute("UPDATE controls SET paused = %s", (paused,))
            note(conn, owner, "Всё остановлено" if paused else "Работа включена")
        return back()

    @routes.post("/limits")
    def limits(
        request: Request,
        free: Annotated[str, Form(max_length=20)],
        total: Annotated[str, Form(max_length=20)],
    ) -> Response:
        own_form(request)
        with database.transaction() as conn:
            owner = owner_of(conn, request)
            values = (micros(free), micros(total))
            conn.execute("UPDATE controls SET free_limit = %s, total_limit = %s", values)
            text = f"Лимиты: бесплатные {dollars(values[0])}, всего {dollars(values[1])}"
            note(conn, owner, text)
        return back()

    def delete(request: Request, user_id: int, confirm: str) -> Response:
        with database.transaction() as conn:
            owner = owner_of(conn, request)
            user = conn.execute(
                "SELECT email FROM users WHERE id = %s AND deleted_at IS NULL", (user_id,)
            ).fetchone()
        if user is None:
            raise Refusal(404, "person_unknown", "Такого человека нет.")
        if confirm.strip().lower() != user["email"]:
            raise Refusal(400, "email_wrong", "Почта не совпала. Ничего не удалено.")
        try:
            shop.delete_account(user_id)
        except Refusal as refusal:
            if refusal.name != "plan_running":
                raise
            text = "Сначала завершите тариф этого человека в Dodo Payments."
            raise Refusal(409, "plan_running", text) from refusal
        with database.transaction() as conn:
            note(conn, owner, f"Удалён аккаунт deleted-{user_id}")
        return back()

    @routes.post("/people/{user_id}")
    def person(
        request: Request,
        user_id: int,
        action: Annotated[str, Form(max_length=20)],
        amount: Annotated[str, Form(max_length=20)] = "",
        plan: Annotated[str, Form(max_length=20)] = "",
        form_id: Annotated[str, Form(max_length=64)] = "",
        confirm: Annotated[str, Form(max_length=300)] = "",
    ) -> Response:
        own_form(request)
        if action == "delete":
            return delete(request, user_id, confirm)
        with database.transaction() as conn:
            owner = owner_of(conn, request)
            user = conn.execute(
                "SELECT email FROM users WHERE id = %s AND deleted_at IS NULL FOR UPDATE",
                (user_id,),
            ).fetchone()
            if user is None:
                raise Refusal(404, "person_unknown", "Такого человека нет.")
            email = user["email"]
            if action in ("block", "unblock"):
                conn.execute(
                    "UPDATE users SET blocked = %s WHERE id = %s", (action == "block", user_id)
                )
                note(conn, owner, f"{'Заблокирован' if action == 'block' else 'Открыт'} {email}")
            elif action == "credits" and form_id:
                value = micros(amount)
                if value <= 0:
                    raise Refusal(400, "amount_invalid", "Введите сумму больше нуля.")
                source = f"owner:{form_id}"
                if credits.give(conn, user_id, source, value, free=False, until=None):
                    note(conn, owner, f"{email}: добавлено {dollars(value)}")
            elif action == "pack" and form_id:
                if credits.add_pack(conn, user_id, f"owner:{form_id}"):
                    note(conn, owner, f"{email}: добавлен пакет кредитов")
            elif action == "plan" and form_id and plan in PLANS and PLANS[plan].credits:
                if credits.start_period(conn, user_id, plan, f"owner:{form_id}"):
                    note(conn, owner, f"{email}: план {PLANS[plan].name} на месяц")
            else:
                raise Refusal(400, "request_invalid", "Действие не выбрано.")
        return back()

    return routes
