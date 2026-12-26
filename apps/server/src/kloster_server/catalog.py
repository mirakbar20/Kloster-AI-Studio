"""The models of OpenRouter that Kloster offers, with their prices."""

import asyncio
import math
import time
from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Any

import httpx

from .errors import Refusal
from .plans import FREE_TASK_LIMIT

FRESH_SECONDS = 600
OLDEST_SECONDS = 24 * 3600
# A usual task of an agent, as the price list on the website counts it.
TASK_INPUT = 150_000
TASK_OUTPUT = 5_000
# How much a model writes at each level of reasoning, compared with the others. An estimate: what is
# charged is always the real cost.
REASONING = {"none": 6, "minimal": 7, "low": 8, "medium": 10, "high": 20, "xhigh": 40, "max": 60}
# What OpenRouter adds when credits are bought.
FEE = Decimal("1.055")
# Companies ask different prices for the same model. Dearer ones than this are not used.
PRICE_SPREAD = Decimal("1.5")
MICRO = Decimal(1_000_000)
SHOWN = (
    "id",
    "name",
    "created",
    "description",
    "context_length",
    "architecture",
    "pricing",
    "top_provider",
    "supported_parameters",
    "reasoning",
)


@dataclass(frozen=True)
class Price:
    """The highest price of one token in micro-dollars."""

    input: Decimal
    output: Decimal

    def cost(self, input_tokens: int, output_tokens: int) -> int:
        return math.ceil(self.input * input_tokens + self.output * output_tokens)


def _number(values: Mapping[str, Any], key: str) -> Decimal:
    try:
        number = Decimal(str(values.get(key) or 0))
    except InvalidOperation:
        return Decimal(-1)
    return number if number.is_finite() else Decimal(-1)


@dataclass(frozen=True)
class Model:
    id: str
    raw: dict[str, Any]
    max_output: int | None

    def _pricing(self, input_tokens: int) -> list[Mapping[str, Any]]:
        base = self.raw["pricing"]
        levels = [
            {**base, **level}
            for level in base.get("overrides") or []
            if int(level.get("min_prompt_tokens") or 0) <= input_tokens
        ]
        return [base, *levels]

    def list_price(self, input_tokens: int) -> Price:
        levels = self._pricing(input_tokens)
        return Price(
            max(_number(level, "prompt") for level in levels) * MICRO,
            max(_number(level, "completion") for level in levels) * MICRO,
        )

    def highest_price(self, input_tokens: int) -> Price:
        """What one token can cost at most, with writing to the cache."""
        levels = self._pricing(input_tokens)
        listed = self.list_price(input_tokens)
        cache = max(_number(level, "input_cache_write_1h") for level in levels)
        write = max(cache, *(_number(level, "input_cache_write") for level in levels)) * MICRO
        return Price(max(listed.input, write) * PRICE_SPREAD, listed.output * PRICE_SPREAD)

    def _cost_of_task(self, output: int) -> int:
        """Counted without the cache and with the usual price, not a time-limited one."""
        base = self.raw["pricing"]
        price = Price(_number(base, "prompt") * MICRO, _number(base, "completion") * MICRO)
        return math.ceil(price.cost(TASK_INPUT, output) * FEE)

    @property
    def task_cost(self) -> int:
        return self._cost_of_task(TASK_OUTPUT)

    @property
    def level_costs(self) -> dict[str, int]:
        """The cost of a usual task at each level of reasoning that the model has."""
        reasoning = self.raw.get("reasoning")
        levels = reasoning.get("supported_efforts") if isinstance(reasoning, dict) else None
        if not isinstance(reasoning, dict) or not isinstance(levels, list):
            return {}
        standard = reasoning.get("default_effort")
        if reasoning.get("default_enabled") is False:
            standard = "none"
        usual = REASONING.get(str(standard), REASONING["medium"])
        return {
            level: self._cost_of_task(math.ceil(TASK_OUTPUT * REASONING[level] / usual))
            for level in map(str, levels)
            if level in REASONING
        }

    @property
    def free(self) -> bool:
        return self.task_cost <= FREE_TASK_LIMIT

    def shown(self) -> dict[str, Any]:
        entry = {key: self.raw[key] for key in SHOWN if key in self.raw}
        kloster = {"task_cost": self.task_cost, "free": self.free, "level_costs": self.level_costs}
        return {**entry, "kloster": kloster}


def parse(data: object) -> dict[str, Model]:
    models: dict[str, Model] = {}
    entries = data.get("data") if isinstance(data, dict) else None
    for raw in entries if isinstance(entries, list) else []:
        try:
            model_id = raw["id"]
            pricing = raw["pricing"]
            top = raw.get("top_provider") or {}
            wanted = (
                isinstance(model_id, str)
                and not model_id.startswith(("~", "openrouter/"))
                # Batch answers come within a day, and free copies share one small limit.
                and not model_id.endswith((":batch", ":free"))
                and "text" in raw["architecture"]["output_modalities"]
                and "text" in raw["architecture"]["input_modalities"]
                and "tools" in (raw.get("supported_parameters") or [])
                and _number(pricing, "prompt") >= 0
                and _number(pricing, "completion") >= 0
                and _number(pricing, "prompt") + _number(pricing, "completion") > 0
                # A price for each request would not be covered by the credits held for it.
                and _number(pricing, "request") == 0
            )
            if wanted:
                limit = top.get("max_completion_tokens")
                models[model_id] = Model(model_id, raw, int(limit) if limit else None)
        except (KeyError, TypeError, ValueError):
            continue
    return models


class Catalog:
    def __init__(self, http: httpx.AsyncClient, base_url: str) -> None:
        self._http = http
        self._url = f"{base_url}/models"
        self._models: dict[str, Model] = {}
        self._loaded = -math.inf
        self._lock = asyncio.Lock()

    async def models(self) -> dict[str, Model]:
        if time.monotonic() - self._loaded < FRESH_SECONDS:
            return self._models
        async with self._lock:
            age = time.monotonic() - self._loaded
            if age < FRESH_SECONDS:
                return self._models
            try:
                answer = await self._http.get(self._url, timeout=20)
                answer.raise_for_status()
                models = parse(answer.json())
            except (httpx.HTTPError, ValueError):
                models = {}
            if models:
                self._models, self._loaded = models, time.monotonic()
            elif age > OLDEST_SECONDS:
                raise Refusal(503, "service_unavailable", "The list of models is not available.")
            return self._models

    async def find(self, model_id: str) -> Model:
        model = (await self.models()).get(model_id)
        if model is None:
            raise Refusal(404, "model_unknown", "This model is not on the list.")
        return model
