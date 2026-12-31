import runpy
from pathlib import Path

import pytest
from conftest import SITE, World
from fastapi.testclient import TestClient

from kloster_server.config import ConfigError
from kloster_server.vercel import hosted

CRON = "c" * 40
SETTINGS = {
    "KLOSTER_SECRET": "s" * 40,
    "CRON_SECRET": CRON,
    "KLOSTER_OWNERS": "owner@example.com",
    "KLOSTER_SITE": SITE,
    "KLOSTER_ADDRESS": "https://api.kloster.example",
    "GOOGLE_CLIENT_ID": "google-client",
    "GOOGLE_CLIENT_SECRET": "google-secret",
}


@pytest.fixture
def on_vercel(world: World, monkeypatch: pytest.MonkeyPatch) -> World:
    # Both are changed by the server itself. Setting them here puts them back after the test.
    monkeypatch.setenv("KLOSTER_PUBLIC", "0")
    monkeypatch.setenv("KLOSTER_ADDRESS_HEADER", "")
    for name in ("OPENROUTER_API_KEY", "DODO_API_KEY", "SMTP_HOST"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("DATABASE_URL", world.database_url)
    for name, value in SETTINGS.items():
        monkeypatch.setenv(name, value)
    return world


def test_it_starts_from_its_file_with_accounts_only(on_vercel: World) -> None:
    app = runpy.run_path(str(Path(__file__).parents[1] / "index.py"))["app"]
    with TestClient(app, base_url=SETTINGS["KLOSTER_ADDRESS"]) as http:
        assert http.get("/health").json() == {"ok": True}
        assert http.get("/v1/models").status_code == 404
        ways = http.get("/v1/sign-in/ways").json()
        assert "google" in str(ways) and "github" not in str(ways)
        away = http.get("/v1/sign-in/with/google", follow_redirects=False)
        assert away.headers["location"].startswith("https://accounts.google.com/")
        assert "; secure" in away.headers["set-cookie"].lower()


def test_old_records_go_at_the_start_and_with_the_daily_call(on_vercel: World) -> None:
    def old_code() -> None:
        on_vercel.sql("DELETE FROM login_codes")
        on_vercel.sql(
            """INSERT INTO login_codes (email, mailbox, address, code_hash, created_at)
               VALUES ('a@example.com', 'a@example.com', '', '', now() - interval '13 hours')"""
        )

    def left() -> int:
        return len(on_vercel.sql("SELECT id FROM login_codes"))

    old_code()
    with TestClient(hosted()) as http:
        assert left() == 0
        old_code()
        for headers in ({}, {"Authorization": "Bearer wrong"}, {"Authorization": "Bearer ц"}):
            sent = {name: value.encode() for name, value in headers.items()}
            assert http.get("/v1/tidy", headers=sent).status_code == 401
        assert left() == 1
        answer = http.get("/v1/tidy", headers={"Authorization": f"Bearer {CRON}"})
        assert answer.status_code == 204 and left() == 0


def test_the_limit_of_codes_sees_the_visitor(on_vercel: World) -> None:
    with TestClient(hosted(), base_url=SETTINGS["KLOSTER_ADDRESS"]) as http:
        headers = {
            "X-Vercel-Forwarded-For": "203.0.113.7",
            "X-Forwarded-For": "198.51.100.1",
            "Sec-Fetch-Site": "same-origin",
        }
        http.post("/owner/code", data={"email": "owner@example.com"}, headers=headers)
    rows = on_vercel.sql("SELECT address FROM login_codes")
    assert [row["address"] for row in rows] == ["203.0.113.7"]


def test_nothing_is_prepared_on_a_shared_connection(on_vercel: World) -> None:
    with TestClient(hosted()) as http:
        for _ in range(8):
            assert http.get("/health").status_code == 200
        with http.app.state.database.transaction() as conn:
            assert conn.prepare_threshold is None
            assert conn.execute("SELECT 1 FROM pg_prepared_statements").fetchall() == []


@pytest.mark.parametrize(
    ("name", "value"),
    [("OPENROUTER_API_KEY", "x"), ("CRON_SECRET", ""), ("CRON_SECRET", "short")],
)
def test_it_does_not_start_with_wrong_settings(
    on_vercel: World, monkeypatch: pytest.MonkeyPatch, name: str, value: str
) -> None:
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("MAIL_FROM", "code@example.com")
    monkeypatch.setenv(name, value)
    with pytest.raises(ConfigError):
        hosted()


def test_an_ended_sign_in_goes_without_another_one(world: World) -> None:
    world.sign_in()
    world.forget_old()
    assert len(world.sql("SELECT 1 AS one FROM sessions")) == 1
    world.sql("UPDATE sessions SET expires_at = now() - interval '1 second'")
    world.forget_old()
    assert world.sql("SELECT 1 AS one FROM sessions") == []
