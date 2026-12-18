// The decisions `npm run dev`, `npm run dev:offline` and `npm start` make, as plain functions so they can
// be tested on any system. Node's built-in modules only: this runs before anything is installed.

import { parseEnv } from 'node:util'

export const MIN_NODE_MAJOR = 24

export const PORT_SETTINGS = {
  api: { name: 'ACCOUNTABLE_API_PORT', fallback: 8000, server: 'backend' },
  web: { name: 'ACCOUNTABLE_WEB_PORT', fallback: 5173, server: 'frontend' },
}

/** An error whose message is meant for the person running the command, without a stack trace. */
export class LauncherError extends Error {}

/** Throws a LauncherError if this Node.js is older than the app needs. */
export function checkNodeVersion(version, command = 'npm run dev') {
  const major = Number(String(version).replace(/^v/, '').split('.')[0])
  if (!(major >= MIN_NODE_MAJOR)) {
    throw new LauncherError(
      `Accountable needs Node.js ${MIN_NODE_MAJOR} or later, and this computer has Node.js ${version}.\n` +
        `Install the current LTS version from https://nodejs.org, then run ${command} again.\n` +
        'docs/STATUS.md has the one-time install steps.',
    )
  }
}

/** The message shown when uv isn't installed. */
export function missingUvMessage(command = 'npm run dev') {
  return (
    "Accountable needs uv to run its backend, and it isn't installed (or isn't on the PATH).\n" +
    'Install it from https://docs.astral.sh/uv/getting-started/installation/, open a new terminal, ' +
    `then run ${command} again.\n` +
    'docs/STATUS.md has the one-time install steps.'
  )
}

// ---------- Settings ----------

/** The team's database. Only `npm start` (and Render) passes it on. */
export const DATABASE_URL = 'DATABASE_URL'
const SUPABASE_URL = 'SUPABASE_URL'
const SUPABASE_PUBLISHABLE_KEY = 'SUPABASE_PUBLISHABLE_KEY'

/** The three settings that reach the team's Supabase project. The tests never get them. */
export const SUPABASE_SETTINGS = [DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY]

/** Turns on the backend's stand-in for Supabase Auth (docs/specs/sign-in.md). */
const STAND_IN_AUTH = 'ACCOUNTABLE_STAND_IN_AUTH'
const TEST_MODE = 'ACCOUNTABLE_TEST_MODE'

/** What the frontend is given in place of Supabase's address and key when the stand-in is on. */
export const STAND_IN_SUPABASE = { [SUPABASE_URL]: '/stand-in-auth', [SUPABASE_PUBLISHABLE_KEY]: 'stand-in' }

/** The settings each command needs from .env, in the order they're listed in docs/STATUS.md. */
export const COMMANDS = {
  dev: { name: 'npm run dev', needs: [SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY] },
  offline: { name: 'npm run dev:offline', needs: [] },
  start: { name: 'npm start', needs: [DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY] },
}

/** The settings in the text of a .env file, or none when there's no file (`text` null). */
export function readSettingsFile(text) {
  return text == null ? {} : parseEnv(text)
}

/** The settings the command needs that are missing or blank, the shell's own environment first. */
export function missingSettings(command, settings) {
  return COMMANDS[command].needs.filter((name) => !String(settings[name] ?? '').trim())
}

function list(names) {
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/** Says which settings are missing, and where to find out how to set them. */
export function missingSettingsMessage(command, missing) {
  const { name, needs } = COMMANDS[command]
  const which = missing.length === 1 ? `${missing[0]} isn't set` : `${list(missing)} aren't set`
  return (
    `${name} needs ${list(needs)} in .env, and ${which}.\n` +
    'docs/STATUS.md says where to find each one in Supabase, and how to write .env.' +
    (command === 'dev' ? '\nTo run Accountable without Supabase, use npm run dev:offline.' : '')
  )
}

/**
 * The environment a command passes on to the servers: the shell's, with the settings from .env where the
 * shell has none. `npm run dev` and `npm run dev:offline` never pass on DATABASE_URL, and only
 * `npm run dev:offline` turns on the stand-in for Supabase Auth.
 */
export function commandEnv(command, shellEnv, fileSettings) {
  const env = { ...fileSettings, ...shellEnv }
  delete env[STAND_IN_AUTH]
  if (command === 'start') {
    delete env[TEST_MODE]
    return env
  }
  delete env[DATABASE_URL]
  if (command === 'offline') return { ...env, ...STAND_IN_SUPABASE, [STAND_IN_AUTH]: '1' }
  return env
}

/** The environment for the tests: the shell's, without the three Supabase settings. */
export function testEnv(shellEnv) {
  const env = { ...shellEnv }
  for (const name of SUPABASE_SETTINGS) delete env[name]
  return env
}

// ---------- npm start and the team's database ----------

export const UPDATE_WARNING =
  "The team's database on Supabase will be updated to this version's tables. This can't be undone."
export const CONFIRM_PROMPT = 'Type yes to continue: '
export const NOTHING_CHANGED = 'Nothing changed.'

/** Only "yes" goes ahead, in any case and ignoring spaces, as with npm run seed. */
export function isYes(answer) {
  return (
    String(answer ?? '')
      .trim()
      .toLowerCase() === 'yes'
  )
}

/**
 * What `npm start` does with the state of the team's tables, as `python -m backend.migrate status` gives it:
 * 'go' for a new or current database, 'ask' before updating one that's behind.
 */
export function startDecision(status) {
  const state = String(status).trim()
  if (state === 'new' || state === 'current') return 'go'
  if (state === 'behind') return 'ask'
  if (state === 'unknown') {
    throw new LauncherError(
      "The team's database on Supabase has tables from a version of Accountable this one doesn't know, " +
        'such as a newer branch. Nothing changed.\nRun the version that last updated it, such as the latest main.',
    )
  }
  throw new LauncherError(`Couldn't read the state of the team's database ("${state}"). Nothing changed.`)
}

function parsePort(raw, { name, fallback }) {
  if (raw == null || String(raw).trim() === '') return fallback
  const text = String(raw).trim()
  const port = Number(text)
  if (!/^\d+$/.test(text) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new LauncherError(
      `${name} must be a port number from 1 to 65535, such as ${fallback}. It is set to "${text}".`,
    )
  }
  return port
}

/** Reads the two port settings from the environment, with their defaults. */
export function readPorts(env) {
  const api = parsePort(env[PORT_SETTINGS.api.name], PORT_SETTINGS.api)
  const web = parsePort(env[PORT_SETTINGS.web.name], PORT_SETTINGS.web)
  if (api === web) {
    throw new LauncherError(
      `The backend and the frontend can't both use port ${api}. ` +
        `Set ${PORT_SETTINGS.api.name} and ${PORT_SETTINGS.web.name} to different ports.`,
    )
  }
  return { api, web }
}

/** What to say when a port is taken: which port, which server, and the setting that moves it. */
export function portInUseMessage(which, port, platform = process.platform, command = 'npm run dev') {
  const { name, server } = PORT_SETTINGS[which]
  const other = port + 1
  const example =
    platform === 'win32'
      ? `In PowerShell: $env:${name}=${other}; ${command}`
      : `For example: ${name}=${other} ${command}`
  return (
    `Port ${port} is already in use, so the ${server} can't start.\n` +
    `Accountable may already be running in another terminal. If so, use that one, or stop it with Ctrl+C.\n` +
    `To use another port, set ${name}. ${example}`
  )
}

/** True when this Linux is running under WSL, from the text of /proc/version. */
export function isWsl(procVersionText) {
  return /microsoft/i.test(procVersionText || '')
}

/**
 * The command that opens the address in the default browser.
 * Under WSL the browser has to open on Windows, not inside Linux.
 */
export function browserCommand(url, { platform, wsl = false, hasWslview = false }) {
  if (platform === 'win32') {
    // `start` treats the first quoted argument as the window title, so give it an empty one.
    return { command: 'cmd', args: ['/c', 'start', '""', url], verbatim: true }
  }
  if (platform === 'darwin') return { command: 'open', args: [url] }
  if (wsl) {
    if (hasWslview) return { command: 'wslview', args: [url] }
    return { command: 'cmd.exe', args: ['/c', 'start', '""', url] }
  }
  return { command: 'xdg-open', args: [url] }
}

/**
 * Whether `npm install` is needed. npm writes node_modules/.package-lock.json after each install,
 * so it's missing before the first install and older than package-lock.json after a change.
 */
export function needsNpmInstall({ lockMtime, installedMtime }) {
  if (installedMtime == null) return true
  if (lockMtime == null) return false
  return installedMtime < lockMtime
}

/**
 * Whether `uv sync` is needed: no .venv yet, or the marker the launcher writes after each sync
 * is missing or older than uv.lock or pyproject.toml.
 */
export function needsUvSync({ venvExists, markerMtime, lockMtime, pyprojectMtime }) {
  if (!venvExists || markerMtime == null) return true
  return [lockMtime, pyprojectMtime].some((m) => m != null && markerMtime < m)
}
