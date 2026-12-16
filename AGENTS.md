# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Testing

`npm test` runs every test: the backend (pytest), the frontend unit tests (Vitest), the launcher tests (`node --test`) and the end-to-end tests, including the speed tests (Playwright in Google Chrome, which start the app themselves). It runs every part even after one fails, ends with a summary, and exits with an error if any test fails or a `test.only` is left in. Run it when you finish a piece of work, and make it pass.

One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:launcher`, `npm run test:e2e`.
