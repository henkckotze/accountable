"""The stand-in for Supabase Auth (sign-in.md), on only with ACCOUNTABLE_STAND_IN_AUTH=1.

It answers the requests the frontend's auth client makes to Supabase Auth, with the same shapes and
errors, so the end-to-end tests and ui-check go through the real sign-in code without anyone's real
password and without reaching Supabase. Only the made-up teammates can sign in, with the password
"stand-in". Its tokens are signed with an ES256 key pair made when the backend starts, and the backend
checks them with the same code it uses for Supabase's (backend.auth), given this key.
"""

import secrets
import threading
import time
import uuid
from datetime import UTC, datetime
from typing import Annotated, Any

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, Body, Request, Response
from fastapi.responses import JSONResponse
from jwt import PyJWK
from jwt.algorithms import ECAlgorithm

from backend.auth import AUDIENCE, StaticKeys, TokenChecker
from backend.errors import NotSignedIn
from backend.teammates import TEAMMATES, Teammate

URL = "/stand-in-auth"
ISSUER = f"{URL}/auth/v1"
PASSWORD = "stand-in"
KEY_ID = "stand-in"
TOKEN_LIFETIME = 3600
# Supabase's error bodies carry a string "code" from this API version on, and auth-js reads it so.
API_VERSION = "2024-01-01"
ACCOUNTS_CREATED = "2026-01-05T09:00:00Z"

_private_key = ec.generate_private_key(ec.SECP256R1())
_by_email = {teammate.email: teammate for teammate in TEAMMATES}
_by_id = {teammate.id: teammate for teammate in TEAMMATES}
# Refresh token -> (user id, session id). Each refresh token works once, as Supabase's do.
_refresh_tokens: dict[str, tuple[str, str]] = {}
_lock = threading.Lock()

router = APIRouter(prefix=ISSUER)


def public_key() -> PyJWK:
    jwk = ECAlgorithm.to_jwk(_private_key.public_key(), as_dict=True)
    return PyJWK.from_dict({**jwk, "kid": KEY_ID, "alg": "ES256", "use": "sig"})


def checker() -> TokenChecker:
    return TokenChecker(ISSUER, StaticKeys(public_key()))


def sign(claims: dict[str, Any]) -> str:
    return jwt.encode(claims, _private_key, algorithm="ES256", headers={"kid": KEY_ID})


def access_token(
    user_id: str,
    email: str,
    *,
    issued_at: int | None = None,
    lifetime: int = TOKEN_LIFETIME,
    issuer: str = ISSUER,
    session_id: str | None = None,
) -> str:
    """An access token with the claims Supabase puts in its own."""
    issued_at = int(time.time()) if issued_at is None else issued_at
    return sign(
        {
            "iss": issuer,
            "sub": user_id,
            "aud": AUDIENCE,
            "exp": issued_at + lifetime,
            "iat": issued_at,
            "email": email,
            "phone": "",
            "app_metadata": {"provider": "email", "providers": ["email"]},
            "user_metadata": {},
            "role": "authenticated",
            "aal": "aal1",
            "amr": [{"method": "password", "timestamp": issued_at}],
            "session_id": session_id or str(uuid.uuid4()),
            "is_anonymous": False,
        }
    )


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status, content={"code": code, "message": message}, headers={"x-supabase-api-version": API_VERSION}
    )


def _user(teammate: Teammate) -> dict[str, Any]:
    return {
        "id": teammate.id,
        "aud": AUDIENCE,
        "role": "authenticated",
        "email": teammate.email,
        "email_confirmed_at": ACCOUNTS_CREATED,
        "phone": "",
        "confirmed_at": ACCOUNTS_CREATED,
        "last_sign_in_at": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        "app_metadata": {"provider": "email", "providers": ["email"]},
        "user_metadata": {},
        "identities": [],
        "created_at": ACCOUNTS_CREATED,
        "updated_at": ACCOUNTS_CREATED,
        "is_anonymous": False,
    }


def _session(teammate: Teammate, session_id: str) -> dict[str, Any]:
    refresh_token = secrets.token_urlsafe(32)
    with _lock:
        _refresh_tokens[refresh_token] = (teammate.id, session_id)
    issued_at = int(time.time())
    return {
        "access_token": access_token(teammate.id, teammate.email, issued_at=issued_at, session_id=session_id),
        "token_type": "bearer",
        "expires_in": TOKEN_LIFETIME,
        "expires_at": issued_at + TOKEN_LIFETIME,
        "refresh_token": refresh_token,
        "user": _user(teammate),
    }


def _sign_in(body: dict[str, Any]) -> JSONResponse:
    email = body.get("email")
    teammate = _by_email.get(email.strip().lower()) if isinstance(email, str) else None
    if teammate is None or body.get("password") != PASSWORD:
        return _error(400, "invalid_credentials", "Invalid login credentials")
    return JSONResponse(_session(teammate, str(uuid.uuid4())))


def _refresh(body: dict[str, Any]) -> JSONResponse:
    with _lock:
        found = _refresh_tokens.pop(str(body.get("refresh_token")), None)
    if found is None:
        return _error(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found")
    user_id, session_id = found
    return JSONResponse(_session(_by_id[user_id], session_id))


@router.post("/token")
def token(grant_type: str = "", body: Annotated[dict[str, Any] | None, Body()] = None) -> JSONResponse:
    body = body or {}
    if grant_type == "password":
        return _sign_in(body)
    if grant_type == "refresh_token":
        return _refresh(body)
    return _error(400, "validation_failed", "Unsupported grant_type")


def _bearer_session(request: Request) -> tuple[Teammate, str]:
    """The teammate and session id in the request's token, checked as the API checks it."""
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer":
        raise NotSignedIn()
    claims = checker().claims(token.strip())
    teammate = _by_id.get(claims["sub"])
    if teammate is None:
        raise NotSignedIn()
    return teammate, str(claims.get("session_id"))


@router.get("/user")
def user(request: Request) -> JSONResponse:
    teammate, _ = _bearer_session(request)
    return JSONResponse(_user(teammate))


@router.post("/logout")
def logout(request: Request, scope: str = "global") -> Response:
    """Ends the token's session, or with scope=global every session of the person."""
    teammate, session_id = _bearer_session(request)
    with _lock:
        for refresh_token, (user_id, session) in list(_refresh_tokens.items()):
            if user_id == teammate.id and (scope == "global" or session == session_id):
                del _refresh_tokens[refresh_token]
    return Response(status_code=204)
