"""The one call to OpenRouter's chat completions, and Z18's words for whatever goes wrong with it.

Python's own urllib makes the call, as the token check's key fetch does, so no package is added.
The address is fixed here, never taken from a setting or a request, so the key can't be pointed
anywhere else (security.md). The key goes only in the call's Authorization header: no reply,
message or log line here carries it.

The panel says what went wrong in the app's own words. OpenRouter's own reason for a failed call,
such as which limit it hit, goes to the backend's log, so whoever runs the app can see it in the
terminal or on Render.
"""

import json
import logging
import time
import urllib.error
import urllib.request
from collections.abc import Collection
from dataclasses import dataclass
from typing import Any

from accountable.settings import Copilot

ADDRESS = "https://openrouter.ai/api/v1/chat/completions"
TIME_LIMIT_SECONDS = 60.0
CHUNK_BYTES = 64 * 1024
# The most an answer can run to, thinking included. Without a cap OpenRouter holds back enough of a
# key's credit limit for the model's longest answer, often 65,536 tokens, before it starts, and refuses
# with a 402 when the limit can't cover that, so a key with a small limit couldn't be used (Z16).
MOST_ANSWER_TOKENS = 8192
# Long enough for any reason OpenRouter gives, short enough that a page of HTML can't flood the log.
LOGGED_CHARACTERS = 500
# What OpenRouter's metadata says about a refusal. Its `raw` field, the provider's own reply, is left
# out, because a provider can quote back what it was sent.
LOGGED_METADATA = ("limit_source", "reason", "remedy_hint", "provider_name")

log = logging.getLogger("accountable.copilot")

SEARCHES_THE_WEB = 'OPENROUTER_MODEL names a model that searches the web, which the Copilot doesn\'t use. Choose one without ":online".'
LIMIT_REACHED = (
    "OpenRouter's limit for this key has been reached. Wait a minute and try again. "
    "If it happens again, today's limit is used up."
)
NO_CREDIT = "The key has no credit left for this model."
TOO_LONG = "The model took too long to answer."
NO_ANSWER = "The model didn't answer."
UNUSABLE = "The model's answer couldn't be used. Try again, or set OPENROUTER_MODEL to a model that can use tools."


@dataclass(frozen=True)
class Words:
    """The messages that say what to do, which differ between the two copies, as N5's do."""

    not_set_up: str
    key_refused: str
    unreachable: str


LOCAL_WORDS = Words(
    not_set_up="The Copilot needs an OpenRouter key. Add OPENROUTER_API_KEY to .env, then restart Accountable.",
    key_refused="OpenRouter refused the key. Check OPENROUTER_API_KEY.",
    unreachable="Can't reach OpenRouter. Check your internet connection.",
)
SHARED_WORDS = Words(
    not_set_up="The Copilot isn't set up yet. It needs OPENROUTER_API_KEY in the app's settings on Render.",
    key_refused="OpenRouter refused the key. Check OPENROUTER_API_KEY in the app's settings on Render.",
    unreachable="Can't reach OpenRouter. Try again in a few minutes.",
)


class CopilotProblem(Exception):
    """Something Z18 has words for, with the status the browser gets it with. Never a 401,
    which the browser keeps for its own sign-in (U6)."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


@dataclass(frozen=True)
class Reply:
    """The model's next step: its text, and the tools it asks for as (id, name, arguments)."""

    text: str | None
    tool_calls: list[tuple[str, str, dict[str, Any]]]


def problem_with_settings(copilot: Copilot, words: Words) -> str | None:
    """Why the Copilot can't be used as it's set up, or None when it can."""
    if copilot.key is None:
        return words.not_set_up
    if copilot.model.lower().endswith(":online"):
        return SEARCHES_THE_WEB
    return None


def call(
    copilot: Copilot,
    words: Words,
    messages: list[dict[str, Any]],
    tools: list[dict[str, Any]],
    tool_names: Collection[str],
) -> Reply:
    """Asks the model for its next step. Raises CopilotProblem with Z18's words for anything that goes wrong."""
    key = copilot.key
    problem = problem_with_settings(copilot, words)
    if problem is not None or key is None:
        raise CopilotProblem(503, problem or words.not_set_up)
    # The model, the conversation, the tools and the cap: nothing that turns on a plugin or web search (Z16).
    body = json.dumps(
        {"model": copilot.model, "messages": messages, "tools": tools, "max_tokens": MOST_ANSWER_TOKENS}
    ).encode()
    request = urllib.request.Request(
        ADDRESS,
        data=body,
        method="POST",
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    return _reply_from(_parsed(_send(request, words, key)), tool_names, words, key)


def _send(request: urllib.request.Request, words: Words, key: str) -> bytes:
    deadline = time.monotonic() + TIME_LIMIT_SECONDS
    try:
        with urllib.request.urlopen(request, timeout=TIME_LIMIT_SECONDS) as response:
            return _read_until(response, deadline)
    except urllib.error.HTTPError as error:
        _log_failure(error.code, _error_body(error, deadline), key)
        raise CopilotProblem(*_for_status(error.code, words)) from None
    except TimeoutError:
        raise CopilotProblem(504, TOO_LONG) from None
    except urllib.error.URLError as error:
        if isinstance(error.reason, TimeoutError):
            raise CopilotProblem(504, TOO_LONG) from None
        raise CopilotProblem(502, words.unreachable) from None
    except OSError:
        # The connection dropped once OpenRouter had it.
        raise CopilotProblem(502, NO_ANSWER) from None


def _read_until(response: Any, deadline: float) -> bytes:
    """The whole reply, read a piece at a time, so one that trickles in still stops at the time limit (Z17)."""
    chunks = []
    while chunk := response.read1(CHUNK_BYTES):
        chunks.append(chunk)
        if time.monotonic() > deadline:
            raise TimeoutError
    return b"".join(chunks)


def _error_body(error: urllib.error.HTTPError, deadline: float) -> bytes:
    """What OpenRouter said with its refusal, within the same time limit, or nothing if it can't be read."""
    try:
        return _read_until(error, deadline)
    except (TimeoutError, OSError):
        return b""
    finally:
        error.close()


def _log_failure(status: int, said: bytes | dict[str, Any], key: str) -> None:
    """Logs OpenRouter's own reason for a failed call, from its `error` object, or the start of whatever it sent."""
    body: Any = said
    if isinstance(said, bytes):
        try:
            body = json.loads(said)
        except ValueError:
            body = said.decode("utf-8", "replace")
    error = body.get("error") if isinstance(body, dict) else None
    if isinstance(error, dict):
        metadata = error.get("metadata") if isinstance(error.get("metadata"), dict) else {}
        details = [f"{name}: {metadata[name]}" for name in LOGGED_METADATA if metadata.get(name)]
        reason = str(error.get("message") or "no message") + (f" ({', '.join(details)})" if details else "")
    else:
        reason = str(body).strip() or "no message"
    line = f"The Copilot's call to OpenRouter failed with {status}: {reason}"
    # The key comes out before the line is cut, so a key cut in half can't leave its start in the log.
    log.warning(line.replace(key, "[the key]")[:LOGGED_CHARACTERS])


def _for_status(status: int, words: Words) -> tuple[int, str]:
    """The status and words for one of OpenRouter's refusals."""
    if status == 401:
        return 502, words.key_refused
    if status == 402:
        return 502, NO_CREDIT
    if status == 429:
        return 429, LIMIT_REACHED
    if status in (408, 504, 524):
        return 504, TOO_LONG
    # A request the model can't take, such as tools sent to one that can't use them.
    if status in (400, 404, 413, 422):
        return 502, UNUSABLE
    return 502, NO_ANSWER


def _parsed(raw: bytes) -> dict[str, Any]:
    try:
        body = json.loads(raw)
    except ValueError:
        raise CopilotProblem(502, NO_ANSWER) from None
    if not isinstance(body, dict):
        raise CopilotProblem(502, NO_ANSWER)
    return body


def _reply_from(body: dict[str, Any], tool_names: Collection[str], words: Words, key: str) -> Reply:
    """The model's text and tools. OpenRouter can send an error with a 200, at the top or on the choice."""
    choice = _first_choice(body)
    error = body.get("error") or (choice or {}).get("error")
    if isinstance(error, dict):
        code = error.get("code")
        status = code if isinstance(code, int) else 502
        _log_failure(status, {"error": error}, key)
        raise CopilotProblem(*_for_status(status, words))
    message = (choice or {}).get("message")
    if not isinstance(message, dict):
        raise CopilotProblem(502, NO_ANSWER)
    content = message.get("content")
    text = content if isinstance(content, str) and content.strip() else None
    calls = [_tool_call(call, tool_names) for call in message.get("tool_calls") or []]
    if text is None and not calls:
        raise CopilotProblem(502, UNUSABLE)
    return Reply(text=text, tool_calls=calls)


def _first_choice(body: dict[str, Any]) -> dict[str, Any] | None:
    choices = body.get("choices")
    if isinstance(choices, list) and choices and isinstance(choices[0], dict):
        return choices[0]
    return None


def _tool_call(call: Any, tool_names: Collection[str]) -> tuple[str, str, dict[str, Any]]:
    """One tool call, as (id, name, arguments). One the Copilot wasn't given, or whose arguments aren't
    a JSON object, makes the answer one it can't use."""
    function = call.get("function") if isinstance(call, dict) else None
    if not isinstance(function, dict) or not call.get("id") or function.get("name") not in tool_names:
        raise CopilotProblem(502, UNUSABLE)
    arguments = function.get("arguments") or "{}"
    try:
        parsed = json.loads(arguments) if isinstance(arguments, str) else arguments
    except ValueError:
        raise CopilotProblem(502, UNUSABLE) from None
    if not isinstance(parsed, dict):
        raise CopilotProblem(502, UNUSABLE)
    return str(call["id"]), function["name"], parsed
