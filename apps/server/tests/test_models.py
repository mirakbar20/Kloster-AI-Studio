import asyncio
import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime

import httpx
import pytest
from conftest import CHEAP, DEAR, KEY, World, entry

from kloster_server.catalog import Catalog, parse
from kloster_server.credits import next_month
from kloster_server.gateway import Gateway, to_micros


def name(answer) -> str:
    return answer.json()["error"]["name"]


def test_catalog(world: World) -> None:
    models = {entry["id"]: entry for entry in world.http.get("/v1/models").json()["data"]}
    assert set(models) == {CHEAP, DEAR}
    assert models[CHEAP]["kloster"]["free"] is True
    assert models[CHEAP]["kloster"]["level_costs"] == {}
    assert models[DEAR]["kloster"] == {
        "task_cost": 923_125,
        "free": False,
        "level_costs": {"max": 1_582_500, "high": 1_055_000, "medium": 923_125, "low": 896_750},
    }


def test_levels_of_reasoning_are_compared_with_the_usual_one() -> None:
    def costs(**reasoning: object) -> dict[str, int]:
        found = parse({"data": [entry("a/b", "0.000001", "0.000005", reasoning=reasoning)]})
        return found["a/b"].level_costs

    every = ["max", "xhigh", "high", "medium", "low", "minimal", "none"]
    # Reasoning that is off by itself makes every level dearer than the usual task.
    off = costs(supported_efforts=every, default_effort="medium", default_enabled=False)
    assert off["none"] == 184_625
    assert list(off.values()) == sorted(off.values(), reverse=True)
    assert costs(supported_efforts=every, default_effort="max")["max"] == 184_625
    assert costs(mandatory=False) == {}
    assert costs(supported_efforts="high") == {}


def test_the_level_of_reasoning_reaches_the_model(world: World) -> None:
    who = world.sign_in()
    world.ask(who, reasoning={"effort": "high"})
    assert world.fake.seen[-1]["reasoning"] == {"effort": "high"}


def test_streamed_answer_is_passed_on_and_charged(world: World) -> None:
    who = world.sign_in()
    answer = world.ask(who, stream=True)
    assert "дунё" in answer.text and answer.text.endswith("data: [DONE]\n\n")
    # Charged before the answer ended, so nothing has to be waited for.
    request = world.sql("SELECT * FROM requests")[0]
    assert (request["status"], request["cost"], request["unpaid"]) == ("settled", 1_000, 0)
    assert (request["input_tokens"], request["cached_tokens"]) == (100, 40)
    account = world.http.get("/v1/account", headers=who).json()
    assert account["credits"]["free"] == 229_000
    assert account["month"] == [{"model": CHEAP, "requests": 1, "cost": 1_000}]


def test_whole_answer(world: World) -> None:
    answer = world.ask(world.sign_in())
    assert answer.json()["choices"][0]["message"]["content"] == "Salom, dunyo"
    assert world.settled()[0]["cost"] == 1_000


def test_only_known_fields_reach_openrouter_with_our_key(world: World) -> None:
    who = world.sign_in()
    world.ask(
        who, plugins=[{"id": "web"}], models=[DEAR], provider={"order": ["x"]}, user="ali", n=9
    )
    sent = world.fake.seen[0]
    assert set(sent) == {"model", "messages", "stream", "provider", "user", "max_tokens"}
    assert sent["provider"]["data_collection"] == "deny"
    assert sent["provider"]["max_price"] == pytest.approx({"prompt": 0.075, "completion": 0.3})
    assert "ali" not in sent["user"]
    assert world.fake.keys == [f"Bearer {KEY}"]


def test_paid_tools_and_pictures_are_refused(world: World) -> None:
    who = world.sign_in()
    picture = [{"type": "image_url", "image_url": {"url": "https://example.com/a.png"}}]
    assert name(world.ask(who, tools=[{"type": "openrouter:web_search"}])) == "request_invalid"
    message = {"role": "user", "content": picture}
    assert name(world.ask(who, messages=[message])) == "request_invalid"
    assert name(world.ask(who, max_tokens=-5)) == "request_invalid"
    assert name(world.ask(who, model=CHEAP + ":nitro")) == "model_unknown"
    assert world.fake.seen == []


def test_texts_are_not_stored(world: World) -> None:
    world.ask(world.sign_in(), messages=[{"role": "user", "content": "my-private-text"}])
    rows = [world.sql(f"SELECT * FROM {table}") for table in ("requests", "parts", "users")]
    assert "private" not in str(rows) and "Salom" not in str(rows)


def test_dear_model_needs_paid_credits(world: World) -> None:
    who = world.sign_in()
    assert name(world.ask(who, DEAR)) == "plan_needed"
    world.give("ali@example.com", 1)
    assert world.ask(who, DEAR).status_code == 200
    account = world.http.get("/v1/account", headers=who).json()
    assert account["credits"] == {"free": 230_000, "paid": 999_000, "pack": 0}


def test_length_of_the_answer_fits_the_credits(world: World) -> None:
    who = world.sign_in()
    world.give("ali@example.com", 0.05)
    world.ask(who, DEAR, max_tokens=60_000)
    longest = world.fake.seen[0]["max_tokens"]
    assert 1_000 <= longest <= 50_000 / 37.5


def test_credits_run_out(world: World) -> None:
    who = world.sign_in()
    world.fake.mode = "longest"
    answers = [world.ask(who, max_tokens=64_000)]
    while answers[-1].status_code == 200 and len(answers) < 60:
        # The limit of requests in a minute is not what this test is about.
        world.sql("UPDATE requests SET created_at = created_at - interval '2 minutes'")
        answers.append(world.ask(who, max_tokens=64_000))
    assert name(answers[-1]) == "credits_used_up"
    requests = world.settled()
    assert 225_000 < sum(request["cost"] for request in requests) <= 230_000
    assert all(request["unpaid"] == 0 for request in requests)


def test_a_cost_above_the_hold_is_written_down(world: World) -> None:
    who = world.sign_in()
    world.fake.cost = 5
    world.ask(who)
    request = world.settled()[0]
    assert request["cost"] == 5_000_000
    assert request["unpaid"] >= 4_770_000


def test_requests_at_once_never_spend_more_than_there_is(world: World) -> None:
    who = world.sign_in()
    world.give("ali@example.com", 0.1)
    world.fake.cost = 0.04
    with ThreadPoolExecutor(12) as pool:
        answers = list(pool.map(lambda _: world.ask(who, DEAR, max_tokens=1_000), range(12)))
    assert 1 <= sum(answer.status_code == 200 for answer in answers) <= 2
    requests = world.settled()
    assert sum(request["cost"] for request in requests) <= 100_000
    assert all(request["unpaid"] == 0 for request in requests)


def test_shared_free_limit_holds_for_many_people_at_once(world: World) -> None:
    people = []
    for number in range(8):
        people.append(world.sign_in(f"p{number}@example.com"))
    world.sql("UPDATE controls SET free_limit = 20000")
    world.fake.mode = "longest"
    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(lambda who: world.ask(who, max_tokens=30_000), people))
    refused = {name(answer) for answer in answers if answer.status_code != 200}
    assert refused == {"free_limit"}
    assert 18_000 <= sum(request["cost"] for request in world.settled()) <= 20_000


def test_total_limit_and_pause(world: World) -> None:
    who = world.sign_in()
    world.give("ali@example.com", 10)
    world.sql("UPDATE controls SET total_limit = 0")
    assert name(world.ask(who, DEAR)) == "month_limit"
    world.sql("UPDATE controls SET paused = true, total_limit = 100000000")
    assert name(world.ask(who, DEAR)) == "paused"
    assert world.fake.seen == []


def test_at_most_three_at_once(world: World) -> None:
    who = world.sign_in()
    world.give("ali@example.com", 10)
    world.fake.gate.clear()
    with ThreadPoolExecutor(5) as pool:
        running = [pool.submit(world.ask, who, DEAR, stream=True) for _ in range(3)]
        until = time.monotonic() + 10
        while len(world.fake.seen) < 3 and time.monotonic() < until:
            time.sleep(0.01)
        assert name(world.ask(who, DEAR)) == "too_many_requests"
        world.fake.gate.set()
        assert all(answer.result().status_code == 200 for answer in running)


def test_leaving_in_the_middle_is_still_charged(world: World) -> None:
    who = world.sign_in()
    world.fake.gate.clear()
    body = {"model": CHEAP, "stream": True, "messages": [{"role": "user", "content": "Salom"}]}
    with world.http.stream("POST", "/v1/chat/completions", json=body, headers=who) as answer:
        next(answer.iter_bytes())
    world.fake.gate.set()
    request = world.settled()[0]
    assert (request["status"], request["cost"]) == ("settled", 1_000)


def test_cut_answer_gets_its_price_later(world: World) -> None:
    world.fake.mode = "cut"
    world.ask(world.sign_in(), stream=True)
    assert world.settled()[0]["cost"] == 1_000


def test_unknown_price_gives_the_credits_back_after_a_while(world: World) -> None:
    who = world.sign_in()
    world.fake.mode, world.fake.price_known = "cut", False
    world.ask(who, stream=True)
    time.sleep(0.6)
    assert world.sql("SELECT status FROM requests")[0]["status"] == "pending"
    world.sql("UPDATE requests SET created_at = now() - interval '31 minutes'")

    async def tidy() -> None:
        async with httpx.AsyncClient() as http:
            old = world.gateway
            catalog = Catalog(http, old._config.openrouter_url)
            await Gateway(old._config, old._database, http, catalog).tidy()

    asyncio.run(tidy())
    assert world.sql("SELECT status FROM requests")[0]["status"] == "lost"
    assert world.http.get("/v1/account", headers=who).json()["credits"]["free"] == 230_000


@pytest.mark.parametrize(
    ("status", "expected"),
    [
        ("400", "model_refused"),
        ("402", "service_unavailable"),
        ("401", "service_unavailable"),
        ("429", "model_busy"),
        ("500", "model_failed"),
    ],
)
def test_refusals_cost_nothing_and_hide_our_account(
    world: World, status: str, expected: str
) -> None:
    who = world.sign_in()
    world.fake.mode = status
    answer = world.ask(who, stream=True)
    assert name(answer) == expected
    assert "org_secret" not in answer.text and KEY not in answer.text
    assert world.settled()[0]["status"] == "released"
    assert world.http.get("/v1/account", headers=who).json()["credits"]["free"] == 230_000


def test_blocked_and_signed_out(world: World) -> None:
    assert world.ask({}).status_code == 401
    assert world.ask({"Authorization": "Bearer kl_wrong"}).status_code == 401
    who = world.sign_in()
    world.sql("UPDATE users SET blocked = true")
    assert name(world.ask(who)) == "account_blocked"


def test_bad_bodies(world: World) -> None:
    who = world.sign_in()
    for body in (b"", b"[]", b"{", b"[" * 200_000):
        answer = world.http.post("/v1/chat/completions", content=body, headers=who)
        assert name(answer) == "request_invalid"
    big = world.http.post("/v1/chat/completions", content=b" " * (8 * 1024 * 1024 + 1), headers=who)
    assert big.status_code == 413


def test_higher_price_of_long_requests_is_held() -> None:
    level = {"min_prompt_tokens": 1_000, "prompt": "0.00001", "completion": "0.00003"}
    raw = {
        "id": "a/b",
        "architecture": {"input_modalities": ["text"], "output_modalities": ["text"]},
        "pricing": {"prompt": "0.000005", "completion": "0.00002", "overrides": [level]},
        "supported_parameters": ["tools"],
    }
    model = parse({"data": [raw, {"id": 5}, None]})["a/b"]
    assert model.highest_price(999).input * 2 == model.highest_price(1_000).input == 15


def test_money_and_months() -> None:
    assert to_micros(json.loads("0.0000001")) == 1
    assert [to_micros(value) for value in (-1, "nan", None, "x")] == [None] * 4
    assert next_month(datetime(2027, 1, 31, tzinfo=UTC)).date().isoformat() == "2027-02-28"
    assert next_month(datetime(2026, 12, 26, tzinfo=UTC)).date().isoformat() == "2027-01-26"
