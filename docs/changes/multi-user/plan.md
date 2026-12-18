# Plan: sign-in, search and a user menu

Why we're making the change, and its success criteria, are in `intent.md`. What the product does once it's merged is in `docs/spec.md` and its area files, mainly `sign-in.md`, `common.md` (Who added, Search, Your menu), `architecture.md`, `deploy.md`, `tooling.md` and `testing.md`. This plan says how it's built.

## Files that change

There are eight parts. Each file belongs to exactly one part, so each part can go to its own agent. Where two parts meet, one part writes the code and the other only imports it ([Where the parts meet](#where-the-parts-meet)).

### Part 1: Backend: sign-in, the database and today

- `pyproject.toml`, `uv.lock`: two new dependencies.
  - `psycopg[binary]`: the Postgres driver, which SQLAlchemy uses through `postgresql+psycopg://`. The spec leaves the driver to the plan. psycopg 3 is the maintained one, and its binary wheels install on Render, Mac, Linux and Windows without a compiler.
  - `PyJWT[crypto]`: checks the access token's signature, issuer, audience and expiry, and fetches and caches the project's public keys (`PyJWKClient`). Signature checks shouldn't be written by hand. Asking Supabase about every token would add a trip across the internet to each request and break the 200 ms limit.
- `backend/settings.py`: adds `DATABASE_URL`, `SUPABASE_URL`, `ACCOUNTABLE_STAND_IN_AUTH`, `RENDER_EXTERNAL_HOSTNAME` and where the built frontend is. The backend refuses to start with test mode or the stand-in on while `DATABASE_URL` is set, and refuses to start without `SUPABASE_URL` unless the stand-in is on.
- `backend/db.py`: `make_engine` takes a SQLite path or a Postgres URL. For Postgres it uses psycopg, pre-ping (Supabase closes idle connections while Render sleeps), a small pool for the free plan's connection limit, and no prepared statements. On Postgres, each write transaction first takes a transaction-level advisory lock, so writes run one at a time, as they do on SQLite.
- `backend/tables.py`: the `users` table, plus `created_by` and `updated_by`, with indexes, on organizations, contacts, deals and activities. In Phase 2 it gets `name_key` on organizations, contacts and deals, and `search_key()`, which makes the key: the name in Unicode NFC form, case-folded with Python's `casefold`. `name_key` is required, so an insert that forgot it fails, and `with_name_key()` sets it wherever a name is written: the records, the sample data and the test builders.
- `backend/migrations/versions/0001_initial.py`: the check that a done follow-up has a date says `NOT follow_up_done` instead of `follow_up_done = 0`, because Postgres refuses to compare a boolean with a number. `tables.py` changes the same way. For the same reason, `follow_up_done`'s default is `sa.false()` instead of `sa.text("0")`. Both mean the same on SQLite, and no Postgres database has run 0001 yet, so it's safe to edit it in place.
- `backend/migrations/versions/0002_people.py` (new): `users`, the who-added columns and their indexes. On Postgres only, it also turns on row-level security for every table, `alembic_version` included.
- `backend/migrations/versions/0003_search_names.py` (new, Phase 2): the `name_key` columns, filled in for the rows already there, then required. In offline mode it skips the filling in, so its SQL can be printed without a database. It keeps its own copy of the key function, so a later change to `tables.py` can't change what it did.
- `backend/migrations/env.py`: from the command line, it uses `DATABASE_URL` when that's set. Offline mode prints the SQL for a database URL without connecting.
- `backend/migrate.py`: `status(engine)` says whether the database is new, up to date, behind, or at a version this branch doesn't know. `python -m backend.migrate status` prints that for `npm start`. On SQLite, the upgrade runs with foreign keys off, then checks every link (`PRAGMA foreign_key_check`) before it commits. 0002 adds columns in batch mode, which copies each table, and dropping the old copy would otherwise fail, or clear the links to it, on a database that has data.
- `backend/teammates.py` (new): the four made-up teammates, with fixed user ids, email addresses and names. Jordan has no name.
- `backend/auth.py` (new): checks the token: signed by the project's keys, issued by `SUPABASE_URL/auth/v1`, for the audience `authenticated`, and not expired. Anything else gets a 401. It also provides `CurrentUser`, the dependency that gives each route the person.
- `backend/people.py` (new): adds the person to `users` on their first request and keeps their email address up to date. It keeps a note in memory of the people already recorded, so most requests don't write. It also reads a person, sets a name, and puts back the teammates for the sample data.
- `backend/stand_in_auth.py` (new): the stand-in for Supabase Auth, at `/stand-in-auth/auth/v1/...`. It handles sign-in with a password, renewing a session and signing out, and gives the same errors Supabase gives. It signs tokens with an ES256 key pair made when the backend starts. `auth.py` checks those tokens with the same code, given the stand-in's key instead of the project's.
- `backend/clock.py`: `today()` is `ACCOUNTABLE_TODAY` if that's set, then the request's `X-Today`, then the server's date. A small ASGI middleware puts each request's `X-Today` in a context variable. An `X-Today` more than two days from the server's date in UTC is ignored, as no time zone is that far out.
- `backend/hosts.py` (new): replaces Starlette's TrustedHostMiddleware. It allows `127.0.0.1`, `localhost` and `RENDER_EXTERNAL_HOSTNAME`, and lets `/api/health` answer on any host.
- `backend/built_frontend.py` (new): when `frontend/dist` holds an `index.html`, serves the file an address names, or `index.html` if there's no such file.
- `backend/api/me.py` (new, Phase 3): `GET /me` and `PATCH /me`. It has its own request and response shapes, so `schemas.py` stays with part 2, apart from sharing its two text helpers, `strip_text` and `limit_text`. A missing name gets "Enter your name" too, rather than the records' "Enter a name". `main.py` puts it behind sign-in with the other routes.
- `backend/main.py`: puts it all together: the host check, today, the open health route and the stand-in when it's on. Then one `/api` router behind sign-in holds `me`, the routers in `backend/api/routes.py` and, in test mode, the test route. The built frontend comes last.
- `backend/errors.py`: the 401 answer, and a 503 ("Couldn't reach the sign-in service") when the project's keys can't be fetched.
- `backend/seed.py`: always uses the local database, even when `DATABASE_URL` is set, and keeps `users`.
- Tests:
  - `backend/tests/conftest.py`: the test client signs in as Maya with a stand-in token and sends `X-Today`. `api_as(teammate)` gives a second person. `settings_for()` gives the settings for a test app, with the stand-in on, and the `engine` fixture puts back the teammates.
  - New: `test_auth.py`, `test_people.py`, `test_me.py`, `test_stand_in_auth.py`, `test_settings.py`, `test_db.py`, `test_hosts.py`, `test_built_frontend.py` and `test_migrations_postgres.py`.
  - Changed: `test_clock.py`, `test_schema.py` (including `migrate status`, and upgrading a database that has data) and `test_seed_command.py`.

### Part 2: Backend: who added a record, and search

- `backend/api/routes.py` (new): the list of routers that need sign-in: dashboard, organizations, contacts, deals and activities, and search from Phase 2.
- `backend/api/organizations.py`, `contacts.py`, `deals.py`, `activities.py`: take `CurrentUser` and pass the person's id on every add, edit, move and follow-up change.
- `backend/records.py`: sets `created_by` and `updated_by` when a record is added or changed, but not when positions are renumbered. Each function that adds or changes a record takes the person's id as a required `by`, so no caller can leave it out. A single record includes both people. In Phase 2 it keeps `name_key` in step with `name`.
- `backend/rules/stages.py`: a win that makes the main contact a customer counts as a change to the contact by the person who won the deal.
- `backend/rules/timelines.py`: activity entries include `created_by`. The dashboard's recent activity gets it from here too.
- `backend/schemas.py`: the person shape (`id`, `email`, `name`), `created_by` and `updated_by` on single records, `created_by` on activity entries, and the search results: for each kind, `count` and `results`, where an organization has its `industry`, a contact their `organization`'s name, and a deal its `organization`'s name and `stage`. A single deal gets its own shape, `DealDetail`, which getting, adding and saving a deal return. A move still returns the plain deal, and an activity on its own doesn't include who logged it: only timeline entries do, on `activity.created_by`. The input shapes ignore `created_by` and `updated_by`, as they already ignore any field they don't know.
- `backend/sample_data.py`:
  - every record is added by a teammate, and about a third are last changed by another;
  - the teammates are put back through `people`, and `users` is never emptied;
  - `name_key` is filled in, by `write()`, so the large data set gets it too;
  - on Postgres, each table's id sequence is moved past the ids the sample data sets.
- `backend/large_data.py`: added by the same teammates.
- `backend/rules/search.py` (new, Phase 2): matches `name_key` against the key of the typed text with SQLAlchemy's `contains(..., autoescape=True)`, so `%` and `_` match only themselves. It sorts in Python (names that start with the text first, then by key, then by id), so the order is the same on both databases, whatever Postgres's collation. It returns each kind's count and first 5 matches, each with its muted line.
- `backend/api/search.py` (new, Phase 2): `GET /search?q=`.
- Tests:
  - New: `test_who_added.py`, `test_today.py` and `test_search.py`.
  - `builders.py` can take a person.
  - `test_sample_data.py`, `test_large_data.py`, `test_stage_rules.py`, `test_timelines.py` and `test_api.py` change where the new fields or the person's id change what they call or check.
  - `test_dashboard.py`, `test_deletes.py` and `test_positions.py` pass the person's id where they add or move a record. The other rule and API tests pass unchanged once `conftest.py` signs in.

### Part 3: Frontend: sign-in and the API client

- `frontend/package.json`, `package-lock.json`: `@supabase/auth-js`, Supabase's own sign-in client. The spec leaves this choice to the plan. The client keeps the session in local storage, renews it before it expires, tells the other tabs about sign-in and sign-out, and gives typed errors for a wrong password and for too many attempts. Those are the places where hand-written sign-in code goes wrong. `@supabase/supabase-js` would also bring database, storage and realtime clients the app doesn't use.
- `frontend/vite.config.ts`: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` reach the app as two named Vite settings (`define`), never through a prefix, so no other setting can end up in the bundle. `/stand-in-auth` goes to the backend, as `/api` does.
- `frontend/src/env.d.ts` (new): types for the two settings.
- `frontend/src/lib/auth.ts` (new):
  - the client. A URL that starts with `/` is read against the page's own address, which is how the stand-in is reached without leaving the computer;
  - signing in, with the spec's messages;
  - signing out of this browser only (`scope: 'local'`);
  - the session's token, and changes to the session.
- `frontend/src/lib/api.ts`: every request carries `Authorization: Bearer <token>` and `X-Today`. A 401 ends the session in the browser. Both throw `SignedOutError`, and with no session nothing is sent.
- `frontend/src/lib/queries.ts` needs no change for this: its retry rule already skips every 4xx answer, and `SignedOutError` is one. `queries.test.tsx` shows a 401 is asked only once.
- `frontend/src/lib/validation.ts`: the sign-in form's rules and messages, and in Phase 3 the name dialog's.
- `frontend/src/components/auth/SignInScreen.tsx` (new): the screen described in `sign-in.md`.
- `frontend/src/components/auth/SessionGate.tsx` (new): shows the sign-in screen until there's a session, then the app. After a 401 it shows "Your session has ended. Sign in again." On sign-out, in this tab or another, it empties TanStack Query's cache.
- `frontend/src/main.tsx`: puts the app inside the gate. In Phase 3 it starts following the device's colour scheme, so System works on the sign-in screen too.
- `frontend/src/test/setup.ts`, `session.ts` (new): every unit test starts with a stand-in session in local storage, as Supabase's client keeps one, so the other parts' tests need no sign-in code. Under Vitest, `vite.config.ts` gives the app fixed stand-in settings, so no unit test can reach a Supabase project.
- Tests: new `auth.test.ts`, `SignInScreen.test.tsx` and `SessionGate.test.tsx`; changed `api.test.ts`, `queries.test.tsx` and `main.test.tsx`.

### Part 4: Frontend: who added a record

- `frontend/src/lib/types.ts`: the person type, `created_by` and `updated_by` on single records (`DealDetail` for a deal), and `created_by` on activity entries (`TimelineActivity`).
- `frontend/src/lib/queries.ts`: a single deal is a `DealDetail`.
- `frontend/src/lib/people.ts` (new): a person's name, or their email address until they set one, and their initials.
- `frontend/src/components/record/AddedBy.tsx` (new): "Added by Maya Ortiz on 3 Dec 2026." and "Last changed by ...". It shows nothing for a record with no one recorded.
- `frontend/src/components/record/parts.tsx`: the record header has a place for the line, under the details.
- `frontend/src/pages/OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx`: the line under the header.
- `frontend/src/components/timeline/TimelineEntry.tsx`: "Logged by ...".
- `frontend/src/components/dashboard/RecentActivityPanel.tsx`: who logged each activity.
- Tests: new `people.test.ts` and `AddedBy.test.tsx`; changed tests for the three pages, `Timeline.test.tsx`, `RecentActivityPanel.test.tsx` and `App.test.tsx`. `test/render.tsx` gets the teammates, and its records and activities are added by Maya.

### Part 5: Frontend: the top bar's search box and your menu

- `frontend/src/lib/search.ts` (new, Phase 2): the search query and its types. Each answer carries the text it's for, since the last answer stays on screen while the next one loads. The list shows that text in `data-for`, which the speed test waits on.
- `frontend/src/components/layout/SearchBox.tsx` (new, Phase 2): cmdk, with its list placed under the box rather than in a popover, so the focus stays in the box while typing. It has the groups and their counts, "Show all 23 contacts" (which sets the table's `q`), the no-matches message, and the arrow keys, Enter and Esc. The highlighted result is held by the box: a list for new text starts on its first result, because cmdk otherwise keeps a choice from the last list that's no longer there, and Enter then does nothing.
- `frontend/src/lib/me.ts` (new, Phase 3): `useMe`, and `useSetName`, which reloads all the data so the new name shows on every record.
- `frontend/src/components/layout/UserMenu.tsx`, `NameDialog.tsx` (new, Phase 3): the menu described in `common.md`. Sign out calls `auth.ts`.
- `frontend/src/components/ui/dropdown-menu.tsx` (new): shadcn/ui's menu, built on the `radix-ui` package the app already has, with only the parts the menu uses. The theme's three choices sit in the menu itself, under a "Theme" label, rather than in a submenu.
- `frontend/src/lib/mode.ts`: Light, Dark and System. System follows `prefers-color-scheme` and its changes. `chooseTheme` replaces `switchMode`, `useTheme` gives the menu its tick, and `followDevice` is called once from `main.tsx`.
- `frontend/src/test/device.ts` (new): a stand-in for the device's colour scheme, which jsdom leaves out, so the tests can change it. `test/setup.ts` installs it.
- `frontend/index.html`: the script that runs before the first paint understands `system`.
- `frontend/src/components/layout/TopBar.tsx`: adds the search box (Phase 2), then your menu, and drops the mode button (Phase 3).
- `frontend/src/components/layout/ModeButton.tsx`, `ModeButton.test.tsx`: deleted.
- `frontend/src/index.css`: a token for the search box's fill, `#235F73`.
- Tests: new `SearchBox.test.tsx`, `me.test.tsx`, `UserMenu.test.tsx`, `NameDialog.test.tsx`, `dropdown-menu.test.tsx` and `TopBar.test.tsx`; changed `mode.test.ts` and `tokens.test.ts`.

### Part 6: Commands and deploy

- `package.json`: adds the `dev:offline` and `start` scripts.
- `scripts/launcher-lib.mjs`:
  - reads `.env` with Node's built-in `util.parseEnv`;
  - knows the settings each command needs, and the message when one is missing;
  - builds the environment each command passes on, which for `npm run dev` never includes `DATABASE_URL`;
  - checks the typed yes, and decides from `migrate status` whether `npm start` goes ahead, asks, or stops (tables from a version it doesn't know);
  - takes the three Supabase settings out of the test runner's environment;
  - names the command in its messages, such as "then run npm start again".
- `scripts/launcher-run.mjs` (new): starting, watching and stopping the servers, and opening the browser. This code moves out of `dev.mjs` so that `start.mjs` can share it.
- `scripts/dev.mjs`: runs `npm run dev`, and `npm run dev:offline` when given `--offline`. `npm run dev:offline` doesn't read `.env` at all.
- `scripts/start.mjs` (new): `npm start`. It checks the settings, builds the frontend and runs `backend.migrate status`. If the team's database is behind, it asks before going on. Then it starts the backend on `DATABASE_URL`.
- `scripts/test.mjs`: gives every part of the tests an environment without the three Supabase settings.
- `scripts/run-all.mjs`: a step can carry its own environment, which is how `test.mjs` hands its parts theirs.
- `render.yaml` (new): the service described in `deploy.md`. Its region is Frankfurt, to be checked against the Supabase project's region before the service is set up.
- `.gitleaks.toml`: allows Supabase publishable keys (`sb_publishable_`), which `npm start` builds into `frontend/dist` and which are public by design. A secret key is still caught.
- `.claude/agents/ui-check.md`: use `npm run dev:offline`, sign in as a teammate, open the search list and your menu, and choose the theme in the menu.
- `npm run seed` still runs `python -m backend.seed` directly, not through the launcher. `seed.py` reads only `ACCOUNTABLE_DB_PATH`, and `uv run` doesn't read `.env`, so it can't reach the team's database. `test_seed_command.py` shows a `DATABASE_URL` is ignored.
- Tests: `scripts/launcher-lib.test.mjs` and `scripts/run-all.test.mjs`.

### Part 7: End-to-end tests

- `e2e/playwright.config.ts`: the backend and Vite run with the stand-in (`ACCOUNTABLE_STAND_IN_AUTH=1`, `SUPABASE_URL=/stand-in-auth`), and the three Supabase settings are taken out of their environment.
- `e2e/constants.ts`: the teammates and the stand-in's password.
- `e2e/fixtures.ts`: each test signs in through the sign-in screen as a teammate: Maya, unless the test asks for someone else or for nobody. The API helpers and the data reset carry a stand-in token, through the `request` fixture, which signs in as Maya. `apiAs()` and `signIn()` give a test a second teammate, in a second browser.
- `e2e/sign-in.spec.ts`, `who-added.spec.ts`, `search.spec.ts`, `menu.spec.ts` (new).
- `e2e/dark-mode.spec.ts`: chooses the theme in your menu, including System, which follows the colour scheme Playwright sets, before the first paint too. The theme stays after signing out.
- `e2e/speed.spec.ts`: adds the top bar's search, within 300 ms.
- `e2e/fixtures.ts`: the record picker helper types into the picker's own search, now that the top bar has one too.
- `e2e/shots/hide-mode-button.css`, renamed `hide-top-bar-controls.css`: hides the search box and your menu's button instead of the mode button. `helpers.ts` needs no change, since the fixtures sign in first.

### Part 8: Docs (the lead)

- `docs/STATUS.md`: only the lead edits it. The other parts report to the lead, so the file never conflicts.
- `docs/TECH_STACK.md`: the new libraries, Supabase and Render instead of "Later", and the new settings.
- `docs/specs/architecture.md`: the choices this plan makes (auth-js, PyJWT with the project's keys, psycopg, the advisory lock and `name_key`), in place of "the plan decides".
- `docs/specs/deploy.md`: the Supabase project signs tokens with its JWT signing keys, which new projects use by default, and not with the legacy secret.
- `docs/changes/multi-user/plan.md`: kept in step with the build.

### Where the parts meet

- The API's shapes are the ones in the spec (`architecture.md`, API), so the backend and frontend parts can be built at the same time.
- Part 1 writes these, and part 2 imports them: `CurrentUser` (`backend/auth.py`), `clock.today()` (same name, now per request), `teammates.py`, `people.put_back_teammates()`, and the columns and `search_key()` in `tables.py`.
- Part 2 writes `ROUTERS` in `backend/api/routes.py`, and part 1 imports it.
- Part 3 writes `auth.ts` (signing out) and the session stub in `test/setup.ts`, which parts 4 and 5 use.
- Part 4 writes `people.ts` (name or email, and initials) and the person type, which part 5 uses.
- Part 7 finds things by the names the spec gives them, such as "Your menu", "Search" and "Sign in".

## Order of work

Each phase ends with `npm run check` passing, then a commit. Within a phase, the parts named work side by side once the step before them is done.

### Phase 1: Sign-in and the database

1. Part 1 lays down what the other parts build on: the settings, both engines, the fix to 0001, `tables.py` with 0002, `teammates.py`, the token check with the stand-in, `CurrentUser`, today from `X-Today`, and the signed-in `conftest.py`. At the same time, part 2 adds `routes.py`.
2. Then, side by side:
   - part 1: the host check, the built frontend, `migrate status` and `seed.py`;
   - part 2: who added, in the records, rules, shapes and both data sets, and the tests of today;
   - part 3: the sign-in screen, the gate, the client and the headers;
   - part 4: the "Added by" and "Logged by" lines;
   - part 6: the three commands, the test runner and `render.yaml`.
3. Part 7 adds the stand-in to the config and fixtures, then writes `sign-in.spec.ts` (signed out, and a wrong password) and `who-added.spec.ts`. The existing tests pass signed in.
4. A walkthrough with `npm run dev:offline`, then with `npm run dev`, signed in through Supabase Auth. Signing out on screen waits for the menu in Phase 3.

### Phase 2: Search

5. Part 1 adds `name_key` and `search_key()` to `tables.py`, with 0003.
6. Then, side by side:
   - part 2: `rules/search.py`, `api/search.py`, and keeping `name_key` in step;
   - part 5: the search box;
   - part 7: `search.spec.ts` and the speed test.

### Phase 3: Your menu

7. Part 1 adds `GET /me` and `PATCH /me`.
8. Then, side by side:
   - part 5: the menu, the name dialog, the theme with System, and removing the mode button;
   - part 6: `ui-check.md`;
   - part 7: `menu.spec.ts`, signing out in this tab and in another, the theme tests and the screenshot helpers.
9. To finish:
   - `npm run check`, then ui-check;
   - the walkthrough in light and dark mode;
   - `npm start` against the team's database. It's the first time it runs there, so it sets up the tables and loads the sample data;
   - the live-database check, through the Supabase MCP server;
   - then the docs, the review and Deploy, as `AGENTS.md` says.

   Setting up Render and adding people in Supabase's dashboard are for the user to do by hand.

## Risks

- **The token check needs the project's signing keys.** The backend checks tokens with the project's public keys (its JWKS). A project that still signs with the legacy shared secret publishes no keys, so every request would get a 401. `deploy.md` will say which kind of keys the project needs, and the backend gives a clear reason when the key set is empty. The first request after the backend starts fetches the keys from Supabase. After that they're cached.
- **Two writes at once on Postgres.** SQLite lets in one write at a time (`BEGIN IMMEDIATE`), and the board's renumbering relies on that. By default, Postgres lets two moves interleave, which could give two cards the same position. To prevent that, each write takes a transaction-level advisory lock first. With up to 10 people, the wait is negligible.
- **The sample data's ids on Postgres.** The sample data sets its own ids, which leaves Postgres's id sequences at 1, so the next record added would clash with an existing id. After the data is loaded, each sequence is moved past the highest id.
- **0001 on Postgres.** `follow_up_done = 0` fails there. It's fixed in place, as described in part 1.
- **No test runs on Postgres.** Code that runs only on Postgres is kept to `db.py`, the row-level security step and the sequences. `test_migrations_postgres.py` prints the migrations' Postgres SQL without a database and checks that row-level security is on for every table. The live-database check at the end covers the rest.
- **The pooler.** On the free plan, Supabase's session pooler allows few connections, and it closes idle ones while Render sleeps. The pool is small and checks each connection before using it. Prepared statements are off, so the transaction pooler's address would work too.
- **Migrations on the team's database.** `npm start` from this branch changes the team's database. Run it there only once, after Phase 3, when the migrations are final. Changing a migration after it has run there means starting again with a new Supabase project.
- **Today for each request.** The routes are plain functions, which FastAPI runs on worker threads. A context variable set in middleware reaches those threads, but one set in a dependency wouldn't. `test_today.py`, which sends `X-Today` a day ahead and a day behind, would catch that.
- **A write on every request.** Recording the person on each request would add a Postgres write to every call. The note in memory limits the writes to a new person or a changed email address. Two first requests at the same moment are fine, because the second insert is ignored.
- **Signing out everywhere.** By default, auth-js's sign-out ends all of the person's sessions, on every computer. The spec signs out this browser only, so the app passes `scope: 'local'`.
- **Settings in the bundle.** The Supabase settings are fixed when the frontend is built, so changing them on Render needs a new deploy. Only the two named settings are defined, so `DATABASE_URL` can't reach the browser.
- **Search order and case.** SQLite's `lower()` and `LIKE` only fold the letters A to Z, and Postgres sorts by its collation. Storing `name_key` (Python's casefold) and sorting in Python gives the same matches, in the same order, on both. A renamed record must update `name_key` in the same change, and `test_search.py` checks this by renaming one.
- **"Show all 23 contacts".** The Contacts table also searches email, phone, job title and organization, so it can show more rows than the 23 names the search counted. The spec allows that as written, but it's worth a look during the walkthrough.
- **Render's build.** It needs Node.js and uv in Render's Python runtime. If uv isn't there, the build command installs it with pip first. This gets checked at the first deploy.
- **Unit tests under a second.** The tests sign every token with one key pair, made once per run, and an ES256 signature takes well under a millisecond. Code that would fetch keys over the network is given the keys directly in the tests.
- **The stand-in drifting away from Supabase.** For the calls auth-js makes, the stand-in answers with the same shapes Supabase uses. `auth.test.ts` checks that the frontend reads those shapes, and the lockfile pins auth-js's version.

## Proof

Each new test must be seen to fail first: either on the code before its change, or with its fault planted, such as a router left outside sign-in, `X-Today` ignored, or `name_key` not updated on a rename. Then the plant comes out. Every unit test runs in under a second, which pytest's `--durations` and Vitest's report show.

### Backend (pytest)

- `test_auth.py`: walks every `/api` route the app has, except health, and checks that each refuses a request with no token, an expired token, a token signed by another key and a token for another project. Health answers signed out (criterion 2).
- `test_people.py`: a new person is added to `users`, a changed email address is kept up to date, and a request that names someone else in its body or query still acts as the person in the token.
- `test_me.py`: a name can be set and changed, and it shows on what you added. An empty or missing name is refused ("Enter your name"), a name of 200 characters is kept, and one of 201 is refused. Setting your name changes no one else's, and a person sent in the body changes nothing.
- `test_auth.py` checks that its walk found `/api/me` and `/api/search`.
- `test_stand_in_auth.py`: each teammate signs in, and their token passes the real check. A wrong password and an unknown email address get Supabase's answer. Renewing a session and signing out work.
- `test_settings.py`: the backend refuses to start in test mode, or with the stand-in on, while `DATABASE_URL` is set. It also refuses without `SUPABASE_URL` unless the stand-in is on.
- `test_clock.py`: `X-Today` a day ahead of the server's date and a day behind. `ACCOUNTABLE_TODAY` comes first, and a missing or invalid `X-Today` uses the server's date.
- `test_hosts.py`: another host is refused, the Render address is allowed, and `/api/health` answers on any host.
- `test_built_frontend.py`: an address outside `/api` gets the file it names, or `index.html`. An address under `/api` never does.
- `test_db.py`: a Postgres URL gets psycopg, pre-ping, the pool and the advisory lock on writes, all without connecting.
- `test_migrations_postgres.py`: the migrations' Postgres SQL turns on row-level security for every table and never compares a boolean with `0`.
- `test_schema.py`: the migrations give exactly the tables in `tables.py`, `users` included. A database from before sign-in, with data, keeps every record and link through the upgrade, and gets its `name_key`s.
- `test_seed_command.py`: "no" and "yes" work as before. "Yes" keeps the people who signed in, with their names. A `DATABASE_URL` in the environment is ignored (criterion 8).
- `test_who_added.py`: adding, editing, moving, marking a follow-up done or not done, and a win that makes a contact a customer each set who changed the record and when. Renumbered cards and cleared links don't. A `created_by` sent in a body changes nothing. Single records and activity entries include the person, and lists don't (criterion 3).
- `test_today.py`: late deals, overdue follow-ups, the close date Won sets and the dashboard's months all follow `X-Today` (criterion 7).
- `test_search.py` (criterion 4):
  - part of a name finds it, in any case, and "é" finds "É";
  - `%` and `_` match only themselves;
  - the counts and the first 5 of each kind are right;
  - names that start with the text come first, then the rest, each A to Z;
  - a renamed record is found by its new name;
  - an empty search returns nothing.
- `test_speed.py`: the search for one common letter, on the large data set, within 200 ms.
- `test_sample_data.py`, `test_large_data.py`: a teammate added every record, about a third were changed by another, and every rule still holds.
- The existing rule and API tests pass, signed in.

### Frontend (Vitest)

- Every request carries the token and `X-Today`. A 401 shows the sign-in screen with "Your session has ended. Sign in again." Signing out, in this tab or another, empties the cache.
- The sign-in screen shows its messages for empty fields, a bad email address, a wrong password, no connection and too many attempts, and the button reads "Signing in" while it waits.
- Initials: "MO" for Maya Ortiz, "J" for Jo, and the email address's first letter until a name is set. A person is shown by their name, or by their email address until they set one.
- The "Added by" line, with and without a change, and no line on an older record. "Logged by" on timeline entries and in recent activity.
- The search list: its groups and counts, "Show all", no matches, the arrow keys, Enter and Esc, and the box emptied after choosing a result.
- The menu's items, the name dialog and "Name saved".
- The stored theme is Light unless `dark` or `system` is stored and the storage can be read. System follows the device's setting and its changes.
- The new token's contrast, and no colour value outside `index.css`.

### Launcher (node --test)

- The settings each command needs from `.env`, and the message when one is missing. `npm run dev:offline` needs none.
- `npm run dev` and `npm run dev:offline` never pass on `DATABASE_URL` (criterion 8). `npm run seed` doesn't go through the launcher: `test_seed_command.py` shows it ignores `DATABASE_URL`.
- A step of `npm test` runs with its own environment (`run-all.test.mjs`).
- `npm start` asks before it updates the team's tables, and only `yes` goes ahead.
- The test runner takes out the three Supabase settings (criterion 1).

### End to end (Playwright, through the stand-in)

- `sign-in.spec.ts`: signed out, every address shows the sign-in screen and opens once signed in. A wrong password shows its message. Signing out works in this tab and in another (criterion 2).
- `who-added.spec.ts`: one teammate adds a record and another changes it, and the lines say so (criterion 3).
- `search.spec.ts`: an organization, a contact and a deal are each found by part of a name, in any case, and opened (criterion 4).
- `menu.spec.ts`: setting a name changes the initials and the "Added by" lines, and Jordan is shown by email address (criterion 3).
- `dark-mode.spec.ts`: the app opens in Light. Dark, chosen in the menu, is kept after a reload. System follows the colour scheme Playwright sets, and Light is kept too (criterion 5).
- `speed.spec.ts`: the top bar's search shows its results within 300 ms, and every other limit still holds with the token checked.
- All the existing tests pass signed in, with no console errors and no request leaving the computer.
- Criterion 6 and the parts of criterion 1 that depend on `.env` are checked by hand, as part of step 9.
