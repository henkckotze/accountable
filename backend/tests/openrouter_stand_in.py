"""A stand-in for OpenRouter's chat completions, so no test calls a real model or spends a key.

It listens on a port the system picks, records each request it gets, and answers with what the
test gives it, in order: a reply, a status, a body that isn't JSON, a body that trickles in, or
silence until the test is over.
"""

import json
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any


@dataclass
class Received:
    """One request as the stand-in got it."""

    headers: dict[str, str]
    body: dict[str, Any]


@dataclass
class Answer:
    status: int = 200
    body: bytes = b""
    trickle_seconds: float = 0.0
    silent: bool = False


def text_reply(text: str) -> dict[str, Any]:
    """A reply with text alone, as OpenRouter gives one."""
    return completion({"role": "assistant", "content": text})


def tools_reply(*calls: tuple[str, str, Any], text: str | None = None) -> dict[str, Any]:
    """A reply asking for tools, each (id, name, arguments), with arguments sent as JSON text unless given as text."""
    tool_calls = [
        {
            "id": call_id,
            "type": "function",
            "function": {"name": name, "arguments": arguments if isinstance(arguments, str) else json.dumps(arguments)},
        }
        for call_id, name, arguments in calls
    ]
    return completion({"role": "assistant", "content": text, "tool_calls": tool_calls})


def completion(message: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": "gen-stand-in",
        "object": "chat.completion",
        "model": "stand-in/model",
        "choices": [{"index": 0, "finish_reason": "stop", "message": message}],
    }


@dataclass
class StandInOpenRouter:
    received: list[Received] = field(default_factory=list)
    answers: list[Answer] = field(default_factory=list)
    released: threading.Event = field(default_factory=threading.Event)

    def __post_init__(self) -> None:
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), _handler_for(self))
        self.server.daemon_threads = True
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()

    @property
    def address(self) -> str:
        return f"http://127.0.0.1:{self.server.server_port}/api/v1/chat/completions"

    def reply(self, body: dict[str, Any]) -> None:
        self.answers.append(Answer(body=json.dumps(body).encode()))

    def refuse(self, status: int, message: str = "Refused") -> None:
        self.refuse_with(status, {"error": {"code": status, "message": message}})

    def refuse_with(self, status: int, body: dict[str, Any] | bytes, *, trickle_seconds: float = 0.0) -> None:
        """A refusal with this status and body, such as OpenRouter's error with its metadata, or a page that isn't JSON."""
        raw = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.answers.append(Answer(status=status, body=raw, trickle_seconds=trickle_seconds))

    def send_raw(self, body: bytes, *, trickle_seconds: float = 0.0) -> None:
        self.answers.append(Answer(body=body, trickle_seconds=trickle_seconds))

    def stay_silent(self) -> None:
        self.answers.append(Answer(silent=True))

    def close(self) -> None:
        self.released.set()
        self.server.shutdown()
        self.server.server_close()

    def next_answer(self) -> Answer:
        return self.answers.pop(0) if self.answers else Answer(body=json.dumps(text_reply("Hello")).encode())


def _handler_for(stand_in: StandInOpenRouter) -> Callable[..., BaseHTTPRequestHandler]:
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length))
            stand_in.received.append(Received(headers=dict(self.headers.items()), body=body))
            answer = stand_in.next_answer()
            if answer.silent:
                stand_in.released.wait(timeout=10)
                return
            self.send_response(answer.status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(answer.body)))
            self.end_headers()
            self._write(answer)

        def _write(self, answer: Answer) -> None:
            if not answer.trickle_seconds:
                self.wfile.write(answer.body)
                return
            # A byte at a time, spread over the time given, so no one read waits long.
            pause = answer.trickle_seconds / max(len(answer.body), 1)
            try:
                for byte in answer.body:
                    self.wfile.write(bytes([byte]))
                    self.wfile.flush()
                    time.sleep(pause)
            except (BrokenPipeError, ConnectionResetError):
                pass  # The backend stopped waiting, as it should.

        def log_message(self, format: str, *args: Any) -> None:
            """Quiet, so a test's output shows only what the app prints."""

    return Handler
