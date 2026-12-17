"""The backend with its clock stopped, for the screenshot runs in e2e/shots/.

The sample data's times are worked out from now, so with the clock running, two runs a minute
apart show different times on screen. A stopped clock gives every run the same data.

Usage, from the repo folder: uv run python -m e2e.shots.frozen_backend <port> <ISO time>
"""

import sys
from datetime import datetime

import uvicorn

from backend import clock

port = int(sys.argv[1])
frozen = datetime.fromisoformat(sys.argv[2])
clock.now = lambda: frozen
uvicorn.run("backend.main:create_app", factory=True, host="127.0.0.1", port=port, log_level="warning")
