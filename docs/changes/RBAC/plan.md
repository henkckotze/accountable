# Plan: Roles and users

How the change in `intent.md` is built, against `docs/spec.md` and `docs/specs/RBAC.md`. No new dependencies.

## Files that change

### Backend

- `backend/tables.py`: `role` and `removed_at` on `users`, with a check constraint on the three roles. A new `pending_users` table: `id`, `email`, `email_key` (unique), `role`, `created_by`, `created_at`.
- `backend/migrations/versions/0004_roles.py` (new):
  - adds the two columns and the table, and turns on row-level security for `pending_users` on Postgres;
  - makes every row already in `users` an admin, except the four teammates, who get their fixed roles. It matches them by their fixed user ids, copied into the migration so it stays the same.
- `backend/constants.py`: the `Role` values, with the other fixed lists. Not in `roles.py`, because `people.py` needs them and `roles.py` imports `auth.py`, which imports `people.py`.
- `backend/roles.py` (new):
  - the three route dependencies `ANYONE`, `EDITORS` and `ADMINS`;
  - `check_routes(app)`, which refuses to start the app if any `/api` route other than health declares none of them. FastAPI 0.168 keeps included routers nested, so it walks `fastapi.routing.iter_route_contexts`, as FastAPI's own OpenAPI schema does, not `app.routes`.
- `backend/auth.py`: `current_user` returns the person with their role. A deleted person gets 403 `{"reason": "removed"}` on every route.
- `backend/people.py`:
  - a first sign-in takes its role from `pending_users`, matched by `email_key`, and removes that entry. With no entry, the role is `read_only`;
  - the role and `removed_at` are read on every request, in one lookup by primary key;
  - list, add, change role and delete, with the two safeguards checked inside the write transaction;
  - `put_back_teammates` sets the fixed roles.
- `backend/teammates.py`: a `role` on each teammate (Maya admin, Sam read_write, Priya and Jordan read_only).
- `backend/errors.py`: `Forbidden(reason)` as 403 `{"reason": ...}`, and `Conflict(message)` as 409 `{"detail": ...}`, like the 404 and the blocked contact delete, with their handlers.
- `backend/api/users.py` (new): `GET`, `POST /users`, and `PATCH` and `DELETE /users/{id}`, with their in and out shapes. An `id` of `pending-<n>` names a `pending_users` entry.
- `backend/api/routes.py`: adds the users router.
- `backend/api/me.py`: `role` in `MeOut`. Both routes declare `ANYONE`.
- Every route declares its role:
  - `backend/api/organizations.py`, `contacts.py`, `deals.py` and `activities.py`: GET routes `ANYONE`, the rest `EDITORS`;
  - `search.py` and `dashboard.py`: `ANYONE`;
  - `testing.py`: `ADMINS`.
- `backend/main.py`: calls `check_routes` after the routers are added.
- A reset keeps everyone's role, `removed_at` and pending entries, and puts the teammates back with their fixed roles and access. `backend/seed.py` and `backend/sample_data.py` need no change for it: both reset through `people.put_back_teammates`.
- `GET /users` sends `added_at`, a time in UTC, rather than `added_on`, so the page shows the date on the device (`architecture.md` says so).

### Frontend

- `frontend/src/lib/me.ts`: `useMe()` and `useSetName()` use the `Me` type, which has `role`.
- `frontend/src/test/setup.ts`: after a test that leaves a message closing, waits out Sonner's 200 ms removal timer, which unmounting doesn't cancel, so it can't fire after the test file's window has gone.
- `scripts/plan-check.mjs` (new) and `scripts/check.mjs`: at Deploy (`docs/IMPROVE.md`), a check in `npm run check` that every file the branch changes is named here.
- `frontend/src/lib/types.ts`: `Role`, `role` on `Me` (not on `Person`, which is also who added a record, where the server sends no role), and a `User` type for the Users page.
- `frontend/src/lib/roles.ts` (new): the role names on screen, their badge colours, and `useCanEdit()` and `useIsAdmin()`, both built on `useMe()`.
- `frontend/src/lib/api.ts`:
  - `ForbiddenError` with its reason. A 403 for a role shows "Your role doesn't allow this. Ask an admin if you need it." and reloads `/me`. A 403 for a deleted person ends the session with its own message;
  - a 409 without `deals` becomes `ConflictError` with the server's message, so the blocked contact delete keeps working.
- `frontend/src/lib/auth.ts` and `frontend/src/components/auth/SessionGate.tsx`: the session can end for one of two reasons, each with its message (`END_MESSAGES`), which `SessionGate` hands to the sign-in screen as it already did, so `SignInScreen.tsx` needs no change. The second is "You no longer have access to Accountable. Ask the person who looks after Accountable for your team." `SessionGate` also reloads `/me` when a role is refused.
- `frontend/src/lib/queries.ts`: a record change reloads everything but `/me` (`reloadRecords`, which the board's move uses too), because a record changes neither your name nor your role.
- `frontend/src/components/forms/useFormSave.ts`, `components/common/DeleteDialog.tsx`, `components/pipeline/useMoveDeal.ts`, `FollowUpChip.tsx`, `Timeline.tsx` and `FollowUpsPanel.tsx`: after a 403, only the role message shows, not "Couldn't save" as well (`alreadyShown` in `api.ts`).
- `frontend/src/lib/users.ts` (new): the `/users` queries and mutations. Each one reloads the list and `/me`.
- `frontend/src/App.tsx`: the `admin/users` route, wrapped in `components/auth/AdminOnly.tsx` (new), a guard that sends anyone else to `/`.
- `frontend/src/components/layout/TopBar.tsx`: the Users link, for admins only.
- `frontend/src/components/layout/UserMenu.tsx`: the role line under the email address.
- `frontend/src/components/common/badges.tsx`: `RoleBadge`.
- `frontend/src/components/common/IconAction.tsx`: can be disabled with `aria-disabled`, so the greyed-out Delete on your own row still shows its tooltip.
- `frontend/src/components/layout/SearchBox.tsx`: the box narrows to 200px when the top bar runs short of room, so an admin's top bar, with Users, still fits at 1280 pixels wide (`common.md`).
- `frontend/src/lib/validation.ts` (the "New user" form's rules) and `frontend/src/lib/format.ts` (`formatDayOf`, the date of a UTC time on the device).
- `frontend/src/pages/UsersPage.tsx` (new), and `frontend/src/components/users/NewUserDialog.tsx`, `RoleMenu.tsx` and `DeleteUserDialog.tsx` (new). The dialogs build on `FormDialog`, `Segmented`, `DeleteDialog` and the dropdown menu that are already there. The table is a plain table in the page, not `DataTable`, which brings search, sorting, pages and row links this page doesn't have. `DeleteDialog.tsx` gets the two user texts and "Delete user".
- Controls hidden for Read only:
  - `components/table/DataTable.tsx`: the Edit and Delete icons appear only when their handlers are passed;
  - `components/layout/EmptyState.tsx`: the button is already optional, so it needs no change;
  - `components/record/parts.tsx`: the record header's buttons are optional;
  - `pages/OrganizationsPage.tsx`, `ContactsPage.tsx`, `DealsPage.tsx`, `OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx` and `PipelinePage.tsx`. `ContactPage` gets a `ContactDetails` panel of its own, because the role checks took the page past the complexity limit;
  - `components/pipeline/Board.tsx`, `BoardColumn.tsx` and `DealCard.tsx`: no "+", and a card on a read-only board never becomes sortable (`movable`), while a click and Enter still open the deal. A card becomes sortable only once its column is in play, so that's the one place to stop it, rather than `useSortable({ disabled })`;
  - `components/timeline/RecordTimeline.tsx`, `Timeline.tsx`, `TimelineEntry.tsx` and `FollowUpChip.tsx`, and `components/dashboard/FollowUpsPanel.tsx`.

### Tests

- New backend tests in `backend/tests/test_roles.py` and `test_users.py`. They sign in as each role through the `api_as` fixture and the teammates, which already exist.
- Changed backend tests:
  - `test_me.py`, `test_people.py`, `test_sample_data.py` and `test_seed_command.py`;
  - `test_who_added.py`: Jordan is Read only, so the tests that had Jordan add a record use a record built with Jordan as its author;
  - `test_auth.py`: its walk over the API routes moves to `conftest.py` (`api_routes`), so `test_roles.py` walks the same routes;
  - `test_schema.py` (the 0004 migration, beside the upgrade test that's already there) and `test_migrations_postgres.py`;
  - `conftest.py`: a helper for a token for someone who isn't a teammate, to test first sign-ins.
- Frontend unit tests beside each new or changed file, and `frontend/src/test/session.ts` and `render.tsx`, which let a test sign in with a role (Admin unless it says otherwise).
- `e2e/roles.spec.ts` (new). Changed: `e2e/constants.ts` (each teammate's role), `e2e/menu.spec.ts` (Risk 1) and `e2e/smoke.spec.ts`, which expected five links in the top bar: Maya, an admin, now sees Users as well.

### Docs and harness

- `docs/spec.md` and the area files are already updated for this change. Small wording follows the build: the "New user" dialog's Role field is a switch with three choices, like the deal form's Stage, so `RBAC.md` will say that instead of "a select".
- `.claude/agents/ui-check.md`: `/admin/users` joins its list of pages, and `RBAC.md` its reading. It opens the "New user" dialog and the role menu without saving anything.
- `docs/specs/architecture.md` (`added_at`, and the 409's shape) and `docs/specs/common.md` (the search box narrows), following the build.
- `docs/changes/RBAC/screenshots/` (new), for success criterion 3.
- `docs/STATUS.md`, after each phase.

## Order of work

### Phase 1: roles on the server

1. Add the tables, the 0004 migration and the teammates' roles. Test the migration on a database made at 0003.
2. Add `roles.py`, the 403 and 409 errors, and the role in `current_user` and `/me`.
3. Make every route declare its role, and add `check_routes`.
4. Make the route-walk test and the deleted-person test fail first, then pass.
5. Run `npm run check:quick`.

### Phase 2: the users API

1. Handle the first sign-in from `pending_users`.
2. Add `GET`, `POST`, `PATCH` and `DELETE /users`, with the safeguards and the field messages.
3. Make the seed and the test reset keep roles, deletions and pending entries.
4. Run the backend tests, then `npm run check:quick`.

### Phase 3: role awareness in the frontend

1. Add `Role` and `roles.ts`, the 403 and 409 handling, and the message for a deleted person.
2. Add the Users link in the top bar and the role line in your menu.
3. Hide the controls in every list, record page, timeline, follow-up and the board.
4. Rework `menu.spec.ts` (Risk 1).
5. Run the frontend tests and the existing end-to-end tests. Every one must pass while signed in as Maya, the admin.

### Phase 4: the Users page

1. Add the `admin/users` route and its guard, then the page, the table and the badges.
2. Add the "New user" dialog, the role menu with its safeguard, and the delete dialog with its two texts.
3. Write the unit tests. Check the page by eye with `npm run dev:offline`, in light and dark mode.

### Phase 5: proof and finish

1. Write `e2e/roles.spec.ts`. Plant each fault it guards against, see it fail, then take the plant out.
2. Take the screenshots into `docs/changes/RBAC/screenshots/`.
3. Run ui-check, then the walkthrough as each role.
4. Run `npm run check` in full.
5. Update `docs/STATUS.md`, then the review, then `docs/IMPROVE.md` at Deploy.

## Risks

1. **The intent's role for Jordan breaks existing tests.** `e2e/menu.spec.ts` signs in as Jordan to add an organization and log an activity, and Jordan becomes Read only. The fix: Jordan's "Added by" and "Logged by" checks use records the sample data already says Jordan added, and Jordan signs in only to look and to set a name, which Read only can do. If you'd rather make Jordan Read and write, the change is one line in `teammates.py`, plus the intent and `sample-data.md`.
2. **A query on every request.** Today `people_recorded` lets most requests skip the database. Now every request reads the person's role and `removed_at`, one row by primary key.
   - On SQLite this costs microseconds. On Render it's one more trip to Supabase per request.
   - The role isn't cached in memory, because a cache would break "applies from the next request" as soon as Render runs more than one worker.
   - The speed tests' 200 ms limit per API call measures it.
3. **A route left open to every role.** `check_routes` refuses to start the app, and the role walk in `test_roles.py` covers every route the OpenAPI schema lists, as `test_auth.py` does for tokens.
4. **No admin left after two changes at once.** Two admins could each demote themselves at the same moment. The safeguard is checked inside the write transaction, and writes run one at a time (SQLite's single writer, and Postgres's advisory lock), so the second change sees the first. A backend test runs the two in a row and checks the second is refused.
5. **The migration on the team's database.** It runs when `npm start` or Render next starts, and `npm start` asks before it does. SQLite needs batch mode for the new columns and the check constraint, as 0002 did. The teammates are matched by their fixed user ids rather than their email domain, so a real person on `accountable.example` can't be mistaken for one.
6. **The 409 answer now comes in two shapes.** The frontend tells them apart by whether `deals` is there. A unit test covers both.
7. **Email addresses written differently.** Supabase keeps an address as it was typed. `email_key` is lower case and trimmed, and it's unique, so "Jo@Example.com " finds `jo@example.com`. Someone whose Supabase account was deleted and made again has a new user id. They count as new, take any pending entry, or else start as Read only.
8. **A Read only control missed somewhere.** The controls are spread over about 15 components.
   - They all ask one hook, `useCanEdit()`.
   - The end-to-end test opens every page as Priya and fails if any button named New, Edit, Delete, Add or Log activity is visible, or if a card can be dragged.
   - The server refuses whatever the screen misses.
9. **Stale screens after a role change.** There are no live updates, so a person keeps their old controls until they refresh or get a 403. A 403 reloads `/me`, and the guard on `/admin/users` sends a demoted admin to the dashboard.

## Proof

### Success criteria

1. **`npm run check` passes:** run in full at the end of Phase 5, with the output recorded in `docs/STATUS.md`.
2. **An end-to-end test proves roles work, with the current user as admin:** `e2e/roles.spec.ts`, below. Maya, who every other test signs in as, is an admin, so every existing test also passes as an admin.
3. **Screenshots:** `docs/changes/RBAC/screenshots/`, taken with `npm run dev:offline` signed in as Maya at 1440 x 900, in light and dark mode:
   - `dashboard-*.png` and `pipeline-*.png`, showing the Users link in the top bar;
   - `users-*.png`, the Users page;
   - `new-user-light.png` and `role-menu-light.png`.

### Backend unit tests (pytest)

- **Every route for each role** (`test_roles.py`):
  - Read only gets 403 `{"reason": "role"}` on every route that changes a record, and the database is unchanged afterwards;
  - Read and write gets 403 on every `/users` route and on the test reset;
  - Admin gets past the role check everywhere;
  - a deleted person gets 403 `{"reason": "removed"}` on every route, `/me` included;
  - an app with a route that declares no role refuses to start.
- **Signing in with no token** still gets 401 before any role check, on every route the walk finds, the new `/users` routes included (`test_auth.py`, unchanged).
- **`/me`:** it returns `role`, and every role can set their own name.
- **Who gets which role:**
  - a new person with a pending entry takes its role, matched in any case and with spaces trimmed, and the entry is removed;
  - a new person without one is Read only;
  - a changed role applies from the next request.
- **Adding a user:**
  - a missing email address, an invalid one, and one that already belongs to a user or a pending entry each get their message;
  - adding a deleted person's address gives them access back, with the new role.
- **Changing a role and deleting:**
  - an admin can't delete themselves;
  - an admin can't change their own role while they're the only admin, and can once there's another;
  - two self-demotions in a row leave one admin;
  - deleting keeps the `users` row, so "Added by" still names the person;
  - a pending entry can be changed and deleted.
- **The 0004 migration**, on a database made at 0003 with a real person and the four teammates: the person becomes an admin, the teammates get their fixed roles, and `pending_users` exists.
- **The sample data and `npm run seed`:** the teammates have their fixed roles, and a reset keeps the roles, deletions and pending entries of everyone else.

### Frontend unit tests (Vitest)

- `roles.ts`: the names on screen, and `useCanEdit()` and `useIsAdmin()` for each role.
- `api.ts`:
  - a 403 for a role shows the message and reloads `/me`;
  - a 403 for a deleted person ends the session with its own message;
  - a 409 with `deals` is still `BlockedError`, and one without is `ConflictError`.
- The sign-in screen shows the deleted-person message.
- The top bar shows Users only to admins, and marks it as current on `/admin/users`.
- Your menu shows your role.
- The `admin/users` guard sends Read and write and Read only people to `/`.
- The Users page:
  - its rows, sorted A to Z with "You" and "Not signed in yet";
  - the badges, and the "Added" date;
  - the role menu's tick, its message, and its safeguard when you're the only admin;
  - Delete greyed out on your own row, with its tooltip;
  - the two delete texts.
- The "New user" dialog: its three field messages, Read only chosen to start with, and "User added".
- **Read only, area by area:**
  - the three tables have no New button and no Edit or Delete icons, and their empty states have no button;
  - the record pages have no Edit, Delete, Add contact, Add deal or Log activity;
  - activity entries have no Edit or Delete;
  - the follow-up chip and the dashboard's follow-ups have no checkbox;
  - the board has no New deal or "+", a card doesn't drag with the mouse or the keyboard, and Enter still opens it.
- **Read and write** sees every control, but no Users link.

### End-to-end tests (Playwright)

- **`e2e/roles.spec.ts`:**
  - **Maya, Admin:** sees the Users link on the dashboard and the pipeline, and opens the Users page with the four teammates and their badges. She adds `new.person@accountable.example` as Read and write, and sees "Not signed in yet". She changes Sam to Read only and back, and Delete on her own row can't be pressed. Everything is kept after a reload.
  - **Sam, Read and write:** edits an organization and moves a deal. He has no Users link, and `/admin/users` sends him to the dashboard.
  - **Priya, Read only:**
    - every page opens with its data, but has no button named New, Edit, Delete, Add or Log activity, no follow-up checkbox and no "+";
    - a card dragged on the board stays where it was, and a click still opens the deal;
    - she can still set her name;
    - a write sent straight to the API with her token gets 403.
  - **A role changed while the app is open:** Maya makes Sam Read only while Sam has a deal open. Sam's next save shows "Your role doesn't allow this. Ask an admin if you need it.", and his Edit button disappears.
  - **A deleted person:** Maya deletes Jordan. Jordan's next request shows the sign-in screen with "You no longer have access to Accountable.", and signing in again shows the same.
- **`e2e/menu.spec.ts`, reworked (Risk 1):** Jordan is still shown by email address until they set a name, and setting it changes their initials and the "Added by" and "Logged by" lines on records the sample data says Jordan added.
- **Every other end-to-end test,** speed included, passes unchanged as Maya.
