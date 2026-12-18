"""The addresses the backend answers (architecture.md, Addresses the backend answers).

Requests addressed to any host but 127.0.0.1, localhost or, on Render, the service's own address get a
400, so a web page that points its own domain at the computer the backend runs on (DNS rebinding) can't
reach the data. The health check answers on any address, so Render's health check always reaches it.
"""

from starlette.responses import PlainTextResponse

LOCAL_HOSTS = ("127.0.0.1", "localhost")
OPEN_PATHS = ("/api/health",)


def allowed_hosts(render_hostname: str | None) -> frozenset[str]:
    return frozenset((*LOCAL_HOSTS, render_hostname) if render_hostname else LOCAL_HOSTS)


def _host_name(scope) -> str:
    host = next((value.decode("latin-1") for key, value in scope["headers"] if key == b"host"), "")
    return host.rsplit(":", 1)[0] if not host.endswith("]") else host


class HostCheck:
    """ASGI middleware in place of Starlette's TrustedHostMiddleware, which has no open paths."""

    def __init__(self, app, hosts: frozenset[str]):
        self.app = app
        self.hosts = hosts

    async def __call__(self, scope, receive, send):
        if self._refused(scope):
            await PlainTextResponse("Invalid host header", status_code=400)(scope, receive, send)
            return
        await self.app(scope, receive, send)

    def _refused(self, scope) -> bool:
        if scope["type"] not in ("http", "websocket") or scope["path"] in OPEN_PATHS:
            return False
        return _host_name(scope).lower() not in self.hosts
