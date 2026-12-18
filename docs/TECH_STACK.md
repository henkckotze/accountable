This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. People sign in through Supabase Auth. The backend keeps the data in a local SQLite database file on the developer's computer, and in the team's Postgres database on Supabase for the built app, which runs on Render. Both go through SQLAlchemy Core with no raw SQL, and the backend fills a new database with the sample data.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

## Libraries

Frontend:

- React Router for the pages and their addresses
- TanStack Query for loading and saving data, including the board's instant updates
- TanStack Table for the data tables
- Recharts for the charts
- dnd-kit (core and sortable) for the drag-and-drop pipeline, with its keyboard support
- Tailwind CSS 4 for styling, with the brand's colours and fonts as theme tokens
- shadcn/ui (built on Radix) for dialogs, menus, popovers, selects and tooltips, with cmdk for searchable pickers and the top bar's search
- `@supabase/auth-js` for signing in, renewing the session and signing out: the sign-in part of Supabase's client on its own
- React Hook Form and Zod for forms and validation
- react-day-picker for calendars and date-fns for formatting dates and working with them
- Sonner for messages and Lucide for icons
- Fontsource for the brand fonts. They're bundled with the app and never loaded from Google, so the app works with no internet connection.

Backend:

- Uvicorn to serve the FastAPI app
- Pydantic for the shapes of requests and responses
- Alembic for changes to the database tables, so a later version keeps the user's data
- psycopg 3 to reach Postgres
- PyJWT, with its `crypto` extra, to check each request's token with the Supabase project's public keys

## Data

On the developer's computer, the database is `data/accountable.db`, which isn't in git. SQLite runs with foreign keys turned on, because they're off by default. The built app, through `npm start` or on Render, uses the team's Postgres database on Supabase instead (`docs/specs/deploy.md`). Dates are stored as plain dates, and times are stored in UTC. "Today" is the date on the person's device, which the browser sends with each request.

The main tables load their whole list once, then search, sort and page it in the browser. That's fast at the MVP's sizes of up to 2,000 contacts.

## Running it

The team uses one Accountable, on Render, with its data and sign-ins on Supabase (`docs/specs/deploy.md`). Developers run it on their own computers too.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together, on the local database, signing in through the team's Supabase project. It runs a launcher in `scripts/` that uses only Node's built-in modules, so it works before anything is installed. The launcher reads `.env`, installs anything missing (`npm install`, `uv sync`), starts both servers and opens the dashboard in the browser.
- `npm run dev:offline` does the same with the stand-in for Supabase Auth, so it needs no internet connection and no `.env`. The made-up teammates sign in with the password `stand-in`.
- `npm start` builds the frontend and runs the built app against the team's database. If that database's tables are behind this version, it says so and goes ahead only if the user types `yes`.
- `npm test` runs all the tests and fails if any test fails
- `npm run check` runs the checks below and the tests, and fails if any fails. `npm run check:quick` leaves out the end-to-end tests. `npm run format` fixes the formatting.
- `npm run seed` resets the database to the sample data. It says what will be lost and goes ahead only if the user types `yes`.

Settings, from the environment or `.env`, which only the developer edits:

| Setting | Default | Purpose |
|---|---|---|
| `SUPABASE_URL` | unset | The Supabase project's address. `npm run dev` and `npm start` need it. |
| `SUPABASE_PUBLISHABLE_KEY` | unset | The project's publishable key. `npm run dev` and `npm start` need it. |
| `DATABASE_URL` | unset | The team's database. Only `npm start` and Render use it. |
| `ACCOUNTABLE_DB_PATH` | `data/accountable.db` | Where the local database is |
| `ACCOUNTABLE_API_PORT` | `8000` | The backend's port |
| `ACCOUNTABLE_WEB_PORT` | `5173` | The frontend's port. The frontend sends `/api` requests on to the backend. |
| `ACCOUNTABLE_TEST_MODE` | unset | Tests only: turns on the endpoint that reloads the test data |
| `ACCOUNTABLE_TODAY` | unset | Tests only: fixes "today" so results don't depend on the day the tests run |
| `ACCOUNTABLE_STAND_IN_AUTH` | unset | `npm run dev:offline` and the end-to-end tests only: turns on the stand-in for Supabase Auth |

The full list is in `docs/specs/architecture.md`, Settings.

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

## Testing

Testing will cover:

1. Unit tests for the frontend, using Vitest and React Testing Library
2. Unit tests for the backend, using pytest and FastAPI's TestClient
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running. Every test fails if the browser's console shows an error.
4. Speed tests, which check the time limits in `docs/specs/speed.md` on a large data set: 500 organizations, 2,000 contacts, 1,000 deals and 5,000 activities

The tests use a database of their own, so running them never changes your data. They sign in through the stand-in for Supabase Auth, so they never reach Supabase and need no password.

The unit tests (Vitest, pytest with pytest-cov, and `node --test`) must cover at least 80% of their code.

## Checks

`npm run check` runs:

- Prettier and ESLint for the frontend. ESLint uses the recommended rules of ESLint itself, typescript-eslint, eslint-plugin-react-hooks and eslint-plugin-jsx-a11y. ESLint stays on version 9 until eslint-plugin-jsx-a11y supports 10.
- ruff format and ruff check for the backend, with ruff's default rules
- A cyclomatic complexity of at most 15 per function: ESLint's `complexity` rule and ruff's C901 rule
- tsc for the frontend's types and ty for the backend's
- gitleaks for secrets, across the git history and the repo folder. `.gitleaks.toml` allows the git-ignored `.env`, and Supabase publishable keys, which are public by design and which `npm start` builds into `frontend/dist`. A secret key (`sb_secret_`) is still caught.
- `npm test`, with the coverage above

The frontend is type-checked with TypeScript 7. TypeScript 7 has no JavaScript API, which typescript-eslint needs to read TypeScript, so the root `package.json` also installs TypeScript 6 for ESLint alone.

gitleaks isn't an npm or Python package, so it's installed once by hand, like uv (`docs/STATUS.md`), at the version CI pins or later. Older versions, such as Ubuntu 24.04's 8.16, don't skip installed Python packages, and report the example keys in `.venv`.

## Hooks

- A git pre-commit hook, run by lefthook (`lefthook.yml`), formats the staged files, then runs the lint, type and secret checks on them. `npm install` sets it up through lefthook's install script, which `allowScripts` in `package.json` approves.
- Claude Code's hooks are in `.claude/settings.json`, and their scripts in `scripts/`: `claude-check-on-stop.mjs` runs `npm run check:quick` when Claude finishes a turn, and `claude-protect-env.mjs` refuses any change to a `.env` file. Like the launcher, they use only Node's built-in modules.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs `npm run check:quick` on each push to any branch, after a gitleaks scan of its own. It leaves out the end-to-end tests, which run only in `npm run check` on the developer's computer. gitleaks is pinned to a version, and the download is checked against its release's checksums. The actions are pinned to major versions, except astral-sh/setup-uv, which has no major version tags: it's pinned to a release, and installs the latest uv.
