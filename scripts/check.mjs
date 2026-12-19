// `npm run check`: formatting, lint, types, secrets, then every test with coverage, each run even after
// another fails, and fails if any failed. `npm run check:quick` (--quick) leaves out the end-to-end tests.
// Node's built-in modules only. `npm run format` fixes what the formatting checks find.

import { runAll } from './run-all.mjs'

const quick = process.argv.includes('--quick')

const CHECKS = [
  { name: 'frontend formatting', tool: 'Prettier', command: 'npx prettier --check frontend' },
  { name: 'backend formatting', tool: 'ruff format', command: 'uv run ruff format --check backend' },
  { name: 'frontend lint', tool: 'ESLint', command: 'npx eslint frontend' },
  { name: 'backend lint', tool: 'ruff check', command: 'uv run ruff check backend' },
  { name: 'frontend types', tool: 'tsc', command: 'npm run typecheck -w frontend' },
  { name: 'backend types', tool: 'ty', command: 'uv run ty check backend' },
  // .gitleaks.toml allows the git-ignored .env, where secrets belong.
  { name: 'secrets in the git history', tool: 'gitleaks', command: 'gitleaks detect --redact --no-banner -v' },
  { name: 'secrets in the repo folder', tool: 'gitleaks', command: 'gitleaks detect --no-git --redact --no-banner -v' },
  { name: 'files named in plan.md', tool: 'plan check', command: 'node scripts/plan-check.mjs' },
  {
    name: quick ? 'tests, without end-to-end' : 'tests',
    tool: 'npm test',
    command: quick ? 'node scripts/test.mjs --no-e2e' : 'node scripts/test.mjs',
  },
]

const steps = CHECKS.map((check) => ({ ...check, title: `Checking the ${check.name} (${check.tool})` }))
process.exit(runAll(steps, { summary: 'Check summary', steps: 'checks', allPassed: 'All checks passed.' }))
