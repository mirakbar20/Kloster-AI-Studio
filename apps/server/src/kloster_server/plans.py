"""Plans and gifts. All money is in micro-dollars."""

from dataclasses import dataclass

DOLLAR = 1_000_000

DAILY_FREE = 30_000
FIRST_DAY_GIFT = 200_000
GIFT_DAYS = 7
# A task that costs no more than this makes a model good enough for the free credits.
FREE_TASK_LIMIT = 30_000


@dataclass(frozen=True)
class Plan:
    id: str
    name: str
    price: int
    credits: int


PLANS = {
    plan.id: plan
    for plan in (
        Plan("free", "Free", 0, 0),
        Plan("start", "Start", 5 * DOLLAR, 3 * DOLLAR),
        Plan("pro", "Pro", 15 * DOLLAR, 10 * DOLLAR),
        Plan("max", "Max", 100 * DOLLAR, 70 * DOLLAR),
        Plan("ultra", "Ultra", 500 * DOLLAR, 350 * DOLLAR),
    )
}
# The name of the pack where plans and the pack are listed together.
PACK = "pack"
PACK_PRICE = 13 * DOLLAR
PACK_VALUE = 10 * DOLLAR
# Plans are shown in dollars and a bought pack in credits. This is what one credit is worth.
# The app has the same number. It must never change for packs that are already sold.
CREDIT = 1_000
