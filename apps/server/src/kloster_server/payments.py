"""Selling plans and packs through Dodo Payments.

A notification only says that something happened. What is given or taken back is decided by asking
Dodo Payments for the payment itself, and each payment gives its credits once.
"""

import json
import logging
import uuid
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlencode

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import accounts, credits
from .config import Config
from .db import Conn, Database, Row
from .dodo import URLS, Dodo, DodoError, page, signed
from .errors import Refusal
from .plans import CREDIT, DAILY_FREE, FIRST_DAY_GIFT, PACK, PACK_PRICE, PACK_VALUE, PLANS

log = logging.getLogger("kloster")
CHECKOUTS_PER_HOUR = 10
MAX_NOTICE = 1_000_000
# A subscription in one of these states can still take money.
RUNNING = ("active", "on_hold", "paused", "past_due")
# A dispute in one of these states ended well for us.
HARMLESS = ("dispute_won", "dispute_cancelled")


class Wanted(BaseModel):
    item: str = Field(max_length=20)


def moment(value: object) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        found = datetime.fromisoformat(value)
    except ValueError:
        return None
    return found if found.tzinfo else found.replace(tzinfo=UTC)


def offers() -> dict[str, Any]:
    return {
        "plans": [vars(plan) for plan in PLANS.values()],
        "pack": {"price": PACK_PRICE, "credits": PACK_VALUE // CREDIT},
        "free": {"daily": DAILY_FREE, "gift": FIRST_DAY_GIFT},
    }


def subscription_of(conn: Conn, user_id: int) -> Row | None:
    return conn.execute(
        """SELECT plan, status, ends, next_payment FROM subscriptions
           WHERE user_id = %s AND status = ANY(%s) ORDER BY updated_at DESC LIMIT 1""",
        (user_id, list(RUNNING)),
    ).fetchone()


# The account of a server without models. The app and the website read the same fields everywhere.
NOTHING: dict[str, Any] = {
    "plan": "free",
    "plan_until": None,
    "credits": {"free": 0, "paid": 0, "pack": 0},
    "limit": {"month": None, "spent": 0, "mail": False},
    "month": [],
    "payments": False,
    "subscription": None,
}


class Payments:
    def __init__(self, config: Config, database: Database) -> None:
        self._database = database
        self._secret = config.dodo_webhook_secret
        self._server_secret = config.secret
        self._models = config.models
        self._products = dict(config.dodo_products)
        self._items = {product: item for item, product in config.dodo_products}
        self.on = bool(config.dodo_key and self._products)
        self._dodo = Dodo(config.dodo_url or URLS[config.dodo_mode], config.dodo_key)

    def close(self) -> None:
        self._dodo.close()

    def _need(self) -> None:
        if not self.on:
            raise Refusal(503, "payments_off", "Paying is not possible yet.")

    def _ask(self, method: str, path: str, body: Any = None) -> dict[str, Any]:
        try:
            return self._dodo.call(method, path, body)
        except DodoError as error:
            log.error("Dodo Payments failed: %s", error)
            raise Refusal(502, "payment_failed", "The payment page could not be opened.") from error

    def _customer(self, conn: Conn, user_id: int) -> str | None:
        row = conn.execute(
            """SELECT customer_id FROM payments WHERE user_id = %s
               ORDER BY subscription_id IS NULL, created_at DESC LIMIT 1""",
            (user_id,),
        ).fetchone()
        return str(row["customer_id"]) if row else None

    def account(self, token: str, kind: str) -> dict[str, Any]:
        with self._database.transaction() as conn:
            user = accounts.session_user(conn, token, kind)
            if not self._models:
                return {"email": user["email"], "models": False, **NOTHING}
            return {
                "models": True,
                **credits.balance(conn, user["id"]),
                "payments": self.on,
                "subscription": subscription_of(conn, user["id"]),
            }

    def checkout(self, token: str, item: str, kind: str = "app", back: str = "") -> str:
        """Opens a page to pay on and returns its address. `back` is where it leads afterwards."""
        self._need()
        product = self._products.get(item)
        if product is None:
            raise Refusal(400, "request_invalid", "The request is not valid.")
        name = uuid.uuid4().hex
        with self._database.transaction() as conn:
            user = accounts.session_user(conn, token, kind)
            conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user["id"],))
            if user["blocked"]:
                raise Refusal(403, "account_blocked", "This account is blocked.")
            if item != PACK and subscription_of(conn, user["id"]):
                raise Refusal(409, "plan_active", "There is a plan already. End it first.")
            recent = credits.one(
                conn,
                """SELECT count(*) AS count FROM checkouts
                   WHERE user_id = %s AND created_at > now() - interval '1 hour'""",
                (user["id"],),
            )
            if recent["count"] >= CHECKOUTS_PER_HOUR:
                raise Refusal(429, "too_many_requests", "Too many tries. Try again in an hour.")
            conn.execute(
                "INSERT INTO checkouts (id, user_id, item, open) VALUES (%s, %s, %s, false)",
                (name, user["id"], item),
            )
            customer = self._customer(conn, user["id"])
        session = self._ask(
            "POST",
            "/checkouts",
            {
                "product_cart": [{"product_id": product, "quantity": 1}],
                "customer": {"customer_id": customer} if customer else {"email": user["email"]},
                "metadata": {"checkout": name},
                **({"return_url": back} if back else {}),
            },
        )
        address = page(session.get("checkout_url"))
        with self._database.transaction() as conn:
            conn.execute(
                "UPDATE checkouts SET session_id = %s, open = true WHERE id = %s",
                (str(session.get("session_id")), name),
            )
        return address

    def portal(self, token: str, kind: str = "app", back: str = "") -> str:
        """The page where a person ends the plan, changes the card, or finds receipts."""
        self._need()
        with self._database.transaction() as conn:
            user = accounts.session_user(conn, token, kind)
            customer = self._customer(conn, user["id"])
        if customer is None:
            raise Refusal(404, "nothing_paid", "There are no payments yet.")
        path = f"/customers/{customer}/customer-portal/session"
        if back:
            path += "?" + urlencode({"return_url": back})
        return page(self._ask("POST", path).get("link"))

    def delete_own_account(self, token: str, kind: str) -> None:
        with self._database.transaction() as conn:
            user = accounts.session_user(conn, token, kind)
        if user["blocked"]:
            # Otherwise they would only have to sign up again. The owner can still delete it.
            raise Refusal(403, "account_blocked", "This account is blocked.")
        self.delete_account(int(user["id"]))

    def delete_account(self, user_id: int) -> None:
        """Asks the shop for the newest state first: a running plan would go on taking money."""
        if self.on:
            with self._database.transaction() as conn:
                pages = conn.execute(
                    """SELECT id, session_id FROM checkouts WHERE user_id = %s AND open
                       ORDER BY created_at DESC LIMIT 10""",
                    (user_id,),
                ).fetchall()
            try:
                for row in pages:
                    self._look(row)
                with self._database.transaction() as conn:
                    running = conn.execute(
                        "SELECT id FROM subscriptions WHERE user_id = %s AND status = ANY(%s)",
                        (user_id, list(RUNNING)),
                    ).fetchall()
                for row in running:
                    self.sync_subscription(row["id"])
            except DodoError as error:
                log.error("An account could not be deleted: %s", error)
                raise Refusal(503, "service_unavailable", "Try again later.") from error
        with self._database.transaction() as conn:
            user = accounts.lock_for_deletion(conn, user_id)
            paying = conn.execute(
                """SELECT 1 FROM subscriptions
                   WHERE user_id = %s AND status = ANY(%s) AND NOT ends LIMIT 1""",
                (user_id, list(RUNNING)),
            ).fetchone()
            if paying:
                raise Refusal(409, "plan_running", "End the plan before deleting the account.")
            accounts.erase(conn, self._server_secret, user)

    def _buyer(self, conn: Conn, payment: Row, subscription: Row | None) -> int | None:
        """Finds the person by our own records, never by the email typed on the payment page."""
        names = [
            (source.get("metadata") or {}).get("checkout")
            for source in (payment, subscription or {})
        ]
        row = conn.execute(
            "SELECT user_id FROM checkouts WHERE session_id = %s OR id = ANY(%s) LIMIT 1",
            (payment.get("checkout_session_id"), [name for name in names if name]),
        ).fetchone()
        if row is None and subscription:
            row = conn.execute(
                "SELECT user_id FROM subscriptions WHERE id = %s",
                (subscription["subscription_id"],),
            ).fetchone()
        return int(row["user_id"]) if row else None

    def _keep_subscription(self, conn: Conn, user_id: int, subscription: Row) -> None:
        plan = self._items.get(subscription["product_id"])
        if plan not in PLANS:
            return
        conn.execute(
            """INSERT INTO subscriptions (id, user_id, plan, status, ends, next_payment)
               VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT (id) DO UPDATE SET
               plan = EXCLUDED.plan, status = EXCLUDED.status, ends = EXCLUDED.ends,
               next_payment = EXCLUDED.next_payment, updated_at = now()""",
            (
                subscription["subscription_id"],
                user_id,
                plan,
                subscription["status"],
                bool(subscription.get("cancel_at_next_billing_date")),
                moment(subscription.get("next_billing_date")),
            ),
        )

    def sync_subscription(self, name: str) -> None:
        subscription = self._dodo.get("subscriptions", name)
        with self._database.transaction() as conn:
            user_id = self._buyer(conn, {}, subscription)
            if user_id is not None:
                conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user_id,))
                self._keep_subscription(conn, user_id, subscription)

    def sync_payment(self, name: str) -> None:
        """Brings the credits in line with what Dodo Payments says about this payment."""
        payment = self._dodo.get("payments", name)
        if payment.get("status") != "succeeded" or payment.get("is_update_payment_method"):
            return
        about = payment.get("subscription_id")
        subscription = self._dodo.get("subscriptions", about) if about else None
        disputed = any(
            dispute.get("dispute_status") not in HARMLESS
            for dispute in payment.get("disputes") or []
        )
        status = "paid"
        if disputed:
            status = "disputed"
        elif payment.get("refund_status") == "full":
            status = "refunded"

        if subscription:
            bought = [(self._items.get(subscription["product_id"]), 1)]
        else:
            bought = [
                (self._items.get(line["product_id"]), int(line["quantity"]))
                for line in payment.get("product_cart") or []
            ]
        if not bought or any(
            item is None or (item == PACK) == bool(subscription) for item, _ in bought
        ):
            log.warning("A payment is for something that Kloster does not sell: %s", name)
            return
        item = str(bought[0][0])

        with self._database.transaction() as conn:
            user_id = self._buyer(conn, payment, subscription)
            if user_id is None:
                # Told again later: a renewal may come before the first payment is known.
                raise DodoError(f"payment {name} belongs to nobody we know")
            user = credits.one(
                conn,
                """SELECT deleted_at, EXISTS (SELECT 1 FROM payments WHERE id = %s) AS known
                   FROM users WHERE id = %s FOR UPDATE""",
                (name, user_id),
            )
            if user["deleted_at"] and not user["known"] and status == "paid":
                log.error("Payment %s is for a deleted account. Refund it in Dodo Payments.", name)
            if subscription:
                self._keep_subscription(conn, user_id, subscription)
            conn.execute(
                """INSERT INTO payments (id, user_id, item, customer_id, subscription_id, amount,
                                         tax, currency, status)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status""",
                (
                    name,
                    user_id,
                    item,
                    payment["customer"]["customer_id"],
                    about,
                    payment["total_amount"],
                    payment.get("tax") or 0,
                    payment["currency"],
                    status,
                ),
            )
            if status != "paid":
                self._take_back(conn, user_id, name)
            elif subscription:
                self._give_month(conn, user_id, item, payment, subscription["subscription_id"])
            else:
                for number in range(sum(quantity for _, quantity in bought)):
                    credits.add_pack(conn, user_id, f"dodo:{name}:{number}")

    def _give_month(self, conn: Conn, user_id: int, plan: str, payment: Row, about: str) -> None:
        name = payment["payment_id"]
        period = next(
            (
                period
                for period in payment.get("service_periods") or []
                if period["subscription_id"] == about
            ),
            None,
        )
        until = moment(period["ends_at"]) if period else None
        if period is None or until is None or float(period["proration_factor"]) != 1:
            log.error("A payment of a plan is not for a whole month: %s", name)
            return
        credits.start_period(conn, user_id, plan, f"dodo:{name}:0", until=until)

    def _take_back(self, conn: Conn, user_id: int, name: str) -> None:
        """Ends the credits of a payment that went back. What is spent stays spent."""
        taken = conn.execute(
            """UPDATE grants SET expires_at = now()
               WHERE user_id = %s AND strpos(source, %s) > 0
                 AND (expires_at IS NULL OR expires_at > now()) RETURNING source""",
            (user_id, f":dodo:{name}:"),
        ).fetchall()
        if any(row["source"].startswith("plan:") for row in taken):
            # A later month that is paid stays.
            conn.execute(
                """UPDATE users SET plan = 'free', plan_until = NULL WHERE id = %s AND NOT EXISTS (
                     SELECT 1 FROM payments later JOIN payments this ON this.id = %s
                     WHERE later.user_id = users.id AND later.subscription_id IS NOT NULL
                       AND later.status = 'paid' AND later.created_at > this.created_at)""",
                (user_id, name),
            )

    def notice(self, headers: Any, body: bytes) -> None:
        if not (self.on and self._secret and signed(self._secret, headers, body)):
            raise Refusal(401, "signature_wrong", "The signature is wrong.")
        try:
            event = json.loads(body)
            data = event["data"]
            kind = str(event["type"]).partition(".")[0]
            payment, subscription = data.get("payment_id"), data.get("subscription_id")
        except (ValueError, KeyError, TypeError, AttributeError) as error:
            raise Refusal(400, "request_invalid", "The request is not valid.") from error
        try:
            if kind in ("payment", "refund", "dispute") and payment:
                self.sync_payment(str(payment))
            elif kind == "subscription" and subscription:
                self.sync_subscription(str(subscription))
                if payment:
                    self.sync_payment(str(payment))
        except DodoError as error:
            # An answer that is not a success makes Dodo Payments try again later.
            log.error("A notification could not be used: %s", error)
            raise Refusal(503, "service_unavailable", "Try again later.") from error

    def _look(self, row: Row) -> None:
        """Asks about one page that was opened."""
        session = self._dodo.get("checkouts", row["session_id"])
        if session.get("payment_status") != "succeeded" or not session.get("payment_id"):
            return
        self.sync_payment(session["payment_id"])
        with self._database.transaction() as conn:
            conn.execute("UPDATE checkouts SET open = false WHERE id = %s", (row["id"],))

    def look_for_payments(self) -> None:
        """Asks about open pages: often in the first hour, then twice an hour for two days."""
        if not self.on:
            return
        with self._database.transaction() as conn:
            rows = conn.execute(
                """UPDATE checkouts SET checked_at = now(),
                          open = created_at > now() - interval '2 days'
                   WHERE id IN (SELECT id FROM checkouts WHERE open AND checked_at < now() -
                       CASE WHEN created_at > now() - interval '1 hour'
                            THEN interval '10 seconds' ELSE interval '30 minutes' END
                       ORDER BY checked_at LIMIT 20 FOR UPDATE SKIP LOCKED)
                   RETURNING id, session_id"""
            ).fetchall()
        for row in rows:
            try:
                self._look(row)
            except DodoError as error:
                log.warning("An open payment could not be checked: %s", error)


def router(payments: Payments) -> APIRouter:
    routes = APIRouter(prefix="/v1")

    @routes.post("/checkout")
    def checkout(wanted: Wanted, request: Request) -> dict[str, str]:
        return {"url": payments.checkout(accounts.bearer(request), wanted.item)}

    @routes.post("/portal")
    def portal(request: Request) -> dict[str, str]:
        return {"url": payments.portal(accounts.bearer(request))}

    @routes.post("/payments/dodo")
    async def notice(request: Request) -> dict[str, bool]:
        body = bytearray()
        async for chunk in request.stream():
            body += chunk
            if len(body) > MAX_NOTICE:
                raise Refusal(413, "request_too_large", "The request is too large.")
        await run_in_threadpool(payments.notice, request.headers, bytes(body))
        return {"ok": True}

    return routes
