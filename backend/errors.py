"""Errors the rules raise, and the responses the API turns them into.

401: no valid access token. 422: {"errors": {"<field>": "<message>"}}, with the messages the forms show
(spec 5.8). 404: {"detail": "Deal not found"}. 409: a blocked contact delete, with the deals that block it.
503: the sign-in service's keys couldn't be fetched, so no token can be checked.
"""


class NotSignedIn(Exception):
    """The request has no valid access token, so it gets a 401 and nothing else happens."""


class SignInServiceDown(Exception):
    """The project's signing keys couldn't be fetched from Supabase."""


class NotFound(Exception):
    def __init__(self, kind: str):
        super().__init__(f"{kind} not found")
        self.kind = kind


class ContactBlocked(Exception):
    """The contact is the main contact on these deals, so they can't be deleted yet."""

    def __init__(self, deals: list[dict]):
        super().__init__("This contact is the main contact on deals")
        self.deals = deals


class FieldErrors(Exception):
    """Field problems found after the request's shape was checked, such as a contact that doesn't exist."""

    def __init__(self, errors: dict[str, str]):
        super().__init__(", ".join(f"{k}: {v}" for k, v in errors.items()))
        self.errors = errors


# The message for any problem with a field that has no message of its own, such as a missing field.
FIELD_MESSAGES = {
    "name": "Enter a name",
    "email": "Enter a valid email address",
    "website": "Enter a website",
    "status": "Choose a status",
    "stage": "Choose a stage",
    "main_contact_id": "Choose a main contact",
    "organization_id": "Choose an organization",
    "value": "Enter a value of $0 or more",
    "probability": "Enter a probability from 0% to 100%",
    "close_date": "Choose a close date",
    "type": "Choose a type",
    "description": "Enter a description",
    "occurred_at": "Enter when it happened",
    "follow_up_date": "Choose a follow-up date",
    "follow_up_done": "Choose done or not done",
    "contact_id": "Choose a contact or a deal",
    "deal_id": "Choose a contact or a deal",
    "index": "Choose a place in the column",
    "dataset": "Choose sample or large",
}


def install(app) -> None:
    from fastapi import Request
    from fastapi.exceptions import RequestValidationError
    from fastapi.responses import JSONResponse

    @app.exception_handler(RequestValidationError)
    async def _invalid(_request: Request, exc: RequestValidationError):
        errors: dict[str, str] = {}
        for error in exc.errors():
            loc = [str(part) for part in error.get("loc", ()) if part not in ("body", "query", "path")]
            field = loc[0] if loc else "_"
            if field in errors:
                continue
            if error.get("type") == "accountable":
                errors[field] = error["msg"]
            elif error.get("type") == "json_invalid":
                errors["_"] = "The request isn't valid JSON"
            else:
                errors[field] = FIELD_MESSAGES.get(field, "Check this field")
        return JSONResponse(status_code=422, content={"errors": errors})

    @app.exception_handler(NotSignedIn)
    async def _not_signed_in(_request: Request, _exc: NotSignedIn):
        return JSONResponse(
            status_code=401, content={"detail": "Sign in to continue"}, headers={"WWW-Authenticate": "Bearer"}
        )

    @app.exception_handler(SignInServiceDown)
    async def _sign_in_down(_request: Request, _exc: SignInServiceDown):
        return JSONResponse(status_code=503, content={"detail": "Couldn't reach the sign-in service"})

    @app.exception_handler(FieldErrors)
    async def _fields(_request: Request, exc: FieldErrors):
        return JSONResponse(status_code=422, content={"errors": exc.errors})

    @app.exception_handler(NotFound)
    async def _missing(_request: Request, exc: NotFound):
        return JSONResponse(status_code=404, content={"detail": str(exc)})

    @app.exception_handler(ContactBlocked)
    async def _blocked(_request: Request, exc: ContactBlocked):
        return JSONResponse(
            status_code=409,
            content={
                "detail": "This contact is the main contact on these deals. "
                "Give each one another main contact before deleting this contact.",
                "deals": exc.deals,
            },
        )
