"""What a person sees on the account page: use, payments, credits, and signed-in devices."""

from datetime import datetime
from typing import Any
from uuid import UUID

from . import accounts
from .db import Conn
from .errors import Refusal

PERIODS = (7, 30, 90)
PAGE = 50
LONGEST = 200
# The widest differences to UTC that exist, in minutes.
OFFSETS = (-12 * 60, 14 * 60)


def usage(conn: Conn, user_id: int, days: int, offset: int) -> dict[str, Any]:
    """Requests and their price by day and model. A day starts at midnight of the person."""
    if days not in PERIODS or not OFFSETS[0] <= offset <= OFFSETS[1]:
        raise Refusal(400, "request_invalid", "The request is not valid.")
    values = {"user": user_id, "days": days, "offset": offset}
    today = conn.execute(
        "SELECT (now() AT TIME ZONE 'UTC' + make_interval(mins => %(offset)s))::date AS day",
        values,
    ).fetchone()
    rows = conn.execute(
        """WITH mine AS (
             SELECT (created_at AT TIME ZONE 'UTC' + make_interval(mins => %(offset)s))::date
                      AS day, model, cost
             FROM requests
             WHERE user_id = %(user)s AND status = 'settled'
               AND created_at > now() - make_interval(days => %(days)s + 1))
           SELECT day, model, count(*) AS requests, sum(cost)::bigint AS cost FROM mine
           WHERE day > (now() AT TIME ZONE 'UTC' + make_interval(mins => %(offset)s))::date
                       - %(days)s
           GROUP BY day, model ORDER BY day, cost DESC, model""",
        values,
    ).fetchall()
    return {"today": today["day"] if today else None, "days": days, "rows": rows}


def requests(conn: Conn, user_id: int, before: datetime | None) -> dict[str, Any]:
    """The newest requests first. Those that did not run cost nothing and are left out."""
    if before is not None and before.tzinfo is None:
        raise Refusal(400, "request_invalid", "The request is not valid.")
    rows = conn.execute(
        """SELECT created_at, model, status IN ('open', 'pending') AS counting, cost,
                  input_tokens, output_tokens
           FROM requests
           WHERE user_id = %(user)s AND status <> 'released'
             AND (%(before)s::timestamptz IS NULL OR created_at < %(before)s)
           ORDER BY created_at DESC LIMIT %(limit)s""",
        {"user": user_id, "before": before, "limit": PAGE + 1},
    ).fetchall()
    return {"rows": rows[:PAGE], "more": len(rows) > PAGE}


def money(conn: Conn, user_id: int) -> dict[str, Any]:
    """Payments and credits. The small gift of each day would hide everything else."""
    payments = conn.execute(
        """SELECT created_at, item, amount, currency, status FROM payments
           WHERE user_id = %s ORDER BY created_at DESC LIMIT %s""",
        (user_id, LONGEST),
    ).fetchall()
    grants = conn.execute(
        """SELECT created_at, split_part(source, ':', 1) AS kind,
                  CASE WHEN source LIKE 'plan:%%' THEN split_part(source, ':', 2) END AS plan,
                  amount, amount - held - spent AS "left", expires_at,
                  expires_at IS NOT NULL AND expires_at <= now() AS ended
           FROM grants WHERE user_id = %s AND source NOT LIKE 'day:%%'
           ORDER BY created_at DESC, id DESC LIMIT %s""",
        (user_id, LONGEST),
    ).fetchall()
    return {"payments": payments, "credits": grants}


def devices(conn: Conn, user_id: int, token: str) -> list[dict[str, Any]]:
    return conn.execute(
        """SELECT name, kind, system, browser, created_at, last_day, token_hash = %s AS current
           FROM sessions WHERE user_id = %s AND kind IN ('app', 'web') AND expires_at > now()
           ORDER BY token_hash = %s DESC, last_day DESC, created_at DESC""",
        (accounts.token_hash(token), user_id, accounts.token_hash(token)),
    ).fetchall()


def sign_out_device(conn: Conn, user_id: int, name: UUID) -> None:
    """Only the person's own sessions can be named. Trying twice is no mistake."""
    conn.execute(
        "DELETE FROM sessions WHERE name = %s AND user_id = %s AND kind IN ('app', 'web')",
        (name, user_id),
    )


def sign_out_others(conn: Conn, user_id: int, token: str) -> None:
    conn.execute(
        """DELETE FROM sessions
           WHERE user_id = %s AND token_hash <> %s AND kind IN ('app', 'web')""",
        (user_id, accounts.token_hash(token)),
    )
