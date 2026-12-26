"""Passes a request on to OpenRouter with our key and finds out what it cost.

Texts of requests and answers are never stored or logged.
"""

import asyncio
import hashlib
import hmac
import json
import logging
import math
from collections.abc import AsyncIterator, Callable, Coroutine
from decimal import Decimal, InvalidOperation
from typing import Any

import httpx
from fastapi.responses import JSONResponse, Response, StreamingResponse
from starlette.types import Receive, Scope, Send

from . import credits
from .catalog import MICRO, PRICE_SPREAD, Catalog, Model, Price
from .config import Config
from .credits import Hold, Usage
from .db import Conn, Database
from .errors import Refusal

log = logging.getLogger("kloster")

MAX_BODY = 8 * 1024 * 1024
MAX_ANSWER = 64 * 1024 * 1024
MAX_LINE = 4 * 1024 * 1024
DEFAULT_OUTPUT = 32_000
REQUEST_SECONDS = 15 * 60
PASSED = (
    "frequency_penalty",
    "messages",
    "parallel_tool_calls",
    "presence_penalty",
    "reasoning",
    "reasoning_effort",
    "response_format",
    "seed",
    "stop",
    "temperature",
    "tool_choice",
    "tools",
    "top_p",
    "verbosity",
)


def _wrong(message: str) -> Refusal:
    return Refusal(400, "request_invalid", message)


def _check_messages(messages: object) -> None:
    if not isinstance(messages, list) or not messages:
        raise _wrong("The request has no messages.")
    for message in messages:
        if not isinstance(message, dict):
            raise _wrong("A message is not valid.")
        content = message.get("content")
        parts = content if isinstance(content, list) else []
        if any(not isinstance(part, dict) or part.get("type") != "text" for part in parts):
            raise _wrong("Only text can be sent to Kloster models.")


def _check_tools(tools: object) -> None:
    # OpenRouter runs some tools itself, such as web search, and charges for them separately.
    if tools is not None and (
        not isinstance(tools, list)
        or any(not isinstance(tool, dict) or tool.get("type") != "function" for tool in tools)
    ):
        raise _wrong("Only function tools can be used.")


def wanted_output(body: dict[str, Any], model: Model) -> int:
    value = body.get("max_completion_tokens") or body.get("max_tokens") or DEFAULT_OUTPUT
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise _wrong("The length of the answer is not valid.")
    return min(value, model.max_output or value)


def count_input(payload: dict[str, Any]) -> int:
    """More than the real count: a token is rarely shorter than three bytes of text."""
    text = json.dumps(
        {key: payload.get(key) for key in ("messages", "tools", "response_format")},
        ensure_ascii=False,
        separators=(",", ":"),
    )
    return math.ceil(len(text.encode()) / 3) + 200


def read_usage(answer: object) -> Usage | None:
    usage = answer.get("usage") if isinstance(answer, dict) else None
    if not isinstance(usage, dict) or isinstance(usage.get("cost"), bool | None):
        return None
    cost = to_micros(usage["cost"])
    if cost is None:
        return None
    details = usage.get("prompt_tokens_details")
    cached = details.get("cached_tokens") if isinstance(details, dict) else None

    def count(value: object) -> int | None:
        return value if isinstance(value, int) else None

    return Usage(
        cost,
        count(usage.get("prompt_tokens")),
        count(cached),
        count(usage.get("completion_tokens")),
    )


def to_micros(dollars: object) -> int | None:
    try:
        amount = Decimal(str(dollars))
    except InvalidOperation:
        return None
    return math.ceil(amount * MICRO) if amount.is_finite() and amount >= 0 else None


def _upstream_refusal(status: int, answer: object) -> Refusal:
    error = answer.get("error") if isinstance(answer, dict) else None
    message = str(error.get("message", ""))[:500] if isinstance(error, dict) else ""
    if status in (401, 402, 403):
        # Our key or our money, not the person's. The owner sees it in the log.
        log.error("OpenRouter refused our key with status %s", status)
        return Refusal(503, "service_unavailable", "Kloster models are not available right now.")
    if status == 429:
        return Refusal(429, "model_busy", "The model is busy. Try again in a minute.")
    if status in (400, 404, 413, 422):
        return Refusal(status, "model_refused", message or "The model refused the request.")
    return Refusal(502, "model_failed", "The model did not answer. Try again.")


class _Reading:
    """What is learned about the price while an answer passes through."""

    def __init__(self) -> None:
        self.usage: Usage | None = None
        self.generation: str | None = None

    def see(self, answer: object) -> None:
        self.usage = read_usage(answer) or self.usage
        if isinstance(answer, dict) and isinstance(answer.get("id"), str):
            self.generation = self.generation or answer["id"]


class _Answer(StreamingResponse):
    """Runs `at_end` however the answer ends, also when the person leaves before it begins."""

    def __init__(self, pieces: AsyncIterator[bytes], at_end: Callable[[], None], kind: str) -> None:
        super().__init__(
            pieces,
            media_type=kind,
            headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
        )
        self._at_end = at_end

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        try:
            async with asyncio.timeout(REQUEST_SECONDS):
                await super().__call__(scope, receive, send)
        except TimeoutError:
            log.warning("An answer took too long and was cut off")
        finally:
            self._at_end()


class Gateway:
    def __init__(
        self, config: Config, database: Database, http: httpx.AsyncClient, catalog: Catalog
    ) -> None:
        self._config = config
        self._database = database
        self._http = http
        self._catalog = catalog
        self._tasks: set[asyncio.Task[None]] = set()
        # Requests that may still start a task to charge them.
        self._running = 0
        self._headers = {"Authorization": f"Bearer {config.openrouter_key}"}
        self.price_delays: tuple[float, ...] = (1, 4, 15)

    async def _in_database[T](self, work: Callable[[Conn], T]) -> T:
        def run() -> T:
            with self._database.transaction() as conn:
                return work(conn)

        return await asyncio.to_thread(run)

    def _start(self, work: Coroutine[Any, Any, None]) -> None:
        task = asyncio.create_task(work)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def finish_tasks(self) -> None:
        while self._tasks or self._running:
            if self._tasks:
                await asyncio.gather(*self._tasks, return_exceptions=True)
            else:
                await asyncio.sleep(0.05)

    def _payload(
        self, body: dict[str, Any], user_id: int, model: Model, listed: Price
    ) -> dict[str, Any]:
        _check_messages(body.get("messages"))
        _check_tools(body.get("tools"))
        payload = {key: body[key] for key in PASSED if body.get(key) is not None}
        payload["model"] = model.id
        payload["stream"] = body.get("stream") is True
        payload["provider"] = {
            # Companies that keep or learn from what people send are not used.
            "data_collection": "deny",
            "max_price": {
                "prompt": float(listed.input * PRICE_SPREAD),
                "completion": float(listed.output * PRICE_SPREAD),
            },
        }
        # Lets OpenRouter stop one person who breaks its rules without knowing who that is.
        payload["user"] = hmac.new(
            self._config.secret.encode(), f"user:{user_id}".encode(), hashlib.sha256
        ).hexdigest()[:32]
        return payload

    async def chat(self, user_id: int, body: dict[str, Any]) -> Response:
        model_id = body.get("model")
        if not isinstance(model_id, str):
            raise _wrong("The request names no model.")
        model = await self._catalog.find(model_id)
        input_tokens = count_input(body)
        price = model.highest_price(input_tokens)
        payload = self._payload(body, user_id, model, model.list_price(input_tokens))
        wanted = wanted_output(body, model)
        hold: Hold = await self._in_database(
            lambda conn: credits.hold(
                conn,
                user_id,
                model.id,
                free_model=model.free,
                price=price,
                input_tokens=input_tokens,
                wanted_output=wanted,
            )
        )
        payload["max_tokens"] = hold.max_output
        self._running += 1
        try:
            return await self._send(hold.request_id, payload)
        except BaseException:
            self._running -= 1
            raise

    async def _send(self, request_id: int, payload: dict[str, Any]) -> Response:
        request = self._http.build_request(
            "POST",
            f"{self._config.openrouter_url}/chat/completions",
            json=payload,
            headers=self._headers,
            timeout=httpx.Timeout(300, connect=15),
        )
        reading = _Reading()
        try:
            answer = await self._http.send(request, stream=True)
        except httpx.ConnectError as error:
            await self._in_database(lambda conn: credits.close(conn, request_id, "released"))
            raise Refusal(502, "model_failed", "The model did not answer. Try again.") from error
        except BaseException as error:
            # It may have reached the model, so it still counts in the shared limits.
            self._start(self._finish(request_id, reading))
            if isinstance(error, httpx.HTTPError):
                raise Refusal(502, "model_failed", "The model did not answer.") from error
            raise

        reading.generation = answer.headers.get("x-generation-id")
        if answer.status_code != 200:
            text = b""
            try:
                async for chunk in answer.aiter_bytes():
                    text += chunk
                    if len(text) > 65_536:
                        break
            except httpx.HTTPError:
                pass
            await answer.aclose()
            await self._in_database(lambda conn: credits.close(conn, request_id, "released"))
            raise _upstream_refusal(answer.status_code, _parse(text))

        if reading.generation:
            generation = reading.generation
            await self._in_database(
                lambda conn: credits.remember_generation(conn, request_id, generation)
            )

        def at_end() -> None:
            self._running -= 1
            self._start(self._end(request_id, answer, reading))

        stream = payload["stream"]
        pieces = self._events(answer, reading) if stream else self._whole(answer, reading)
        return _Answer(
            self._charged(request_id, reading, pieces),
            at_end,
            "text/event-stream" if stream else "application/json",
        )

    async def _settle(self, request_id: int, usage: Usage) -> None:
        await self._in_database(lambda conn: credits.settle(conn, request_id, usage))

    async def _give_up(self, request_id: int) -> None:
        await self._in_database(lambda conn: credits.close(conn, request_id, "lost"))

    async def _charged(
        self, request_id: int, reading: _Reading, pieces: AsyncIterator[bytes]
    ) -> AsyncIterator[bytes]:
        """Charges before the last piece goes out, so that the next request of an agent finds
        the rest of the held credits free again."""
        charged = False
        try:
            async for piece in pieces:
                if reading.usage is not None and not charged:
                    charged = True
                    await self._settle(request_id, reading.usage)
                yield piece
        except httpx.HTTPError:
            log.warning("The answer to request %s was cut off", request_id)

    async def _end(self, request_id: int, answer: httpx.Response, reading: _Reading) -> None:
        await answer.aclose()
        await self._finish(request_id, reading)

    async def _events(self, answer: httpx.Response, reading: _Reading) -> AsyncIterator[bytes]:
        rest = b""
        size = 0
        async for chunk in answer.aiter_bytes():
            size += len(chunk)
            *lines, rest = (rest + chunk).split(b"\n")
            if size > MAX_ANSWER or len(rest) > MAX_LINE:
                return
            out = b"".join(self._line(line, reading) + b"\n" for line in lines)
            if out:
                yield out
        if rest:
            yield self._line(rest, reading)

    @staticmethod
    def _line(line: bytes, reading: _Reading) -> bytes:
        if not line.startswith(b"data:") or line[5:].strip() == b"[DONE]":
            return line
        event = _parse(line[5:])
        reading.see(event)
        return b"data: " + _public(event) if isinstance(event, dict) else line

    async def _whole(self, answer: httpx.Response, reading: _Reading) -> AsyncIterator[bytes]:
        """OpenRouter sends spaces while the model works. They go on, so that nothing in between
        takes the connection for a dead one."""
        text = bytearray()
        async for chunk in answer.aiter_bytes():
            if not text and not chunk.strip():
                yield chunk
                continue
            text += chunk
            if len(text) > MAX_ANSWER:
                return
        result = _parse(bytes(text))
        reading.see(result)
        if isinstance(result, dict):
            yield _public(result)

    async def _finish(self, request_id: int, reading: _Reading) -> None:
        usage, generation = reading.usage, reading.generation
        if usage is not None:
            await self._settle(request_id, usage)
            return
        if generation is None:
            await self._give_up(request_id)
            return

        def remember(conn: Conn) -> None:
            credits.remember_generation(conn, request_id, generation)
            credits.wait_for_price(conn, request_id)

        await self._in_database(remember)
        for delay in self.price_delays:
            await asyncio.sleep(delay)
            if await self._look_up(request_id, generation):
                return

    async def _look_up(self, request_id: int, generation: str) -> bool:
        try:
            answer = await self._http.get(
                f"{self._config.openrouter_url}/generation",
                params={"id": generation},
                headers=self._headers,
                timeout=20,
            )
            data = answer.json().get("data") if answer.status_code == 200 else None
        except (httpx.HTTPError, ValueError, AttributeError):
            return False
        cost = to_micros(data.get("total_cost")) if isinstance(data, dict) else None
        if cost is None or not isinstance(data, dict):
            return False
        usage = Usage(cost, data.get("tokens_prompt"), None, data.get("tokens_completion"))
        await self._settle(request_id, usage)
        return True

    async def tidy(self) -> None:
        """Finishes what was left by a restart or by a price that came late."""

        def left(conn: Conn) -> list[tuple[int, str | None, bool]]:
            rows = conn.execute(
                """SELECT id, generation_id, created_at < now() - interval '30 minutes' AS old
                   FROM requests
                   WHERE status = 'pending' AND created_at < now() - interval '1 minute'
                      OR status = 'open' AND created_at < now() - make_interval(mins => %s)
                   ORDER BY id LIMIT 200""",
                (credits.OPEN_MINUTES,),
            ).fetchall()
            return [(row["id"], row["generation_id"], row["old"]) for row in rows]

        for request_id, generation, old in await self._in_database(left):
            if generation and await self._look_up(request_id, generation):
                continue
            if generation is None or old:
                await self._give_up(request_id)


def _parse(text: bytes) -> object:
    try:
        return json.loads(text)
    except ValueError:
        return None


def _public(answer: dict[str, Any]) -> bytes:
    """Without the number of our account, which OpenRouter puts next to errors."""
    shown = {key: value for key, value in answer.items() if key != "user_id"}
    return json.dumps(shown, ensure_ascii=False, separators=(",", ":")).encode()


def refusal_response(refusal: Refusal) -> JSONResponse:
    return JSONResponse(refusal.body(), status_code=refusal.status)
