# Spec: Architecture

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index. The commands, hooks, subagents and CI are in [tooling.md](tooling.md).

## Layout of the repo

```
package.json          npm scripts and workspaces (frontend)
pyproject.toml        Python project (backend), with uv.lock
backend/              FastAPI app, database tables, migrations, rules, sample data, tests
frontend/             React app (Vite), with its unit tests
e2e/                  Playwright tests, including the speed tests
scripts/              the dev launcher, the test runner and Claude Code's hooks, with their tests
shared/               calculation examples that the backend and frontend tests both check
docs/                 this spec (spec.md and specs/), the stack, the status, the mockups and docs/changes/
.claude/              Claude Code's settings, the brand skill and the subagents
data/accountable.db   the user's database (created on first start; not in git)
```

## Frontend

| For | Library |
|---|---|
| App | React 19, TypeScript and Vite |
| Pages and addresses | React Router |
| Loading and saving data, caching, instant updates on the board | TanStack Query |
| Tables (search, sort, pages) | TanStack Table |
| Charts | Recharts |
| Drag and drop on the board | dnd-kit (core and sortable), with its keyboard support |
| Styling | Tailwind CSS 4, with the brand colours and fonts as theme tokens. Each colour token has a light and a dark value. |
| Dialogs, menus, popovers, selects, tooltips | shadcn/ui (built on Radix), with cmdk for searchable pickers |
| Forms and validation | React Hook Form and Zod |
| Calendar | react-day-picker |
| Date formatting and date arithmetic | date-fns |
| Messages | Sonner |
| Icons | Lucide |
| Fonts | Fontsource |

The main tables load the whole list once, then search, sort and page it in the browser. That's fast at the sizes in [Who uses it](../spec.md#who-uses-it): 2,000 contacts is about 300 KB of JSON, sent over the computer's own network connection.

After every change, the app reloads the data on screen, and the dashboard is always included. Moves on the board are shown immediately, before the server has saved them, and are put back if saving fails.

**Colours and modes.** Every colour is a token in `frontend/src/index.css`, defined once with its light value and its dark value. Dark mode is a `dark` class on the `<html>` element, which switches every token to its dark value. Components, charts and messages name tokens: as Tailwind classes, as CSS variables such as `var(--grid)` in Recharts props, and, for the messages, in `index.css`, which sets Sonner's own colour variables from the tokens. No other file holds a colour value or a `dark:` class of its own. The script in `index.html` sets the class from local storage before the first paint, and the mode button changes both the class and the stored choice. None of this needs another library.

## Backend

| For | Library |
|---|---|
| API | FastAPI and Uvicorn |
| Database | SQLite through SQLAlchemy Core, with tables defined in Python and no raw SQL |
| Schema changes | Alembic, so a later version can change the tables without losing the user's data |
| Request and response shapes | Pydantic |
| Tests | pytest and FastAPI's TestClient |

Uvicorn runs the app from a factory (`backend.main:create_app`), so importing the backend never creates a database.

The business rules live in the backend, in plain functions that don't depend on the API layer: stage changes, Won and Lost, board positions, the delete rules, timelines, follow-ups and the dashboard's figures. The frontend calculates expected revenue, lateness and the board totals itself, so the screen changes the moment something moves. Unit tests on both sides check these calculations against the same examples, in `shared/calculation-examples.json`.

The backend answers only requests addressed to `127.0.0.1` or `localhost`, and refuses any other with a 400, so a web page can't reach the data by pointing its own domain at this computer (DNS rebinding).

## Database tables

| Table | Columns |
|---|---|
| `organizations` | `id`, `name`, `website`, `industry`, `notes`, `created_at`, `updated_at` |
| `contacts` | `id`, `name`, `email`, `phone`, `job_title`, `organization_id` (null when deleted: SET NULL), `status`, `created_at`, `updated_at` |
| `deals` | `id`, `name`, `organization_id` (SET NULL), `main_contact_id` (required, RESTRICT), `stage`, `value` (whole dollars), `probability`, `close_date`, `position`, `created_at`, `updated_at` |
| `activities` | `id`, `type`, `contact_id` (CASCADE), `deal_id` (CASCADE), `description`, `occurred_at`, `follow_up_date`, `follow_up_done`, `created_at`, `updated_at`. Exactly one of `contact_id` and `deal_id` is set. |
| `events` | `id`, `kind` (`stage_changed` or `became_customer`), `deal_id` (CASCADE), `contact_id` (CASCADE), `from_stage`, `to_stage`, `deal_name`, `occurred_at`. Exactly one of `deal_id` and `contact_id` is set. |

- Check constraints guard the fixed lists (stages, statuses, types), the value and probability ranges, and the "exactly one of" rules.
- There are indexes on every foreign key, on `(stage, position)`, on `follow_up_date` and on `occurred_at`.
- Dates are stored as plain dates. Times are stored in UTC and shown in the computer's local time.
- SQLite runs with foreign keys turned on (they're off by default in SQLite), write-ahead logging and a busy timeout, so a reset while the app is running doesn't fail.

## API

All addresses start with `/api`, and all bodies are JSON. Field names are `snake_case`, dates are `YYYY-MM-DD`, and times are ISO 8601 in UTC, ending in `Z`.

| Method and path | Does |
|---|---|
| `GET /health` | Answers `{"status": "ok"}` |
| `GET /dashboard` | Everything the dashboard shows, in one response |
| `GET /organizations` | All organizations, each with its contact count, open deal count and open value |
| `POST /organizations` | Adds one |
| `GET /organizations/{id}` | One organization, with its contacts and deals |
| `PATCH /organizations/{id}` | Edits one. Only the fields sent are changed. |
| `DELETE /organizations/{id}` | Deletes one |
| `GET /organizations/{id}/timeline` | Its timeline entries |
| `GET /organizations/{id}/delete-impact` | The number of contacts and deals that will be kept |
| `GET /contacts`, `POST /contacts`, `GET`, `PATCH`, `DELETE /contacts/{id}`, `GET /contacts/{id}/timeline` | As above. The list includes each contact's organization. A contact's record includes the deals where they're the main contact. |
| `GET /contacts/{id}/delete-impact` | The number of activities that will be deleted, and any deals that block the delete |
| `GET /deals`, `POST /deals`, `GET`, `PATCH`, `DELETE /deals/{id}`, `GET /deals/{id}/timeline` | As above. The list includes each deal's organization, main contact and board position. |
| `GET /deals/{id}/delete-impact` | The number of activities that will be deleted |
| `POST /deals/{id}/move` | `{"stage": "proposal", "index": 2}` moves the deal to that place in that column and applies the stage-change rules. The response has the deal, the stage it moved from, and whether its main contact became a customer. |
| `POST /activities` | Adds an activity on a contact or a deal. Sent without a time, it's timed at the moment it's saved. |
| `PATCH /activities/{id}` | Edits one, including marking its follow-up done or not done |
| `DELETE /activities/{id}` | Deletes one |

- **Errors:** field errors return 422 as `{"errors": {"name": "Enter a name"}}`, with the same messages the forms show. A missing record returns 404. A blocked contact delete returns 409 with the deals that block it.
- **Timelines in pages:** `GET .../timeline?limit=50&offset=0` returns `{"entries": [...], "has_more": true}`. Each entry says which deal and contact it belongs to.
- **Positions on the board:** each deal has a whole-number `position` within its stage's column. A move's `index` is the card's place in its new column after the move, counted from 0, and an index past the end puts the card last. A move takes the card out of its old column, puts it at `index` in the new one, and renumbers both columns from 0, all in one transaction. With at most about 1,000 deals, renumbering is quick. Cards with the same position are ordered oldest first, on the board and on the server.
- **Test endpoint:** in test mode only (`ACCOUNTABLE_TEST_MODE=1`), `POST /test/reset` with `{"dataset": "sample"}` or `{"dataset": "large"}` loads the sample data or the large data set. The endpoint doesn't exist otherwise.

## Settings

| Setting | Default | Purpose |
|---|---|---|
| `ACCOUNTABLE_DB_PATH` | `data/accountable.db` | Where the database is |
| `ACCOUNTABLE_API_PORT` | `8000` | The backend's port |
| `ACCOUNTABLE_WEB_PORT` | `5173` | The frontend's port. The frontend sends `/api` requests on to the backend. |
| `ACCOUNTABLE_TODAY` | unset | Tests only: fixes "today" so results don't depend on the day the tests run |
| `ACCOUNTABLE_TEST_MODE` | unset | Tests only: turns on the test endpoint |
