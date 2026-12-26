import logging
import os
import sys

import uvicorn

from .app import create_app
from .config import ConfigError, load

# How long answers that are still being written may go on after the server is told to stop. The
# host waits 300 seconds (render.yaml), and the last charges need some of them.
PUBLIC_STOP_SECONDS = 240


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    # httpx writes every address it calls, with the ids of answers in it.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    try:
        config = load()
    except ConfigError as error:
        sys.exit(str(error))
    host = "0.0.0.0" if config.public else "127.0.0.1"  # noqa: S104
    port = int(os.environ.get("PORT", "8787"))
    uvicorn.run(
        create_app(config),
        host=host,
        port=port,
        access_log=False,
        timeout_graceful_shutdown=PUBLIC_STOP_SECONDS if config.public else 5,
    )


if __name__ == "__main__":
    main()
