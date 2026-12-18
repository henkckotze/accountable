// `npm test`: runs every part of the tests, even after one fails, and fails if any part failed.
// Node's built-in modules only. Focused tests (test.only) fail the run, so nothing is silently skipped.
// The unit tests measure their coverage, and a part fails if its tests cover less than 80% of its code.
// --no-e2e leaves out the end-to-end tests, for `npm run check:quick`.

import { testEnv } from './launcher-lib.mjs'
import { runAll } from './run-all.mjs'

// These flags must come before the test files, so this part can't reuse `npm run test:launcher`.
// The backend's and the frontend's thresholds are in pyproject.toml and frontend/vite.config.ts.
const LAUNCHER_COVERAGE = [
  '--experimental-test-coverage',
  '--test-coverage-include="scripts/**"',
  '--test-coverage-exclude="scripts/*.test.mjs"',
  '--test-coverage-lines=80',
  '--test-coverage-branches=80',
  '--test-coverage-functions=80',
].join(' ')

// Each part is an npm script in package.json, plus the flags that refuse focused tests and measure coverage.
// Node's own runner ignores test.only unless it is given --test-only, so the launcher tests need none.
const PARTS = [
  { name: 'backend', command: 'npm run test:backend -- --cov' },
  { name: 'frontend unit', command: 'npm run test:frontend -- --allowOnly=false --coverage' },
  { name: 'launcher', command: `node --test ${LAUNCHER_COVERAGE} "scripts/*.test.mjs"` },
  { name: 'end-to-end', command: 'npm run test:e2e -- --forbid-only', endToEnd: true },
]

// No part of the tests gets the settings that reach the team's Supabase project, even when the shell has them.
const env = testEnv(process.env)
const includeEndToEnd = !process.argv.includes('--no-e2e')
const steps = PARTS.filter((part) => includeEndToEnd || !part.endToEnd).map((part) => ({
  ...part,
  title: `Running the ${part.name} tests`,
  env,
}))
process.exit(runAll(steps, { summary: 'Test summary', steps: 'parts', allPassed: 'All tests passed.' }))
