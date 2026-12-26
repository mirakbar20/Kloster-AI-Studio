"""Creates our plans and the pack in the test mode of Dodo Payments and prints their ids.

uv run --env-file .env python -m kloster_server.products
"""

import os
import sys

from .dodo import URLS, Dodo, DodoError
from .plans import CREDIT, DOLLAR, PACK, PACK_PRICE, PACK_VALUE, PLANS


def product(name: str, price: int, *, monthly: bool) -> dict[str, object]:
    money: dict[str, object] = {
        "type": "recurring_price" if monthly else "one_time_price",
        "currency": "USD",
        "price": price * 100 // DOLLAR,
        "discount": 0,
        "purchasing_power_parity": False,
        "tax_inclusive": False,
    }
    if monthly:
        money |= {
            "payment_frequency_count": 1,
            "payment_frequency_interval": "Month",
            "subscription_period_count": 20,
            "subscription_period_interval": "Year",
        }
    return {"name": name, "tax_category": "saas", "price": money}


def main() -> None:
    key = os.environ.get("DODO_API_KEY", "").strip()
    if not key:
        sys.exit("Set DODO_API_KEY to a key of the test mode.")
    wanted = {
        plan.id: product(f"Kloster {plan.name}", plan.price, monthly=True)
        for plan in PLANS.values()
        if plan.price
    }
    credits = f"{PACK_VALUE // CREDIT:,}"
    wanted[PACK] = product(f"Kloster: {credits} credits", PACK_PRICE, monthly=False)
    shop = Dodo(URLS["test"], key)
    try:
        for item, body in wanted.items():
            name = f"DODO_PRODUCT_{item.upper()}"
            if not os.environ.get(name):
                print(f"{name}={shop.call('POST', '/products', body)['product_id']}", flush=True)
    except (DodoError, KeyError) as error:
        sys.exit(f"Dodo Payments did not create a product: {error}")
    finally:
        shop.close()


if __name__ == "__main__":
    main()
