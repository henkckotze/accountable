// `npm start`: runs the built app on this computer the way Render runs it, against the team's database on
// Supabase (docs/specs/tooling.md). It checks the settings in .env, installs what's missing, builds the
// frontend, and asks before it updates the team's tables. Then the backend serves the built frontend and the
// API together on ACCOUNTABLE_API_PORT. Ctrl+C stops it. Node's built-in modules only.

import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import {
  COMMANDS,
  CONFIRM_PROMPT,
  LauncherError,
  NOTHING_CHANGED,
  UPDATE_WARNING,
  checkNodeVersion,
  commandEnv,
  isYes,
  missingSettings,
  missingSettingsMessage,
  readPorts,
  startDecision,
} from './launcher-lib.mjs'
import {
  FRONTEND,
  ROOT,
  backendArgs,
  checkPorts,
  checkUv,
  installIfNeeded,
  openBrowser,
  readSettings,
  run,
  runLauncher,
  say,
  startServer,
  stopOnSignals,
  viteScript,
} from './launcher-run.mjs'

const { name } = COMMANDS.start

/** The state of the team's tables: new, current, behind or unknown. */
function tablesStatus(env) {
  const result = spawnSync('uv', ['run', '--offline', 'python', '-m', 'backend.migrate', 'status'], {
    cwd: ROOT,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  if (result.error || result.status !== 0) {
    throw new LauncherError(
      "Couldn't reach the team's database on Supabase. Look above for the reason.\n" +
        "Check DATABASE_URL in .env: it's the session pooler's connection string, on port 5432 (docs/specs/deploy.md).",
    )
  }
  return result.stdout
}

async function ask(question) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return await prompt.question(question)
  } catch {
    return '' // no answer, such as when the input is closed
  } finally {
    prompt.close()
  }
}

async function main() {
  checkNodeVersion(process.version, name)
  checkUv(name)
  const settings = readSettings()
  const missing = missingSettings('start', { ...settings, ...process.env })
  if (missing.length > 0) throw new LauncherError(missingSettingsMessage('start', missing))

  const base = commandEnv('start', process.env, settings)
  const { api } = readPorts(base)
  installIfNeeded(name)
  await checkPorts({ api }, name)
  const env = { ...base, ACCOUNTABLE_API_PORT: String(api) }

  say('Building the frontend.')
  run(process.execPath, [viteScript(name), 'build'], {
    cwd: FRONTEND,
    env,
    failure: "The frontend didn't build. Look above for the reason.",
  })

  if (startDecision(tablesStatus(env)) === 'ask') {
    say(UPDATE_WARNING)
    if (!isYes(await ask(CONFIRM_PROMPT))) {
      say(NOTHING_CHANGED)
      return
    }
  }

  stopOnSignals()
  const url = `http://localhost:${api}/`
  if (!(await startServer('backend', 'uv', backendArgs(api), { env, url: `http://127.0.0.1:${api}/api/health` })))
    return
  say(`Accountable is running at ${url}, on the team's database.\nPress Ctrl+C to stop it.`)
  openBrowser(url)
}

runLauncher(main)
