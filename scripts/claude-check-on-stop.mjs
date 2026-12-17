// Claude Code's Stop hook (.claude/settings.json): when Claude finishes a turn, runs the check it is given,
// `npm run check:quick`. If the check fails, the hook blocks the stop and sends what failed back to Claude to fix.
// It blocks once a turn: the next stop goes through, so it can't loop. It skips the check when nothing has changed
// since the check last passed. Node's built-in modules only.

import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'

// Claude Code names the project folder. Its logs/ folder is git-ignored.
const ROOT = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
const LOG = path.join(ROOT, 'logs', 'stop-check.log')
const PASSED = path.join(ROOT, 'logs', 'stop-check.passed')
const MAX_LINES_PER_PART = 150

// The check's runner (scripts/run-all.mjs) ends with a summary that marks each step that FAILED. The tests are one
// of the steps and have a summary of their own, so the report goes down a level for them.
const LEVELS = [
  { summary: '[accountable] Check summary:', step: /^\[accountable\] Checking the (.+?) \(/ },
  { summary: '[accountable] Test summary:', step: /^\[accountable\] Running the (.+?) tests: / },
]
const FAILED_STEP = /^ {2}FAILED {2}(.+)$/

const command = process.argv[2]

function main() {
  const { stop_hook_active: alreadyBlockedThisTurn } = JSON.parse(readFileSync(0, 'utf8'))
  if (alreadyBlockedThisTurn) return

  const state = projectState()
  if (state && existsSync(PASSED) && readFileSync(PASSED, 'utf8') === state) return

  if (runCheck()) {
    if (state) writeFileSync(PASSED, state)
    return
  }
  console.log(JSON.stringify({ decision: 'block', reason: failureReport(readFileSync(LOG, 'utf8')) }))
}

/**
 * A hash of what the check's result depends on: the commit, the changes to it, the files git doesn't track yet
 * and the check itself. Ignored files, such as .env, are left out. Undefined when git can't tell, as before the
 * first commit, and then the check always runs.
 */
function projectState() {
  const git = (args, input) => execFileSync('git', args, { cwd: ROOT, input, maxBuffer: 2 ** 30, stdio: 'pipe' })
  try {
    const untracked = git(['ls-files', '--others', '--exclude-standard', '-z']).toString().split('\0').filter(Boolean)
    const hash = createHash('sha256')
    hash
      .update(command)
      .update(git(['rev-parse', 'HEAD']))
      .update(git(['diff', 'HEAD', '--binary', '--no-ext-diff']))
    hash.update(untracked.join('\0'))
    if (untracked.length) hash.update(git(['hash-object', '--stdin-paths'], untracked.join('\n')))
    return hash.digest('hex')
  } catch {
    return undefined
  }
}

/** Runs the check with its output, stdout and stderr in order, in the log. Returns whether it passed. */
function runCheck() {
  mkdirSync(path.dirname(LOG), { recursive: true })
  const log = openSync(LOG, 'w')
  try {
    return spawnSync(command, { cwd: ROOT, shell: true, stdio: ['ignore', log, log] }).status === 0
  } finally {
    closeSync(log)
  }
}

function failureReport(output) {
  const lines = stripVTControlCharacters(output).split(/\r?\n/)
  const summaryAt = lines.lastIndexOf(LEVELS[0].summary)
  return [
    `\`${command}\` failed. Fix what it found without weakening any rule, then run it again to see it pass.` +
      " This hook won't stop you again this turn.",
    ...failedParts(lines, 0).map((part) => part.join('\n')),
    summaryAt < 0 ? '' : lines.slice(summaryAt).join('\n').trim(),
    `The whole output is in ${path.relative(ROOT, LOG)}.`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** The output of each step that failed, or the last lines of all of it when there's no summary to go by. */
function failedParts(lines, depth) {
  const level = LEVELS[depth]
  const summaryAt = level ? lines.lastIndexOf(level.summary) : -1
  if (summaryAt < 0) return [lastLines(lines)]
  const failed = new Set(lines.slice(summaryAt).map((line) => FAILED_STEP.exec(line)?.[1]))
  const parts = steps(lines.slice(0, summaryAt), level.step).filter((step) => failed.has(step.name))
  return parts.length ? parts.flatMap((part) => failedParts(part.lines, depth + 1)) : [lastLines(lines)]
}

/** Splits the output into its steps: each starts at a header line, which names it. */
function steps(lines, header) {
  const found = []
  for (const line of lines) {
    const name = header.exec(line)?.[1]
    if (name) found.push({ name, lines: [] })
    found.at(-1)?.lines.push(line)
  }
  return found
}

function lastLines(lines) {
  const text = lines.join('\n').trim().split('\n')
  if (text.length <= MAX_LINES_PER_PART) return text
  return [`(${text.length - MAX_LINES_PER_PART} earlier lines left out)`, ...text.slice(-MAX_LINES_PER_PART)]
}

main()
