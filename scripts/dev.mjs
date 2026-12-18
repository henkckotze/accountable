// `npm run dev`: checks the settings in .env, installs what's missing, starts the backend on the local
// database and the frontend, and opens the browser. Ctrl+C stops both servers.
// `npm run dev:offline` (--offline) does the same with the stand-in for Supabase Auth, and needs no settings.
// Node's built-in modules only, so it works before anything is installed.

import {
  COMMANDS,
  LauncherError,
  checkNodeVersion,
  commandEnv,
  missingSettings,
  missingSettingsMessage,
  readPorts,
} from './launcher-lib.mjs'
import {
  FRONTEND,
  backendArgs,
  checkPorts,
  checkUv,
  installIfNeeded,
  openBrowser,
  readSettings,
  runLauncher,
  say,
  startServer,
  stopOnSignals,
  viteScript,
} from './launcher-run.mjs'

async function main() {
  const command = process.argv.includes('--offline') ? 'offline' : 'dev'
  const { name } = COMMANDS[command]
  checkNodeVersion(process.version, name)
  checkUv(name)
  // npm run dev:offline needs nothing from .env, so it doesn't read it.
  const settings = command === 'offline' ? {} : readSettings()
  const missing = missingSettings(command, { ...settings, ...process.env })
  if (missing.length > 0) throw new LauncherError(missingSettingsMessage(command, missing))

  const base = commandEnv(command, process.env, settings)
  const ports = readPorts(base)
  installIfNeeded(name)
  await checkPorts(ports, name)
  const env = { ...base, ACCOUNTABLE_API_PORT: String(ports.api), ACCOUNTABLE_WEB_PORT: String(ports.web) }

  stopOnSignals()
  const backend = await startServer('backend', 'uv', backendArgs(ports.api), {
    env,
    url: `http://127.0.0.1:${ports.api}/api/health`,
  })
  if (!backend) return
  const frontend = await startServer('frontend', process.execPath, [viteScript(name)], {
    cwd: FRONTEND,
    env,
    url: `http://127.0.0.1:${ports.web}/`,
  })
  if (!frontend) return

  const url = `http://localhost:${ports.web}/`
  const signIn = command === 'offline' ? '\nSign in as maya@accountable.example with the password stand-in.' : ''
  say(`Accountable is running at ${url}${signIn}\nPress Ctrl+C to stop it.`)
  openBrowser(url)
}

runLauncher(main)
