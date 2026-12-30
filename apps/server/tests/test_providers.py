import asyncio
import base64
import hashlib
import json
import time
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from conftest import SITE, World
from test_deletion import everything

from kloster_server.config import Config, ConfigError, load
from kloster_server.providers import COOKIE, Google, SignInProblem

VERIFIER = "v" * 64
CHALLENGE = base64.urlsafe_b64encode(hashlib.sha256(VERIFIER.encode()).digest())[:-1].decode()
APP = {"port": 50_123, "state": "a" * 64, "challenge": CHALLENGE, "language": "uz"}
WAYS = ("google", "github")


def go(world: World, way: str, **query: object) -> httpx.Response:
    """Walks like a browser does and stops at the first address that is not one of ours."""
    answer = world.http.get(f"/v1/sign-in/with/{way}", params=query)
    while answer.is_redirect:
        place = answer.headers["location"]
        if place.startswith((SITE, "http://127.0.0.1:50123/")):
            break
        answer = world.http.get(place)
    return answer


def result(answer: httpx.Response) -> tuple[str, dict[str, str]]:
    parts = urlsplit(answer.headers["location"])
    query = {key: values[0] for key, values in parse_qs(parts.query).items()}
    return f"{parts.scheme}://{parts.netloc}{parts.path}", query


def account(world: World) -> dict:
    return world.http.get("/v1/web/account", headers={"Origin": SITE}).json()


def change(world: World, code: str, verifier: str = VERIFIER) -> httpx.Response:
    body = {"code": code, "verifier": verifier, "system": "macos"}
    return world.http.post("/v1/sign-in/app", json=body)


@pytest.mark.parametrize("way", WAYS)
def test_the_website_gets_a_new_account(world: World, way: str) -> None:
    answer = go(world, way, language="ru")
    assert result(answer) == (f"{SITE}/ru/account/", {})
    cookies = " ".join(answer.headers.get_list("set-cookie")).lower()
    assert "kloster_web=" in cookies and "samesite=strict" in cookies and "httponly" in cookies
    assert COOKIE not in world.http.cookies
    found = account(world)
    assert (found["email"], found["credits"]["free"]) == ("ali@example.com", 230_000)
    assert world.sql("SELECT language FROM users") == [{"language": "ru"}]
    # The number, the name, and the picture of the person are kept, but no token.
    left = everything(world)
    assert "Ali Valiyev" in left and "somebody" not in left and "-token" not in left


@pytest.mark.parametrize("way", WAYS)
def test_the_app_gets_a_token_for_its_code_once(world: World, way: str) -> None:
    place, query = result(go(world, way, **APP))
    assert place == "http://127.0.0.1:50123/callback"
    assert query["state"] == APP["state"]
    assert "kloster_web" not in world.http.cookies
    assert query["code"] not in everything(world)
    answer = change(world, query["code"])
    who = {"Authorization": f"Bearer {answer.json()['token']}"}
    assert world.account(who)["email"] == "ali@example.com"
    assert world.sql("SELECT kind, system FROM sessions") == [{"kind": "app", "system": "macos"}]
    assert change(world, query["code"]).json()["error"]["name"] == "code_wrong"


def test_a_code_without_its_secret_is_lost(world: World) -> None:
    code = result(go(world, "google", **APP))[1]["code"]
    assert change(world, code, "x" * 64).status_code == 400
    assert change(world, code).status_code == 400
    old = result(go(world, "google", **APP))[1]["code"]
    world.sql("UPDATE app_codes SET created_at = now() - interval '6 minutes'")
    assert change(world, old).status_code == 400
    assert world.sql("SELECT 1 FROM sessions") == []


def test_all_ways_lead_to_one_account_and_one_gift(world: World) -> None:
    who = world.sign_in("ali@example.com")
    world.account(who)
    go(world, "google")
    go(world, "github")
    account(world)
    assert len(world.sql("SELECT id FROM users")) == 1
    assert world.sql("SELECT source FROM grants WHERE source LIKE 'gift:%%'") == [
        {"source": "gift:start"}
    ]
    assert len(world.sql("SELECT 1 FROM identities")) == 2


@pytest.mark.parametrize("way", WAYS)
def test_a_person_keeps_the_account_when_the_email_changes(world: World, way: str) -> None:
    go(world, way)
    world.providers.person["email"] = "new@example.com"
    go(world, way)
    assert account(world)["email"] == "ali@example.com"
    assert len(world.sql("SELECT id FROM users")) == 1


def test_the_new_owner_of_a_mailbox_replaces_the_old_one(world: World) -> None:
    go(world, "google")
    world.providers.person["id"] = 2
    go(world, "google")
    assert world.sql("SELECT subject FROM identities") == [{"subject": "2"}]
    assert len(world.sql("SELECT id FROM users")) == 1


@pytest.mark.parametrize("way", WAYS)
def test_an_unconfirmed_email_opens_nothing(world: World, way: str) -> None:
    world.sign_in("ali@example.com")
    world.sql("DELETE FROM sessions")
    world.providers.person["verified"] = False
    assert result(go(world, way)) == (f"{SITE}/account/", {"sign_in": "unverified"})
    assert result(go(world, way, **APP))[1] == {"error": "unverified", "state": APP["state"]}
    assert world.sql("SELECT 1 FROM sessions") == world.sql("SELECT 1 FROM identities") == []


def test_a_hidden_email_of_github_is_not_an_address(world: World) -> None:
    world.providers.person["email"] = "1+somebody@users.noreply.github.com"
    assert result(go(world, "github"))[1] == {"sign_in": "unverified"}


@pytest.mark.parametrize("way", WAYS)
def test_a_refusal_and_a_broken_provider_are_told(world: World, way: str, caplog) -> None:
    world.providers.refuses = True
    assert result(go(world, way, language="uz")) == (
        f"{SITE}/uz/account/",
        {"sign_in": "cancelled"},
    )
    assert result(go(world, way, **APP))[1]["error"] == "cancelled"
    world.providers.refuses, world.providers.down = False, True
    assert result(go(world, way))[1] == {"sign_in": "failed"}
    assert "secret" not in caplog.text and "ali@" not in caplog.text


@pytest.mark.parametrize(
    "claims",
    [
        {"aud": "another-app"},
        {"iss": "https://bad.example"},
        {"nonce": "another"},
        {"exp": int(time.time()) - 10},
        {"sub": ""},
    ],
)
def test_a_token_for_somebody_else_is_refused(world: World, claims: dict[str, object]) -> None:
    world.providers.claims = claims
    assert result(go(world, "google"))[1] == {"sign_in": "failed"}
    assert world.sql("SELECT 1 FROM users") == []


def test_a_broken_token_is_refused() -> None:
    google, http = Google(Config("", "", "", frozenset(), public=False)), httpx.AsyncClient()
    for token in ({}, {"id_token": "x"}, {"id_token": "a.b.c"}, {"id_token": "a.W10.c"}):
        with pytest.raises(SignInProblem):
            asyncio.run(google.person(http, token, "c", "n"))


def test_only_the_browser_that_started_can_finish(world: World) -> None:
    first = world.http.get("/v1/sign-in/with/google")
    page = world.http.get(first.headers["location"])
    back = page.headers["location"]
    cookie = world.http.cookies[COOKIE]

    def finish(value: str | None, address: str = back) -> dict[str, str]:
        world.http.cookies.clear()
        headers = {"Cookie": f"{COOKIE}={value}"} if value else {}
        return result(world.http.get(address, headers=headers))[1]

    failed = {"sign_in": "failed"}
    assert finish(None) == failed
    assert finish(cookie[:-1] + ("0" if cookie[-1] != "0" else "1")) == failed
    assert finish("x") == finish("x.y") == failed
    assert finish(cookie, back.replace("state=", "state=x")) == failed
    # What was started with one provider does not end at the other.
    assert finish(cookie, back.replace("/google/", "/github/")) == failed
    text = json.loads(base64.urlsafe_b64decode(cookie.split(".")[0]))
    assert not {"verifier", "nonce"} & set(text)
    assert finish(cookie) == {}


def test_the_start_is_checked(world: World) -> None:
    def start(way: str = "google", **more: object) -> int:
        return world.http.get(f"/v1/sign-in/with/{way}", params={**APP, **more}).status_code

    assert start() == 303
    assert start("facebook") == 404
    for wrong in ({"port": 80}, {"port": 70_000}, {"state": "short"}, {"challenge": "x"}):
        assert start(**wrong) == 400
    asked = world.http.get("/v1/sign-in/with/google").headers
    assert (
        "samesite=lax" in asked["set-cookie"].lower() and "httponly" in asked["set-cookie"].lower()
    )
    assert asked["cache-control"] == "no-store"


def test_a_deleted_account_forgets_the_way_in(world: World) -> None:
    go(world, "google")
    account(world)
    world.http.delete("/v1/web/account", headers={"Origin": SITE})
    assert world.sql("SELECT 1 FROM identities") == world.sql("SELECT 1 FROM pictures") == []
    assert "Ali Valiyev" not in everything(world)
    go(world, "google")
    assert account(world)["credits"]["free"] == 0


def test_the_ways_are_told_to_the_website_and_the_app(world: World) -> None:
    ways = {"ways": ["google", "github"], "email": True}
    assert world.http.get("/v1/sign-in/ways").json() == ways
    assert world.http.get("/v1/web/sign-in/ways", headers={"Origin": SITE}).json() == ways


def test_settings_have_to_be_whole(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("DATABASE_URL", "OPENROUTER_API_KEY"):
        monkeypatch.setenv(name, "x")
    monkeypatch.setenv("KLOSTER_SECRET", "s" * 40)
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "id")
    with pytest.raises(ConfigError):
        load()
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "hidden")
    with pytest.raises(ConfigError):
        load()
    for wrong in ("api.example.com", "https://api.example.com/"):
        monkeypatch.setenv("KLOSTER_ADDRESS", wrong)
        with pytest.raises(ConfigError):
            load()
    monkeypatch.setenv("KLOSTER_ADDRESS", "https://api.example.com")
    config = load()
    assert config.google_client == "id" and "hidden" not in repr(config)
