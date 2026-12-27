from datetime import UTC, datetime, timedelta

import pytest
from conftest import CHEAP, OWNER, World
from test_owner import enter
from test_payments import DOLLAR
from test_web import enter_web, name_of, web

from kloster_server import accounts

EDGE = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0"
)
IPHONE = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1"
)


def add(world: World, email: str, when: datetime, cost: int, model="a/b", status="settled") -> None:
    world.sql(
        """INSERT INTO requests (user_id, model, status, held, cost, unpaid, created_at)
           SELECT id, %s, %s, 0, %s, %s, %s FROM users WHERE email = %s""",
        *(model, status, cost, cost, when, email),
    )


def test_use_is_counted_by_the_days_of_the_person(world: World) -> None:
    enter_web(world)
    world.sign_in("vali@example.com")
    midnight = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    evening = midnight - timedelta(hours=2)
    add(world, "ali@example.com", evening, 1_500)
    add(world, "ali@example.com", evening, 500)
    add(world, "ali@example.com", evening, 9_000, model="c/d")
    add(world, "ali@example.com", evening, 0, status="released")
    add(world, "ali@example.com", midnight - timedelta(days=20), 7)
    add(world, "vali@example.com", evening, 40_000)

    week = web(world, "GET", "/usage?days=7").json()
    yesterday = str(evening.date())
    assert week["rows"] == [
        {"day": yesterday, "model": "c/d", "requests": 1, "cost": 9_000},
        {"day": yesterday, "model": "a/b", "requests": 2, "cost": 2_000},
    ]
    # In Tashkent it was already the next day.
    there = web(world, "GET", "/usage?days=7&offset=300").json()
    assert {row["day"] for row in there["rows"]} == {str(midnight.date())}
    assert len(web(world, "GET", "/usage?days=30").json()["rows"]) == 3


@pytest.mark.parametrize(
    "path",
    [
        "/usage?days=8",
        "/usage?offset=5000",
        "/usage?days=x",
        "/requests?before=2026-12-01T00:00:00",
    ],
)
def test_wrong_questions_are_refused(world: World, path: str) -> None:
    enter_web(world)
    answer = web(world, "GET", path)
    assert (answer.status_code, name_of(answer)) == (400, "request_invalid")


def test_requests_come_in_pages_and_only_the_own_ones(world: World) -> None:
    enter_web(world)
    world.sign_in("vali@example.com")
    start = datetime.now(UTC) - timedelta(days=1)
    for step in range(60):
        add(world, "ali@example.com", start + timedelta(seconds=step), step)
    add(world, "ali@example.com", start, 0, status="released")
    add(world, "vali@example.com", start, 1)

    first = web(world, "GET", "/requests").json()
    assert [row["cost"] for row in first["rows"]] == list(range(59, 9, -1)) and first["more"]
    assert "id" not in first["rows"][0] and "generation_id" not in first["rows"][0]
    before = first["rows"][-1]["created_at"].replace("+", "%2B")
    rest = web(world, "GET", f"/requests?before={before}").json()
    assert [row["cost"] for row in rest["rows"]] == list(range(9, -1, -1)) and not rest["more"]


def test_a_real_request_appears(world: World) -> None:
    enter_web(world)
    assert world.ask(world.sign_in(), CHEAP).status_code == 200
    cost = world.settled()[0]["cost"]
    row = web(world, "GET", "/requests").json()["rows"][0]
    assert (row["model"], row["cost"], row["counting"]) == (CHEAP, cost, False)
    assert row["input_tokens"] and row["output_tokens"]


def test_payments_and_credits_are_listed_without_numbers_of_the_shop(world: World) -> None:
    enter_web(world)
    web(world, "GET", "/account")
    web(world, "POST", "/checkout", json={"item": "start"})
    payment = world.dodo.pay()
    world.notify("payment.succeeded", payment_id=payment)
    answer = web(world, "GET", "/money")
    assert payment not in answer.text and "cus_" not in answer.text and "sub_" not in answer.text
    money = answer.json()
    assert [(row["item"], row["status"]) for row in money["payments"]] == [("start", "paid")]
    kinds = [(row["kind"], row["plan"], row["left"], row["ended"]) for row in money["credits"]]
    assert kinds == [("plan", "start", 3 * DOLLAR, False), ("gift", None, 200_000, False)]


def test_devices_are_listed_and_signed_out(world: World) -> None:
    world.http.headers["user-agent"] = EDGE
    try:
        enter_web(world)
    finally:
        del world.http.headers["user-agent"]
    app = world.sign_in()
    other = world.sign_in("vali@example.com")
    world.sql("UPDATE sessions SET last_day = CURRENT_DATE - 9 WHERE kind = 'app'")

    listed = web(world, "GET", "/devices")
    here, there = listed.json()["devices"]
    assert (here["kind"], here["system"], here["browser"]) == ("web", "windows", "edge")
    assert here["current"] and there["kind"] == "app" and not there["current"]
    assert "token" not in listed.text
    assert world.http.get("/v1/account", headers=app).status_code == 200
    assert web(world, "GET", "/devices").json()["devices"][1]["last_day"] > there["last_day"]

    foreign = world.sql(
        """SELECT s.name FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE u.email = 'vali@example.com'"""
    )[0]["name"]
    for name in (foreign, there["name"], there["name"]):
        assert web(world, "DELETE", f"/devices/{name}").status_code == 204
    assert world.http.get("/v1/account", headers=app).status_code == 401
    assert world.http.get("/v1/account", headers=other).status_code == 200

    again = world.sign_in()
    assert web(world, "DELETE", "/devices").status_code == 204
    assert world.http.get("/v1/account", headers=again).status_code == 401
    assert world.http.get("/v1/account", headers=other).status_code == 200
    assert len(web(world, "GET", "/devices").json()["devices"]) == 1


def test_the_session_of_the_owners_page_is_not_a_device(world: World) -> None:
    enter(world)
    enter_web(world, OWNER)
    assert [row["kind"] for row in web(world, "GET", "/devices").json()["devices"]] == ["web"]
    web(world, "DELETE", "/devices")
    assert "Почта владельца" not in world.http.get("/owner").text


def test_everything_needs_a_session_and_the_own_website(world: World) -> None:
    for method, path in (
        ("GET", "/usage"),
        ("GET", "/requests"),
        ("GET", "/money"),
        ("GET", "/devices"),
        ("DELETE", "/devices"),
        ("DELETE", "/devices/6f1c1f0e-0000-4000-8000-000000000000"),
    ):
        assert web(world, method, path).status_code == 401
        assert world.http.request(method, f"/v1/web{path}").status_code == 403


@pytest.mark.parametrize(
    ("system", "browser", "found"),
    [
        ("windows", "KlosterAIStudio/0.2.3", ("windows", "")),
        ("<script>", "", ("", "")),
        ("", EDGE, ("windows", "edge")),
        ("", IPHONE, ("ios", "safari")),
        ("", "curl/8", ("", "")),
    ],
)
def test_only_known_words_describe_a_device(system: str, browser: str, found: tuple) -> None:
    assert accounts.device_of(system, browser) == found
