"""Emails that say that credits, or the limit a person set, are almost used up."""

import logging
import smtplib

from . import credits
from .db import Conn, Database
from .mail import Mailer

log = logging.getLogger("kloster")
MAX_TRIES = 5
MOST_AT_ONCE = 50


def save_settings(
    conn: Conn, user_id: int, month_limit: int | None, mail: bool, language: str
) -> None:
    conn.execute(
        "UPDATE users SET month_limit = %s, mail = %s, language = %s WHERE id = %s",
        (month_limit, mail, language, user_id),
    )


def _send_next(database: Database, sender: Mailer) -> bool:
    """Sends one email. Returns whether to go on. The row stays locked meanwhile, so that a second
    server does not send it too."""
    with database.transaction() as conn:
        row = conn.execute(
            """SELECT n.id, n.user_id, n.kind, n.about, u.email, u.language
               FROM notices n JOIN users u ON u.id = n.user_id
               WHERE n.sent_at IS NULL AND n.tries < %s AND n.created_at > now() - interval '1 day'
                 AND u.mail AND u.deleted_at IS NULL
               ORDER BY n.tries, n.id LIMIT 1 FOR UPDATE OF n SKIP LOCKED""",
            (MAX_TRIES,),
        ).fetchone()
        if row is None:
            return False
        now = credits.running_out(conn, row["user_id"]).get(row["kind"])
        if now is None or now.about != row["about"]:
            # Credits were bought or the limit was changed in the meantime.
            conn.execute("DELETE FROM notices WHERE id = %s", (row["id"],))
            return True
        try:
            sender.send_notice(row["email"], row["kind"], now.left, row["language"])
        except (OSError, smtplib.SMTPException) as error:
            log.error("The mail server failed: %s", type(error).__name__)
            conn.execute("UPDATE notices SET tries = tries + 1 WHERE id = %s", (row["id"],))
            return False
        conn.execute("UPDATE notices SET sent_at = now() WHERE id = %s", (row["id"],))
        return True


def send_waiting(database: Database, sender: Mailer) -> None:
    for _ in range(MOST_AT_ONCE):
        if not _send_next(database, sender):
            return
