# Spec: Architecture

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index. The commands, hooks, subagents and CI are in [tooling.md](tooling.md), and the Supabase project and the Render service in [deploy.md](deploy.md).

## Layout of the repo

```
package.json          npm scripts and workspaces (frontend)
pyproject.toml        Python project (backend), with uv.lock
render.yaml           the Render web service
backend/              FastAPI app, database tables, migrations, rules, sample data, the stand-in for Supabase Auth, tests
frontend/             React app (Vite), with its unit tests
e2e/                  Playwright tests, including the speed tests
scripts/              the launcher, the test runner and Claude Code's hooks, with their tests
shared/               calculation examples that the backend and frontend tests both check
docs/                 this spec (spec.md and specs/), the stack, the status, the mockups and docs/changes/
.claude/              Claude Code's settings, the brand skill and the subagents
.env                  the Supabase settings, written by the developer (not in git)
data/accountable.db   the local database, for npm run dev and npm run seed (created on first start; not in git)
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
| Dialogs, menus, popovers, selects, tooltips | shadcn/ui (built on Radix), with cmdk for searchable pickers and the top bar's search |
| Forms and validation | React Hook Form and Zod |
| Calendar | react-day-picker |
| Date formatting and date arithmetic | date-fns |
| Messages | Sonner |
| Icons | Lucide |
| Fonts | Fontsource |
| Sign-in and sessions | Supabase Auth, through `@supabase/auth-js`, the sign-in part of Supabase's client on its own. The app uses no other part of Supabase from the browser, so it doesn't need the whole client. |

The main tables load the whole list once, then search, sort and page it in the browser. That's fast at the sizes in [Who uses it](../spec.md#who-uses-it): 2,000 contacts is about 300 KB of JSON.

After every change, the app reloads the data on screen, and the dashboard is always included. Moves on the board are shown immediately, before the server has saved them, and are put back if saving fails.

**Signing in.** The frontend signs in, renews the session and signs out through Supabase Auth, using `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, which it's given as Vite settings when it's started or built. It never sees `DATABASE_URL`. Until there's a session it shows only the sign-in screen and sends no API requests. Every API request carries the session's access token, as `Authorization: Bearer <token>`, and today's date on the device, as `X-Today: 2026-12-15`. A 401 from the API ends the session in the browser and shows the sign-in screen. So does a 403 for a deleted person, with its own message. A 403 for a role reloads `GET /me`, so the controls follow the person's current role ([Roles and users](RBAC.md)). Signing out also empties TanStack Query's cache ([Sign-in and people](sign-in.md)).

**Colours and modes.** Every colour is a token in `frontend/src/index.css`, defined once with its light value and its dark value. Dark mode is a `dark` class on the `<html>` element, which switches every token to its dark value. Components, charts and messages name tokens: as Tailwind classes, as CSS variables such as `var(--grid)` in Recharts props, and, for the messages, in `index.css`, which sets Sonner's own colour variables from the tokens. No other file holds a colour value or a `dark:` class of its own. The script in `index.html` sets the class before the first paint, from local storage and, for System, from the device's `prefers-color-scheme`. Choosing a theme in your menu changes both the class and the stored choice. With System, the app listens for changes to the device's setting and switches the class when it changes. None of this needs another library.

## Backend

| For | Library |
|---|---|
| API | FastAPI and Uvicorn |
| Database | SQLite on the developer's computer and in the tests, and Postgres on Supabase for the built app and Render, both through SQLAlchemy Core, with tables defined in Python. There's no raw SQL, except in the migration that turns on row-level security on Postgres. Postgres is reached through psycopg 3, the driver SQLAlchemy recommends. |
| Schema changes | Alembic, so a later version can change the tables without losing the user's data |
| Request and response shapes | Pydantic |
| Tests | pytest and FastAPI's TestClient |

Uvicorn runs the app from a factory (`backend.main:create_app`), so importing the backend never creates a database.

**The database.** With `DATABASE_URL` set, the backend uses that Postgres database. Without it, it uses the SQLite database at `ACCOUNTABLE_DB_PATH`. Every query gives the same results on both, search included. When the backend starts, it brings the tables up to date and loads the sample data into a database that's new.

- **Search** compares `name_key`, a copy of each name in Unicode NFC form, case-folded by Python's `casefold`, which every write sets beside the name. So matching upper and lower case, in letters with accents too, doesn't depend on the database's own rules, which differ between SQLite and Postgres. The results are put in order in Python, for the same reason.
- **Writes one at a time.** SQLite lets in one write at a time, and the board's renumbering relies on that. On Postgres, each write takes a transaction-level advisory lock first, so writes queue there too. With up to 10 people, the wait is negligible.
- **Connections to Postgres** go through Supabase's session pooler, in a small pool that checks each connection before using it, because the pooler closes idle ones while Render sleeps. Prepared statements are off, so the transaction pooler's address would work too.

The business rules live in the backend, in plain functions that don't depend on the API layer: stage changes, Won and Lost, board positions, the delete rules, timelines, follow-ups and the dashboard's figures. The frontend calculates expected revenue, lateness and the board totals itself, so the screen changes the moment something moves. Unit tests on both sides check these calculations against the same examples, in `shared/calculation-examples.json`.

### Checking sign-in

- Every request under `/api`, except `GET /api/health`, must carry a valid access token from the project's Supabase Auth: signed by it, for this project, and not expired. Without one, the backend answers 401 and does nothing else.
- The backend takes the person's user id and email address from the token, never from the body, the query or another header. On each request it adds the person to `users` if they're new, and updates their email address if it has changed.
- A new person takes the role from their entry in `pending_users`, matched by email address, and that entry is removed. With no entry, they're Read only ([Who gets which role](RBAC.md#who-gets-which-role)).
- In the same lookup, the backend reads the person's role and whether they've been deleted. A deleted person gets 403 on every route, and so does anyone whose role doesn't allow the route ([On the server](RBAC.md#on-the-server)). Each route declares the role it needs, and a route that declares none is refused, so a new route can't be left open.
- The backend checks each token itself, with PyJWT: signed by one of the project's public keys (its JWKS, published at `SUPABASE_URL/auth/v1/.well-known/jwks.json`), issued by `SUPABASE_URL/auth/v1`, for the audience `authenticated`, and not expired. It fetches the keys the first time it needs them and caches them, so checking a token costs no trip to Supabase, within the speed limits ([Speed](speed.md)). If Supabase can't be reached for the keys, the API answers 503, and if the project publishes no keys, the backend says so in its log ([The team's Supabase project](deploy.md#the-teams-supabase-project)).

### Today's date on the server

The backend's today is the date in the request's `X-Today` header, the date on the person's device. `ACCOUNTABLE_TODAY`, which only the tests set, comes before it. A valid `X-Today` is a date no more than two days from the server's date in UTC, since no time zone is further out than that. A request without a valid `X-Today`, and work outside a request, such as loading the sample data when the backend starts, use the server's own date. Times, such as when an activity was saved, are taken from the server's clock in UTC, as before.

### Addresses the backend answers

The backend answers only requests addressed to `127.0.0.1`, `localhost` or, on Render, its own address (`RENDER_EXTERNAL_HOSTNAME`, which Render sets), and refuses any other with a 400, so a web page can't reach the data by pointing its own domain at the computer the backend runs on (DNS rebinding). `GET /api/health` answers on any address, so Render's health check always reaches it.

### The built app

In the built app, which `npm start` and Render run, the backend also serves the built frontend from `frontend/dist`. An address outside `/api` gets the file it names or, if there's none, `index.html`, so the app's own addresses work after a refresh. With `npm run dev`, Vite serves the frontend and passes `/api` on to the backend.

## Database tables

| Table | Columns |
|---|---|
| `users` | `id` (the person's Supabase user id), `email`, `name` (null until they set one), `role` (`admin`, `read_write` or `read_only`), `removed_at` (null unless they were deleted on the Users page), `created_at`, `updated_at` |
| `pending_users` | `id`, `email`, `email_key` (the email address in lower case, unique), `role`, `created_by` (RESTRICT), `created_at`. People an admin has added who haven't signed in yet. |
| `organizations` | `id`, `name`, `name_key`, `website`, `industry`, `notes`, `created_by`, `updated_by`, `created_at`, `updated_at` |
| `contacts` | `id`, `name`, `name_key`, `email`, `phone`, `job_title`, `organization_id` (null when deleted: SET NULL), `status`, `created_by`, `updated_by`, `created_at`, `updated_at` |
| `deals` | `id`, `name`, `name_key`, `organization_id` (SET NULL), `main_contact_id` (required, RESTRICT), `stage`, `value` (whole dollars), `probability`, `close_date`, `position`, `created_by`, `updated_by`, `created_at`, `updated_at` |
| `activities` | `id`, `type`, `contact_id` (CASCADE), `deal_id` (CASCADE), `description`, `occurred_at`, `follow_up_date`, `follow_up_done`, `created_by`, `updated_by`, `created_at`, `updated_at`. Exactly one of `contact_id` and `deal_id` is set. |
| `events` | `id`, `kind` (`stage_changed` or `became_customer`), `deal_id` (CASCADE), `contact_id` (CASCADE), `from_stage`, `to_stage`, `deal_name`, `occurred_at`. Exactly one of `deal_id` and `contact_id` is set. |

- `created_by` and `updated_by` point to `users` (RESTRICT). The app always sets them. They're null only on records that were already in a local database before sign-in came to Accountable. Accountable never deletes a row in `users`, so a person removed in Supabase's dashboard keeps their name on their records. Deleting a person on the Users page sets `removed_at`, and adding their email address again sets their role and clears it.
- The migration that adds `role` makes everyone already in `users` an admin, except the made-up teammates, who get their fixed roles ([Sample data](sample-data.md)).
- Check constraints guard the fixed lists (stages, statuses, types), the value and probability ranges, and the "exactly one of" rules.
- There are indexes on every foreign key, on `(stage, position)`, on `follow_up_date` and on `occurred_at`.
- Dates are stored as plain dates. Times are stored in UTC and shown in the device's local time.
- SQLite runs with foreign keys turned on (they're off by default in SQLite), write-ahead logging and a busy timeout, so a reset while the app is running doesn't fail.
- On Postgres, row-level security is turned on for every table, `alembic_version` and `pending_users` included, with no policies, so Supabase's Data API gives the publishable key nothing. Each new table turns it on in its own migration. The backend connects as the tables' owner, which row-level security doesn't limit.

## API

All addresses start with `/api`, and all bodies are JSON. Field names are `snake_case`, dates are `YYYY-MM-DD`, and times are ISO 8601 in UTC, ending in `Z`. Every route except `GET /health` needs `Authorization: Bearer <access token>` ([Checking sign-in](#checking-sign-in)), and reads today's date from `X-Today` ([Today's date on the server](#todays-date-on-the-server)).

| Method and path | Does |
|---|---|
| `GET /health` | Answers `{"status": "ok"}`, signed in or not |
| `GET /me` | The signed-in person: `id`, `email`, `name` and `role` |
| `PATCH /me` | `{"name": "Maya Ortiz"}` sets the signed-in person's name |
| `GET /search?q=acme` | The top bar's search: for organizations, contacts and deals, the number that match and the first 5 ([Search](common.md#search)) |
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
| `GET /users` | Admins only. Everyone who can use Accountable and everyone added who hasn't signed in yet, each with `id`, `email`, `name`, `role`, `signed_in` and `added_at`, the time they were added on the Users page or first signed in, in UTC, so the page shows the date on the device. Someone who hasn't signed in yet has an `id` of `pending-` and a number. |
| `POST /users` | Admins only. `{"email": "jo@example.com", "role": "read_only"}` adds a person, or gives a deleted person access back |
| `PATCH /users/{id}` | Admins only. `{"role": "read_write"}` changes a person's role |
| `DELETE /users/{id}` | Admins only. Takes a person's access away, or takes someone who hasn't signed in yet off the list |

- **Who added and changed a record:** a single organization, contact or deal includes `created_by` and `updated_by`, each with the person's `id`, `email` and `name`, which is null until they set one, and both are null on records from before sign-in. A timeline's activity entries include `created_by`. The lists leave them out. A request can't set them: the server sets them from the token.
- **Errors:** field errors return 422 as `{"errors": {"name": "Enter a name"}}`, with the same messages the forms show. A missing or invalid token returns 401. A request the person's role doesn't allow returns 403 as `{"reason": "role"}`, and any request from a deleted person returns 403 as `{"reason": "removed"}`. A missing record returns 404. A blocked contact delete returns 409 with the deals that block it. An admin deleting themselves, or changing their own role while they're the only admin, returns 409 as `{"detail": "You can't delete yourself."}`, with the message the Users page shows ([Keeping an admin](RBAC.md#keeping-an-admin)). The frontend tells the two kinds of 409 apart by whether `deals` is there.
- **Timelines in pages:** `GET .../timeline?limit=50&offset=0` returns `{"entries": [...], "has_more": true}`. Each entry says which deal and contact it belongs to.
- **Positions on the board:** each deal has a whole-number `position` within its stage's column. A move's `index` is the card's place in its new column after the move, counted from 0, and an index past the end puts the card last. A move takes the card out of its old column, puts it at `index` in the new one, and renumbers both columns from 0, all in one transaction. With at most about 1,000 deals, renumbering is quick. Cards with the same position are ordered oldest first, on the board and on the server.
- **Test endpoint:** in test mode only (`ACCOUNTABLE_TEST_MODE=1`), `POST /test/reset` with `{"dataset": "sample"}` or `{"dataset": "large"}` loads the sample data or the large data set. The endpoint doesn't exist otherwise.
- **The stand-in for Supabase Auth:** only with `ACCOUNTABLE_STAND_IN_AUTH=1`, the backend also answers, at an address of its own outside `/api`, the requests the frontend makes to Supabase Auth ([The stand-in for Supabase Auth](sign-in.md#the-stand-in-for-supabase-auth)).

## Settings

Settings come from the environment. On a developer's computer the Supabase settings are in `.env`, which the launcher reads and which only the developer edits. On Render they're entered in Render's dashboard ([Render](deploy.md#render)).

| Setting | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | unset | The team's Postgres database on Supabase: its session pooler's connection string. Only `npm start` and Render use it. `npm run dev`, `npm run seed` and the tests never do, even when `.env` holds it. |
| `SUPABASE_URL` | unset | The Supabase project's address, for signing in. `npm run dev`, `npm start` and Render need it. |
| `SUPABASE_PUBLISHABLE_KEY` | unset | The project's publishable key, which the browser holds. `npm run dev`, `npm start` and Render need it. |
| `ACCOUNTABLE_DB_PATH` | `data/accountable.db` | Where the local database is, used when `DATABASE_URL` isn't set |
| `ACCOUNTABLE_API_PORT` | `8000` | The backend's port, and with `npm start` the port of the whole built app |
| `ACCOUNTABLE_WEB_PORT` | `5173` | The frontend's port with `npm run dev`. The frontend sends `/api` requests on to the backend. |
| `PORT` | set by Render | The port the backend listens on, on Render |
| `RENDER_EXTERNAL_HOSTNAME` | set by Render | The service's `onrender.com` address, which the backend answers |
| `ACCOUNTABLE_TODAY` | unset | Tests only: fixes "today" so results don't depend on the day the tests run |
| `ACCOUNTABLE_TEST_MODE` | unset | Tests only: turns on the test endpoint. The backend refuses to start with it and `DATABASE_URL` both set. |
| `ACCOUNTABLE_STAND_IN_AUTH` | unset | `npm run dev:offline` and the end-to-end tests only: turns on the stand-in for Supabase Auth. The backend refuses to start with it and `DATABASE_URL` both set. |
