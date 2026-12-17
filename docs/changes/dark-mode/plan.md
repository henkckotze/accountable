# Plan: dark mode

How dark mode gets built. The intent (`intent.md`, next to this file) says why and what counts as done. `docs/spec.md` describes the result: the mode button (5.1), the dark colours (6, Dark mode), how the tokens switch (7, Colours and modes) and the tests (10).

The idea: every colour becomes a CSS variable defined once in `frontend/src/index.css`, with its light value in `:root` and its dark value in `.dark`. A `dark` class on `<html>` switches them all at once. Components, charts and messages name the variables and never a colour, so nothing in React needs to know the mode, and nothing re-renders when it changes. Light mode is guarded by a pixel comparison against screenshots taken before any code changes.

## Files that change

### New

| File | What it does |
|---|---|
| `frontend/src/lib/mode.ts` | Stores and applies the mode. `pageMode()` reads it from `<html>`. `switchMode(mode)` sets the class on `<html>`, stores the choice, and turns transitions off for that one frame so colours don't fade. |
| `frontend/src/lib/mode.test.ts` | Unit tests for the above, and for the script in `index.html`, which the tests run themselves. (Built: the planned `storedMode()` was dropped, because only the script in `index.html` decides the mode on load, so a copy in `mode.ts` would have been used by nothing.) |
| `frontend/src/components/layout/ModeButton.tsx` | The mode button: moon and "Switch to dark mode", or sun and "Switch to light mode", with the label as its tooltip. It reads the mode from `<html>` when it mounts, because the script in `index.html` has already set it. |
| `frontend/src/components/layout/ModeButton.test.tsx` | Unit tests for the button. |
| `frontend/src/tokens.test.ts` | Reads `index.css` and checks the dark contrast rules of spec 6. |
| `frontend/src/no-stray-colours.test.ts` | Fails if a colour lives anywhere but `index.css`, or if code names a variable `index.css` doesn't define. |
| `e2e/dark-mode.spec.ts` | The end-to-end test of success criterion 2. |
| `e2e/shots/shots.config.ts` | A Playwright config for the screenshot runs. It reuses the end-to-end servers, ports, database and pinned "today", matches only `*.shots.ts`, and saves the light-mode baselines in `docs/changes/dark-mode/light-compare/`. `npm test` never runs these files, because its config matches only `*.spec.ts`. |
| `e2e/shots/light-mode.shots.ts` | Takes the light-mode screenshots for success criterion 4, with the mode button hidden. |
| `e2e/shots/helpers.ts` | (Added while building.) Stops the browser's clock, waits for a screen to settle, and opens each kind of screen for the screenshots. |
| `e2e/shots/frozen_backend.py` | (Added while building.) Starts the backend with its clock stopped, so the sample data's times are the same on every run. The backend's own code doesn't change. |
| `e2e/shots/hide-mode-button.css` | (Added while building.) Hides the mode button in the light-mode screenshots. |
| `e2e/shots/both-modes.shots.ts` | Saves the dashboard and the pipeline in both modes for success criterion 3. |
| `docs/changes/dark-mode/light-compare/` | The baseline screenshots and a `README.md` with the comparison's result. |
| `docs/changes/dark-mode/dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png` | The screenshots for success criterion 3. |

### Changed

| File | Change |
|---|---|
| `frontend/index.html` | Links `/src/index.css` as a stylesheet in `<head>`, so the colours load before the first paint and don't wait for the app's script. Adds a small inline script, before the stylesheet, that adds the `dark` class when `accountable-mode` is `dark`, inside a `try` so unreadable storage just means light. |
| `frontend/src/main.tsx` | Stops importing `index.css`, which `index.html` now links. The message's colour leaves the Toaster's `style` and moves to the `accountable-toast` class in `index.css`. |
| `frontend/src/index.css` | The tokens, in three groups. **Fixed brand colours**, the same in both modes: Midnight, Sea Green, Marigold, Coral, Cerulean, Raspberry, Sea Mist, plus `alert` (`#C8264F`, the delete button, the Late and Overdue labels and the server banner) and its hover shade. **Switching colours**, plain CSS variables with today's exact values in `:root` and the spec's dark values in `.dark`, mapped into Tailwind through `@theme inline` as the shadcn names already are: `page`, `surface` (white or black), `raised` (white or Midnight), `ink`, `muted-ink`, the five `*-ink` small-text shades, `focus`, `strong` and `on-strong` (below), `grid`, `baseline`, `field`, `control-border`, `quiet` (hover fills and loading shapes), `crosshair`, `scrim` (the dialog backdrop), the shadow colours, the scrollbar colour, and four per stage (`stage-new`, `-pale`, `-tint`, `-ink`, and so on). The shadcn names (`--background`, `--card`, `--popover` and the rest) get dark values too. `.dark` also sets `color-scheme: dark`, points Sonner's own colour variables at the tokens, and holds the `.mode-switching` rule that turns transitions off. |
| `frontend/src/lib/deals.ts` | `STAGE_COLORS` and `STATUS_COLORS` keep their shape, but each value becomes a `var(--stage-…)` string instead of a hex code. The components that use them don't change. |
| `frontend/src/components/dashboard/parts.tsx` | `CHART`'s colours become `var(--…)` strings in the same way. |
| `frontend/src/components/dashboard/RevenueWonChart.tsx` | The white ring around the line's dots becomes `var(--surface)`, so it matches the panel in either mode. |
| `frontend/src/components/layout/TopBar.tsx` | Adds `ModeButton` at the right end of the bar (`ml-auto`), styled like the section links. Nothing else in the bar moves. |
| `frontend/src/components/layout/Logo.tsx` | Fill and stroke become `fill-sea-green` and `stroke-midnight` classes. |
| `frontend/src/components/ui/button.tsx` | `destructive` uses `bg-alert`. `secondary` and `quiet` use `bg-surface`, `bg-page` and `text-ink`, with token hovers. `ghost` and `icon` hover with `ink/7` instead of `midnight/7`. |
| `frontend/src/components/ui/`: `alert-dialog`, `calendar`, `checkbox`, `command`, `dialog`, `input`, `popover`, `textarea`, `toggle`, `tooltip` | Dialogs, popovers and the command list use `raised`, and backdrops use `scrim/40`. The checkbox uses `surface`, `control-border` and `focus`. `calendar` and `toggle` lose their two `dark:` classes, which never applied, because no `dark` class existed until now. Tooltips stay Midnight. |
| The other components and pages (about 35 files): `pages/` ContactPage, ContactsPage, OrganizationPage, PipelinePage; `components/common/` ActivityIcon, CloseDate, DeleteDialog, Segmented, badges; `components/dashboard/` DealsClosedChart, FollowUpsPanel, FunnelPanel, OpenPipelinePanel, RecentActivityPanel, StatTiles; `components/forms/` AmountInputs, DateField, DealForm, Field, FormDialog, RecordPicker; `components/layout/` EmptyState, LoadError, NotFound, PageHeader, ServerBanner, Skeletons; `components/pipeline/` BoardColumn, DealCard; `components/record/` DealRows, StageTrack, parts; `components/table/DataTable`; `components/timeline/` FollowUpChip, LogActivity, Timeline, TimelineEntry | The same swaps everywhere. `bg-white` becomes `bg-surface` (38 uses). `text-midnight` becomes `text-ink` where it's text on a surface, and stays `text-midnight` on bright fills: the section pill, the main button, a ticked checkbox (32 uses to sort). `hover:bg-midnight/7` becomes `hover:bg-ink/7`, and `bg-raspberry-ink` used as a fill becomes `bg-alert`. Arbitrary values such as `bg-[#e3eaec]`, `border-[#9fb3ba]` and the `rgba(7,59,76,0.12)` shadow on the selected segment become tokens. Midnight used as a solid fill (the Expected revenue tile's meter and the current page button in the tables) becomes `bg-strong` with `text-on-strong`. |
| `docs/spec.md` | Already describes dark mode. It changes again only if the build finds that a value it gives doesn't work, or fills a gap it leaves (see Risks 8 and 9). |
| `docs/STATUS.md` | Progress at the end of each phase. |

### Not changed

The backend, the API, the database, the sample data and the dependencies. The mode needs a CSS class, local storage and an inline script, so no theme library is added.

## Order of work

Each phase ends with `npm run check:quick` passing and the light-mode comparison showing 0 pixels changed, from Phase 1 on.

### Phase 0: the light-mode baseline

Before any app code changes.

1. Confirm that the branch's app is still main's: `git diff main --stat -- frontend backend e2e` shows nothing.
2. Write `e2e/shots/shots.config.ts` and `e2e/shots/light-mode.shots.ts`. The run loads the sample data, pins "today", stops the clock so times such as Happened don't move between runs, waits for the fonts, the data and the board's last cards, and hides the mode button with injected CSS (`visibility: hidden`, so the bar behind it is still compared). It screenshots, full page at 1440 x 900:
   - the five sections: Dashboard, Organizations, Contacts (filtered to Leads too), Deals and Pipeline;
   - an organization, a contact and a deal page;
   - the deal form, with its stage menu open and with its date calendar open;
   - a delete dialog, a message after a save, a tooltip on a table's Edit icon, a table row under the pointer and a focused button;
   - the loading shapes, with the API held back.
3. Run it with `--update-snapshots` to write the baselines into `docs/changes/dark-mode/light-compare/`. Then run it twice more without, to prove the run itself is stable: both must match at 0 pixels. If it isn't stable, fix the run (timing, the clock, animations), never the threshold.

Done when the baselines exist and an unchanged app matches them pixel for pixel.

### Phase 1: tokens, light values only

1. Rewrite the tokens in `index.css` into the three groups above, with today's exact values. Don't add a `.dark` block yet.
2. Link `index.css` from `index.html` and remove the import from `main.tsx`.
3. Run the comparison.

Done when the comparison shows 0 pixels changed. Nothing looks different yet, because no component uses the new names.

### Phase 2: components onto tokens

1. Move the code onto the tokens one folder at a time, running the comparison after each: `components/ui`, `components/layout`, `components/common`, `components/table` and `components/forms`, `components/record` and `components/timeline`, `components/pipeline`, `components/dashboard` with `CHART` and `lib/deals.ts`, `pages`, then the Toaster in `main.tsx`.
2. Remove the two `dark:` classes from `calendar.tsx` and `toggle.tsx`.
3. Write `no-stray-colours.test.ts`. It lists whatever was missed, and passes once the migration is complete.

Done when the stray-colours test passes and the comparison shows 0 pixels changed.

### Phase 3: the mode and the dark values

1. Write `lib/mode.ts` with its tests, and the inline script in `index.html`.
2. Write `ModeButton` with its tests, and add it to the top bar.
3. Add the `.dark` block with the values from spec 6, Dark mode. The tints are each colour mixed with black (22% for badges and pills, 40% for pale bars), worked out once and written in as hex, with a comment giving the rule. Add `color-scheme: dark`, the Sonner variables and the black shadows.
4. Write `tokens.test.ts` and `e2e/dark-mode.spec.ts`.

Done when the new unit and end-to-end tests pass and the light comparison still shows 0 pixels changed, with the button hidden.

### Phase 4: dark mode, screen by screen

1. In dark mode, in Chrome with the console open, go through every screen and state in the Phase 0 list, plus the board while a card is being dragged, the server banner, the empty states and keyboard focus on each kind of control.
2. Fix what looks wrong by changing token values in `.dark` only. If a fix needs a value the spec doesn't give, or a value the spec gives doesn't work, change spec 6, Dark mode, in the same commit and say so in STATUS.
3. Record in the spec the gap this plan fills: Midnight used as a solid fill (`strong`) becomes Sea Mist with Midnight text in dark mode, following the spec's rule that the ink colour becomes Sea Mist.

Done when every screen reads well in dark mode and the console stays clear.

### Phase 5: proof and handover

1. Run `both-modes.shots.ts` to save the four screenshots for success criterion 3.
2. Run the light comparison one last time and write `light-compare/README.md`: the screens compared, how the mode button was hidden, and the result. If main has moved since Phase 0, rebuild the baselines from main in a git worktree first.
3. Run `npm run check`, the end-to-end and speed tests included.
4. Do the walkthrough (spec 10) in both modes.
5. Update `docs/STATUS.md`, and check the spec still matches what was built.

## Risks

1. **Light mode drifting during the migration.** About 50 files change, and 32 uses of `text-midnight` have to be sorted into ink and text on a bright fill. One wrong choice is invisible in light mode but wrong in dark, and one wrong value is a light-mode regression. Guards: the baselines come first; light values are today's exact hex codes; the comparison runs after each folder; and swapping `midnight/7` for `ink/7` compiles to the same `color-mix()` with the same colour. Hover and focus are only partly covered by screenshots, so the token values are also checked against the old classes by reading the diff.
2. **The comparison not being stable.** Moving time, animations, the caret, fonts loading late or the board's background render could make two runs of the same code differ. Phase 0 proves the run is stable before anything depends on it. If Chrome's own rendering varies, both runs use the same machine and the same Chrome, with the GPU off if needed. The threshold stays at 0. Loosening it needs the user's agreement, because the intent says pixel for pixel.
3. **Tailwind leaving variables out.** Tailwind 4 writes a theme variable into the CSS only when a class uses it, and it copies some values, such as shadows, into the classes it generates. A variable that only TypeScript names, such as a stage colour, would be missing, and a `.dark` override of a copied shadow would do nothing. So the switching colours are plain CSS variables in `:root` and `.dark`, which are always written out, mapped into Tailwind with `@theme inline`, and shadows are defined using a colour variable. The stray-colours test also checks that every variable named in TypeScript is defined, because a misspelt one silently draws nothing.
4. **A light flash while loading.** In development, Vite adds the CSS from the app's script, so until that script runs, the page is unstyled and white, whatever the class says. Linking `index.css` from `index.html` makes it load before the first paint. The end-to-end test holds back the app's script and checks that the page is already dark. If Vite or Tailwind won't handle a linked stylesheet, the fallback is for the inline script to also set `color-scheme: dark`, so Chrome paints its own dark background until the CSS arrives. That needs no colour value.
5. **Recharts and `var()`.** Chrome resolves `var()` in SVG attributes such as `fill` and `stroke`, and shadcn's charts rely on it. The gradient stops and the active dot are the parts to check. Any that don't resolve get their colour through `style` or a class instead. The dark dashboard screenshot and the end-to-end chart check catch it.
6. **Sonner's own styles.** Sonner adds its stylesheet at runtime, so whether its light-theme variables or `index.css` wins isn't guaranteed by order. The overrides use a more specific selector, and the end-to-end test checks a message's colours in dark mode.
7. **Colours fading on a switch.** Buttons, links and rows have 150 ms colour transitions, so switching modes would fade them one by one. `switchMode` turns transitions off for the frame of the switch. A unit test checks they come back on.
8. **Midnight on Midnight.** The stage menu, the record pickers and the calendars open inside dialogs, and in dark mode both are Midnight, with only a black shadow between them. If the screenshots show they blend, the fix changes what spec 6 says (for example, a faint outline on menus in dark mode), so it's a question for the user, not a quiet change.
9. **Gaps in the spec.** The spec doesn't say what Midnight becomes where it's a solid fill rather than text (the Expected revenue tile's meter, the current page button). The plan follows the spec's rule (ink becomes Sea Mist), with Midnight text on it in dark mode (8.3:1), and adds this to the spec in Phase 4.
10. **The stray-colours test tripping on non-colours.** A pattern for hex codes can match an anchor such as `#add`. The test only matches colour-shaped values in strings and class names, and it is tightened if needed, never skipped with an ignore comment.
11. **Black panels darker than the page.** The brand asks for this, and the spec follows it. Whether it reads well is judged from the screenshots. Changing it means changing the brand skill, which is the user's call.

### Decided against

- **A theme library such as next-themes.** Three small functions and an inline script do the job, and the intent asks for no new dependency without a case for one.
- **A React context for the mode.** The colours switch through CSS, so no component needs to know the mode. Only the button does, and it reads `<html>`.
- **Following other open tabs** (the `storage` event). The spec says an open tab keeps its mode until it's reloaded.
- **A permanent screenshot test in `npm test`.** The user chose a one-off comparison. Every deliberate UI change would need new baselines, and rendering differs between WSL and CI's Chrome.
- **Deleting the unused `toggle` and `toggle-group` parts.** The harness change decided to keep them. Only their `dark:` class goes.

## Proof

| Success criterion | Proved by |
|---|---|
| 1. `npm run check` passes | A full run at the end of Phase 5, end-to-end and speed tests included. |
| 2. The toggle works and is remembered after a reload | `e2e/dark-mode.spec.ts`. |
| 3. Screenshots of the dashboard and pipeline in both modes | `e2e/shots/both-modes.shots.ts`, which saves the four files in `docs/changes/dark-mode/`. |
| 4. Light mode hasn't changed | `e2e/shots/light-mode.shots.ts` against the Phase 0 baselines, at 0 pixels, with the result in `docs/changes/dark-mode/light-compare/README.md`. |

| Constraint | Proved by |
|---|---|
| Light is the default, and the choice is remembered | `mode.test.ts`, `ModeButton.test.tsx` and `e2e/dark-mode.spec.ts`. |
| Light mode looks exactly as before | Success criterion 4. |
| Colours in one place, as tokens | `no-stray-colours.test.ts`. |
| Dark text meets the contrast rules | `tokens.test.ts`. |
| Charts, dialogs and messages follow the mode | `e2e/dark-mode.spec.ts`, the dark screenshots and the walkthrough. |
| No new dependencies | `git diff main -- package.json frontend/package.json package-lock.json pyproject.toml uv.lock` shows no dependency added. |

### Unit tests (Vitest)

`frontend/src/lib/mode.test.ts`:

- Nothing stored gives light.
- `dark` gives dark, and `light` gives light. Anything else, such as `Dark`, `banana` or an empty string, gives light.
- Storage that throws when read gives light, with nothing logged.
- Switching to dark adds `dark` to `<html>` and stores `dark`. Switching to light removes it and stores `light`.
- Storage that throws when written still switches the mode for this visit, with nothing logged.
- Transitions are off during a switch and back on after it.

`frontend/src/components/layout/ModeButton.test.tsx`:

- In light mode, the button is named "Switch to dark mode" and its tooltip says the same.
- A click puts the page in dark mode and renames the button "Switch to light mode". A second click switches back.
- When `<html>` already has the `dark` class as the page opens, the button starts as "Switch to light mode".

`frontend/src/tokens.test.ts`, reading the values from `index.css`:

- Each dark text colour (ink, muted ink and the five small-text shades) measures at least 4.5:1 on black, the page and Midnight.
- Sea Mist measures at least 4.5:1 on every stage tint in dark mode.
- The focus ring, field borders and checkbox outlines measure at least 3:1 on black, the page and Midnight.
- The pairs that don't change still pass: Midnight on Sea Green, and white on `#C8264F`.

`frontend/src/no-stray-colours.test.ts`, over every file in `frontend/src` except `index.css` and the tests, plus `frontend/index.html`:

- No hex colour, `rgb()`, `rgba()`, `hsl()` or `oklch()`.
- No `dark:` class.
- No `bg-white`, `bg-black` or Tailwind palette colour such as `gray-200`.
- Every `var(--…)` named in the code is defined in `index.css`.

Each failure names the file and the line.

The existing unit tests stay as they are. None of them checks a colour or a colour class. Coverage stays above 80%.

### End-to-end tests (Playwright)

`e2e/dark-mode.spec.ts`, using the shared fixture, so each test also fails on a console error or warning, an uncaught error or a request that leaves the computer:

- With nothing stored, the app opens in light mode: no `dark` class, the page is `#F0F4F5`, and the button reads "Switch to dark mode".
- A click switches to dark without a reload: the page is `#04232E`, panels are black, the text is Sea Mist, and the button reads "Switch to light mode".
- After a reload, the app is still dark, on each of the five sections and on a record page, and the button is in the top bar on each.
- Switching back to light is kept after a reload too.
- An unexpected stored value, such as `banana`, opens in light mode.
- With dark stored and the app's script held back for a second, the page is already dark before the app appears.
- In dark mode, the New deal dialog is Midnight, the message after saving a deal is Midnight with Sea Mist text, and the Revenue won chart's axis labels are `#93ABB4`.

The existing end-to-end tests run in light mode, as before, and must still pass. Among them, `deals.spec.ts` checks that a late date is `#C8264F`. The speed tests run unchanged: the mode adds no work to opening a screen, searching or dropping a card.

### Screenshot runs (by hand, not in `npm test`)

- `light-mode.shots.ts`: Phase 0 writes the baselines (`npx playwright test -c e2e/shots/shots.config.ts light-mode --update-snapshots`), and every later run compares against them at 0 pixels.
- `both-modes.shots.ts`: saves the dashboard and the pipeline in each mode for success criterion 3.

### The walkthrough

As spec 10 describes, in both modes: every section and action, the console open, each screen checked by eye against the mockup (light) and spec 6, Dark mode (dark).
