# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It's a short summary of the whole product, with an index of the area files in `docs/specs/`, one per product area, which hold the detail. Then read only the area files the current change touches. Together they describe the product as it stands today. A change updates `docs/spec.md` and every area file it affects in the same change, on its branch, so that they describe the product as it will be once the change is merged. A new area gets its own file and a row in the index.

- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding standards. Follow them in every change.
- `docs/STATUS.md`: what's done so far
- `docs/IMPROVE.md`: how to improve the harness. Follow it at Deploy, after the review fixes and before the merge.
- `docs/changes/<branch name>/`: one folder for each change, named after its branch, with its `intent.md` (why we're making the change, and its success criteria) and `plan.md` (how it's built). Keep `plan.md` in step with the build: when a file it lists needs no change, a file it doesn't list changes, or a step goes another way, update it in the same piece of work. Read only the current branch's folder (`git branch --show-current`). The other folders record past changes, so don't read them. If the current branch has no folder, there's no change folder to read.

Update `docs/STATUS.md` when you finish a piece of work

## Checks

`npm run check` runs every check and fails if any fails: Prettier and ESLint for the frontend, ruff format and ruff check for the backend (both allow a cyclomatic complexity of at most 15 per function), tsc and ty for the types, gitleaks for secrets, and `npm test` with at least 80% unit test coverage. Run it when you finish a piece of work, and make it pass. `npm run check:quick` runs the same checks without the end-to-end tests, for quicker runs while you work. `npm run format` fixes the formatting.

Fix what a check finds without weakening any rule: no disable or ignore comments, no lowered thresholds, no files left out, no `git commit --no-verify`. If a rule doesn't suit this project, ask the user first.

Hooks run some of this for you. Before each commit, a git hook formats the staged files and runs the lint, type and secret checks. In Claude Code, `npm run check:quick` runs when you finish a turn, and if it fails you're sent the failure to fix, once a turn. Any change to a `.env` file is refused: only the user changes it. On GitHub, CI runs `npm run check:quick` on every push, so the end-to-end tests run only in `npm run check` on your machine.

## Testing

`npm test` runs every test: the backend (pytest), the frontend unit tests (Vitest), the launcher tests (`node --test`) and the end-to-end tests, including the speed tests (Playwright in Google Chrome, which start the app themselves). The unit tests measure their coverage, and fail below 80%. It runs every part even after one fails, ends with a summary, and exits with an error if any test fails or a `test.only` is left in.

One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:launcher`, `npm run test:e2e`.

Trust a new test or check only once you've seen it fail, because one that has never failed may be testing nothing. Plant the fault it guards against, or run it on the code before the fix, check that it fails for that reason, then take the plant out.
