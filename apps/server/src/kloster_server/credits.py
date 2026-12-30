"""Credits: giving them, holding them for a request, and charging what the request really cost.

Every change happens in one transaction. Locks are always taken in the same order: the row of the
shared limits, the person, the request.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from .catalog import Price
from .db import Conn, Row
from .errors import Refusal
from .plans import DAILY_FREE, FIRST_DAY_GIFT, GIFT_DAYS, PACK_VALUE, PLANS

MAX_OPEN = 3
MAX_PER_MINUTE = 30
LEAST_OUTPUT = 1_000
OPEN_MINUTES = 20
THIS_MONTH = "date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'"
# What a request costs us as far as we know: until the price is known, everything held for it.
COUNTED = """CASE WHEN r.status = 'settled' THEN r.cost
             WHEN r.status = 'released' THEN 0 ELSE r.held END"""


@dataclass(frozen=True)
class Hold:
    request_id: int
    max_output: int


@dataclass(frozen=True)
class Usage:
    cost: int
    input_tokens: int | None = None
    cached_tokens: int | None = None
    output_tokens: int | None = None


@dataclass(frozen=True)
class RunningOut:
    # What the email is about: the same thing is told once.
    about: str
    left: int


def one(conn: Conn, query: Any, values: tuple[object, ...] = ()) -> Row:
    row = conn.execute(query, values).fetchone()
    if row is None:
        raise LookupError("A row that has to exist is missing.")
    return row


def give(
    conn: Conn, user_id: int, source: str, amount: int, *, free: bool, until: datetime | None
) -> bool:
    """Gives credits once for each source."""
    done = conn.execute(
        """INSERT INTO grants (user_id, source, free, amount, expires_at)
           VALUES (%s, %s, %s, %s, %s) ON CONFLICT (user_id, source) DO NOTHING""",
        (user_id, source, free, amount, until),
    )
    return done.rowcount == 1


def next_month(moment: datetime) -> datetime:
    year, month = divmod(moment.year * 12 + moment.month, 12)
    for day in (moment.day, 30, 29, 28):
        try:
            return moment.replace(year=year, month=month + 1, day=day)
        except ValueError:
            continue
    raise ValueError("No such day.")


def start_period(
    conn: Conn, user_id: int, plan_id: str, reference: str, *, until: datetime | None = None
) -> bool:
    """Starts a paid month. What is left of it can still be used in the month after."""
    plan = PLANS[plan_id]
    until = until or next_month(datetime.now(UTC))
    conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (user_id,))
    source = f"plan:{plan.id}:{reference}"
    if not give(conn, user_id, source, plan.credits, free=False, until=next_month(until)):
        return False
    conn.execute(
        # A payment that is heard of late must not end a later month.
        """UPDATE users SET plan = %s, plan_until = %s
           WHERE id = %s AND (plan_until IS NULL OR plan_until <= %s)""",
        (plan.id, until, user_id, until),
    )
    return True


def add_pack(conn: Conn, user_id: int, reference: str) -> bool:
    """Adds a bought pack. It has no end date, so the money of a plan is spent first."""
    return give(conn, user_id, f"pack:{reference}", PACK_VALUE, free=False, until=None)


def refresh(conn: Conn, user_id: int) -> Row:
    """Locks the person, ends a plan that ran out, and gives the free credits of the day."""
    user = one(conn, "SELECT * FROM users WHERE id = %s FOR UPDATE", (user_id,))
    now = datetime.now(UTC)
    if user["plan"] != "free" and (user["plan_until"] is None or user["plan_until"] <= now):
        user = one(
            conn,
            "UPDATE users SET plan = 'free', plan_until = NULL WHERE id = %s RETURNING *",
            (user_id,),
        )
    if user["free_credits"]:
        # Here and not at signing up: whoever came before there were models gets it when they open.
        until = now + timedelta(days=GIFT_DAYS)
        give(conn, user_id, "gift:start", FIRST_DAY_GIFT, free=True, until=until)
    if user["plan"] == "free" and user["free_credits"]:
        tomorrow = datetime(now.year, now.month, now.day, tzinfo=UTC) + timedelta(days=1)
        give(conn, user_id, f"day:{now:%Y-%m-%d}", DAILY_FREE, free=True, until=tomorrow)
    return user


def month_totals(conn: Conn) -> tuple[int, int]:
    """What this month has cost us: everything, and the part paid with free credits."""
    total = one(
        conn,
        f"SELECT COALESCE(sum({COUNTED}), 0)::bigint AS sum FROM requests r "  # noqa: S608
        f"WHERE r.created_at >= {THIS_MONTH}",
    )["sum"]
    free = one(
        conn,
        f"""SELECT COALESCE(sum(CASE WHEN r.status = 'settled' THEN p.spent
                   WHEN r.status = 'released' THEN 0 ELSE p.held END), 0)::bigint AS sum
            FROM parts p JOIN requests r ON r.id = p.request_id JOIN grants g ON g.id = p.grant_id
            WHERE g.free AND r.created_at >= {THIS_MONTH}""",  # noqa: S608
    )["sum"]
    return int(total), int(free)


def month_of(conn: Conn, user_id: int) -> tuple[int, int]:
    """Paid credits of this month that are used up, and those that are still held as well.

    Free credits are not in it: the limit of a person is there to protect their money.
    """
    row = one(
        conn,
        f"""SELECT COALESCE(sum(p.spent), 0)::bigint AS spent,
                   COALESCE(sum(p.held) FILTER (WHERE r.status IN ('open', 'pending')), 0)::bigint
                     AS held
            FROM requests r JOIN parts p ON p.request_id = r.id JOIN grants g ON g.id = p.grant_id
            WHERE r.user_id = %s AND NOT g.free AND r.created_at >= {THIS_MONTH}""",  # noqa: S608
        (user_id,),
    )
    return int(row["spent"]), int(row["held"])


def running_out(conn: Conn, user_id: int) -> dict[str, RunningOut]:
    """What is almost used up: less than a tenth is left of the newest paid credits, or of the limit
    that the person set."""
    found = {}
    newest = conn.execute(
        "SELECT id, amount FROM grants WHERE user_id = %s AND NOT free ORDER BY id DESC LIMIT 1",
        (user_id,),
    ).fetchone()
    left = int(
        one(
            conn,
            """SELECT COALESCE(sum(amount - spent), 0)::bigint AS sum FROM grants
               WHERE user_id = %s AND NOT free AND (expires_at IS NULL OR expires_at > now())""",
            (user_id,),
        )["sum"]
    )
    if newest is not None and left * 10 < newest["amount"]:
        found["low"] = RunningOut(str(newest["id"]), left)
    limit = one(conn, "SELECT month_limit FROM users WHERE id = %s", (user_id,))["month_limit"]
    if limit is not None:
        left = max(0, limit - month_of(conn, user_id)[0])
        if left * 10 < limit:
            found["limit"] = RunningOut(f"{datetime.now(UTC):%Y-%m}:{limit}", left)
    return found


def _note_running_out(conn: Conn, user_id: int, request_id: int) -> None:
    """Writes down the emails to send. Only a request that cost paid credits can cause one."""
    paid = conn.execute(
        """SELECT 1 FROM parts p JOIN grants g ON g.id = p.grant_id JOIN users u ON u.id = %s
           WHERE p.request_id = %s AND p.spent > 0 AND NOT g.free
             AND u.mail AND u.deleted_at IS NULL LIMIT 1""",
        (user_id, request_id),
    ).fetchone()
    if paid is None:
        return
    for kind, state in running_out(conn, user_id).items():
        conn.execute(
            """INSERT INTO notices (user_id, kind, about) VALUES (%s, %s, %s)
               ON CONFLICT (user_id, kind, about) DO NOTHING""",
            (user_id, kind, state.about),
        )


def _usable(conn: Conn, user_id: int, *, with_free: bool) -> list[Row]:
    """Credits that can be used now. Those that end first go first."""
    return conn.execute(
        """SELECT id, free, amount - held - spent AS "left" FROM grants
           WHERE user_id = %s AND amount > held + spent AND (NOT free OR %s)
             AND (expires_at IS NULL OR expires_at > now())
           ORDER BY expires_at NULLS LAST, id FOR UPDATE""",
        (user_id, with_free),
    ).fetchall()


def _held(conn: Conn, user_id: int, *, with_free: bool) -> int:
    row = one(
        conn,
        """SELECT COALESCE(sum(held), 0)::bigint AS sum FROM grants
           WHERE user_id = %s AND (NOT free OR %s)
             AND (expires_at IS NULL OR expires_at > now())""",
        (user_id, with_free),
    )
    return int(row["sum"])


def hold(
    conn: Conn,
    user_id: int,
    model_id: str,
    *,
    free_model: bool,
    price: Price,
    input_tokens: int,
    wanted_output: int,
) -> Hold:
    """Sets credits aside before the request leaves, and says how long the answer may be."""
    controls = one(conn, "SELECT * FROM controls FOR UPDATE")
    user = refresh(conn, user_id)
    if user["blocked"]:
        raise Refusal(403, "account_blocked", "This account is blocked.")
    if controls["paused"]:
        raise Refusal(503, "paused", "Kloster models are paused for now.")

    recent = one(
        conn,
        """SELECT count(*) FILTER (WHERE status = 'open'
                    AND created_at > now() - make_interval(mins => %s)) AS open,
                  count(*) FILTER (WHERE created_at > now() - interval '1 minute') AS minute
           FROM requests WHERE user_id = %s AND created_at > now() - interval '1 hour'""",
        (OPEN_MINUTES, user_id),
    )
    if recent["open"] >= MAX_OPEN or recent["minute"] >= MAX_PER_MINUTE:
        raise Refusal(429, "too_many_requests", "Too many requests at once. Try again in a minute.")

    total, free_total = month_totals(conn)
    grants = _usable(conn, user_id, with_free=free_model)
    own = sum(int(grant["left"]) for grant in grants)
    free_room = max(0, controls["free_limit"] - free_total)
    spent = held = 0
    paid_room = sum(int(grant["left"]) for grant in grants if not grant["free"])
    limit = user["month_limit"]
    if limit is not None:
        spent, held = month_of(conn, user_id)
        paid_room = min(paid_room, max(0, limit - spent - held))
    paid_most = paid_room
    parts: list[tuple[int, int]] = []
    for grant in grants:
        left = int(grant["left"])
        if grant["free"]:
            left = min(left, free_room)
            free_room -= left
        else:
            left = min(left, paid_room)
            paid_room -= left
        if left > 0:
            parts.append((grant["id"], left))
    credits = sum(left for _, left in parts)
    available = min(credits, max(0, controls["total_limit"] - total))

    input_cost = price.cost(input_tokens, 0)
    least = input_cost + price.cost(0, min(wanted_output, LEAST_OUTPUT))
    if available < least:
        if credits >= least:
            raise Refusal(
                503, "month_limit", "Kloster models have reached the limit of this month."
            )
        paid = sum(int(grant["left"]) for grant in grants if not grant["free"])
        if limit is not None and credits - paid_most + paid >= least:
            # A request that still runs holds more than it will cost.
            if held and credits - paid_most + min(paid, max(0, limit - spent)) >= least:
                raise Refusal(429, "credits_held", "Another request is still using the credits.")
            raise Refusal(402, "own_limit", "The limit that you set for this month is reached.")
        if own >= least:
            raise Refusal(
                402, "free_limit", "The free credits for everyone are used up this month."
            )
        if not free_model and not grants:
            raise Refusal(402, "plan_needed", "This model needs a plan or bought credits.")
        if _held(conn, user_id, with_free=free_model) + own >= least:
            raise Refusal(429, "credits_held", "Another request is still using the credits.")
        raise Refusal(402, "credits_used_up", "There are not enough credits for this request.")

    output = wanted_output
    if price.output > 0:
        output = min(output, int((available - input_cost) / price.output))
    amount = min(price.cost(input_tokens, output), available)
    request_id = one(
        conn,
        "INSERT INTO requests (user_id, model, held) VALUES (%s, %s, %s) RETURNING id",
        (user_id, model_id, amount),
    )["id"]
    for grant_id, left in parts:
        part = min(left, amount)
        if part <= 0:
            break
        conn.execute("UPDATE grants SET held = held + %s WHERE id = %s", (part, grant_id))
        conn.execute(
            "INSERT INTO parts (request_id, grant_id, held) VALUES (%s, %s, %s)",
            (request_id, grant_id, part),
        )
        amount -= part
    return Hold(request_id, output)


def _unfinished(conn: Conn, request_id: int) -> Row | None:
    owner = one(conn, "SELECT user_id FROM requests WHERE id = %s", (request_id,))["user_id"]
    conn.execute("SELECT 1 FROM users WHERE id = %s FOR UPDATE", (owner,))
    request = one(conn, "SELECT * FROM requests WHERE id = %s FOR UPDATE", (request_id,))
    return request if request["status"] in ("open", "pending") else None


def _free_hold(conn: Conn, request_id: int) -> None:
    conn.execute(
        """UPDATE grants g SET held = g.held - p.held FROM parts p
           WHERE p.request_id = %s AND g.id = p.grant_id""",
        (request_id,),
    )


def settle(conn: Conn, request_id: int, usage: Usage) -> None:
    """Charges the real cost. Doing it twice changes nothing."""
    request = _unfinished(conn, request_id)
    if request is None:
        return
    _free_hold(conn, request_id)
    left = usage.cost
    parts = conn.execute(
        """SELECT p.grant_id, p.held FROM parts p JOIN grants g ON g.id = p.grant_id
           WHERE p.request_id = %s ORDER BY g.expires_at NULLS LAST, g.id""",
        (request_id,),
    ).fetchall()
    spending = [(part["grant_id"], int(part["held"])) for part in parts]
    # The count of tokens before a request is an estimate. A little more comes from other credits
    # of the same kind; free ones never pay for more than was held.
    spending += [
        (row["id"], int(row["left"])) for row in _usable(conn, request["user_id"], with_free=False)
    ]
    for grant_id, most in spending:
        room = one(
            conn, 'SELECT amount - held - spent AS "left" FROM grants WHERE id = %s', (grant_id,)
        )["left"]
        part = min(left, most, int(room))
        if part <= 0:
            continue
        conn.execute("UPDATE grants SET spent = spent + %s WHERE id = %s", (part, grant_id))
        conn.execute(
            """INSERT INTO parts (request_id, grant_id, held, spent) VALUES (%s, %s, 0, %s)
               ON CONFLICT (request_id, grant_id) DO UPDATE SET spent = parts.spent + %s""",
            (request_id, grant_id, part, part),
        )
        left -= part
    conn.execute(
        """UPDATE requests SET status = 'settled', cost = %s, unpaid = %s, input_tokens = %s,
                  cached_tokens = %s, output_tokens = %s, finished_at = now() WHERE id = %s""",
        (
            usage.cost,
            left,
            usage.input_tokens,
            usage.cached_tokens,
            usage.output_tokens,
            request_id,
        ),
    )
    _note_running_out(conn, request["user_id"], request_id)


def close(conn: Conn, request_id: int, status: str) -> None:
    """Gives the held credits back: the request did not run, or its price never became known."""
    if _unfinished(conn, request_id) is not None:
        _free_hold(conn, request_id)
        conn.execute(
            "UPDATE requests SET status = %s, finished_at = now() WHERE id = %s",
            (status, request_id),
        )


def remember_generation(conn: Conn, request_id: int, generation: str) -> None:
    conn.execute(
        "UPDATE requests SET generation_id = %s WHERE id = %s", (generation[:200], request_id)
    )


def wait_for_price(conn: Conn, request_id: int) -> None:
    conn.execute(
        "UPDATE requests SET status = 'pending' WHERE id = %s AND status = 'open'", (request_id,)
    )


def balance(conn: Conn, user_id: int) -> dict[str, Any]:
    user = refresh(conn, user_id)
    rows = conn.execute(
        """SELECT split_part(source, ':', 1) AS kind, free, amount, spent,
                  amount - held - spent AS "left", expires_at
           FROM grants WHERE user_id = %s AND amount > held + spent
             AND (expires_at IS NULL OR expires_at > now())
           ORDER BY expires_at NULLS LAST, id""",
        (user_id,),
    ).fetchall()
    models = conn.execute(
        f"""SELECT model, count(*) AS requests, sum(cost)::bigint AS cost
            FROM requests WHERE user_id = %s AND status = 'settled' AND created_at >= {THIS_MONTH}
            GROUP BY model ORDER BY cost DESC LIMIT 50""",  # noqa: S608
        (user_id,),
    ).fetchall()
    return {
        "email": user["email"],
        "plan": user["plan"],
        "plan_until": user["plan_until"],
        "credits": {
            "free": sum(int(row["left"]) for row in rows if row["free"]),
            "paid": sum(int(row["left"]) for row in rows if not row["free"]),
            # The part of the paid ones that came from packs.
            "pack": sum(int(row["left"]) for row in rows if row["kind"] == "pack"),
        },
        "limit": {
            "month": user["month_limit"],
            "spent": month_of(conn, user_id)[0],
            "mail": user["mail"],
        },
        "grants": rows,
        "month": models,
    }
