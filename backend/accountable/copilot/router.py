"""GET /copilot and POST /copilot/turn: whether the Copilot is set up, and one step of a question.

Both are plain functions, so FastAPI runs each on a thread of its own, and other requests carry on
while a step waits for the model (Backend rules). Neither writes anything: the browser sends the
whole conversation each step, and runs the tools itself, through the app's own routes (Z6).
"""

import json
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import select

from accountable import api, db
from accountable.auth import CurrentUser
from accountable.copilot import instructions, openrouter, schemas, tools
from accountable.settings import Copilot
from accountable.users import name_of, users

router = APIRouter(prefix="/copilot")


@router.get("")
def setup(request: Request) -> schemas.Setup:
    copilot: Copilot = request.app.state.copilot
    problem = openrouter.problem_with_settings(copilot, _words(request))
    return schemas.Setup(ready=problem is None, model=copilot.model, problem=problem)


@router.post("/turn")
def take_turn(body: schemas.Turn, request: Request, user: CurrentUser, today: api.Today) -> schemas.Step:
    schemas.check(body.messages, tools.names())
    told = instructions.written_for(_name_of(user), today)
    messages = [{"role": "system", "content": told}, *(_for_openrouter(message) for message in body.messages)]
    try:
        reply = openrouter.call(
            request.app.state.copilot, _words(request), messages, tools.for_the_model(), tools.names()
        )
    except openrouter.CopilotProblem as problem:
        raise HTTPException(problem.status, problem.message) from None
    return schemas.Step(
        text=reply.text,
        tool_calls=[
            schemas.ToolCall(id=id, name=name, arguments=arguments) for id, name, arguments in reply.tool_calls
        ],
    )


def _words(request: Request) -> openrouter.Words:
    return openrouter.SHARED_WORDS if request.app.state.shared_app else openrouter.LOCAL_WORDS


def _name_of(user_id: str) -> str:
    with db.reading() as conn:
        row = conn.execute(select(users.c.name, users.c.email).where(users.c.id == user_id)).one()
    return name_of(row.name, row.email)


def _for_openrouter(message: schemas.Question | schemas.Answer | schemas.ToolResult) -> dict[str, Any]:
    """A message as OpenRouter's chat completions take it, with each tool's arguments as JSON text."""
    if isinstance(message, schemas.Answer) and message.tool_calls:
        calls = [
            {
                "id": call.id,
                "type": "function",
                "function": {"name": call.name, "arguments": json.dumps(call.arguments)},
            }
            for call in message.tool_calls
        ]
        return {"role": "assistant", "content": message.content, "tool_calls": calls}
    if isinstance(message, schemas.ToolResult):
        return {"role": "tool", "tool_call_id": message.tool_call_id, "content": message.content}
    return {"role": message.role, "content": message.content}
