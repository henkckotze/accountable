"""What the Copilot's routes take and give, and the checks on the conversation the browser sends (Z2, Z6)."""

from collections.abc import Collection, Sequence
from typing import Annotated, Any, Literal, NoReturn

from pydantic import BaseModel, Field

from accountable import api

QUESTION_LIMIT = 2000

CONVERSATION_MESSAGE = "Send the conversation as the Copilot keeps it."
QUESTION_TOO_LONG = f"A question can be up to {QUESTION_LIMIT:,} characters."
EMPTY_QUESTION = "Type a question."

FIELD_MESSAGES = {"messages": CONVERSATION_MESSAGE}


class ToolCall(api.Request):
    """A tool the model asked for, with its arguments already read from JSON."""

    id: str
    name: str
    arguments: dict[str, Any]


class Question(api.Request):
    role: Literal["user"]
    content: str


class Answer(api.Request):
    role: Literal["assistant"]
    content: str | None = None
    tool_calls: list[ToolCall] = Field(default_factory=list)


class ToolResult(api.Request):
    """What the browser made of a tool's reply, or its refusal, or that the person cancelled."""

    role: Literal["tool"]
    tool_call_id: str
    content: str


Message = Annotated[Question | Answer | ToolResult, Field(discriminator="role")]


class Turn(api.Request):
    """The whole conversation so far: the backend keeps nothing between steps (Z2)."""

    messages: list[Message]


class Step(BaseModel):
    """The model's next step: an answer, tools to run, or both."""

    text: str | None
    tool_calls: list[ToolCall]


class Setup(BaseModel):
    """Whether the Copilot can be used. Never the key itself (Z15)."""

    ready: bool
    model: str
    problem: str | None


def check(messages: Sequence[Question | Answer | ToolResult], tool_names: Collection[str]) -> None:
    """Refuses a conversation the model couldn't have had: one that starts with anything but a question,
    a question too long or blank, a tool it wasn't given, a result for no call, or a call left unanswered."""
    if not messages or not isinstance(messages[0], Question):
        _refuse()
    waiting: set[str] = set()
    previous: Question | Answer | ToolResult | None = None
    for message in messages:
        if isinstance(message, Question):
            _check_question(message.content, waiting)
        elif isinstance(message, Answer):
            waiting = _calls_of(message, previous, waiting, tool_names)
        elif message.tool_call_id in waiting:
            waiting.discard(message.tool_call_id)
        else:
            _refuse()
        previous = message
    if waiting or isinstance(previous, Answer):
        _refuse()


def _check_question(content: str, waiting: set[str]) -> None:
    if waiting:
        _refuse()
    if not content.strip():
        _refuse(EMPTY_QUESTION)
    if len(content) > QUESTION_LIMIT:
        _refuse(QUESTION_TOO_LONG)


def _calls_of(
    answer: Answer, previous: Question | Answer | ToolResult | None, waiting: set[str], tool_names: Collection[str]
) -> set[str]:
    """The calls an answer leaves waiting for their results. It speaks only after a question or
    every result, with text or tools, and asks only for tools it was given, each call once."""
    ids = [call.id for call in answer.tool_calls]
    if waiting or isinstance(previous, Answer) or not (answer.content or ids):
        _refuse()
    if any(not call_id for call_id in ids) or len(set(ids)) != len(ids):
        _refuse()
    if any(call.name not in tool_names for call in answer.tool_calls):
        _refuse()
    return set(ids)


def _refuse(message: str = CONVERSATION_MESSAGE) -> NoReturn:
    raise api.FieldError({"messages": message})
