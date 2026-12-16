# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today. A change updates it on its branch, so that it describes the product as it will be once the change is merged.

- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding standards. Follow them in every change.
- `docs/STATUS.md`: what's done so far
- `docs/changes/<branch name>/`: one folder for each change, named after its branch, with its `intent.md` (why we're making the change, and its success criteria) and `plan.md` (how it's built). Read only the current branch's folder (`git branch --show-current`). The other folders record past changes, so don't read them. If the current branch has no folder, there's no change folder to read.

Update `docs/STATUS.md` when you finish a piece of work

## Testing

`npm test` runs every test: the backend (pytest), the frontend unit tests (Vitest), the launcher tests (`node --test`) and the end-to-end tests, including the speed tests (Playwright in Google Chrome, which start the app themselves). It runs every part even after one fails, ends with a summary, and exits with an error if any test fails or a `test.only` is left in. Run it when you finish a piece of work, and make it pass.

One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:launcher`, `npm run test:e2e`.
