# Status

## MVP (branch `mvp`)

- **Plan: done.** The interview answers are in `docs/intent.md`: rules for deleting linked records, which links are required, default stage probabilities, activity timelines and follow-up timing, what happens on Won and Lost, how dates look, supported browsers, scale and speed, and how the start and reset commands behave.
- **Design: spec agreed.** `docs/spec.md` has the requirements and design. The 14 concerns at the top were answered with the proposed answers. `docs/TECH_STACK.md` now lists the libraries, the settings and how `npm run dev` works.
- **Design: three mockups made.** `docs/mockups/` has three looks for the dashboard and pipeline (Classic, Midnight and Workbench), each an HTML file with two screenshots beside it. `docs/mockups/README.md` says how they differ.
- **Design: mockup chosen.** Mockup 2, Midnight, was chosen for its board layout. `docs/spec.md` records the choice and the reason under "Chosen mockup" in section 6, and sections 5.1, 5.3 and 5.7 now describe its top bar, dashboard arrangement and board.
- **Build: plan written.** `docs/plan.md` lists the files, the order of work in ten phases (0 to 9), the risks, and the tests that prove each success criterion. Under Risks, it also lists the small gaps in the spec it fills and what it decided against.

## Build progress (following `docs/plan.md`)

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

## Using the app

- **Start:** `npm run dev` in the repo folder. It installs anything missing, starts the backend (port 8000) and the frontend (port 5173), and opens the dashboard in the browser. Ctrl+C stops both. To use other ports, set `ACCOUNTABLE_API_PORT` and `ACCOUNTABLE_WEB_PORT`.
- **Your data** is kept in `data/accountable.db`. A new database starts with the sample data.
- **Reset to the sample data:** `npm run seed`. It says what will be deleted and only resets after you type `yes`.
- **Test:** `npm test` runs everything: the backend tests, the frontend unit tests, the launcher tests and the end-to-end tests (including the speed tests) in Google Chrome. The end-to-end tests start their own copy of the app on ports 8100 and 5180 with their own database, so they never touch your data. One part at a time: `npm run test:backend`, `npm run test:unit`, `npm run test:e2e`.

## One-time install

Do this once on each computer. The first `npm run dev` then downloads the app's packages and Python 3.12, which needs an internet connection. After that, the app works offline.

- **Mac:** install Node.js 24 or later (the LTS version) from nodejs.org. Install uv by opening Terminal and running `curl -LsSf https://astral.sh/uv/install.sh | sh`, then open a new Terminal window. Install Google Chrome if it isn't there.
- **Linux:** install Node.js 24 or later from nodejs.org or your package manager. Install uv with `curl -LsSf https://astral.sh/uv/install.sh | sh`, then open a new terminal. Install Google Chrome to run the end-to-end tests.
- **Windows:** install Node.js 24 or later (the LTS version) from nodejs.org. Install uv by opening PowerShell and running `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"`, then open a new PowerShell window. Install Google Chrome if it isn't there.

The app has been run and tested on Linux under WSL only. Mac and Windows are untested so far.

## Next step: the walkthrough (criterion 9)

Passing tests don't replace this. Start the app with `npm run dev` in Chrome, with the console open (F12), and use it as a salesperson would:

1. Check the dashboard.
2. Add, search, sort, edit and delete an organization, a contact and a deal. Filter the contacts by status.
3. Open each kind of record.
4. Drag cards between columns and within a column, including to Won and Lost.
5. Log a note, a call and an email with follow-ups, and mark one done.
6. Check the dashboard has changed.
7. Refresh the page, restart the app, and check everything is kept.
8. Run `npm run seed` and answer "no", then "yes".

Check each screen by eye against the mockup (`docs/mockups/2-midnight-dashboard.png` and `2-midnight-pipeline.png`) and the brand. The console should show no errors.
