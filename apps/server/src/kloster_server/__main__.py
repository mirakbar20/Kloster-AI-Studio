import logging
import os
import sys

import uvicorn

from .app import create_app
from .config import ConfigError, load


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
    uvicorn.run(create_app(config), host=host, port=port, access_log=False)


if __name__ == "__main__":
    main()
