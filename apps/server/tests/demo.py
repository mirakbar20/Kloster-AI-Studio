"""Shows the server with a fake OpenRouter and invented people. Nothing leaves this computer.

    uv run python tests/demo.py

With a key and products of the test mode of Dodo Payments in .env, buying works with test cards:

    uv run --env-file .env python tests/demo.py

Only accounts, without models and payments:

    uv run python tests/demo.py --accounts

The page of the owner opens at the address that is printed. The code to sign in is printed too.
"""

import os
import sys
import tempfile
from pathlib import Path

import pixeltable_pgserver
from conftest import CHEAP, DEAR, OWNER, FakeOpenRouter, FakeProviders, Running, World

from kloster_server.config import SOLD


class PrintedMail:
    def send_code(self, email: str, code: str, language: str) -> None:
        print(f"Code for {email}: {code}", flush=True)


def shop() -> dict[str, object]:
    key = os.environ.get("DODO_API_KEY", "").strip()
    if not key:
        return {}
    if os.environ.get("DODO_MODE", "test").strip() not in ("", "test"):
        sys.exit("The demo works only with the test mode of Dodo Payments.")
    names = {item: os.environ.get(f"DODO_PRODUCT_{item.upper()}", "").strip() for item in SOLD}
    return {
        "dodo_key": key,
        "dodo_webhook_secret": os.environ.get("DODO_WEBHOOK_SECRET", "").strip(),
        "dodo_products": tuple((item, product) for item, product in names.items() if product),
    }


def main() -> None:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        database = pixeltable_pgserver.get_server(Path(folder))
        fake = FakeOpenRouter()
        models = "--accounts" not in sys.argv
        # The buttons of Google and GitHub sign in as this invented person at once.
        providers = FakeProviders()
        providers.person["email"] = "google-or-github@example.com"
        providers.name = "Alex Example"
        icons = Path(__file__).parents[2] / "desktop" / "src-tauri" / "icons"
        providers.image = (icons / "128x128.png").read_bytes()
        site = os.environ.get("KLOSTER_SITE", "http://localhost:4321")
        port = int(os.environ.get("PORT", "0"))
        world = World(
            database.get_uri(),
            fake,
            Running(fake.app).url,
            port,
            site=site,
            provider_url=Running(providers.app).url,
            host="localhost",
            models=models,
            **(shop() if models else {}),
        )
        for name, dollars, model in (("ali", 0, CHEAP), ("vera", 70, DEAR), ("john", 10, DEAR)):
            who = world.sign_in(f"{name}@example.com")
            if not models:
                continue
            if dollars:
                world.give(f"{name}@example.com", dollars)
            for step in range(1, 4):
                fake.cost = 0.003 * step if model == CHEAP else 0.4 * step
                world.ask(who, model)
        world.mail.send_code = PrintedMail().send_code  # type: ignore[method-assign]
        print(f"Payments: {'test mode' if world.shop.on else 'off'}", flush=True)
        print(f"Open {world.running.url}/owner and sign in as {OWNER}", flush=True)
        try:
            # On Windows, Ctrl+C does not end a wait without a time.
            while world.running.thread.is_alive():
                world.running.thread.join(1)
        except KeyboardInterrupt:
            world.running.stop()
        finally:
            database.cleanup()


if __name__ == "__main__":
    main()
