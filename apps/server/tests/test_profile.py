import asyncio
import base64

import httpx
import pytest
from conftest import PICTURE, SITE, World
from test_providers import APP, WAYS, go, result

from kloster_server.config import Config
from kloster_server.errors import Refusal
from kloster_server.profile import (
    NAME_LENGTH,
    PICTURE_BYTES,
    clean_name,
    fetch_picture,
    kind_of,
    picture_address,
)
from kloster_server.profile import disconnect as take_off

FROM_SITE = {"Origin": SITE}
SHOWN = f"data:image/png;base64,{base64.b64encode(PICTURE).decode()}"


def web(world: World, method: str, path: str, **more) -> httpx.Response:
    return world.http.request(method, f"/v1/web{path}", headers=FROM_SITE, **more)


def profile(world: World) -> dict:
    return web(world, "GET", "/profile").json()


def enter(world: World, email: str) -> None:
    web(world, "POST", "/sign-in/code", json={"email": email})
    body = {"email": email, "code": world.mail.sent[-1][1]}
    assert web(world, "POST", "/sign-in", json=body).status_code == 204


def connect(world: World, way: str) -> tuple[str, dict[str, str]]:
    """Presses "Connect" and walks to the company and back."""
    answer = web(world, "POST", f"/ways/{way}", json={"language": "ru"})
    assert answer.status_code == 200, answer.text
    answer = world.http.get(answer.json()["url"])
    answer = world.http.get(answer.headers["location"])
    # The person goes on where the button was.
    assert answer.headers["location"].endswith("#profile")
    return result(answer)


@pytest.mark.parametrize("way", WAYS)
def test_name_and_picture_come_once(world: World, way: str) -> None:
    go(world, way)
    found = profile(world)
    assert (found["name"], found["picture"], found["ways"]) == ("Ali Valiyev", SHOWN, [way])
    assert found["since"]

    assert web(world, "POST", "/profile", json={"name": " Ali \n V. "}).status_code == 204
    assert web(world, "DELETE", "/profile/picture").status_code == 204
    go(world, way)
    found = profile(world)
    assert (found["name"], found["picture"]) == ("Ali V.", None)
    assert world.providers.pictures == 1


def test_github_without_a_name_gives_the_name_of_the_account(world: World) -> None:
    world.providers.name = None
    go(world, "github")
    assert profile(world)["name"] == "somebody"


def test_the_app_brings_them_too(world: World) -> None:
    go(world, "google", **APP)
    assert world.sql("SELECT name FROM users") == [{"name": "Ali Valiyev"}]
    assert world.sql("SELECT kind FROM pictures") == [{"kind": "png"}]


@pytest.mark.parametrize("image", [b"", b"<svg onload=x>", PICTURE + b"x" * PICTURE_BYTES])
def test_a_bad_picture_does_not_stop_signing_in(world: World, image: bytes) -> None:
    world.providers.image = image
    go(world, "google")
    assert (profile(world)["name"], profile(world)["picture"]) == ("Ali Valiyev", None)


def test_only_pictures_of_both_companies_are_fetched() -> None:
    google = "https://lh3.googleusercontent.com/a/x"
    assert picture_address(f"{google}=s96-c") == f"{google}=s256-c"
    hub = "https://avatars.githubusercontent.com/u/1"
    assert picture_address(f"{hub}?v=4") == f"{hub}?s=256"
    for wrong in (
        "http://lh3.googleusercontent.com/a",
        "https://lh3.googleusercontent.com:8080/a",
        "https://x@avatars.githubusercontent.com/a",
        "https://lh3.googleusercontent.com.bad.example/a",
        "https://169.254.169.254/latest",
        "file:///etc/passwd",
        "https://[bad",
        "",
    ):
        assert picture_address(wrong) == ""


def test_a_picture_that_leads_elsewhere_is_left() -> None:
    def answer(request: httpx.Request) -> httpx.Response:
        return httpx.Response(302, headers={"Location": "http://127.0.0.1/secret"})

    async def fetch() -> object:
        async with httpx.AsyncClient(transport=httpx.MockTransport(answer)) as http:
            return await fetch_picture(http, "https://avatars.githubusercontent.com/u/1")

    assert asyncio.run(fetch()) is None


def test_names_and_pictures_are_checked() -> None:
    assert clean_name("  Оʻtkir\x00\n 李  ") == "Оʻtkir 李"
    assert len(clean_name("я" * 500)) == NAME_LENGTH
    assert clean_name("\ud800") == ""
    heads = {"png": PICTURE, "jpeg": b"\xff\xd8\xff\xe0", "gif": b"GIF89a", "webp": b"RIFF1234WEBP"}
    assert {name: kind_of(head) for name, head in heads.items()} == {name: name for name in heads}
    assert kind_of(b"<svg>") is None


def test_a_signed_in_person_connects_another_email(world: World) -> None:
    enter(world, "vera@example.com")
    assert connect(world, "github") == (f"{SITE}/ru/account/", {})
    assert profile(world)["ways"] == ["github"] and profile(world)["name"] == "Ali Valiyev"
    assert world.sql("SELECT email FROM users") == [{"email": "vera@example.com"}]
    web(world, "POST", "/sign-out")
    go(world, "github")
    assert web(world, "GET", "/account").json()["email"] == "vera@example.com"


def test_a_way_of_another_account_stays_there(world: World) -> None:
    go(world, "google")
    enter(world, "vera@example.com")
    assert connect(world, "google")[1] == {"sign_in": "taken"}
    assert profile(world)["ways"] == []
    # The account keeps its own session.
    assert web(world, "GET", "/account").json()["email"] == "vera@example.com"


def test_connecting_needs_the_session_until_the_end(world: World) -> None:
    assert web(world, "POST", "/ways/google", json={}).status_code == 401
    other = world.http.post(
        "/v1/web/ways/google", json={}, headers={"Origin": "https://bad.example"}
    )
    assert other.status_code == 403
    enter(world, "vera@example.com")
    assert web(world, "POST", "/ways/facebook", json={}).status_code == 404
    page = web(world, "POST", "/ways/google", json={}).json()["url"]
    back = world.http.get(page).headers["location"]
    world.sql("DELETE FROM sessions")
    assert result(world.http.get(back))[1] == {"sign_in": "failed"}
    assert world.sql("SELECT 1 FROM identities") == []


def test_another_browser_cannot_finish_connecting(world: World) -> None:
    enter(world, "vera@example.com")
    page = web(world, "POST", "/ways/google", json={}).json()["url"]
    back = world.http.get(page).headers["location"]
    assert result(httpx.get(f"{world.running.url}{httpx.URL(back).raw_path.decode()}"))[1] == {
        "sign_in": "failed"
    }
    assert world.sql("SELECT 1 FROM identities") == []


def test_a_way_can_be_taken_off(world: World) -> None:
    go(world, "google")
    assert web(world, "DELETE", "/ways/google").status_code == 204
    assert profile(world)["ways"] == []


def test_the_last_way_in_stays(world: World) -> None:
    go(world, "google")
    user_id = world.sql("SELECT id FROM users")[0]["id"]
    # A public server without mail: nobody can sign in with a code.
    config = Config("", "", "", frozenset(), public=True, google_client="x", github_client="x")

    def disconnect() -> None:
        with world.database.transaction() as conn:
            take_off(conn, config, user_id, "google")

    with pytest.raises(Refusal) as refused:
        disconnect()
    assert (refused.value.status, refused.value.name) == (409, "last_way")
    assert profile(world)["ways"] == ["google"]
    connect(world, "github")
    disconnect()
    assert profile(world)["ways"] == ["github"]


def test_a_person_takes_a_copy_of_the_data(world: World) -> None:
    go(world, "google")
    web(world, "GET", "/account")
    found = web(world, "GET", "/data").json()
    assert found["account"]["email"] == "ali@example.com"
    assert (found["account"]["name"], found["picture"]) == ("Ali Valiyev", SHOWN)
    assert [way["number"] for way in found["ways"]] == ["1"]
    assert len(found["devices"]) == 1 and found["credits"] and found["requests"] == []
    assert "hash" not in web(world, "GET", "/data").text
    web(world, "POST", "/sign-out")
    for path in ("/data", "/profile"):
        assert web(world, "GET", path).status_code == 401


def test_the_app_gets_the_name_and_the_picture(world: World) -> None:
    app = world.sign_in()
    shown = world.http.get("/v1/profile", headers=app)
    assert shown.json() == {"name": "", "picture": None}

    go(world, "google")
    shown = world.http.get("/v1/profile", headers=app)
    assert shown.json() == {"name": "Ali Valiyev", "picture": SHOWN}

    # The cookie of the website opens nothing here, and neither does no token.
    assert world.http.get("/v1/profile").status_code == 401
