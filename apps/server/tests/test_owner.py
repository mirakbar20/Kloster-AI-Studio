import re

from conftest import OWNER, World

SAME = {"Sec-Fetch-Site": "same-origin"}


def enter(world: World) -> None:
    world.http.post("/owner/code", data={"email": OWNER}, headers=SAME)
    code = world.mail.sent[-1][1]
    answer = world.http.post("/owner/sign-in", data={"email": OWNER, "code": code}, headers=SAME)
    assert answer.status_code == 303
    cookie = answer.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie


def test_others_do_not_get_in(world: World) -> None:
    who = world.sign_in(OWNER)
    app_token = who["Authorization"].split()[1]
    world.http.cookies.set("kloster_owner", app_token)
    assert "Почта владельца" in world.http.get("/owner").text
    world.http.cookies.clear()
    world.mail.sent.clear()
    world.http.post("/owner/code", data={"email": "ali@example.com"}, headers=SAME)
    assert world.mail.sent == []
    assert world.http.post("/owner/pause", data={"paused": "true"}, headers=SAME).status_code == 401


def test_owner_sees_costs_and_stops_everything(world: World) -> None:
    who = world.sign_in()
    world.ask(who)
    enter(world)
    text = world.http.get("/owner").text
    assert "ali@example.com" in text and "deepseek/cheap" in text and "$0.0010" in text
    world.http.post("/owner/pause", data={"paused": "true"}, headers=SAME)
    assert world.ask(who).json()["error"]["name"] == "paused"
    world.http.post("/owner/pause", data={"paused": "false"}, headers=SAME)
    assert world.ask(who).status_code == 200


def test_forms_of_other_websites_are_refused(world: World) -> None:
    enter(world)
    for headers in ({"Sec-Fetch-Site": "cross-site"}, {"Origin": "https://bad.example"}, {}):
        answer = world.http.post("/owner/pause", data={"paused": "true"}, headers=headers)
        assert answer.status_code == 403
    assert world.sql("SELECT paused FROM controls")[0]["paused"] is False


def test_limits_credits_plan_and_block(world: World) -> None:
    who = world.sign_in()
    enter(world)
    world.http.post("/owner/limits", data={"free": "20", "total": "300,5"}, headers=SAME)
    limits = world.sql("SELECT free_limit, total_limit FROM controls")[0]
    assert limits == {"free_limit": 20_000_000, "total_limit": 300_500_000}
    wrong = world.http.post("/owner/limits", data={"free": "nan", "total": "1"}, headers=SAME)
    assert wrong.status_code == 400

    person = world.sql("SELECT id FROM users WHERE email = 'ali@example.com'")[0]["id"]
    form = {"action": "credits", "amount": "2", "form_id": "once"}
    for _ in range(2):
        world.http.post(f"/owner/people/{person}", data=form, headers=SAME)
    plan = {"action": "plan", "plan": "ultra", "form_id": "twice"}
    for _ in range(2):
        world.http.post(f"/owner/people/{person}", data=plan, headers=SAME)
    account = world.http.get("/v1/account", headers=who).json()
    assert account["credits"]["paid"] == 352_000_000
    assert account["plan"] == "ultra"

    pack = {"action": "pack", "form_id": "pack"}
    for _ in range(2):
        world.http.post(f"/owner/people/{person}", data=pack, headers=SAME)
    balance = world.http.get("/v1/account", headers=who).json()["credits"]
    assert (balance["paid"], balance["pack"]) == (362_000_000, 10_000_000)
    offer = world.http.get("/v1/plans").json()["pack"]
    assert offer == {"price": 17_000_000, "credits": 10_000}

    world.sql("UPDATE users SET plan_until = now() - interval '1 second' WHERE id = %s", person)
    account = world.http.get("/v1/account", headers=who).json()
    assert account["plan"] == "free" and account["credits"]["paid"] == 362_000_000

    world.http.post(f"/owner/people/{person}", data={"action": "block"}, headers=SAME)
    assert world.ask(who).json()["error"]["name"] == "account_blocked"
    actions = [row["action"] for row in world.sql("SELECT action FROM owner_actions")]
    assert len(actions) == 6


def test_page_escapes_and_loads_nothing_foreign(world: World) -> None:
    enter(world)
    answer = world.http.get("/owner", params={"search": '"><script>alert(1)</script>'})
    assert "<script" not in answer.text
    assert "default-src 'none'" in answer.headers["content-security-policy"]
    assert re.findall(r'(?:src|href)="(http[^"]*)', answer.text) == []
    assert world.http.get("/owner/style.css").status_code == 200
