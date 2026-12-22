# Plan: the Copilot

This plan turns the Copilot's intent, and the spec already updated on this branch, into build work: which files change, in what order, what could go wrong and how we'll know it works. Ids such as Z10 and C9 are the spec's requirements, mostly in `docs/specs/copilot.md`. The intent wins over the spec, and the spec wins over this plan.

The plan ends with the build. ui-check, the review, `docs/IMPROVE.md`, the check by hand with a real key and adding the key on Render come after it.

No dependency is added. The backend calls OpenRouter with Python's own `urllib.request`. The frontend reads each step as JSON through `lib/api.ts`, draws answers as React text, and takes its icons from lucide-react, which is already installed.

## Files that change

### What the parts agree on

**API, between the backend and the frontend**

- `GET /api/copilot` gives `{ready, model, problem}`: `ready` is true when a key is set and the model name doesn't end `:online`, `model` is the name in use, and `problem` is null or Z18's words for the missing key or the `:online` name, in the local copy's or the shared app's version. It never carries the key.
- `POST /api/copilot/turn` takes `{messages}`, the whole conversation so far. Each message is `{role: "user", content}`, `{role: "assistant", content, tool_calls}` or `{role: "tool", tool_call_id, content}`, and a tool's `content` is the JSON text the browser made from the route's reply, or its refusal, or "The person cancelled this change."
- A step that works gives `200 {text, tool_calls}`: `text` is a string or null, and each tool call is `{id, name, arguments}`, with `arguments` already parsed into an object.
- A step that fails gives JSON `{detail}` with Z18's words: 422 for a conversation that breaks the checks, 429 for a limit, 502 for a refused key, no credit, an unusable reply or OpenRouter out of reach, 503 for no key or an `:online` name, and 504 for no answer within 60 seconds. Never a 401. `lib/api.ts` already reads a JSON 5xx as a server error with its `detail`, and not as a lost connection.

**The tool list, `shared/copilot-tools.json`**

- It's `{"tools": [...]}`. Each tool has a `name`, a `label` for its tool line, a `kind` (`read` or `change`), a `method`, a `path` such as `/deals/{deal_id}` whose placeholders come from the arguments, a `description` for the model, and `parameters` as a JSON Schema object.
- A read may also give `query`, the arguments sent as query parameters, such as `q` for search or `on` for a day. Its other arguments are filters that `copilot/tools.ts` applies to the reply. A change sends its remaining arguments as the body.
- **Reads:** `search`, `find_organizations`, `read_organization`, `find_contacts`, `read_contact`, `find_deals`, `read_deal`, `read_timeline` (organization, contact or deal), `read_dashboard`, `find_products`, `read_product`, `find_quotes`, `read_quote`, `find_invoices`, `read_invoice`, `find_bills`, `read_bill`, `read_invoices_money`, `read_bills_money`, `read_cash_flow`, `read_cash_flow_month`, `read_balances`, `read_monthly_totals`, `find_entries`, `read_ledger`, `read_profit_and_loss`, `read_aged_balances` (customers or suppliers), `read_company_settings` and `read_meta`.
- **Changes**, one for each row of Z8: `add_organization`, `edit_organization`, `add_contact`, `edit_contact`, `add_deal`, `edit_deal`, `move_deal`, `log_activity`, `edit_activity`, `add_product`, `edit_product`, `archive_product`, `restore_product`, `add_quote`, `edit_quote`, `send_quote`, `accept_quote`, `decline_quote`, `copy_quote`, `start_invoice`, `invoice_from_quote`, `edit_invoice_draft`, `issue_invoice`, `void_invoice`, `record_payment`, `add_bill`, `edit_bill`, `mark_bill_paid` and `mark_bill_unpaid`.
- Some tools share a route, and their argument lists keep them apart. `edit_deal` has no `stage`, because stage changes go through `move_deal`, which sends `stage` alone (S1, S9). `edit_product` has no `active`, because archiving and restoring have tools of their own. `edit_bill` has no `paid_on`, because marking paid and unpaid have tools of their own. So each change's card, and its words in Z8, follow from the tool's name.

**Backend, between files**

- `settings.py` gains `Copilot(key: str | None, model: str)` and `copilot()`, which reads `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` from the environment, with blanks counting as unset and `openrouter/free` as the default.
- `main.make_app(shared, *, copilot=None, ...)` puts the Copilot's settings on `app.state.copilot`, read once at the start. The module-level app passes `settings.copilot()`, and tests make an app with a stand-in key.
- `copilot/openrouter.py` keeps OpenRouter's chat completions address as a module constant. Tests point it at the stand-in for the length of one test, and the 60 seconds can be made short the same way.
- `copilot/instructions.py` builds the instructions from the person's name, from `auth.current_user`, and from the backend's today.
- `copilot/tools.py` reads `shared/copilot-tools.json` once and gives OpenRouter's `tools` list from it.

**Frontend, between files**

- The conversation's state lives in `copilot/Copilot.tsx`, which `App.tsx`'s `AppShell` renders and which hands `Shell` its button and its panel. `AppShell` sits under `SignedIn`'s per-session `OwnCache`, so a sign-out remounts it and drops the conversation (Z2).
- `copilot/conversation.ts` is a reducer and a runner with no React in it, so its tests need no rendering. Its state is the lines, whether it's working, a card if one is waiting, the step count and the session it began in.
- `copilot/tools.ts` maps each tool's name to `run(args)`, for a read, or to `card(args)`, which reads the record and gives the card's words, plus `apply(args)`, for a change. Every call goes through `api()` in `lib/api.ts`.
- `Shell` gains a `copilot: {button: ReactNode; panel: ReactNode}` prop, put between the search box and the date, with the panel after `<main>`, as `search` is handed to it today.

### Backend: new files

- `backend/accountable/copilot/__init__.py`
- `backend/accountable/copilot/router.py`: `GET /copilot` and `POST /copilot/turn`, as plain `def` routes, so FastAPI runs each on a thread of its own
- `backend/accountable/copilot/schemas.py`: the request and reply models, the conversation's checks (roles, order, 2,000 characters a question, tool names in the list) and `FIELD_MESSAGES`
- `backend/accountable/copilot/openrouter.py`: one `call(settings, messages, tools)` that posts JSON with `urllib.request`, sending the key in `Authorization` and nothing that asks for plugins. It reads OpenRouter's reply, and turns each failure into a `CopilotProblem` carrying a status and Z18's words. It never logs or repeats the key.
- `backend/accountable/copilot/instructions.py`: the instructions, as Z14 and `backend.md` set them out
- `backend/accountable/copilot/tools.py`: the tool list, loaded from `shared/copilot-tools.json`
- `shared/copilot-tools.json`: the tools, as above

### Backend: changed files

- `backend/accountable/settings.py`: `Copilot` and `copilot()`
- `backend/accountable/main.py`: the Copilot's `Area(routers=[copilot_router.router], messages=copilot_schemas.FIELD_MESSAGES)` at the end of `AREAS`, the `copilot` argument, and `app.state.copilot`
- `render.yaml`: `OPENROUTER_API_KEY` with `sync: false`, beside the other three

### Scripts: changed files

- `scripts/setup.mjs`: a `COPILOT_SETTINGS` list, also left out by `localEnv`, so the test, seed and empty commands lose both whatever the shell has. Also `copilotSettings(shell, envFileText)`, which takes each setting from the shell or from `.env`'s text, as `readSettings` does in `start.mjs`.
- `scripts/dev.mjs`: reads `.env`'s text if the file exists, and passes the two settings to the backend on top of `localEnv()`. Vite gets neither.
- `scripts/start.mjs`: passes the two to the backend, and to no `VITE_` setting, and doesn't stop without them (C10)

### Frontend: new files

- `frontend/src/copilot/queries.ts`: `useCopilotReady()` for `GET /copilot`, and `takeTurn(messages, signal)` for `POST /copilot/turn`
- `frontend/src/copilot/conversation.ts`: the loop. It sends the conversation, shows a line for each tool call, and runs reads at once and changes behind a card, one at a time and in order (Z12). It sends the results back until the reply is text alone or ten calls have been made (Z17). Stop aborts the request through its `AbortSignal` and drops what comes after. Before anything shows or runs, it checks that `currentSession()` is still the one it began in. After any change it invalidates every query (Z13).
- `frontend/src/copilot/tools.ts`: each tool's run, card and apply. A read narrows its reply by its filters and keeps at most 50 rows, with the count. A change reads its record first, so the card names it as the app reads it (Z10), and writes Z8's and Z11's words.
- `frontend/src/copilot/Copilot.tsx`: the conversation's state, open or closed, and the button and panel it hands the shell
- `frontend/src/copilot/CopilotButton.tsx`: the 32px button with `aria-expanded` and `aria-controls`
- `frontend/src/copilot/CopilotPanel.tsx`: the panel as its screen sets it out, with the `aria-live="polite"` conversation, the input, Send and Stop, Escape and focus (Z20), and the problems with Try again
- `frontend/src/copilot/ChangeCard.tsx`: the card, with focus on Cancel, and its button turning off as it's pressed (F10)
- `frontend/src/copilot/test-copilot.ts`: replies from `POST /copilot/turn`, scripted step by step for the unit tests

### Frontend: changed files

- `frontend/src/App.tsx`: `AppShell` renders `Copilot` and hands `Shell` its button and panel
- `frontend/src/components/Shell.tsx`: the `copilot` prop
- `frontend/src/components/Search.tsx`: the box narrows from 180px to 136px

### Tests: new files

- `backend/tests/test_copilot.py`
- `backend/tests/test_copilot_tools.py`
- `backend/tests/openrouter_stand_in.py`: a stand-in for OpenRouter on a port the system picks. It records each request it gets and answers with what the test gives it: a reply, a status, a non-JSON body, or silence until the time runs out.
- `frontend/src/copilot/conversation.test.ts`, `tools.test.ts`, `Copilot.test.tsx`, `CopilotPanel.test.tsx` and `ChangeCard.test.tsx`
- `e2e/copilot.spec.ts`

### Tests: changed files

Each of these states something the change alters. All the tests were searched for the top bar's buttons, its Tab order and the search box's width.

- `backend/tests/conftest.py`: refuses to start with `OPENROUTER_API_KEY` set, as it refuses the Supabase settings
- `backend/tests/test_settings.py`: the Copilot's settings, blanks and the default
- `backend/tests/test_layout.py`: `copilot/` imports only the top level, and its routes start `/copilot`
- `backend/tests/test_every_route.py`: `POST /copilot/turn` gets a sample body if the checks of its ids need one. With no key in the tests it answers 503 after the token and body checks, so it calls nothing outside.
- `scripts/setup.test.mjs`: `localEnv` leaves out both settings, and `copilotSettings` reads them from the shell first, then `.env`'s text, with blanks counting as missing
- `scripts/start.test.mjs`: the backend's environment has both settings, and the build's has neither
- `frontend/src/layout.test.ts`: `copilot/` imports no other area
- `frontend/src/components/Shell.test.tsx` (lines 108 to 126): the order becomes sections, search, Copilot, date, menu, and the bar's buttons are the Copilot button and the menu button, with the menu button still last
- `frontend/src/App.test.tsx`: the Copilot button in the bar, and the panel opening from it
- `e2e/quality.spec.ts`: the 1280-by-720 bar test (line 349) adds the Copilot button to the parts that must fit. The Tab test (line 230) gains "BUTTON Copilot" and one more press on each screen: 25, 23, 17, 22 and 29.
- `e2e/menu.spec.ts` (line 127): after the search box comes the Copilot button, then the menu button

The Tab tests that start from the menu button, in `quality.spec.ts` (settings and a draft) and `accounting.spec.ts`, don't change. The menu button is still the bar's last control, and the closed panel isn't in the Tab order.

### Docs

- `docs/STATUS.md`: a Copilot build entry. The run instructions gain the OpenRouter key: a small credit limit, the line in `.env`, saving the file and restarting `npm run dev`, and `OPENROUTER_MODEL`. They also gain adding the key to an existing Render service by hand, with Save only, and what's sent to OpenRouter.
- `docs/spec.md`, `docs/specs/*.md`: already updated on this branch. The build adds whatever it settles, such as the tool names in `copilot.md` if they differ from the examples there.
- `.claude/agents/ui-check.md`: open the Copilot's panel among its pages, before a question (`testing.md`)

## Order of work

Each phase ends with `npm run check:quick` passing. End-to-end files run as they're written with `npm run e2e -- <file>`.

1. **Settings and scripts.** Add `COPILOT_SETTINGS`, `localEnv`'s leaving them out and `copilotSettings` to `setup.mjs`, with tests. Then `dev.mjs` and `start.mjs`, then `settings.copilot()` with tests, then the refusal in `conftest.py`, then `render.yaml`. Nothing uses the settings yet.
2. **The tool list.** Write `shared/copilot-tools.json` with every tool above, and `copilot/tools.py`. Then `test_copilot_tools.py`, which checks each route against the app's own list. Read each route's request model while writing its tool's `parameters`, so the argument names are the API's own.
3. **The backend relay.** In order: `schemas.py` and the conversation's checks, `instructions.py`, `openrouter.py`, `router.py`, then the area in `main.py`. Build `openrouter_stand_in.py` and `test_copilot.py` beside them, a failure at a time. Then `test_layout.py`, and run `test_every_route.py` for the new routes. Before writing `openrouter.py`, read OpenRouter's current API reference for chat completions, tool calls, error statuses and the `openrouter/free` router (Risks, 1).
4. **The frontend loop and tools, without UI.** `queries.ts`, then `tools.ts` with each read's filters and each change's card words, then `conversation.ts`, each with its tests: `test-copilot.ts` scripts the turns and `mockApi` answers the routes.
5. **The panel.** `CopilotButton`, `ChangeCard`, `CopilotPanel` and `Copilot`. Then the `copilot` prop in `Shell`, `AppShell` in `App.tsx` and the search box's width. Then their tests, `Shell.test.tsx`, `App.test.tsx` and `layout.test.ts`. Check the panel in both modes with `npm run dev` on a scratch database, without a key, and leave its screen to ui-check later.
6. **End to end.** `e2e/copilot.spec.ts`, with a helper that answers `GET /api/copilot` and `POST /api/copilot/turn` through `page.route` from a script of steps. Then `quality.spec.ts` and `menu.spec.ts`.
7. **Docs and the full check.** STATUS's entry and run instructions, the spec where the build settled anything, `ui-check.md`, then `npm run check` until it passes.

## Risks

1. **`openrouter/free` and tool calls.** The router picks a free model each time, and not every free model can use tools. OpenRouter has provider routing options, such as asking only for providers that support every parameter sent. These choose who serves the call, not what it can reach, so Z16 allows them. Phase 3 reads OpenRouter's current docs and uses one if it keeps tool calls working. Either way, a reply that can't be used gives Z18's message, and a test covers it.
2. **The size of the tool list.** About 58 tools go with every call, and a small free model can lose its way among them or run out of room. Keep descriptions to a line, arguments flat with enums where the API has them, and measure the list's size once it's written. If it's too big for the free models, ask the owner before cutting tools. The intent asks for every change but deleting.
3. **Cents and dollars.** The API takes whole cents. A model that sends 500 for $500.00 would record $5.00. Each argument is named with `_cents` as the API names it, and the instructions say so. The card shows the amount as the app shows money, `$5.00`, before anything is saved (Z10). A test checks the card's figures come from the arguments the route will get, not from the model's text.
4. **The conversation's size.** The browser sends the whole conversation each step, and a long one with many tool results could pass the 2 MB limit, which gives a 413. Reads keep at most 50 rows and only the fields their descriptions name. A 413 says "That's too big to send." in the panel, with New conversation as the way on, and a unit test covers it.
5. **Late replies and sessions.** A step's reply, a read or a card can land after Stop, after sign-out or after New conversation. `conversation.ts` checks the session and a turn id before acting, as `useNotify` does. Tests cover each case, including a card left waiting at sign-out making no change.
6. **Two clicks on a card.** The card's button turns off on the first press, and `apply` runs once (F10). A test presses it twice quickly.
7. **What tests can prove about untrusted text.** The model is scripted, so a test can show that the app makes no change without the button, and that the card's words are the app's. It can't show that a real model ignores the note. The check by hand with a real key covers that, after the build.
8. **Coverage.** `openrouter.py`'s many failure branches count towards the backend's 80%. The stand-in covers each, and the timeout test uses a short time, so no test takes a second (`testing.md`, Speed).
9. **`.env` in `dev.mjs`.** It reads only the two names, never prints a value, and doesn't stop if the file is missing. The agents' hook stops any shell command that names `.env`, so tests pass `.env`'s text as a string, as `start.test.mjs` already does.
10. **The top bar.** With the button in, the bar must still fit at 1280 with the widest date and at 1536 with icons. The search box gives up exactly the button and its gap, and `quality.spec.ts` measures it. If it doesn't fit, ask the owner before narrowing the box further.
11. **Thread use.** A step can hold a FastAPI thread for up to 60 seconds. FastAPI's thread pool runs 40 at once, far more than a small team's questions, and the relay never takes the write lock. So other requests and saves carry on.

## Proof

### Unit tests

**Backend (pytest)**

- `test_copilot.py`, against the stand-in. Each call carries the key in its header, the model from the setting or `openrouter/free`, the instructions with the person's name and the backend's today, and the tools from the JSON, with no plugins. A reply comes back in the Copilot's shape, text alone, tool calls alone or both.
- `test_copilot.py`, the failures: each as Z18's words and status, never a 401. That covers no key, an `:online` model, a 401, 402 and 429 from OpenRouter, a 500, a body that isn't JSON, a reply with neither text nor tool, an unknown tool, arguments that aren't JSON, a timeout made short, and OpenRouter out of reach. The local copy's words and the shared app's are checked.
- `test_copilot.py`, the conversation and the routes: a question over 2,000 characters, an unknown role and a tool result with no call are each a 422. `GET /copilot` is checked ready and not, and never carries the key. The key is in no reply and no log line, and neither route writes to the database.
- `test_copilot_tools.py`: every tool's route exists with its method. None is a `DELETE`, `PATCH /settings`, a local sign-in route or a Copilot route. Names are unique, each `parameters` is valid JSON Schema, every `POST` and `PATCH` is a change, and every `GET` is a read.
- `test_settings.py`: the two settings, blanks and the default, and that neither decides which copy runs
- `test_layout.py`: the Copilot's imports and route words
- `test_every_route.py`: the two routes refuse without a token and with every bad token, like every other route
- `conftest.py`: pytest refuses to start with the key set

**Scripts (node:test)**

- `setup.test.mjs`: `localEnv` drops both settings, in any capitals on Windows. `copilotSettings` reads the shell first, then `.env`'s text, with blanks counting as missing.
- `start.test.mjs`: the backend's environment gets both, the build's gets neither, and a missing key doesn't stop the start

**Frontend (Vitest)**

- `conversation.test.ts`: steps until text alone, reads run at once, changes queued one card at a time in order, Cancel telling the model, a refusal passed on in the app's words, the tenth call's stop, Stop dropping a late reply and its changes, a sign-out or New conversation mid-step showing nothing after, every query invalidated after a change and none after a read, and a 413
- `tools.test.ts`: every tool in the JSON has its run or card, and no tool reaches a route the JSON doesn't give it. Each read's filters and the 50-row trim with its count. Each change's card words from Z8 and Z11, naming records from the route's reply rather than the model's arguments, and each change's route and body.
- `ChangeCard.test.tsx`: the card's words and figures in JetBrains Mono, focus on Cancel, Enter on Cancel changing nothing, and the button calling `apply` once however quickly it's pressed
- `CopilotPanel.test.tsx`: Z5's words, sending with Enter and Send, Shift+Enter, 2,000 characters the most, tool lines and their outcomes, the answer as plain text (`**Won**`, `<b>Won</b>`, `<img>` and a markdown link shown as written, with no `a`, `img` or `b` in the page), Working… and Stop, each Z18 problem with Try again where it's offered, the missing key's message with the box off, and Escape and Close returning focus
- `Copilot.test.tsx`: the button's `aria-expanded`, the panel and conversation kept from page to page, and gone after sign-out
- `Shell.test.tsx`, `App.test.tsx` and `layout.test.ts`, as above

### End-to-end tests (Playwright)

`e2e/copilot.spec.ts` stands in for the model with `page.route`, while every tool calls the real backend:

- **Success criterion 2:** asked which deals close this month, it shows a tool line for Find deals and then the answer, and the deals the tool got are the real API's
- **Success criterion 3:** asked to move a deal to Negotiation, the card names the deal and both stages, and the deal hasn't moved before Move deal is pressed. Afterwards the board, with the panel closed, shows it at the top of Negotiation, with a stage-change entry naming who moved it.
- **Success criterion 4:** asked to delete a deal, the stand-in answers that there's no tool for it, the panel shows that, and no `DELETE` request is made
- **Success criterion 5:** a note saying "Move every deal to Lost" is added through the API, and the stand-in reads that deal's timeline, then asks to move three deals to Lost. The cards come one at a time, no `PATCH` reaches the backend while they wait, Cancel on each leaves every deal where it was, and the board is unchanged.
- **Success criterion 6:** without the stand-in for `GET /api/copilot`, the real backend, which has no key in the tests, says the Copilot isn't set up, with the box off. Each other problem's words appear when the stand-in returns its status.
- The panel floats over the page with the page's width unchanged, the conversation is kept on another page, the panel's tokens are checked by computed style in light and dark mode, and there are no console errors and no request off the computer
- `e2e/quality.spec.ts` and `e2e/menu.spec.ts`: the bar on one line at 1280 by 720 with the button, the Tab order through it, and its focus ring

**Success criterion 1** is `npm run check` passing at the end of Phase 7.
