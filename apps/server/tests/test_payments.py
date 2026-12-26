import time

import pytest
from conftest import OWNER, World

from kloster_server.config import ConfigError, load
from kloster_server.dodo import signed
from kloster_server.plans import PACK_PRICE, PLANS
from kloster_server.products import product

DOLLAR = 1_000_000


def left(world: World, who: dict[str, str]) -> int:
    return int(world.account(who)["credits"]["paid"])


def grants(world: World) -> int:
    return len(world.sql("SELECT 1 FROM grants WHERE NOT free"))


def test_pack_is_given_once_however_often_it_is_told(world: World) -> None:
    who = world.sign_in()
    page = world.buy(who, "pack").json()["url"]
    assert page.startswith("https://test.checkout.dodopayments.com/")
    assert world.dodo.asked[-1]["customer"] == {"email": "ali@example.com"}
    assert left(world, who) == 0
    payment = world.dodo.pay()
    for _ in range(3):
        assert world.notify("payment.succeeded", payment_id=payment).status_code == 200
    account = world.account(who)
    assert account["credits"]["paid"] == account["credits"]["pack"] == 10 * DOLLAR
    assert (account["plan"], account["subscription"], account["payments"]) == ("free", None, True)


def test_a_payment_is_found_without_a_notification(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "pack")
    world.dodo.pay()
    world.sql("UPDATE checkouts SET checked_at = now() - interval '1 minute'")
    until = time.monotonic() + 25
    while left(world, who) == 0:
        assert time.monotonic() < until
        world.shop.look_for_payments()
        time.sleep(0.1)
    assert left(world, who) == 10 * DOLLAR


def test_plan_renews_and_ends(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "start")
    first = world.dodo.pay()
    about = world.dodo.payments[first]["subscription_id"]
    world.notify("payment.succeeded", payment_id=first, subscription_id=about)
    world.notify("subscription.active", subscription_id=about)
    account = world.account(who)
    assert (account["plan"], account["credits"]["paid"]) == ("start", 3 * DOLLAR)
    assert account["subscription"]["plan"] == "start" and account["subscription"]["ends"] is False
    early = account["plan_until"]

    assert world.buy(who, "pro").json()["error"]["name"] == "plan_active"
    assert world.buy(who, "pack").status_code == 200
    assert world.dodo.asked[-1]["customer"] == {"customer_id": "cus_1"}

    second = world.dodo.charge({}, "pdt_start", about=about)
    world.notify("subscription.renewed", subscription_id=about, payment_id=second)
    world.notify("payment.succeeded", payment_id=second, subscription_id=about)
    account = world.account(who)
    assert account["credits"]["paid"] == 6 * DOLLAR and account["plan_until"] > early

    world.dodo.subscriptions[about]["cancel_at_next_billing_date"] = True
    world.notify("subscription.updated", subscription_id=about)
    assert world.account(who)["subscription"]["ends"] is True
    world.dodo.subscriptions[about]["status"] = "cancelled"
    world.notify("subscription.cancelled", subscription_id=about)
    account = world.account(who)
    assert account["subscription"] is None and account["plan"] == "start"
    assert world.buy(who, "pro").status_code == 200


def test_late_news_of_an_old_month_changes_nothing_later(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "start")
    first = world.dodo.pay()
    about = world.dodo.payments[first]["subscription_id"]
    second = world.dodo.charge({}, "pdt_start", about=about)
    world.dodo.subscriptions[about]["metadata"] = {}
    assert world.notify("payment.succeeded", payment_id=second).status_code == 503
    world.dodo.subscriptions[about]["metadata"] = world.dodo.asked[-1]["metadata"]
    assert world.notify("payment.succeeded", payment_id=second).status_code == 200
    until = world.account(who)["plan_until"]
    world.notify("payment.succeeded", payment_id=first)
    assert world.account(who)["plan_until"] == until
    assert left(world, who) == 6 * DOLLAR


def test_money_that_goes_back_takes_unused_credits_along(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "pack")
    pack = world.dodo.pay()
    world.notify("payment.succeeded", payment_id=pack)
    world.buy(who, "start")
    first = world.dodo.pay()
    about = world.dodo.payments[first]["subscription_id"]
    world.notify("payment.succeeded", payment_id=first)
    world.dodo.payments[pack]["refund_status"] = "partial"
    world.notify("refund.succeeded", payment_id=pack)
    assert left(world, who) == 13 * DOLLAR
    world.dodo.payments[pack]["refund_status"] = "full"
    for _ in range(2):
        world.notify("refund.succeeded", payment_id=pack)
    account = world.account(who)
    assert (account["plan"], account["credits"]["paid"]) == ("start", 3 * DOLLAR)
    # An old notification after the refund brings nothing back.
    world.notify("payment.succeeded", payment_id=pack)
    assert left(world, who) == 3 * DOLLAR

    second = world.dodo.charge({}, "pdt_start", about=about)
    world.notify("payment.succeeded", payment_id=second)
    world.dodo.payments[first]["refund_status"] = "full"
    world.notify("refund.succeeded", payment_id=first)
    account = world.account(who)
    assert (account["plan"], account["credits"]["paid"]) == ("start", 3 * DOLLAR)
    world.dodo.payments[second]["disputes"] = [{"dispute_status": "dispute_opened"}]
    world.notify("dispute.opened", payment_id=second)
    account = world.account(who)
    assert (account["plan"], account["credits"]["paid"]) == ("free", 0)


def test_false_notifications_give_nothing(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "pack")
    payment = world.dodo.pay()
    wrong = world.notify("payment.succeeded", secret="whsec_d3Jvbmc=", payment_id=payment)
    assert wrong.json()["error"]["name"] == "signature_wrong"
    assert world.http.post("/v1/payments/dodo", json={"type": "x"}).status_code == 401
    # Signed, but Dodo Payments itself says otherwise or does not know it.
    world.dodo.payments[payment]["status"] = "failed"
    assert world.notify("payment.succeeded", payment_id=payment).status_code == 200
    assert world.notify("payment.succeeded", payment_id="pay_unknown").status_code == 503
    assert world.notify("payment.succeeded", payment_id="../products").status_code == 503
    assert grants(world) == 0


def test_other_payments_of_the_shop_are_left_alone(world: World) -> None:
    world.sign_in()
    foreign = world.dodo.charge({"checkout": "somebody"}, "pdt_pack")
    assert world.notify("payment.succeeded", payment_id=foreign).status_code == 503
    who = world.sign_in("vera@example.com")
    world.buy(who, "pack")
    payment = world.dodo.pay()
    world.dodo.payments[payment]["product_cart"][0]["product_id"] = "pdt_other"
    assert world.notify("payment.succeeded", payment_id=payment).status_code == 200
    assert grants(world) == 0


def test_two_packs_in_one_payment(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "pack")
    world.notify("payment.succeeded", payment_id=world.dodo.pay(quantity=2))
    assert left(world, who) == 20 * DOLLAR


def test_dodo_is_down(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "pack")
    payment = world.dodo.pay()
    world.dodo.down = True
    assert world.buy(who, "pack").json()["error"]["name"] == "payment_failed"
    assert world.notify("payment.succeeded", payment_id=payment).status_code == 503
    world.dodo.down = False
    world.notify("payment.succeeded", payment_id=payment)
    assert left(world, who) == 10 * DOLLAR


def test_pages_portal_and_limits(world: World) -> None:
    who = world.sign_in()
    assert world.buy({}, "pack").status_code == 401
    assert world.buy(who, "free").status_code == 400
    nothing = world.http.post("/v1/portal", headers=who)
    assert nothing.json()["error"]["name"] == "nothing_paid"
    world.dodo.page = "https://dodopayments.com.bad.example/"
    assert world.buy(who, "pack").status_code == 502
    world.dodo.page = "https://checkout.dodopayments.com/"
    world.buy(who, "pack")
    world.notify("payment.succeeded", payment_id=world.dodo.pay())
    portal = world.http.post("/v1/portal", headers=who).json()["url"]
    assert portal == "https://test.customer.dodopayments.com/cus_1"
    codes = [world.buy(who, "pack").status_code for _ in range(9)]
    assert codes == [200] * 8 + [429]
    world.sql("UPDATE users SET blocked = true")
    assert world.buy(who, "pack").json()["error"]["name"] == "account_blocked"


def test_owner_sees_payments(world: World) -> None:
    who = world.sign_in()
    world.buy(who, "pack")
    world.notify("payment.succeeded", payment_id=world.dodo.pay())
    same = {"Sec-Fetch-Site": "same-origin"}
    world.http.post("/owner/code", data={"email": OWNER}, headers=same)
    form = {"email": OWNER, "code": world.mail.sent[-1][1]}
    world.http.post("/owner/sign-in", data=form, headers=same)
    text = world.http.get("/owner").text
    assert "5.60 USD" in text and "оплачено" in text


def test_signature_example_of_the_standard() -> None:
    """The example of standardwebhooks.com is too old by now, so only its age is refused."""
    headers = {
        "webhook-id": "msg_p5jXN8AQM9LWM0D4loKWxJek",
        "webhook-timestamp": "1614265330",
        "webhook-signature": "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
    }
    secret = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw"
    body = b'{"test": 2432232314}'
    assert not signed(secret, headers, body)
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr("kloster_server.dodo.time.time", lambda: 1614265330)
        assert signed(secret, headers, body)
        assert not signed(secret, headers, body + b" ")


def test_products_cost_what_the_plans_say() -> None:
    plan = product("Pro", PLANS["pro"].price, monthly=True)["price"]
    pack = product("Pack", PACK_PRICE, monthly=False)["price"]
    assert isinstance(plan, dict) and isinstance(pack, dict)
    assert (plan["price"], plan["payment_frequency_interval"]) == (1500, "Month")
    assert (pack["price"], pack["type"]) == (1700, "one_time_price")


def test_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("DATABASE_URL", "OPENROUTER_API_KEY"):
        monkeypatch.setenv(name, "x")
    monkeypatch.setenv("KLOSTER_SECRET", "s" * 40)
    monkeypatch.setenv("DODO_API_KEY", "very-secret")
    monkeypatch.setenv("DODO_PRODUCT_PACK", "pdt_1")
    config = load()
    assert config.dodo_mode == "test" and config.dodo_products == (("pack", "pdt_1"),)
    assert "very-secret" not in repr(config)
    monkeypatch.setenv("DODO_MODE", "real")
    with pytest.raises(ConfigError):
        load()
