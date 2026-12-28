import smtplib

import pytest
from conftest import CHEAP, DEAR, World
from test_web import enter_web, name_of, web

from kloster_server import mail, notices
from kloster_server.config import Config

ALI = "ali@example.com"
CREDIT = 1_000


def save(world: World, limit: int | None, send: bool = True, language: str = "ru") -> int:
    wanted = {"month_limit": limit, "mail": send, "language": language}
    return web(world, "POST", "/settings", json=wanted).status_code


def spend(world: World, who: dict[str, str], dollars: float) -> None:
    """One request that costs exactly this much."""
    world.fake.cost = dollars
    answer = world.ask(who, DEAR)
    assert answer.status_code == 200, answer.text
    world.settled()


def send(world: World) -> list[tuple[str, str, int, str]]:
    notices.send_waiting(world.database, world.mail)
    return world.mail.notices


def test_the_limit_stops_paid_credits_and_leaves_the_free_ones(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    world.give(ALI, 10)
    spend(world, app, 0.2)
    assert save(world, 201 * CREDIT) == 204
    assert world.account(app)["limit"] == {"month": 201_000, "spent": 200_000, "mail": True}

    refused = world.ask(app, DEAR)
    assert (refused.status_code, name_of(refused)) == (402, "own_limit")
    world.fake.cost = 0.0001
    assert world.ask(app, CHEAP).status_code == 200
    world.settled()
    assert world.account(app)["limit"]["spent"] == 200_000

    assert save(world, None) == 204
    assert world.ask(app, DEAR).status_code == 200


def test_the_longest_answer_fits_into_the_limit(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    world.give(ALI, 10)
    save(world, 100 * CREDIT)
    world.fake.mode = "longest"
    assert world.ask(app, DEAR).status_code == 200
    world.settled()
    assert 0 < world.account(app)["limit"]["spent"] <= 100_000


def test_only_this_month_counts(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    world.give(ALI, 10)
    spend(world, app, 0.5)
    save(world, 400 * CREDIT)
    assert name_of(world.ask(app, DEAR)) == "own_limit"
    world.sql("UPDATE requests SET created_at = created_at - interval '32 days'")
    assert world.account(app)["limit"]["spent"] == 0
    assert world.ask(app, DEAR).status_code == 200


def test_a_running_request_is_not_taken_for_a_reached_limit(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    world.give(ALI, 10)
    save(world, 100 * CREDIT)
    world.fake.gate.clear()
    body = {"model": DEAR, "messages": [{"role": "user", "content": "Salom"}], "stream": True}
    with world.http.stream("POST", "/v1/chat/completions", json=body, headers=app) as answer:
        assert answer.status_code == 200
        assert name_of(world.ask(app, DEAR)) == "credits_held"
        world.fake.gate.set()
        answer.read()


def test_without_credits_the_limit_is_not_blamed(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    save(world, 100 * CREDIT)
    assert name_of(world.ask(app, DEAR)) == "plan_needed"


def test_running_out_is_told_once_for_each_purchase(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    save(world, None)
    world.give(ALI, 1)
    spend(world, app, 0.9)
    assert send(world) == []  # Exactly a tenth is left.
    spend(world, app, 0.01)
    assert send(world) == [(ALI, "low", 90_000, "ru")]
    spend(world, app, 0.01)
    assert len(send(world)) == 1

    world.give(ALI, 1)
    spend(world, app, 0.1)
    assert len(send(world)) == 1
    spend(world, app, 0.9)
    assert send(world)[1:] == [(ALI, "low", 80_000, "ru")]


def test_the_limit_is_told_once_and_again_after_a_change(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    world.give(ALI, 10)
    save(world, 1_000 * CREDIT, language="uz")
    spend(world, app, 0.95)
    assert send(world) == [(ALI, "limit", 50_000, "uz")]
    save(world, 2_000 * CREDIT, language="uz")
    spend(world, app, 0.9)
    assert send(world)[1:] == [(ALI, "limit", 150_000, "uz")]


def test_what_is_no_longer_true_is_not_sent(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    world.give(ALI, 1)
    spend(world, app, 0.95)
    world.give(ALI, 5)
    assert send(world) == [] and world.sql("SELECT 1 FROM notices") == []


def test_free_credits_and_switched_off_emails_cause_nothing(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    world.fake.cost = 0.19
    world.ask(app, CHEAP)
    world.settled()
    save(world, None, send=False)
    world.give(ALI, 1)
    spend(world, app, 0.95)
    assert world.sql("SELECT 1 FROM notices") == []
    save(world, None)
    spend(world, app, 0.001)
    assert len(send(world)) == 1


def test_a_broken_mail_server_loses_no_email(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    world.give(ALI, 1)
    spend(world, app, 0.95)
    world.mail.broken = True
    assert send(world) == []
    world.mail.broken = False
    assert len(send(world)) == 1
    assert len(send(world)) == 1


def test_a_deleted_account_gets_no_email(world: World) -> None:
    enter_web(world)
    app = world.sign_in()
    save(world, 960 * CREDIT)
    world.give(ALI, 1)
    spend(world, app, 0.95)
    assert world.http.delete("/v1/account", headers=app).status_code == 204
    assert world.sql("SELECT 1 FROM notices") == [] and send(world) == []
    assert world.sql("SELECT month_limit FROM users") == [{"month_limit": None}]


def test_the_language_of_the_sign_in_is_remembered(world: World) -> None:
    enter_web(world)
    assert world.sql("SELECT language FROM users") == [{"language": "ru"}]
    world.http.post("/v1/sign-in/code", json={"email": ALI, "language": "it"})
    world.http.post("/v1/sign-in", json={"email": ALI, "code": world.mail.sent[-1][1]})
    assert world.sql("SELECT language FROM users") == [{"language": "en"}]


@pytest.mark.parametrize("limit", [0, 999, -5, 10**13, "x"])
def test_wrong_limits_are_refused(world: World, limit: object) -> None:
    enter_web(world)
    assert save(world, limit) == 400  # type: ignore[arg-type]


def test_settings_need_a_session(world: World) -> None:
    assert save(world, None) == 401


@pytest.mark.parametrize(
    "language", ["en", "ru", "uz", "es", "tr", "zh", "de", "fr", "pt", "ja", "ko"]
)
@pytest.mark.parametrize("kind", ["low", "limit"])
def test_every_email_is_whole(kind: str, language: str, monkeypatch: pytest.MonkeyPatch) -> None:
    seen = []

    class Smtp:
        def __init__(self, *_: object, **__: object) -> None: ...
        def __enter__(self) -> "Smtp":
            return self

        def __exit__(self, *_: object) -> None: ...
        def send_message(self, message: object) -> None:
            seen.append(message)

    monkeypatch.setattr(smtplib, "SMTP_SSL", Smtp)
    config = Config(
        database_url="",
        openrouter_key="x",
        secret="s" * 40,
        owners=frozenset(),
        public=False,
        site="https://www.kloster.example",
        smtp_host="mail.example",
        mail_from="hello@kloster.example",
    )
    mail.SmtpMailer(config).send_notice(ALI, kind, 1_234 * CREDIT + 999, language)
    text = seen[0].get_content()
    assert seen[0]["To"] == ALI and "Kloster" in seen[0]["Subject"]
    comma, point = ("en", "zh", "ja", "ko"), ("tr", "de", "pt")
    shown = "1,234" if language in comma else "1.234" if language in point else "1\u00a0234"
    assert shown in text
    folder = "" if language == "en" else f"/{language}"
    assert f"https://www.kloster.example{folder}/account/#settings" in text
    assert "{" not in text
