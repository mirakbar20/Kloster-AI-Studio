import httpx
import pytest
from conftest import CHEAP, OWNER, SITE, World
from fastapi.testclient import TestClient
from test_owner import enter
from test_payments import DOLLAR

from kloster_server.app import create_app
from kloster_server.config import Config, ConfigError, load

FROM_SITE = {"Origin": SITE}


def web(world: World, method: str, path: str, **more) -> httpx.Response:
    return world.http.request(method, f"/v1/web{path}", headers=FROM_SITE, **more)


def enter_web(world: World, email: str = "ali@example.com") -> httpx.Response:
    wanted = {"email": email, "language": "ru"}
    assert web(world, "POST", "/sign-in/code", json=wanted).status_code == 204
    code = world.mail.sent[-1][1]
    answer = web(world, "POST", "/sign-in", json={"email": email, "code": code})
    assert answer.status_code == 204, answer.text
    return answer


def name_of(answer: httpx.Response) -> str:
    return str(answer.json()["error"]["name"])


def test_the_cookie_is_closed_to_scripts_and_the_token_is_not_told(world: World) -> None:
    answer = enter_web(world)
    cookie = answer.headers["set-cookie"].lower()
    for part in ("httponly", "samesite=strict", "path=/v1/web", "max-age=2592000"):
        assert part in cookie
    assert "domain=" not in cookie and answer.text == ""
    account = web(world, "GET", "/account")
    assert account.json()["email"] == "ali@example.com"
    assert account.headers["access-control-allow-origin"] == SITE
    assert account.headers["access-control-allow-credentials"] == "true"
    assert account.headers["cache-control"] == "no-store"


def test_a_public_server_sends_the_cookie_only_over_https(world: World) -> None:
    config = Config(
        database_url=world.database_url,
        openrouter_key="x",
        secret="s" * 40,
        owners=frozenset(),
        public=True,
        smtp_host="smtp.example.com",
        site=SITE,
    )
    with TestClient(create_app(config, world.mail), base_url="https://api.kloster.example") as http:
        http.post("/v1/web/sign-in/code", json={"email": "a@example.com"}, headers=FROM_SITE)
        body = {"email": "a@example.com", "code": world.mail.sent[-1][1]}
        answer = http.post("/v1/web/sign-in", json=body, headers=FROM_SITE)
        assert "; secure" in answer.headers["set-cookie"].lower()


@pytest.mark.parametrize("origin", [None, "null", "https://bad.example", f"{SITE}.bad.example"])
def test_other_websites_are_refused(world: World, origin: str | None) -> None:
    enter_web(world)
    headers = {"Origin": origin} if origin else {}
    for method, path in (("GET", "/account"), ("DELETE", "/account"), ("POST", "/sign-out")):
        answer = world.http.request(method, f"/v1/web{path}", headers=headers)
        assert (answer.status_code, name_of(answer)) == (403, "wrong_origin")
        assert "access-control-allow-origin" not in answer.headers
    assert web(world, "GET", "/account").status_code == 200


def test_a_browser_may_ask_only_for_this_part(world: World) -> None:
    ask = {**FROM_SITE, "Access-Control-Request-Method": "DELETE"}
    allowed = world.http.options("/v1/web/account", headers=ask)
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == SITE
    bad = world.http.options("/v1/web/account", headers={**ask, "Origin": "https://bad.example"})
    assert bad.status_code == 400 and "access-control-allow-origin" not in bad.headers
    enter(world)
    for path in ("/v1/account", "/v1/models", "/v1/plans", "/owner"):
        answer = world.http.get(path, headers=FROM_SITE)
        assert "access-control-allow-origin" not in answer.headers


def test_each_session_works_only_in_its_own_place(world: World) -> None:
    enter_web(world)
    token = world.http.cookies["kloster_web"]
    who = {"Authorization": f"Bearer {token}"}
    assert world.ask(who, CHEAP).status_code == 401
    for method, path in (("GET", "/v1/account"), ("DELETE", "/v1/account")):
        assert world.http.request(method, path, headers=who).status_code == 401
    assert world.buy(who, "pack").status_code == 401

    app = world.sign_in()["Authorization"].split()[1]
    world.http.cookies.clear()
    world.http.cookies.set("kloster_web", app)
    assert name_of(web(world, "GET", "/account")) == "signed_out"


def test_an_owner_does_not_reach_the_owners_page_with_it(world: World) -> None:
    enter_web(world, OWNER)
    token = world.http.cookies["kloster_web"]
    world.http.cookies.set("kloster_owner", token)
    assert "Почта владельца" in world.http.get("/owner").text


def test_buying_leads_back_to_the_page_in_its_language(world: World) -> None:
    enter_web(world)
    assert len(web(world, "GET", "/plans").json()["plans"]) == 5
    answer = web(world, "POST", "/checkout", json={"item": "start", "language": "ru"})
    assert answer.json()["url"].startswith("https://test.checkout.dodopayments.com/")
    assert world.dodo.asked[-1]["return_url"] == f"{SITE}/ru/account/"
    assert name_of(web(world, "POST", "/portal", json={})) == "nothing_paid"
    world.notify("payment.succeeded", payment_id=world.dodo.pay())
    account = web(world, "GET", "/account").json()
    assert (account["plan"], account["credits"]["paid"]) == ("start", 3 * DOLLAR)

    again = web(world, "POST", "/checkout", json={"item": "pro"})
    assert name_of(again) == "plan_active"
    web(world, "POST", "/checkout", json={"item": "pack", "language": "//bad.uz"})
    assert world.dodo.asked[-1]["return_url"] == f"{SITE}/account/"
    portal = web(world, "POST", "/portal", json={"language": "uz"})
    assert portal.json()["url"].startswith("https://test.customer.dodopayments.com/")
    assert world.dodo.portals == [f"{SITE}/uz/account/"]
    # The app opens the same pages and does not need a way back.
    world.buy(world.sign_in("vali@example.com"), "pack")
    assert "return_url" not in world.dodo.asked[-1]


def test_signing_out_and_deleting_end_the_session(world: World) -> None:
    enter_web(world)
    token = world.http.cookies["kloster_web"]
    assert web(world, "POST", "/sign-out").status_code == 204
    assert "kloster_web" not in world.http.cookies
    world.http.cookies.set("kloster_web", token)
    assert web(world, "GET", "/account").status_code == 401

    world.http.cookies.clear()
    enter_web(world)
    app = world.sign_in()
    assert web(world, "DELETE", "/account").status_code == 204
    assert "kloster_web" not in world.http.cookies
    assert world.http.get("/v1/account", headers=app).status_code == 401
    assert world.sql("SELECT 1 FROM sessions") == []


def test_a_blocked_person_cannot_delete_the_account(world: World) -> None:
    enter_web(world)
    world.sql("UPDATE users SET blocked = true")
    assert name_of(web(world, "DELETE", "/account")) == "account_blocked"


def test_the_address_of_the_website_is_checked(monkeypatch) -> None:
    for name, value in (("DATABASE_URL", "x"), ("OPENROUTER_API_KEY", "x")):
        monkeypatch.setenv(name, value)
    monkeypatch.setenv("KLOSTER_SECRET", "s" * 40)
    monkeypatch.setenv("KLOSTER_PUBLIC", "0")
    monkeypatch.delenv("KLOSTER_SITE", raising=False)
    assert load().site == ""
    monkeypatch.setenv("KLOSTER_SITE", SITE)
    assert load().site == SITE
    for wrong in (f"{SITE}/", "*", "www.example.com", "ftp://example.com"):
        monkeypatch.setenv("KLOSTER_SITE", wrong)
        with pytest.raises(ConfigError):
            load()
    monkeypatch.setenv("KLOSTER_SITE", "http://www.example.com")
    monkeypatch.setenv("KLOSTER_PUBLIC", "1")
    monkeypatch.setenv("SMTP_HOST", "x")
    monkeypatch.setenv("MAIL_FROM", "x")
    with pytest.raises(ConfigError):
        load()
