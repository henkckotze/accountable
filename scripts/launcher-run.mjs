// Starting, watching and stopping the servers, and opening the browser, for `npm run dev`,
// `npm run dev:offline` and `npm start`. Node's built-in modules only, so it works before anything is installed.

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LauncherError,
  browserCommand,
  isWsl,
  missingUvMessage,
  needsNpmInstall,
  needsUvSync,
  portInUseMessage,
  readSettingsFile,
} from './launcher-lib.mjs'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const FRONTEND = path.join(ROOT, 'frontend')
const UV_MARKER = path.join(ROOT, '.venv', '.accountable-synced')
const SETTINGS_FILE = path.join(ROOT, '.env')
const isWindows = process.platform === 'win32'

const children = new Map() // name -> child process
let stopping = false

export function say(text) {
  console.log(`\n[accountable] ${text}`)
}

function mtime(file) {
  try {
    return statSync(file).mtimeMs
  } catch {
    return null
  }
}

/** The settings in .env at the root of the repo, or none when there's no such file. */
export function readSettings() {
  return readSettingsFile(existsSync(SETTINGS_FILE) ? readFileSync(SETTINGS_FILE, 'utf8') : null)
}

/** Runs a command to completion with its output shown, and fails with `failure` if it fails. */
export function run(command, args, { cwd = ROOT, env = process.env, failure }) {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' })
  if (result.error || result.status !== 0) throw new LauncherError(failure)
}

/** npm's own script, run with this Node itself: Node 24 won't run npm.cmd without a shell on Windows. */
function npmCli() {
  const fromNpm = process.env.npm_execpath
  if (fromNpm && /npm-cli\.c?js$/.test(fromNpm) && existsSync(fromNpm)) return fromNpm
  const dir = path.dirname(process.execPath)
  const candidates = [
    path.join(dir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.join(dir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ]
  const found = candidates.find((file) => existsSync(file))
  if (!found) throw new LauncherError("Couldn't find npm. Reinstall Node.js from https://nodejs.org, then try again.")
  return found
}

export function viteScript(command) {
  const candidates = [
    path.join(FRONTEND, 'node_modules', 'vite', 'bin', 'vite.js'),
    path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'),
  ]
  const found = candidates.find((file) => existsSync(file))
  if (!found)
    throw new LauncherError(`The frontend's packages are missing. Delete node_modules, then run ${command} again.`)
  return found
}

function onPath(name) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
  return dirs.some((dir) => existsSync(path.join(dir, name)))
}

export function checkUv(command) {
  const result = spawnSync('uv', ['--version'], { stdio: 'ignore' })
  if (result.error || result.status !== 0) throw new LauncherError(missingUvMessage(command))
}

export function installIfNeeded(command) {
  const failure = (what) =>
    `${what} failed. Check your internet connection for the first start, then run ${command} again.`
  const npmNeeded = needsNpmInstall({
    lockMtime: mtime(path.join(ROOT, 'package-lock.json')),
    installedMtime: mtime(path.join(ROOT, 'node_modules', '.package-lock.json')),
  })
  if (npmNeeded) {
    say('Installing the frontend packages (npm install). This takes a minute the first time.')
    run(process.execPath, [npmCli(), 'install'], { failure: failure('npm install') })
  }

  const uvNeeded = needsUvSync({
    venvExists: existsSync(path.join(ROOT, '.venv')),
    markerMtime: mtime(UV_MARKER),
    lockMtime: mtime(path.join(ROOT, 'uv.lock')),
    pyprojectMtime: mtime(path.join(ROOT, 'pyproject.toml')),
  })
  if (uvNeeded) {
    say('Installing Python and the backend packages (uv sync). This takes a minute the first time.')
    run('uv', ['sync'], { failure: failure('uv sync') })
    writeFileSync(
      UV_MARKER,
      `Written by the launcher (scripts/launcher-run.mjs) after uv sync, ${new Date().toISOString()}\n`,
    )
  }
}

function portFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(port, '127.0.0.1')
  })
}

/** Stops with a message if a port is taken. */
export async function checkPorts(ports, command) {
  for (const which of Object.keys(ports)) {
    if (!(await portFree(ports[which])))
      throw new LauncherError(portInUseMessage(which, ports[which], process.platform, command))
  }
}

async function waitFor(url, name, timeoutMs) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (stopping || !children.has(name)) return false
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) })
      if (response.ok) return true
    } catch {
      // not answering yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  return false
}

function start(name, command, args, { cwd, env }) {
  // On Mac and Linux each server gets its own process group, so stopping it stops everything it started.
  const child = spawn(command, args, { cwd, env, stdio: 'inherit', detached: !isWindows })
  children.set(name, child)
  child.on('error', (error) => {
    console.error(`[accountable] Couldn't start the ${name}: ${error.message}`)
  })
  child.on('exit', (code, signal) => {
    children.delete(name)
    if (stopping) return
    const how = signal ? `was stopped (${signal})` : `stopped by itself (exit code ${code})`
    say(`The ${name} ${how}, so Accountable is shutting down. Look above for the reason.`)
    shutdown(1)
  })
  return child
}

/** Starts a server and waits up to a minute for it to answer at `url`. False if it didn't. */
export async function startServer(name, command, args, { cwd = ROOT, env, url }) {
  say(`Starting the ${name}.`)
  start(name, command, args, { cwd, env })
  if (await waitFor(url, name, 60_000)) return true
  if (!stopping) {
    say(`The ${name} didn't answer within a minute. Look above for the reason.`)
    await shutdown(1)
  }
  return false
}

/** The backend, offline, with Uvicorn on the given port. */
export function backendArgs(port) {
  return [
    'run',
    '--offline',
    'uvicorn',
    'backend.main:create_app',
    '--factory',
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '--log-level',
    'warning',
  ]
}

function signalChild(child, signal) {
  try {
    if (isWindows) {
      if (signal === 'SIGKILL') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
      else child.kill()
    } else {
      process.kill(-child.pid, signal)
    }
  } catch {
    // already gone
  }
}

export async function shutdown(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children.values()) signalChild(child, 'SIGINT')
  const deadline = Date.now() + 5000
  while (children.size > 0 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100))
  for (const child of children.values()) signalChild(child, 'SIGKILL')
  process.exit(code)
}

/** Ctrl+C, or the terminal closing, stops the servers. */
export function stopOnSignals() {
  process.on('SIGINT', () => shutdown(0))
  process.on('SIGTERM', () => shutdown(0))
}

export function openBrowser(url) {
  const wsl =
    process.platform === 'linux' && isWsl(existsSync('/proc/version') ? readFileSync('/proc/version', 'utf8') : '')
  const { command, args, verbatim } = browserCommand(url, {
    platform: process.platform,
    wsl,
    hasWslview: wsl && onPath('wslview'),
  })
  // Windows programs started from WSL complain about a Linux working folder, so start them from C:.
  const cwd = wsl && command === 'cmd.exe' && existsSync('/mnt/c') ? '/mnt/c' : ROOT
  const fallback = () => say(`Couldn't open the browser by itself. Open ${url} in Chrome or Edge.`)
  try {
    const child = spawn(command, args, { cwd, detached: true, stdio: 'ignore', windowsVerbatimArguments: verbatim })
    child.on('error', fallback)
    child.unref()
  } catch {
    fallback()
  }
}

/** Runs a launcher's main function, showing a LauncherError's message without a stack trace. */
export function runLauncher(main) {
  main().catch(async (error) => {
    if (error instanceof LauncherError) {
      console.error(`\n[accountable] ${error.message}\n`)
    } else {
      console.error(error)
    }
    if (children.size > 0) await shutdown(1)
    process.exit(1)
  })
}
