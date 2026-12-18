// Runs commands in turn, even after one fails, then prints which passed: `npm test` and `npm run check` share it.
// Node's built-in modules only.

import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const INTERRUPTED = 130

/**
 * Each step is { name, title, command }, and `env` when it needs an environment other than this one. `words` names the summary and what the steps are, e.g.
 * { summary: 'Test summary', steps: 'parts', allPassed: 'All tests passed.' }.
 * Returns the exit code: 0 if every step passed, 1 if any failed, 130 if Ctrl+C stopped one.
 */
export function runAll(steps, words, log = console.log) {
  const results = []
  for (const step of steps) {
    log(`\n[accountable] ${step.title}: ${step.command}`)
    // A shell finds npm on every platform (npm.cmd on Windows). The commands are fixed text, never input.
    const run = spawnSync(step.command, { cwd: ROOT, stdio: 'inherit', shell: true, env: step.env ?? process.env })
    // Ctrl+C reaches the command too: stop here instead of starting the next step.
    if (run.signal === 'SIGINT' || run.status === INTERRUPTED) return INTERRUPTED
    results.push({ name: step.name, passed: run.status === 0 })
  }

  log(`\n[accountable] ${words.summary}:`)
  for (const { name, passed } of results) log(`  ${passed ? 'passed' : 'FAILED'}  ${name}`)
  const failed = results.filter((result) => !result.passed).length
  log(
    failed
      ? `\n[accountable] ${failed} of ${results.length} ${words.steps} failed.`
      : `\n[accountable] ${words.allPassed}`,
  )
  return failed ? 1 : 0
}
