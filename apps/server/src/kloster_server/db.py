from collections.abc import Iterator
from contextlib import contextmanager
from importlib import resources
from typing import Any

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

Row = dict[str, Any]
Conn = Connection[Row]


class Database:
    def __init__(self, url: str, sleeps: bool = False) -> None:
        kwargs: dict[str, Any] = {"row_factory": dict_row}
        if sleeps:
            # Such a host has many small servers that share connections through PgBouncer. It gives
            # out another connection for each transaction, so nothing may be prepared on one.
            kwargs["prepare_threshold"] = None
        self._pool: ConnectionPool[Conn] = ConnectionPool(
            url,
            min_size=0 if sleeps else 1,
            max_size=4 if sleeps else 10,
            open=False,
            # Connections die when the database restarts, so each is tried before use.
            check=ConnectionPool.check_connection,
            kwargs=kwargs,
        )

    def open(self) -> None:
        self._pool.open(wait=True, timeout=15)
        self._migrate()

    def close(self) -> None:
        self._pool.close()

    @contextmanager
    def transaction(self) -> Iterator[Conn]:
        with self._pool.connection() as conn, conn.transaction():
            yield conn

    def _migrate(self) -> None:
        files = sorted(
            (item for item in resources.files(__package__).joinpath("migrations").iterdir()),
            key=lambda item: item.name,
        )
        with self.transaction() as conn:
            conn.execute("SELECT pg_advisory_xact_lock(727274)")
            conn.execute("CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY)")
            done = {row["name"] for row in conn.execute("SELECT name FROM migrations")}
            for item in files:
                if item.name.endswith(".sql") and item.name not in done:
                    conn.execute(item.read_bytes())
                    conn.execute("INSERT INTO migrations VALUES (%s)", (item.name,))
