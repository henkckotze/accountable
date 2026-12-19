// The plan check in `npm run check`: every file this branch changes is named in its plan.md, as AGENTS.md asks
// ("Keep plan.md in step with the build"). A file counts as named when plan.md has a path in backticks that ends
// its path, such as `components/pipeline/Board.tsx` or `Board.tsx`. The docs, AGENTS.md and test files are left
// out: the plan's Proof section describes tests by what they prove, not by file. Node's built-in modules only.

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/

/** True for a file plan.md needn't name: the docs, AGENTS.md, and tests. */
export function leftOut(file) {
  return file.startsWith('docs/') || file === 'AGENTS.md' || file.startsWith('backend/tests/') || TEST_FILE.test(file)
}

/** The paths plan.md names: each piece of text in backticks with no spaces in it. */
export function namedPaths(planText) {
  return [...planText.matchAll(/`([^`\s]+)`/g)].map((match) => match[1])
}

/** The changed files plan.md doesn't name, each once, A to Z. */
export function unlistedFiles(changed, planText) {
  const named = namedPaths(planText)
  const isNamed = (file) => named.some((name) => file === name || file.endsWith(`/${name}`))
  return [...new Set(changed)].filter((file) => !leftOut(file) && !isNamed(file)).sort()
}

/** Where this branch forks from main, or null when there's no main to compare with, as in a clone of one branch. */
function forkPoint(git) {
  for (const main of ['main', 'origin/main']) {
    try {
      return git('merge-base', main, 'HEAD').trim()
    } catch {
      // Not here: try the next name.
    }
  }
  return null
}

/**
 * Checks the repo at `root` and says what it found. Returns 1 when plan.md leaves out a file the branch changes,
 * committed or not, and 0 otherwise. A branch with no plan.md, such as main, has nothing to check.
 */
export function checkPlan(root, log = console.log) {
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
  const files = (...args) =>
    git(...args, '-z')
      .split('\0')
      .filter(Boolean)

  const branch = git('branch', '--show-current').trim()
  const planFile = `docs/changes/${branch}/plan.md`
  if (!branch || !existsSync(path.join(root, planFile))) {
    log(`No plan.md for ${branch ? `the branch ${branch}` : 'a detached HEAD'}, so there's nothing to check.`)
    return 0
  }
  const fork = forkPoint(git)
  if (!fork) {
    log("Can't find main to compare this branch with, so there's nothing to check.")
    return 0
  }

  const changed = [...files('diff', '--name-only', fork), ...files('ls-files', '--others', '--exclude-standard')]
  const unlisted = unlistedFiles(changed, readFileSync(path.join(root, planFile), 'utf8'))
  if (unlisted.length === 0) {
    log(`${planFile} names every file this branch changes.`)
    return 0
  }
  log(`${planFile} doesn't name these files, which this branch changes:`)
  for (const file of unlisted) log(`  ${file}`)
  log('Add each one to its list of files that change, with what changes in it (AGENTS.md).')
  return 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(checkPlan(process.cwd()))
}
