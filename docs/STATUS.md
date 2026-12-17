# Status

## MVP (branch `mvp`)

- **Plan: done.** The interview answers are in `docs/changes/mvp/intent.md`: rules for deleting linked records, which links are required, default stage probabilities, activity timelines and follow-up timing, what happens on Won and Lost, how dates look, supported browsers, scale and speed, and how the start and reset commands behave.
- **Design: spec agreed.** `docs/spec.md` has the requirements and design. The 14 concerns at the top were answered with the proposed answers. `docs/TECH_STACK.md` now lists the libraries, the settings and how `npm run dev` works.
- **Design: three mockups made.** `docs/mockups/` has three looks for the dashboard and pipeline (Classic, Midnight and Workbench), each an HTML file with two screenshots beside it. `docs/mockups/README.md` says how they differ.
- **Design: mockup chosen.** Mockup 2, Midnight, was chosen for its board layout. `docs/spec.md` records the choice and the reason under "Chosen mockup" in section 6, and sections 5.1, 5.3 and 5.7 now describe its top bar, dashboard arrangement and board.
- **Build: plan written.** `docs/changes/mvp/plan.md` lists the files, the order of work in ten phases (0 to 9), the risks, and the tests that prove each success criterion. Under Risks, it also lists the small gaps in the spec it fills and what it decided against.

## Build progress (following `docs/changes/mvp/plan.md`)

- **Phase 0, the skeleton and the one command: done.** `npm run dev` checks Node and uv, installs what's missing, starts the backend (FastAPI on 8000) and the frontend (Vite on 5173), and opens the browser. Ctrl+C stops both, and a port in use is named with the setting that moves it. The frontend has the Midnight top bar and a title on each of the eight routes. `npm test` runs the backend tests, the frontend unit tests, the launcher tests and the end-to-end tests, in that order.
  - Uvicorn runs the app with `backend.main:create_app --factory` instead of a module-level `app`, so importing the backend in tests never creates the user's database.
- **Phase 1, database and business rules: done.** SQLite through SQLAlchemy Core, with the five tables, their check constraints and indexes in `backend/tables.py`, and Alembic's first migration matching them. The rules are plain functions in `backend/rules/`: stage changes, board positions, deletes, timelines, follow-ups and the dashboard's figures. `shared/calculation-examples.json` holds the examples both sides test against.
- **Phase 2, the API: done.** Every route in spec 7, under `/api`: lists with their computed columns, single records, add, edit, delete, delete impacts, timelines in pages of 50 (`limit`, `offset`, `has_more`), the board move and the dashboard. Field errors come back as 422 `{"errors": {"<field>": "<message>"}}` with the forms' messages, a missing record as 404, and a blocked contact delete as 409 with the deals that block it. Times are sent in UTC ending in `Z`.
- **Phase 3, sample data and the commands: done.** A new database starts with the sample data of spec 8 (the chosen mockup's 75 deals, with 24 organizations, 90 contacts and 210 activities), with dates relative to the day it's loaded and a stage history built from the rules. `npm run seed` says what will be deleted and resets only after `yes`. The large data set for the speed tests has 500 organizations, 2,000 contacts, 1,000 deals and 5,000 activities; every API route answers in under 25 ms on it.
- **Phase 4, the frontend's foundation: done.** The API client (typed errors for 422, 404 and 409, and a "server not responding" check), queries that reload everything on screen after any change, the deal and follow-up rules, the forms' checks with the spec 5.8 messages, the shadcn/ui parts restyled to the brand, and the shared parts: the main table (search, sort, 25-row pages, all kept in the address), the delete dialog, badges, the record picker (first 50 matches), date fields, money and percent fields, the server banner, empty states and loading shapes. Vitest checks the formats, the shared calculation examples, the table, the picker and the delete dialog's texts.
- **Phase 5, Organizations, Contacts and Deals: done.** The three lists (search, sort, pages and the Contacts status filter, all kept in the address), the add and edit forms, the record pages with their figures, the deal's stage track, "Add contact" and "Add deal" that fill in the record, the deletes with their counts and the blocked contact, and the "doesn't exist" pages. Notes:
  - Vite 8 refuses to start a second dev server for the same folder, so the end-to-end tests start theirs with `--bypass-lock`; otherwise `npm test` would fail while `npm run dev` is open.
  - Every package is listed in `optimizeDeps.include` in `frontend/vite.config.ts`. Without it, Vite found some packages only when a page first used them and logged "504 (Outdated Optimize Dep)" errors in the console.
  - React Router 8 applies address changes in a React transition by default. The tables' search boxes take their value from the address, so transitions are turned off (`useTransitions={false}`) to keep fast typing from losing characters.
  - Opening the address of a record that doesn't exist makes Chrome log the API's 404 in the console. The page can't prevent that, so that one test allows exactly that message.
- **Phase 6, the pipeline board: done.** The six columns with their figures and "+" buttons, the cards, and the header's three figures. Cards move with the mouse (between columns, higher or lower in a column, into an empty space at the bottom) and with the keyboard (Space, arrows, Space; Escape cancels; Enter opens). A drop changes the figures in the same render as the card lands, then saves; a failed save puts the card back with "Couldn't move the deal. Try again." The Won, Lost and "open again" messages come from the server's answer. Notes:
  - Speed on the large data set (1,000 deals), on the development build the tests use: at this point the board opened in about 340 to 400 ms (limit 500) and a dropped card's figures changed within 40 to 80 ms (limit 100). Phase 9 made both faster. Neither the production-build switch (plan, Risk 7) nor the Won and Lost fallback (spec, concern 9) was needed; every card stays on the board.
  - To get there, only the cards in a column "in play" (under the pointer, holding the keyboard focus, or holding the dragged card) are sortable. A drag re-renders those cards and no others, and a card's element stays the same when its column comes into play, so a press or a click is never lost. Each column also keeps its list of cards while they look the same, so a drop re-renders only the two columns it changes.
  - Query sends its changes to React on a `setTimeout`. The move's change is sent at once (`notifyNow` in `frontend/src/lib/queries.ts`), so the card doesn't flick back to its old column for a moment after the drop.
- **Phase 7, activities and timelines: done.** The contact and deal pages have Log activity at the top of their timeline, and the organization page has the timeline only. An entry shows its type's icon, the description, when it happened and, where the entry belongs to another record, "on <deal>" or "with <contact>". The follow-up chip ticks off with one click and turns red when overdue. Edit and Delete appear on hover or keyboard focus. Stage changes and "Became a customer" are smaller entries with a dot in the stage's colour. "Show more" loads 50 more at a time. Notes:
  - Happened follows the clock until the user changes it, and is set to the time of saving, so a form left open still logs "now".
  - In the description box, Enter starts a new line and Ctrl+Enter (Cmd+Enter on a Mac) saves.
  - `IconAction` (the small Edit and Delete buttons) moved from the table into `components/common/`, because the timeline uses it too.
  - Activity icons are neutral (muted ink on a page-coloured square, as in the mockup), because spec 6 keeps colour for stage, status and alert. An overdue follow-up shows its date in the alert colour with the solid "Overdue" label beside it.
- **Phase 8, the dashboard: done.** The four tiles with their small visuals, the open pipeline beside the funnel, revenue won beside deals closed, and follow-ups beside recent activity, as in the mockup. Every figure comes from `/api/dashboard`; the page only rounds and formats. Ticking a follow-up removes it at once and offers Undo. The dashboard reloads after any change and when the tab comes back into view. Notes:
  - The dataviz palette check fails on the spec's stage colours (Marigold and Coral sit close together, Midnight and Sea Mist read as grey). The colours stay, as the spec asks, and none is left to speak alone: the stage rows are named, the bar chart has a legend, every shape has a tooltip, and each chart has a table for screen readers.
  - Value axes use clean steps (0, $50K, $100K, $150K), and the charts don't animate.
  - The tooltips on bars ignore the pointer. Radix slides a tooltip in from 8px below its place, which covered the 8px bars in the tiles, took the pointer off the bar and closed the tooltip again.
- **Phase 9, speed, the look and handing over: done.** `e2e/speed.spec.ts` measures spec 9 on the large data set, inside the page, from the browser's own time on the click, key or mouse release to the first frame painted with the result. Each screen opens from a fresh page with nothing loaded, so its time includes fetching its data. Latest full run: screens 54 to 331 ms (limit 500), with the board at 260 ms; search, sort, the status filter and page changes 7 to 98 ms (limit 300); dropped cards 27 to 37 ms (limit 100); and every API call under 200 ms. Screenshots of every screen at 1440 x 900 match the mockup and the brand. Notes:
  - Two changes to the board made it fast enough with room to spare. In a column in play, only the cards near its visible part are sortable (`components/pipeline/nearness.ts`), so a drop into Won (400 cards) re-renders about 20 cards instead of 400. And each column first shows its top 24 cards, more than fit on screen, then adds the rest in a background render straight after. The board now shows in about 180 ms and has all 1,000 cards about 300 ms later. Before this, a drop into Won took 123 ms and the board took 474 to 498 ms to open.
  - The board's speed test counts the board as shown when every column's figures and the cards in view are there, and then requires all 1,000 cards within a second more.
  - The speed tests run without Playwright's trace, which slows the page it measures. The production-build fallback in the plan (Risk 7) wasn't needed.
  - Offline: `npm run dev` ran in a network namespace with no way out (loopback only), on a new database. Every screen worked, both fonts loaded from the app, and nothing tried to reach the internet. Every end-to-end test also fails on any request that leaves the computer.
  - `npm test` passes in full: 157 backend tests, 102 frontend unit tests, the launcher tests and 46 end-to-end tests, including the speed tests.
- **The test command: done.** `npm test` runs `scripts/test.mjs`, which runs the backend, frontend unit, launcher and end-to-end tests in turn. Before, the parts were joined with `&&`, so a backend failure stopped the run and the other parts never ran. Now every part runs even after one fails, a summary names the parts that failed, and the command exits with an error if any did. A `test.only` left in a frontend or end-to-end test also fails the run (Vitest's `--allowOnly=false`, Playwright's `--forbid-only`). Before, it quietly ran only the focused test and passed. Node's own runner ignores `test.only` unless it is given `--test-only`. A failing test planted in each of the four parts was caught in every part, with exit code 1. AGENTS.md now says how to run the tests. Notes:
  - When an end-to-end test in the `app` project fails, Playwright doesn't run the three speed tests ("3 did not run"), because the `speed` project depends on `app` so that it runs last. The run fails anyway.
  - `test:frontend` ends with `--` so that flags given to it reach Vitest. Without it, the inner `npm run` took `--allowOnly=false` as an npm setting and dropped it.
- **The look, checked against the mockup by measurement: done.** The app (today pinned to 15 Dec 2026, as in the mockup) and `2-midnight.html` were opened in Chrome at 1440 wide with Playwright, and every piece of text on the dashboard and the board was matched by its words and compared by position, size and style. The app was 1 to 4 px tighter in many rows, and the gaps added up down the page: the follow-ups and recent activity sat 26 px higher than in the mockup. Fixes:
  - Line height. The mockup sets every line at 1.45 (the body's). Tailwind gives `text-xs` 16px and `text-sm` 20px lines instead of 17.4 and 20.3, so the theme now sets both to 1.45. Panel titles are 1.3, the page title 1.2, and the board's figures use the font's normal line height, as in the mockup.
  - Open pipeline: the header row has the mockup's 11 px above it, there's no line under it, the total row has 11 px below it, and the Deals column is 8 px narrower, so the bars start where the mockup's do.
  - Revenue won's total has the mockup's line height and gap above "in total". Both charts have 24 px above the plot, the mockup's space between the value labels and the plot, and month labels 2 px higher. Each chart now fills the rest of its panel, at least 280 px tall, so Deals closed ends on the same line as Revenue won beside it, as in the mockup.
  - Legends sit 2 px higher, the follow-up count badges are 20 px wide at least, the board's probability badges have 1 px above and below, and buttons with an icon keep the mockup's 16 px padding (shadcn's default cut it to 14).
  - After the fixes, every text on the board is within 1 px of the mockup, and on the dashboard every text the two share is too, except the order of the two follow-ups due on 22 Dec, which tie on date.
  - What still differs is data, where the spec decides: the sales funnel counts only deals created in the last 12 months (spec concern 8), and the mockup counted every deal. Recent activity shows the generated sample activities, not the mockup's. Server room rebuild belongs to Quillsoft, because the sample data has 24 organizations and has no Nimbus Ledger.
  - The other screens keep their layout with slightly taller small-text lines. One knock-on effect: on Luis Ortega's page, the wider Edit and Delete buttons leave 8 px less for the details line, so the phone number wraps to a second line.

## Review of the branch against `docs/REVIEW.md` (16 Dec 2026)

The branch was reviewed against main in three passes: bugs, security, and match with `docs/spec.md` and `docs/changes/mvp/plan.md`. These issues were found. Status: all fixed (see "Fixes" below).

**Important (must be fixed before merging):**

1. **An activity logged right after a stage change can show below it.** Log activity saved Happened to the minute, with the seconds set to 0, while stage changes are saved to the microsecond. A note logged at 08:42:30 just after a move to Won at 08:42:02 was saved as 08:42:00, so the deal's timeline (newest first, spec 3) showed the move above the note. Editing an activity also cut the seconds off its time on every save, even when Happened wasn't touched.
2. **The Industry field doesn't suggest the industries already in use** (spec 2, Organization). It was a plain text box.
3. **Phone numbers aren't `tel:` links** (spec 2, Contact). The contact page and the Contacts table showed them as plain text. The Contacts table also showed email addresses as plain text, not `mailto:` links.

**Security:**

4. **The backend answered requests addressed to any host name.** The API on 127.0.0.1 didn't check the Host header, so a web page using DNS rebinding could read and change the data. A request with `Host: attacker.example` got a 200 with all 90 contacts.

**Small points:**

5. **Two board moves saving at once.** If one move failed while another was still saving, putting the failed card back also undid the other card's move for a moment, and a later failure could bring back a move that had already failed, until the board reloaded.
6. **`docs/changes/mvp/plan.md` was out of date.** It still said `npm test` joins its parts with `&&` and that AGENTS.md stays as it is. The test command change (above) changed both.
7. **The board and the server broke ties in board order differently.** Cards with the same position were ordered newest first on the board and oldest first on the server. No tie can happen today, because every change renumbers the column, but the two should agree.

**Fixes:**

1. Log activity and the edit form send Happened only when the user changed it (`activityToInput` in `frontend/src/lib/validation.ts`). Left out, the server times a new activity at the moment it's saved, to the microsecond, and an edit keeps the activity's time. A new end-to-end test moves a deal to Won, logs a note at once, edits it, and checks the note stays above the move. That test fails on the old code (the move showed on top) and passes now. Unit tests check what the form sends, and a backend test checks the order.
2. The Industry field suggests the industries already in use (a `datalist` from the organizations list, each industry once, A to Z, with spellings that differ only in case counted as one). Its `autocomplete="off"` was taken off, since some browsers turn off a list's suggestions with it. A unit test checks the suggestions are attached to the field. Playwright can't open Chrome's own suggestion list, so check it by hand in the walkthrough: type "Lo" in Industry and see "Logistics" offered.
3. Phone numbers are `tel:` links on the contact's page and in the Contacts table, keeping only what a phone dials (`telHref` in `frontend/src/lib/display.ts`). Text with no digits stays plain. Emails in the Contacts table are `mailto:` links. Clicking either in the table leaves the row alone. Covered by unit and end-to-end tests.
4. The backend refuses requests addressed to any host but `127.0.0.1` and `localhost` (Starlette's `TrustedHostMiddleware` in `backend/main.py`), with a 400. The frontend's proxy passes on `localhost:5173` or `127.0.0.1:5173`, which are allowed. The backend tests now address their requests to localhost (`local_client` in `backend/tests/conftest.py`), and a test checks that `attacker.example` is refused.
5. The board keeps the moves still saving, with the deals as they were before the first (`frontend/src/components/pipeline/useMoveDeal.ts`). When one fails, the board is made again from those deals with only the moves that haven't failed (`replayMoves` in `frontend/src/lib/board.ts`), which is what the server holds. Two of the three new tests for this fail on the old code and pass now.
6. `docs/changes/mvp/plan.md` now describes the test command, the AGENTS.md Testing section, `httpx2`, the host check and the new tests.
7. The board orders cards with the same position oldest first, as the server does.

`npm test` passes in full after the fixes: 159 backend tests, 116 frontend unit tests, 23 launcher tests and 48 end-to-end tests, including the speed tests.

## Harness (branch `harness`)

- **The docs, reorganized for future changes: done.** The MVP's `intent.md` and `plan.md` moved, unchanged, into `docs/changes/mvp/`. Each later change gets its own `docs/changes/<branch name>/` folder. `docs/spec.md` now describes the whole product as it stands: the problem and the product's constraints from the intent are in section 1, and the 14 concerns are folded into the sections they belong to. It also takes in what the build added, such as the host check, the error shapes, timeline pages, the launcher and seed details, and the four-part `npm test`. Its section numbers 2 to 9 are unchanged, because comments in the code cite them. `AGENTS.md` says to read the spec first and only the current branch's change folder. `docs/REVIEW.md` flags code that the spec doesn't describe. No code changed.
  - Seven code comments still cite concerns 7, 8, 11 and 12 (`backend/constants.py`, `backend/records.py`, `backend/rules/dashboard.py`, `backend/rules/followups.py`, `backend/rules/stages.py`, `backend/rules/timelines.py`, `frontend/src/components/dashboard/FunnelPanel.tsx`). Those decisions are now in spec 3 (Timelines, Late deals and follow-ups, Creating a deal at Won or Lost) and 5.3 (Sales funnel).
- **Coding standards: done.** `docs/STANDARDS.md` holds the coding standards. `AGENTS.md` points to it, and `docs/REVIEW.md` has a pass that checks each change against it. No code changed.
- **Checks: done.** `npm run check` runs Prettier and ESLint (the recommended TypeScript, React Hooks and accessibility rules) for the frontend, ruff format and ruff check for the backend, a complexity limit of 15 per function, tsc and ty, gitleaks across the git history and the repo folder (allowing the git-ignored `.env`), and `npm test`, whose unit tests now fail below 80% coverage. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting. `AGENTS.md` says to run `npm run check` when a piece of work is done. The whole repo was formatted, and what the checks found was fixed without weakening any rule:
  - ESLint: the forms focus their first field through the dialog instead of `autoFocus`, and the three long form functions were split up. The date field's error is linked with `aria-describedby`, and the record picker sets `aria-controls` and `aria-expanded`. The board, its cards and the follow-up chip no longer use refs or effects for what they show, and Log activity catches Ctrl+Enter on a presentation wrapper instead of the form.
  - ruff and ty: types that admit `None` where a field can be left out, `INSERT ... RETURNING` for new ids (`db.insert_row`), a typed dashboard month, and the rest of ruff's default rules.
  - Coverage: the frontend unit tests went from 37% to 99% of statements, with new tests for the pages, the board, the dashboard, the timeline, the API and the UI parts. The backend is at 91% and the launcher at 95%.
  - Also fixed: panel headings with a count are read as "Contacts 4", not "Contacts4", and the table's pagination handler, which never ran, is gone.
  - Still unused and left in place: `findCard` in `frontend/src/lib/board.ts`, and the `toggle` and `toggle-group` UI parts.
- **Hooks: done.** A lefthook pre-commit hook formats the staged files and stages the result, then runs ESLint, ruff check, tsc, ty and gitleaks on the staged changes, without the tests. It takes a second or two. Claude Code has a Stop hook that runs `npm run check:quick` when Claude finishes a turn and blocks it once to send back what failed, and a PreToolUse hook that refuses any change to a `.env` file. Tested by commits with each kind of problem, headless Claude Code sessions, and the launcher tests.
- **CI: done.** `.github/workflows/ci.yml` runs one job, `check`, on each push to any branch: gitleaks first, then `npm run check` with Node 24, the latest uv and the runner's Google Chrome. When the run fails, it uploads the Playwright report. Tested locally, not yet on GitHub: the gitleaks steps as written, which fail on a committed fake token, and `npm ci` and `npm run check` in a fresh clone with `CI` and `UV_LOCKED` set.
- **Improving the harness: done.** `docs/IMPROVE.md` lists the steps for improving the harness after each change, and `AGENTS.md` says to follow it at Deploy, after the review fixes and before the merge. No code changed.

## Dark mode (branch `dark-mode`)

- **Intent: done.** `docs/changes/dark-mode/intent.md` has the problem, the constraints and four success criteria. The three answers to the interview: the choice is kept in the browser, light mode is proved unchanged by a one-off pixel comparison, and the plan picks the dark colours the brand leaves open.
- **Spec: updated, not yet agreed.** `docs/spec.md` describes dark mode: the mode button in the top bar (5.1), a new "Dark mode" part of section 6 with the dark colours and their contrast, how the tokens switch (7, Colours and modes), and the new tests (10). No code changed.
- **Plan: written, not yet agreed.** `docs/changes/dark-mode/plan.md` lists the files, six phases (0 to 5), eleven risks and the tests that prove each success criterion. Phase 0 takes the light-mode baseline screenshots before any app code changes. No code changed.

## Using the app

- **Start:** `npm run dev` in the repo folder. It installs anything missing, starts the backend (port 8000) and the frontend (port 5173), and opens the dashboard in the browser. Ctrl+C stops both. To use other ports, set `ACCOUNTABLE_API_PORT` and `ACCOUNTABLE_WEB_PORT`.
- **Your data** is kept in `data/accountable.db`. A new database starts with the sample data.
- **Reset to the sample data:** `npm run seed`. It says what will be deleted and only resets after you type `yes`.
- **Check:** `npm run check` runs the formatting, lint, type and secret checks, then `npm test`. `npm run check:quick` does the same without the end-to-end tests. `npm run format` fixes the formatting. Each commit runs a quicker part first: the staged files are formatted, then linted and type-checked, and checked for secrets.
- **Test:** `npm test` runs everything: the backend tests, the frontend unit tests, the launcher tests and the end-to-end tests (including the speed tests) in Google Chrome. The end-to-end tests start their own copy of the app on ports 8100 and 5180 with their own database, so they never touch your data. Every part runs even if an earlier one fails, and a summary at the end names any part that failed. One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:launcher`, `npm run test:e2e` (or `npm run test:unit` for the frontend and launcher tests together).

## One-time install

Do this once on each computer. The first `npm run dev` then downloads the app's packages and Python 3.12, which needs an internet connection. After that, the app works offline.

- **Mac:** install Node.js 24 or later (the LTS version) from nodejs.org. Install uv by opening Terminal and running `curl -LsSf https://astral.sh/uv/install.sh | sh`, then open a new Terminal window. Install Google Chrome if it isn't there. To commit and to run `npm run check`, install gitleaks with `brew install gitleaks`.
- **Linux:** install Node.js 24 or later from nodejs.org or your package manager. Install uv with `curl -LsSf https://astral.sh/uv/install.sh | sh`, then open a new terminal. Install Google Chrome to run the end-to-end tests. To commit and to run `npm run check`, install gitleaks from your package manager (for example `sudo apt install gitleaks`) or from its GitHub releases.
- **Windows:** install Node.js 24 or later (the LTS version) from nodejs.org. Install uv by opening PowerShell and running `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"`, then open a new PowerShell window. Install Google Chrome if it isn't there. To commit and to run `npm run check`, install gitleaks with `winget install gitleaks`.

The app has been run and tested on Linux under WSL only. Mac and Windows are untested so far.

## Next step: the walkthrough (criterion 9)

Passing tests don't replace this. Start the app with `npm run dev` in Chrome, with the console open (F12), and use it as a salesperson would:

1. Check the dashboard.
2. Add, search, sort, edit and delete an organization, a contact and a deal. Filter the contacts by status. In the organization form, type "Lo" in Industry and check that "Logistics" is offered.
3. Open each kind of record.
4. Drag cards between columns and within a column, including to Won and Lost.
5. Log a note, a call and an email with follow-ups, and mark one done.
6. Check the dashboard has changed.
7. Refresh the page, restart the app, and check everything is kept.
8. Run `npm run seed` and answer "no", then "yes".

Check each screen by eye against the mockup (`docs/mockups/2-midnight-dashboard.png` and `2-midnight-pipeline.png`) and the brand. The console should show no errors.

## Ideas for later

- Headings in the pipeline should be different colours.
