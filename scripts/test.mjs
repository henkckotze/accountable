// `npm test`: runs every part of the tests, even after one fails, and fails if any part failed.
// Node's built-in modules only. Focused tests (test.only) fail the run, so nothing is silently skipped.

import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Each part is an npm script in package.json, plus the flags that refuse focused tests.
// Node's own runner ignores test.only unless it is given --test-only, so the launcher tests need none.
const PARTS = [
  { name: 'backend', command: 'npm run test:backend' },
  { name: 'frontend unit', command: 'npm run test:frontend -- --allowOnly=false' },
  { name: 'launcher', command: 'npm run test:launcher' },
  { name: 'end-to-end', command: 'npm run test:e2e -- --forbid-only' },
]

const results = []
for (const part of PARTS) {
  console.log(`\n[accountable] Running the ${part.name} tests: ${part.command}`)
  // A shell finds npm on every platform (npm.cmd on Windows). The command is fixed text, never input.
  const run = spawnSync(part.command, { cwd: ROOT, stdio: 'inherit', shell: true })
  // Ctrl+C reaches the tests too: stop here instead of starting the next part.
  if (run.signal === 'SIGINT' || run.status === 130) process.exit(130)
  results.push({ ...part, passed: run.status === 0 })
}

console.log('\n[accountable] Test summary:')
for (const { name, passed } of results) console.log(`  ${passed ? 'passed' : 'FAILED'}  ${name}`)
const failed = results.filter((result) => !result.passed)
console.log(failed.length ? `\n[accountable] ${failed.length} of ${results.length} parts failed.` : '\n[accountable] All tests passed.')
process.exit(failed.length ? 1 : 0)
