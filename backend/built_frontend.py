"""The built app (architecture.md, The built app). When frontend/dist holds a build, the backend serves it
too: an address outside /api gets the file it names or, if there's none, index.html, so the app's own
addresses, such as /deals/12, still work after a refresh."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse


def install(app: FastAPI, dist: Path) -> None:
    """Adds the route that serves the build. Call it last, so every other route comes first."""
    index = dist / "index.html"
    if not index.is_file():
        return
    root = dist.resolve()

    @app.get("/{path:path}", include_in_schema=False)
    def built_frontend(path: str):
        if path == "api" or path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not Found"})
        wanted = (root / path).resolve()
        if path and wanted.is_relative_to(root) and wanted.is_file():
            return FileResponse(wanted)
        # A new deploy must reach the browser at once; the files it names have hashed names.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
