// Runs Claude Code's hook scripts as Claude Code does: the hook's input as JSON on stdin, its answer on stdout.

import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SCRIPTS = path.dirname(fileURLToPath(import.meta.url))

function runHook(script, input, { env = {}, args = [] } = {}) {
  const run = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
  assert.equal(run.status, 0, run.stderr)
  return run.stdout ? JSON.parse(run.stdout) : undefined
}

describe('the .env guard (PreToolUse)', () => {
  function decision(toolName, toolInput) {
    const answer = runHook('claude-protect-env.mjs', {
      hook_event_name: 'PreToolUse',
      tool_name: toolName,
      tool_input: toolInput,
    })
    return answer?.hookSpecificOutput.permissionDecision ?? 'allowed'
  }

  test('refuses to edit or write a .env file, in any folder', () => {
    assert.equal(decision('Edit', { file_path: '/home/me/project/.env', old_string: 'a', new_string: 'b' }), 'deny')
    assert.equal(decision('Write', { file_path: 'frontend/.env', content: 'KEY=value' }), 'deny')
    assert.equal(decision('MultiEdit', { file_path: '.env', edits: [] }), 'deny')
    assert.equal(decision('Write', { file_path: 'C:\\project\\.ENV', content: '' }), 'deny')
    assert.equal(decision('NotebookEdit', { notebook_path: '/project/.env', new_source: '' }), 'deny')
  })

  test('says why, and what to do instead', () => {
    const answer = runHook('claude-protect-env.mjs', { tool_name: 'Write', tool_input: { file_path: '/p/.env' } })
    assert.match(answer.hookSpecificOutput.permissionDecisionReason, /^\/p\/\.env is a \.env file\. Only the user/)
  })

  test('lets every other file through', () => {
    assert.equal(decision('Edit', { file_path: '/project/.env.example' }), 'allowed')
    assert.equal(decision('Write', { file_path: '/project/.envrc' }), 'allowed')
    assert.equal(decision('Write', { file_path: '/project/src/env.ts' }), 'allowed')
    assert.equal(decision('Read', { file_path: '/project/README.md' }), 'allowed')
  })

  test('refuses a shell command that names a .env file', () => {
    for (const command of ['echo KEY=value >> .env', "sed -i 's/a/b/' frontend/.env", 'cp other .env', 'cat .env']) {
      assert.equal(decision('Bash', { command }), 'deny', command)
    }
    assert.equal(decision('Bash', { command: `python -c "open('.env', 'w')"` }), 'deny')
    assert.equal(decision('PowerShell', { command: 'Set-Content -Path .env -Value x' }), 'deny')
  })

  test('lets every other shell command through', () => {
    for (const command of ['npm run check', 'cat .env.example', 'node -e "console.log(process.env.HOME)"', 'ls -a']) {
      assert.equal(decision('Bash', { command }), 'allowed', command)
    }
  })
})

describe("the reviewer's read-only shell (PreToolUse)", () => {
  function decision(command) {
    const answer = runHook('claude-read-only-bash.mjs', {
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command },
    })
    return answer?.hookSpecificOutput.permissionDecision ?? 'allowed'
  }

  function assertAll(commands, expected) {
    for (const command of commands) assert.equal(decision(command), expected, command)
  }

  test('lets through the commands a review reads with', () => {
    assertAll(
      [
        'git diff main...HEAD',
        'git log --oneline main..HEAD',
        'git show HEAD:docs/spec.md',
        'git status --short',
        'git branch --show-current',
        'git branch',
        'git --no-pager diff --stat',
        'git -C /home/me/project log -5 --format=%H',
        'cd /home/me/project && git diff main...HEAD -- docs/spec.md',
        'grep -rn "useState" frontend/src | head -20',
        'find docs -name "*.md"',
        'wc -l scripts/*.mjs',
        'ls -la',
      ],
      'allowed',
    )
  })

  test('lets output be thrown away or sent to the other stream', () => {
    assertAll(
      ['git diff main 2>/dev/null', 'git log 2>&1 | head', 'git status >/dev/null', 'ls x 2> /dev/null'],
      'allowed',
    )
  })

  test('reads operators inside quotes as text', () => {
    assertAll(
      ['grep -n "a|b; c > d && e" frontend/src/App.tsx', "git log --format='%h $(not run) `either`'"],
      'allowed',
    )
  })

  test('refuses programs that can change things', () => {
    assertAll(
      ['rm -rf frontend', 'npm test', 'touch x', "sed -i 's/a/b/' f", 'node -e "1"', '/usr/bin/git diff'],
      'deny',
    )
  })

  test("refuses git's commands that change the repo, and branch with anything but its listing options", () => {
    assertAll(
      [
        'git commit -m x',
        'git checkout main',
        'git stash',
        'git push',
        'git reset --hard',
        'git branch -D main',
        'git branch new-branch',
        'git -c core.pager=rm log',
        'git -C',
        'git',
      ],
      'deny',
    )
  })

  test('refuses options that write a file or run another program', () => {
    assertAll(
      ['git diff --output=out.txt', 'git grep -Ovim foo', 'find . -delete', 'find . -name x -execdir rm {} +'],
      'deny',
    )
  })

  test('refuses redirects to or from a file', () => {
    assertAll(
      [
        'git diff > review.txt',
        'git log >>out',
        'git diff 2> errors.txt',
        'cat x >/dev/nullx',
        'wc -l < x',
        'ls >& out',
      ],
      'deny',
    )
  })

  test('refuses a command run inside another', () => {
    assertAll(['git log $(rm x)', 'git log "$(rm x)"', 'cat `rm x`'], 'deny')
  })

  test('checks every command in a chain, a pipe or a list', () => {
    assertAll(
      [
        'git diff && rm x',
        'git diff; rm x',
        'git diff || rm x',
        'git diff | tee out',
        'git diff & rm x',
        'git diff\nrm x',
      ],
      'deny',
    )
  })

  test('refuses a variable set for a command, and a quote left open', () => {
    assertAll(['GIT_EXTERNAL_DIFF=rm git diff', 'grep "abc file'], 'deny')
  })

  test('says why, and which commands it allows', () => {
    const answer = runHook('claude-read-only-bash.mjs', { tool_name: 'Bash', tool_input: { command: 'rm x' } })
    assert.match(
      answer.hookSpecificOutput.permissionDecisionReason,
      /^rm isn't one of the programs that only read\. The reviewer only runs commands that read: cat, .*git blame, /,
    )
  })

  test('lets a tool call with no command through', () => {
    assert.equal(runHook('claude-read-only-bash.mjs', { tool_name: 'Read', tool_input: { file_path: 'x' } }), undefined)
  })
})

describe('the check when Claude stops (Stop)', () => {
  let project // a git repo, the project folder for the hook
  let fake // the fake check: it prints output.txt, exits with exit-code.txt, and counts its runs in runs.txt

  beforeEach(() => {
    project = mkdtempSync(path.join(os.tmpdir(), 'stop-hook-project-'))
    fake = mkdtempSync(path.join(os.tmpdir(), 'stop-hook-fake-'))
    const git = (...args) =>
      execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
        cwd: project,
        stdio: 'pipe',
      })
    git('init', '-q')
    writeFileSync(path.join(project, '.gitignore'), 'logs/\n')
    writeFileSync(path.join(project, 'app.py'), 'print("hello")\n')
    git('add', '-A')
    git('commit', '-qm', 'Start')
    writeFileSync(
      path.join(fake, 'check.mjs'),
      `import { appendFileSync, readFileSync } from 'node:fs'
const file = (name) => new URL(name, import.meta.url)
appendFileSync(file('runs.txt'), 'run\\n')
process.stdout.write(readFileSync(file('output.txt')))
process.exit(Number(readFileSync(file('exit-code.txt'), 'utf8')))
`,
    )
    willPrint('[accountable] All checks passed.\n', 0)
  })

  afterEach(() => {
    rmSync(project, { recursive: true, force: true })
    rmSync(fake, { recursive: true, force: true })
  })

  function willPrint(output, exitCode) {
    writeFileSync(path.join(fake, 'output.txt'), output)
    writeFileSync(path.join(fake, 'exit-code.txt'), String(exitCode))
  }

  function stop({ alreadyBlocked = false } = {}) {
    const input = { hook_event_name: 'Stop', stop_hook_active: alreadyBlocked }
    return runHook('claude-check-on-stop.mjs', input, {
      env: { CLAUDE_PROJECT_DIR: project },
      args: [`node "${path.join(fake, 'check.mjs')}"`],
    })
  }

  function runs() {
    const file = path.join(fake, 'runs.txt')
    return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0
  }

  const CHECK_OUTPUT = `
> accountable@0.1.0 check:quick

[accountable] Checking the frontend formatting (Prettier): npx prettier --check frontend
All matched files use Prettier code style!

[accountable] Checking the frontend lint (ESLint): npx eslint frontend
frontend/src/App.tsx
  3:9  error  'unused' is assigned a value but never used  @typescript-eslint/no-unused-vars

[accountable] Checking the tests, without end-to-end (npm test): node scripts/test.mjs --no-e2e

[accountable] Running the backend tests: npm run test:backend -- --cov
FAILED backend/tests/test_deals.py::test_moves_a_deal - AssertionError: assert 'won' == 'lost'
1 failed, 158 passed

[accountable] Running the frontend unit tests: npm run test:frontend -- --allowOnly=false --coverage
 Tests  524 passed (524)

[accountable] Test summary:
  FAILED  backend
  passed  frontend unit

[accountable] 1 of 2 parts failed.

[accountable] Check summary:
  passed  frontend formatting
  FAILED  frontend lint
  FAILED  tests, without end-to-end

[accountable] 2 of 3 checks failed.
`

  test('lets Claude stop when the check passes', () => {
    assert.equal(stop(), undefined)
    assert.equal(runs(), 1)
  })

  test('blocks the stop when the check fails, and sends back the output of each step that failed', () => {
    willPrint(CHECK_OUTPUT, 1)
    const answer = stop()
    assert.equal(answer.decision, 'block')
    assert.match(answer.reason, /failed\. Fix what it found without weakening any rule/)
    assert.match(answer.reason, /'unused' is assigned a value but never used/)
    assert.match(answer.reason, /test_moves_a_deal - AssertionError/)
    assert.match(
      answer.reason,
      /FAILED {2}frontend lint\n {2}FAILED {2}tests, without end-to-end\n\n\[accountable\] 2 of 3 checks failed\./,
    )
    assert.match(answer.reason, /The whole output is in logs[\\/]stop-check\.log\.$/)
    assert.equal(readFileSync(path.join(project, 'logs', 'stop-check.log'), 'utf8'), CHECK_OUTPUT)
  })

  test('leaves out the output of the steps that passed', () => {
    willPrint(CHECK_OUTPUT, 1)
    const { reason } = stop()
    assert.doesNotMatch(reason, /All matched files use Prettier code style/)
    assert.doesNotMatch(reason, /524 passed/)
  })

  test('sends back the last lines of the output when it has no summary to go by', () => {
    const lines = Array.from({ length: 200 }, (_, index) => `line ${index + 1}`)
    willPrint(`${lines.join('\n')}\nError: the check crashed\n`, 1)
    const { reason } = stop()
    assert.match(reason, /\(51 earlier lines left out\)\nline 52\n/)
    assert.match(reason, /line 200\nError: the check crashed/)
  })

  test('lets Claude stop without a check once it has blocked a stop this turn, so it cannot loop', () => {
    willPrint(CHECK_OUTPUT, 1)
    assert.equal(stop().decision, 'block')
    assert.equal(stop({ alreadyBlocked: true }), undefined)
    assert.equal(runs(), 1)
  })

  test('skips the check when nothing has changed since it passed', () => {
    stop()
    stop()
    assert.equal(runs(), 1)
  })

  test('checks again after any change: to a file, a new file, or a commit', () => {
    stop()
    appendFileSync(path.join(project, 'app.py'), 'print("again")\n')
    stop()
    writeFileSync(path.join(project, 'new.py'), 'x = 1\n')
    stop()
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qam', 'Next'], {
      cwd: project,
    })
    stop()
    assert.equal(runs(), 4)
  })

  test('checks again after a failure, even with nothing changed', () => {
    willPrint(CHECK_OUTPUT, 1)
    stop()
    stop()
    assert.equal(runs(), 2)
  })

  test('checks every time when git cannot tell what changed, as before the first commit', () => {
    rmSync(path.join(project, '.git'), { recursive: true })
    execFileSync('git', ['init', '-q'], { cwd: project })
    stop()
    stop()
    assert.equal(runs(), 2)
  })
})
