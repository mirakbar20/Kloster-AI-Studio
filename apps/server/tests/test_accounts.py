from pathlib import Path

import psycopg
from conftest import World
from fastapi import Request

from kloster_server.accounts import address_of, mailbox_of


def name(answer) -> str:
    return answer.json()["error"]["name"]


def test_sign_in_and_out(world: World) -> None:
    who = world.sign_in("Ali@Example.com")
    account = world.http.get("/v1/account", headers=who).json()
    assert account["email"] == "ali@example.com"
    assert account["credits"] == {"free": 230_000, "paid": 0, "pack": 0}
    assert world.http.post("/v1/sign-out", headers=who).status_code == 204
    assert world.http.get("/v1/account", headers=who).status_code == 401


def test_a_code_works_once(world: World) -> None:
    world.sign_in()
    body = {"email": "ali@example.com", "code": world.mail.sent[-1][1]}
    assert name(world.http.post("/v1/sign-in", json=body)) == "code_wrong"


def test_five_wrong_codes_end_the_right_one(world: World) -> None:
    world.http.post("/v1/sign-in/code", json={"email": "ali@example.com"})
    code = world.mail.sent[-1][1]
    wrong = f"{(int(code) + 1) % 1_000_000:06d}"
    for value in [wrong] * 5 + [code]:
        body = {"email": "ali@example.com", "code": value}
        assert world.http.post("/v1/sign-in", json=body).status_code == 400


def test_old_code_does_not_work(world: World) -> None:
    world.http.post("/v1/sign-in/code", json={"email": "ali@example.com"})
    world.sql("UPDATE login_codes SET created_at = now() - interval '11 minutes'")
    body = {"email": "ali@example.com", "code": world.mail.sent[-1][1]}
    assert name(world.http.post("/v1/sign-in", json=body)) == "code_wrong"


def test_codes_are_limited(world: World) -> None:
    answers = [
        world.http.post("/v1/sign-in/code", json={"email": f"ali+{number}@example.com"})
        for number in range(4)
    ]
    assert [answer.status_code for answer in answers] == [204, 204, 204, 429]


def test_a_second_address_of_a_mailbox_gets_no_free_credits(world: World) -> None:
    world.sign_in("ali.v@gmail.com")
    second = world.sign_in("al.iv+2@gmail.com")
    account = world.http.get("/v1/account", headers=second).json()
    assert account["email"] == "al.iv+2@gmail.com"
    assert account["credits"]["free"] == 0


def test_secrets_are_not_stored(world: World) -> None:
    who = world.sign_in()
    stored = str(world.sql("SELECT * FROM sessions") + world.sql("SELECT * FROM login_codes"))
    assert who["Authorization"].split()[1] not in stored
    assert world.mail.sent[-1][1] not in [
        row["code_hash"] for row in world.sql("SELECT code_hash FROM login_codes")
    ]


def test_wrong_addresses(world: World) -> None:
    for email in ("ali", "a b@example.com", "ali@example.com\nBcc: x@example.com", "<a>@b.uz"):
        assert world.http.post("/v1/sign-in/code", json={"email": email}).status_code == 400
    assert world.mail.sent == []


def test_mailboxes() -> None:
    assert mailbox_of("a.b+c@googlemail.com") == "ab@gmail.com"
    assert mailbox_of("a.b+c@mail.ru") == "a.b@mail.ru"


def _asked(headers: dict[str, str]) -> Request:
    return Request(
        {
            "type": "http",
            "headers": [(name.lower().encode(), value.encode()) for name, value in headers.items()],
            "client": ("10.0.0.1", 1),
        }
    )


def test_the_address_comes_only_from_the_header_of_the_proxy() -> None:
    proxy = "CF-Connecting-IP"
    invented = {"X-Forwarded-For": "1.1.1.1"}
    assert address_of(_asked({**invented, proxy: "203.0.113.7"}), proxy) == "203.0.113.7"
    assert address_of(_asked(invented), proxy) == "10.0.0.1"
    assert address_of(_asked({proxy: "not an address"}), proxy) == "10.0.0.1"
    # A server without a proxy does not listen to the header at all.
    assert address_of(_asked({proxy: "203.0.113.7"}), "") == "10.0.0.1"


def test_a_home_with_ipv6_counts_as_one_address() -> None:
    proxy = "CF-Connecting-IP"
    first = address_of(_asked({proxy: "2001:db8:1:2::1"}), proxy)
    assert first == address_of(_asked({proxy: "2001:db8:1:2:ffff::9"}), proxy)
    assert first != address_of(_asked({proxy: "2001:db8:1:3::1"}), proxy)


def test_the_guide_deletes_an_account_and_leaves_the_others(world: World) -> None:
    guide = (Path(__file__).parents[1] / "DEPLOY.md").read_text(encoding="utf-8")
    script = guide.split("```sql\n")[1].split("```")[0]
    world.sign_in("ali@example.com")
    world.sign_in("vali@example.com")
    world.sql(
        "INSERT INTO owner_actions (owner, action) VALUES ('owner@example.com', "
        "'ali@example.com: x'), ('owner@example.com', 'vali@example.com: y'), "
        "('owner@example.com', 'z ali@example.com'), ('owner@example.com', 'z vali@example.com')"
    )
    with psycopg.connect(world.database_url, autocommit=True) as conn:
        conn.execute(script.replace("person@example.com", "ali@example.com"))

    left = {
        table: [row["value"] for row in world.sql(f"SELECT {column} AS value FROM {table}")]
        for table, column in (("users", "email"), ("login_codes", "email"))
    }
    assert left == {"users": ["vali@example.com"], "login_codes": ["vali@example.com"]}
    notes = [row["action"] for row in world.sql("SELECT action FROM owner_actions ORDER BY id")]
    assert notes == [
        "deleted account: x",
        "vali@example.com: y",
        "z deleted account",
        "z vali@example.com",
    ]
