"""Checking sign-in (architecture.md, Checking sign-in).

Every /api request except the health check carries a Supabase access token. It must be signed by one of
the project's keys, issued by SUPABASE_URL/auth/v1, for the audience "authenticated", and not expired.
The person comes from the token alone, never from the body, the query or another header.

The project's public keys (its JWKS) are fetched once and cached, so checking a token costs no trip
across the internet. The stand-in for Supabase Auth gives its own key to the same check.
"""

import logging
from typing import Annotated, Protocol

import jwt
from fastapi import Depends, Request
from jwt import PyJWK, PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError, PyJWKClientError

from backend import people
from backend.errors import Forbidden, NotSignedIn, SignInServiceDown
from backend.people import Member, Person

AUDIENCE = "authenticated"
# Supabase's JWT signing keys are ES256 (the default) or RS256.
ALGORITHMS = ["ES256", "RS256"]
REQUIRED_CLAIMS = ["exp", "iss", "aud", "sub"]
KEYS_LIFESPAN_SECONDS = 600

log = logging.getLogger(__name__)


class KeySource(Protocol):
    def get_signing_key_from_jwt(self, token: str) -> PyJWK: ...


class StaticKeys:
    """Keys given directly, for the stand-in and the tests, which never fetch keys over the network."""

    def __init__(self, *keys: PyJWK):
        self.keys = {key.key_id: key for key in keys}

    def get_signing_key_from_jwt(self, token: str) -> PyJWK:
        key = self.keys.get(jwt.get_unverified_header(token).get("kid"))
        if key is None:
            raise PyJWKClientError("No key matches the token")
        return key


class TokenChecker:
    def __init__(self, issuer: str, keys: KeySource):
        self.issuer = issuer
        self.keys = keys

    def person(self, token: str) -> Person:
        """The person the token names, or NotSignedIn if it isn't valid for this project."""
        claims = self.claims(token)
        user_id, email = claims.get("sub"), claims.get("email")
        if not isinstance(user_id, str) or not user_id or not isinstance(email, str) or not email:
            raise NotSignedIn()
        return Person(id=user_id, email=email)

    def claims(self, token: str) -> dict:
        """The token's claims, once its signature, issuer, audience and expiry are checked."""
        try:
            key = self.keys.get_signing_key_from_jwt(token)
            return jwt.decode(
                token,
                key.key,
                algorithms=ALGORITHMS,
                audience=AUDIENCE,
                issuer=self.issuer,
                options={"require": REQUIRED_CLAIMS},
            )
        except PyJWKClientConnectionError as error:
            log.error("Couldn't fetch the Supabase project's signing keys: %s", error)
            raise SignInServiceDown() from error
        except PyJWKClientError as error:
            if "did not contain any signing keys" in str(error):
                log.error(
                    "The Supabase project publishes no signing keys, so no token can be checked. "
                    "It must sign tokens with its JWT signing keys, not the legacy secret (docs/specs/deploy.md)."
                )
            raise NotSignedIn() from error
        except jwt.PyJWTError as error:
            raise NotSignedIn() from error


def supabase_checker(supabase_url: str) -> TokenChecker:
    issuer = f"{supabase_url.rstrip('/')}/auth/v1"
    keys = PyJWKClient(f"{issuer}/.well-known/jwks.json", lifespan=KEYS_LIFESPAN_SECONDS, timeout=10)
    return TokenChecker(issuer, keys)


def _bearer_token(header: str | None) -> str:
    scheme, _, token = (header or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise NotSignedIn()
    return token.strip()


def current_user(request: Request) -> Member:
    """The signed-in person, recorded in users, with their role. Every route under /api except health
    depends on it. A person an admin has deleted is refused on every route (RBAC.md)."""
    state = request.app.state
    person = state.token_checker.person(_bearer_token(request.headers.get("authorization")))
    member = people.sign_in(state.engine, person)
    if member.removed:
        raise Forbidden("removed")
    return member


CurrentUser = Annotated[Member, Depends(current_user)]
