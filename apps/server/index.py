"""Vercel starts the server from this file. DEPLOY.md says how."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

from kloster_server.vercel import hosted

app = hosted()
