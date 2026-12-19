import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, test } from 'node:test'
import { checkPlan, unlistedFiles } from './plan-check.mjs'

describe('unlistedFiles', () => {
  test('a file is named by its whole path, the end of its path, or its name, each in backticks', () => {
    const plan = '- `frontend/src/App.tsx`: the route.\n- `components/pipeline/Board.tsx` and `DealCard.tsx`.'
    const changed = [
      'frontend/src/App.tsx',
      'frontend/src/components/pipeline/Board.tsx',
      'frontend/src/components/pipeline/DealCard.tsx',
      'frontend/src/lib/me.ts',
    ]
    assert.deepEqual(unlistedFiles(changed, plan), ['frontend/src/lib/me.ts'])
  })

  test("a name matches only a whole part of the path, and text outside backticks doesn't name a file", () => {
    const plan = 'The board (`Board.tsx`) and the menu, as in frontend/src/lib/me.ts.'
    assert.deepEqual(unlistedFiles(['frontend/src/MyBoard.tsx', 'frontend/src/lib/me.ts'], plan), [
      'frontend/src/MyBoard.tsx',
      'frontend/src/lib/me.ts',
    ])
  })

  test('leaves out the docs, AGENTS.md and test files, and lists each file once, A to Z', () => {
    const changed = [
      'scripts/z.mjs',
      'docs/STATUS.md',
      'AGENTS.md',
      'backend/tests/conftest.py',
      'frontend/src/App.test.tsx',
      'e2e/roles.spec.ts',
      'scripts/plan-check.test.mjs',
      'scripts/a.mjs',
      'scripts/z.mjs',
    ]
    assert.deepEqual(unlistedFiles(changed, ''), ['scripts/a.mjs', 'scripts/z.mjs'])
  })
})

describe('checkPlan', () => {
  const folders = []
  after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })))

  /** A repo with one commit on main, then on `branch`, with plan.md when given. Commits run no hooks. */
  function repo({ branch = 'feature', plan, main = 'main' } = {}) {
    const root = mkdtempSync(path.join(tmpdir(), 'plan-check-'))
    folders.push(root)
    const env = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com' }
    Object.assign(env, { GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com' })
    const git = (...args) =>
      execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${root}/no-hooks`, ...args], {
        cwd: root,
        env,
        stdio: 'pipe',
      })
    const write = (file, text = 'x\n') => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      writeFileSync(path.join(root, file), text)
    }
    git('init', '-q', '-b', main)
    write('README.md')
    git('add', '.')
    git('commit', '-q', '-m', 'first')
    git('checkout', '-q', '-b', branch)
    if (plan !== undefined) write(`docs/changes/${branch}/plan.md`, plan)
    return { root, git, write }
  }

  function run(root) {
    const lines = []
    return { code: checkPlan(root, (line) => lines.push(line)), lines }
  }

  test('passes when plan.md names every changed file: committed, staged, changed and not yet tracked', () => {
    const { root, git, write } = repo({ plan: '`scripts/a.mjs`, `b.mjs`, `c.mjs` and `README.md`' })
    write('scripts/a.mjs')
    git('add', '.')
    git('commit', '-q', '-m', 'a')
    write('scripts/b.mjs')
    git('add', 'scripts/b.mjs')
    write('README.md', 'changed\n')
    write('scripts/c.mjs')
    assert.deepEqual(run(root), {
      code: 0,
      lines: ['docs/changes/feature/plan.md names every file this branch changes.'],
    })
  })

  test('fails, naming each file plan.md leaves out: committed, changed and not yet tracked', () => {
    const { root, git, write } = repo({ plan: '`scripts/named.mjs`' })
    write('scripts/committed.mjs')
    write('scripts/named.mjs')
    git('add', '.')
    git('commit', '-q', '-m', 'build')
    write('README.md', 'changed\n')
    write('frontend/src/lib/new.ts')
    const { code, lines } = run(root)
    assert.equal(code, 1)
    assert.deepEqual(lines, [
      "docs/changes/feature/plan.md doesn't name these files, which this branch changes:",
      '  README.md',
      '  frontend/src/lib/new.ts',
      '  scripts/committed.mjs',
      'Add each one to its list of files that change, with what changes in it (AGENTS.md).',
    ])
  })

  test('checks nothing on a branch with no plan.md, or on a detached HEAD', () => {
    const { root, git, write } = repo()
    write('scripts/anything.mjs')
    assert.deepEqual(run(root), { code: 0, lines: ["No plan.md for the branch feature, so there's nothing to check."] })
    git('checkout', '-q', '--detach')
    assert.deepEqual(run(root), { code: 0, lines: ["No plan.md for a detached HEAD, so there's nothing to check."] })
  })

  test("checks nothing when there's no main to compare with", () => {
    const { root, write } = repo({ main: 'trunk', plan: '' })
    write('scripts/anything.mjs')
    assert.deepEqual(run(root), {
      code: 0,
      lines: ["Can't find main to compare this branch with, so there's nothing to check."],
    })
  })
})
