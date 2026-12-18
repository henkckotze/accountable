This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in a local SQLite database file, using SQLAlchemy Core with no raw SQL, and fills it with the sample data when the database is new.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

## Libraries

Frontend:

- React Router for the pages and their addresses
- TanStack Query for loading and saving data, including the board's instant updates
- TanStack Table for the data tables
- Recharts for the charts
- dnd-kit (core and sortable) for the drag-and-drop pipeline, with its keyboard support
- Tailwind CSS 4 for styling, with the brand's colours and fonts as theme tokens
- shadcn/ui (built on Radix) for dialogs, menus, popovers, selects and tooltips, with cmdk for searchable pickers
- React Hook Form and Zod for forms and validation
- react-day-picker for calendars and date-fns for formatting dates and working with them
- Sonner for messages and Lucide for icons
- Fontsource for the brand fonts. They're bundled with the app and never loaded from Google, so the app works with no internet connection.

Backend:

- Uvicorn to serve the FastAPI app
- Pydantic for the shapes of requests and responses
- Alembic for changes to the database tables, so a later version keeps the user's data

## Data

The database is `data/accountable.db`, which isn't in git. SQLite runs with foreign keys turned on, because they're off by default. Dates are stored as plain dates, and times are stored in UTC.

The main tables load their whole list once, then search, sort and page it in the browser. That's fast at the MVP's sizes of up to 2,000 contacts.

## Running it

For now it runs locally. Later, Supabase will provide sign-in and the database, and the app will be deployed to Render. When that happens, two things change:

- The lists may need to be searched and paged on the server.
- "Today" has to come from the user's time zone, because it currently comes from the computer's date and Render's servers run on UTC.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together. It runs a launcher in `scripts/` that uses only Node's built-in modules, so it works before anything is installed. The launcher installs anything missing (`npm install`, `uv sync`), starts both servers and opens the dashboard in the browser. After the first run, it needs no internet connection.
- `npm test` runs all the tests and fails if any test fails
- `npm run check` runs the checks below and the tests, and fails if any fails. `npm run check:quick` leaves out the end-to-end tests. `npm run format` fixes the formatting.
- `npm run seed` resets the database to the sample data. It says what will be lost and goes ahead only if the user types `yes`.

Settings, all optional:

| Setting | Default | Purpose |
|---|---|---|
| `ACCOUNTABLE_DB_PATH` | `data/accountable.db` | Where the database is |
| `ACCOUNTABLE_API_PORT` | `8000` | The backend's port |
| `ACCOUNTABLE_WEB_PORT` | `5173` | The frontend's port. The frontend sends `/api` requests on to the backend. |
| `ACCOUNTABLE_TEST_MODE` | unset | Tests only: turns on the endpoint that reloads the test data |
| `ACCOUNTABLE_TODAY` | unset | Tests only: fixes "today" so results don't depend on the day the tests run |

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

## Testing

Testing will cover:

1. Unit tests for the frontend, using Vitest and React Testing Library
2. Unit tests for the backend, using pytest and FastAPI's TestClient
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running. Every test fails if the browser's console shows an error.
4. Speed tests, which check the time limits in `docs/specs/speed.md` on a large data set: 500 organizations, 2,000 contacts, 1,000 deals and 5,000 activities

The tests use a database of their own, so running them never changes your data.

The unit tests (Vitest, pytest with pytest-cov, and `node --test`) must cover at least 80% of their code.

## Checks

`npm run check` runs:

- Prettier and ESLint for the frontend. ESLint uses the recommended rules of ESLint itself, typescript-eslint, eslint-plugin-react-hooks and eslint-plugin-jsx-a11y. ESLint stays on version 9 until eslint-plugin-jsx-a11y supports 10.
- ruff format and ruff check for the backend, with ruff's default rules
- A cyclomatic complexity of at most 15 per function: ESLint's `complexity` rule and ruff's C901 rule
- tsc for the frontend's types and ty for the backend's
- gitleaks for secrets, across the git history and the repo folder. `.gitleaks.toml` allows the git-ignored `.env`.
- `npm test`, with the coverage above

The frontend is type-checked with TypeScript 7. TypeScript 7 has no JavaScript API, which typescript-eslint needs to read TypeScript, so the root `package.json` also installs TypeScript 6 for ESLint alone.

gitleaks isn't an npm or Python package, so it's installed once by hand, like uv (`docs/STATUS.md`).

## Hooks

- A git pre-commit hook, run by lefthook (`lefthook.yml`), formats the staged files, then runs the lint, type and secret checks on them. `npm install` sets it up through lefthook's install script, which `allowScripts` in `package.json` approves.
- Claude Code's hooks are in `.claude/settings.json`, and their scripts in `scripts/`: `claude-check-on-stop.mjs` runs `npm run check:quick` when Claude finishes a turn, and `claude-protect-env.mjs` refuses any change to a `.env` file. Like the launcher, they use only Node's built-in modules.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs `npm run check:quick` on each push to any branch, after a gitleaks scan of its own. It leaves out the end-to-end tests, which run only in `npm run check` on the developer's computer. gitleaks is pinned to a version, and the download is checked against its release's checksums. The actions are pinned to major versions, except astral-sh/setup-uv, which has no major version tags: it's pinned to a release, and installs the latest uv.
