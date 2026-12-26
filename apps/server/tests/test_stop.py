import threading
import time
from contextlib import suppress

import httpx
from conftest import CHEAP, World


def test_a_stop_in_the_middle_of_an_answer_still_charges(world: World) -> None:
    openrouter = world.gateway._config.openrouter_url
    stopped = World(world.database_url, world.fake, openrouter)
    stopped.running.server.config.timeout_graceful_shutdown = 1
    who = stopped.sign_in()
    world.fake.gate.clear()
    body = {"model": CHEAP, "stream": True, "messages": [{"role": "user", "content": "Salom"}]}
    begun = threading.Event()

    def read() -> None:
        with (
            suppress(httpx.HTTPError),
            stopped.http.stream("POST", "/v1/chat/completions", json=body, headers=who) as answer,
        ):
            for _ in answer.iter_raw():
                begun.set()

    threading.Thread(target=read, daemon=True).start()
    assert begun.wait(10)
    started = time.monotonic()
    stopped.running.stop()
    assert not stopped.running.thread.is_alive()
    assert time.monotonic() - started < 10
    # The server itself charged it. Nothing is left for the next one to tidy up.
    assert world.sql("SELECT status, cost FROM requests") == [{"status": "settled", "cost": 1_000}]
