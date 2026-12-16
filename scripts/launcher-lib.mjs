// The decisions `npm run dev` makes, as plain functions so they can be tested on any system.
// Node's built-in modules only: this runs before anything is installed.

export const MIN_NODE_MAJOR = 24

export const PORT_SETTINGS = {
  api: { name: 'ACCOUNTABLE_API_PORT', fallback: 8000, server: 'backend' },
  web: { name: 'ACCOUNTABLE_WEB_PORT', fallback: 5173, server: 'frontend' },
}

/** An error whose message is meant for the person running the command, without a stack trace. */
export class LauncherError extends Error {}

/** Throws a LauncherError if this Node.js is older than the app needs. */
export function checkNodeVersion(version) {
  const major = Number(String(version).replace(/^v/, '').split('.')[0])
  if (!(major >= MIN_NODE_MAJOR)) {
    throw new LauncherError(
      `Accountable needs Node.js ${MIN_NODE_MAJOR} or later, and this computer has Node.js ${version}.\n` +
        'Install the current LTS version from https://nodejs.org, then run npm run dev again.\n' +
        'docs/STATUS.md has the one-time install steps.',
    )
  }
}

/** The message shown when uv isn't installed. */
export function missingUvMessage() {
  return (
    "Accountable needs uv to run its backend, and it isn't installed (or isn't on the PATH).\n" +
    'Install it from https://docs.astral.sh/uv/getting-started/installation/, open a new terminal, ' +
    'then run npm run dev again.\n' +
    'docs/STATUS.md has the one-time install steps.'
  )
}

function parsePort(raw, { name, fallback }) {
  if (raw == null || String(raw).trim() === '') return fallback
  const text = String(raw).trim()
  const port = Number(text)
  if (!/^\d+$/.test(text) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new LauncherError(`${name} must be a port number from 1 to 65535, such as ${fallback}. It is set to "${text}".`)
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
export function portInUseMessage(which, port, platform = process.platform) {
  const { name, server } = PORT_SETTINGS[which]
  const other = port + 1
  const example =
    platform === 'win32'
      ? `In PowerShell: $env:${name}=${other}; npm run dev`
      : `For example: ${name}=${other} npm run dev`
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
