import json
import threading

from conftest import OWNER, World
from test_owner import SAME, enter


def delete(world: World, who: dict[str, str]):
    return world.http.delete("/v1/account", headers=who)


def everything(world: World) -> str:
    """All tables as text, to look for traces of a person."""
    tables = [
        row["name"]
        for row in world.sql(
            "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public'"
        )
    ]
    return json.dumps(
        {table: world.sql(f"SELECT * FROM {table}") for table in tables if table != "login_codes"},
        default=str,
    )


def bought_plan(world: World, who: dict[str, str]) -> tuple[str, str]:
    world.buy(who, "start")
    payment = world.dodo.pay()
    world.notify("payment.succeeded", payment_id=payment)
    return payment, world.dodo.payments[payment]["subscription_id"]


def test_nothing_with_a_name_is_left_but_costs_and_payments_are(world: World) -> None:
    ali, vali = world.sign_in("ali@example.com"), world.sign_in("vali@example.com")
    second = world.sign_in("ali@example.com")
    world.buy(ali, "pack")
    world.notify("payment.succeeded", payment_id=world.dodo.pay())
    world.ask(ali)
    spent = world.settled()[0]["cost"]
    world.sql(
        "INSERT INTO owner_actions (owner, action) VALUES (%s, 'ali@example.com: x'), "
        "(%s, 'z ali@example.com'), (%s, 'vali@example.com: y')",
        OWNER,
        OWNER,
        OWNER,
    )
    assert "cus_1" in everything(world)
    assert delete(world, ali).status_code == 204

    for who in (ali, second):
        assert world.http.get("/v1/account", headers=who).status_code == 401
        assert world.ask(who).status_code == 401
        assert delete(world, who).status_code == 401
    left = everything(world)
    assert "ali@example.com" not in left.replace("vali@example.com", "")
    assert "cus_1" not in left and "gen-" not in left
    assert left.count("vali@example.com") == 3
    assert world.account(vali)["credits"]["free"] == 230_000
    assert world.sql("SELECT sum(cost)::bigint AS cost FROM requests")[0]["cost"] == spent > 0
    assert world.sql("SELECT status FROM payments") == [{"status": "paid"}]


def test_a_running_plan_has_to_end_first(world: World) -> None:
    who = world.sign_in()
    _, about = bought_plan(world, who)
    refused = delete(world, who)
    assert (refused.status_code, refused.json()["error"]["name"]) == (409, "plan_running")
    assert world.account(who)["plan"] == "start"

    # Without an answer of the shop nobody knows whether it goes on taking money.
    world.dodo.down = True
    assert delete(world, who).status_code == 503
    world.dodo.down = False
    # The person has just ended it there, and no notification has come yet.
    world.dodo.subscriptions[about]["cancel_at_next_billing_date"] = True
    assert delete(world, who).status_code == 204


def test_a_plan_that_was_just_paid_is_found(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "start")
    world.dodo.pay()
    assert delete(world, who).json()["error"]["name"] == "plan_running"


def test_late_news_of_the_shop_is_still_understood(world: World, caplog) -> None:
    who = world.sign_in()
    payment, about = bought_plan(world, who)
    world.dodo.subscriptions[about]["cancel_at_next_billing_date"] = True
    world.buy(who, "pack")
    assert delete(world, who).status_code == 204
    world.dodo.payments[payment]["refund_status"] = "full"
    assert world.notify("refund.succeeded", payment_id=payment).status_code == 200
    assert "deleted account" not in caplog.text

    # A page that was still open is paid later: the owner has to hear of it.
    late = world.dodo.pay()
    assert world.notify("payment.succeeded", payment_id=late).status_code == 200
    assert f"Payment {late} is for a deleted account" in caplog.text
    assert [row["status"] for row in world.sql("SELECT status FROM payments ORDER BY status")] == [
        "paid",
        "refunded",
    ]


def test_a_new_account_gets_no_new_gift_for_a_month(world: World) -> None:
    who = world.sign_in("ali@gmail.com")
    world.account(who)
    assert delete(world, who).status_code == 204
    again = world.sign_in("a.li+2@gmail.com")
    assert world.account(again)["credits"]["free"] == 0
    assert delete(world, again).status_code == 204
    world.sql("UPDATE deleted_mailboxes SET created_at = now() - interval '31 days'")
    world.sql("UPDATE login_codes SET created_at = now() - interval '1 hour'")
    assert world.account(world.sign_in("ali@gmail.com"))["credits"]["free"] == 230_000


def test_old_records_are_forgotten(world: World) -> None:
    who = world.sign_in()
    world.account(who)
    delete(world, who)
    assert len(world.sql("SELECT 1 FROM deleted_mailboxes")) == 1
    world.sign_in("vali@example.com")
    world.sql("UPDATE deleted_mailboxes SET created_at = now() - interval '31 days'")
    world.sql(
        "UPDATE login_codes SET created_at = now() - interval '25 hours' "
        "WHERE email = 'ali@example.com'"
    )
    world.forget_old()
    assert world.sql("SELECT 1 FROM deleted_mailboxes") == []
    assert world.sql("SELECT email FROM login_codes") == [{"email": "vali@example.com"}]


def test_a_blocked_person_cannot_start_anew_but_the_owner_can_delete(world: World) -> None:
    who = world.sign_in()
    world.sql("UPDATE users SET blocked = true")
    assert delete(world, who).json()["error"]["name"] == "account_blocked"
    person = world.sql("SELECT id FROM users")[0]["id"]
    enter(world)
    form = {"action": "delete", "confirm": "other@example.com"}
    assert world.http.post(f"/owner/people/{person}", data=form, headers=SAME).status_code == 400
    assert world.http.get("/owner").text.count("ali@example.com") > 0
    form["confirm"] = " Ali@example.com "
    assert world.http.post(f"/owner/people/{person}", data=form, headers=SAME).status_code == 303
    text = world.http.get("/owner").text
    assert "ali@example.com" not in text and f"Удалён аккаунт deleted-{person}" in text
    assert world.http.post(f"/owner/people/{person}", data=form, headers=SAME).status_code == 404


def test_an_answer_that_runs_is_still_charged(world: World) -> None:
    who = world.sign_in()
    world.fake.gate.clear()
    answers = []
    thread = threading.Thread(target=lambda: answers.append(world.ask(who, stream=True)))
    thread.start()
    while not world.sql("SELECT 1 FROM requests WHERE status = 'open'"):
        pass
    assert delete(world, who).status_code == 204
    world.fake.gate.set()
    thread.join(20)
    assert answers[0].status_code == 200
    assert world.settled()[0]["cost"] > 0
