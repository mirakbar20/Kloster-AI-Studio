"""A server without a key for models: people can sign in, and nothing else is there (ADR-0032)."""

from collections.abc import Iterator

import pytest
from conftest import OWNER, SITE, Running, World

from kloster_server.config import ConfigError, load

NEEDED = {"DATABASE_URL": "x", "KLOSTER_SECRET": "s" * 40}
ORIGIN = {"Origin": SITE}


@pytest.fixture
def small(world: World) -> Iterator[World]:
    """The same database, but no models. The world around it cleans up."""
    providers = Running(world.providers.app)
    small = World(world.database_url, world.fake, "", provider_url=providers.url, models=False)
    yield small
    small.http.close()
    small.running.stop()
    providers.stop()


def test_an_account_has_nothing_about_models(small: World) -> None:
    who = small.sign_in()
    found = small.account(who)
    assert (found["email"], found["models"], found["payments"]) == ("ali@example.com", False, False)
    assert small.sql("SELECT 1 FROM grants") == []
    for path in ("/v1/plans", "/v1/models"):
        assert small.http.get(path).status_code == 404
    for path in ("/v1/chat/completions", "/v1/checkout", "/v1/portal", "/v1/payments/dodo"):
        assert small.http.post(path, json={}, headers=who).status_code == 404
    assert small.http.delete("/v1/account", headers=who).status_code == 204
    assert small.http.get("/v1/account", headers=who).status_code == 401
    # Only free credits are a reason to remember a deleted mailbox.
    assert small.sql("SELECT 1 FROM deleted_mailboxes") == []


def test_the_website_shows_the_account_and_its_devices(small: World) -> None:
    answer = small.http.get("/v1/sign-in/with/google")
    while answer.is_redirect and not answer.headers["location"].startswith(SITE):
        answer = small.http.get(answer.headers["location"])
    assert small.http.get("/v1/web/account", headers=ORIGIN).json()["models"] is False
    devices = small.http.get("/v1/web/devices", headers=ORIGIN).json()["devices"]
    assert [device["current"] for device in devices] == [True]
    for path in ("plans", "usage", "requests", "money"):
        assert small.http.get(f"/v1/web/{path}", headers=ORIGIN).status_code == 404
    for path in ("settings", "checkout", "portal"):
        answer = small.http.post(f"/v1/web/{path}", json={}, headers=ORIGIN)
        assert answer.status_code == 404
    assert small.http.delete("/v1/web/account", headers=ORIGIN).status_code == 204
    assert small.http.get("/v1/web/account", headers=ORIGIN).status_code == 401


def test_the_gift_waits_until_there_are_models(small: World, world: World) -> None:
    who = small.sign_in()
    small.account(who)
    assert world.account(who)["credits"]["free"] == 230_000
    assert world.account(who)["credits"]["free"] == 230_000


def test_the_owner_sees_people_and_no_money(small: World) -> None:
    small.sign_in()
    same = {"Sec-Fetch-Site": "same-origin"}
    small.http.post("/owner/code", data={"email": OWNER}, headers=same)
    code = small.mail.sent[-1][1]
    small.http.post("/owner/sign-in", data={"email": OWNER, "code": code}, headers=same)
    page = small.http.get("/owner").text
    assert "ali@example.com" in page and "Удалить навсегда" in page and "Заблокировать" in page
    for word in ("OpenRouter", "Пополнить", "Последние оплаты", "Остановить всё", "Потратил"):
        assert word not in page


def settings(monkeypatch: pytest.MonkeyPatch, **values: str) -> None:
    for name, value in (NEEDED | values).items():
        monkeypatch.setenv(name, value)


def test_a_public_server_needs_a_way_to_sign_in(monkeypatch: pytest.MonkeyPatch) -> None:
    settings(monkeypatch, KLOSTER_PUBLIC="1", KLOSTER_ADDRESS="https://api.example.com")
    with pytest.raises(ConfigError, match="way to sign in"):
        load()
    settings(monkeypatch, GITHUB_CLIENT_ID="id", GITHUB_CLIENT_SECRET="x")
    config = load()
    assert not config.models and not config.codes
    settings(monkeypatch, OPENROUTER_API_KEY="x")
    with pytest.raises(ConfigError, match="with models"):
        load()
    settings(monkeypatch, SMTP_HOST="smtp.example.com")
    with pytest.raises(ConfigError, match="MAIL_FROM"):
        load()
    settings(monkeypatch, MAIL_FROM="code@example.com")
    assert load().models and load().codes


def test_nothing_is_sold_without_models(monkeypatch: pytest.MonkeyPatch) -> None:
    settings(monkeypatch, DODO_API_KEY="x")
    with pytest.raises(ConfigError, match="nothing to sell"):
        load()


def test_without_mail_no_code_is_promised(world: World) -> None:
    quiet = World(world.database_url, world.fake, "", models=False, public=True, dodo_key="")
    answer = quiet.http.get("/v1/sign-in/ways").json()
    assert answer == {"ways": [], "email": False}
    refused = quiet.http.post("/v1/sign-in/code", json={"email": "ali@example.com"})
    assert refused.json()["error"]["name"] == "way_unknown"
    assert quiet.mail.sent == [] and quiet.sql("SELECT 1 FROM login_codes") == []
    quiet.http.close()
    quiet.running.stop()
