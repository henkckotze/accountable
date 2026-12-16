// `npm run dev`: installs what's missing, starts the backend and the frontend, and opens the browser.
// Node's built-in modules only, so it works before anything is installed. Ctrl+C stops both servers.

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LauncherError,
  browserCommand,
  checkNodeVersion,
  isWsl,
  missingUvMessage,
  needsNpmInstall,
  needsUvSync,
  portInUseMessage,
  readPorts,
} from './launcher-lib.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FRONTEND = path.join(ROOT, 'frontend')
const UV_MARKER = path.join(ROOT, '.venv', '.accountable-synced')
const isWindows = process.platform === 'win32'

const children = new Map() // name -> child process
let stopping = false

function say(text) {
  console.log(`\n[accountable] ${text}`)
}

function mtime(file) {
  try {
    return statSync(file).mtimeMs
  } catch {
    return null
  }
}

/** Runs a command to completion with its output shown, and fails with a plain message if it fails. */
function run(command, args, { cwd = ROOT, what }) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' })
  if (result.error || result.status !== 0) {
    throw new LauncherError(`${what} failed. Check your internet connection for the first start, then run npm run dev again.`)
  }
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

function viteScript() {
  const candidates = [
    path.join(FRONTEND, 'node_modules', 'vite', 'bin', 'vite.js'),
    path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'),
  ]
  const found = candidates.find((file) => existsSync(file))
  if (!found) throw new LauncherError("The frontend's packages are missing. Delete node_modules, then run npm run dev again.")
  return found
}

function onPath(name) {
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
  return dirs.some((dir) => existsSync(path.join(dir, name)))
}

function checkUv() {
  const result = spawnSync('uv', ['--version'], { stdio: 'ignore' })
  if (result.error || result.status !== 0) throw new LauncherError(missingUvMessage())
}

function installIfNeeded() {
  const npmNeeded = needsNpmInstall({
    lockMtime: mtime(path.join(ROOT, 'package-lock.json')),
    installedMtime: mtime(path.join(ROOT, 'node_modules', '.package-lock.json')),
  })
  if (npmNeeded) {
    say('Installing the frontend packages (npm install). This takes a minute the first time.')
    run(process.execPath, [npmCli(), 'install'], { what: 'npm install' })
  }

  const uvNeeded = needsUvSync({
    venvExists: existsSync(path.join(ROOT, '.venv')),
    markerMtime: mtime(UV_MARKER),
    lockMtime: mtime(path.join(ROOT, 'uv.lock')),
    pyprojectMtime: mtime(path.join(ROOT, 'pyproject.toml')),
  })
  if (uvNeeded) {
    say('Installing Python and the backend packages (uv sync). This takes a minute the first time.')
    run('uv', ['sync'], { what: 'uv sync' })
    writeFileSync(UV_MARKER, `Written by scripts/dev.mjs after uv sync, ${new Date().toISOString()}\n`)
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

async function shutdown(code = 0) {
  if (stopping) return
  stopping = true
  for (const child of children.values()) signalChild(child, 'SIGINT')
  const deadline = Date.now() + 5000
  while (children.size > 0 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100))
  for (const child of children.values()) signalChild(child, 'SIGKILL')
  process.exit(code)
}

function openBrowser(url) {
  const wsl = process.platform === 'linux' && isWsl(existsSync('/proc/version') ? readFileSync('/proc/version', 'utf8') : '')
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

async function main() {
  checkNodeVersion(process.version)
  checkUv()
  const ports = readPorts(process.env)
  installIfNeeded()

  for (const which of ['api', 'web']) {
    if (!(await portFree(ports[which]))) throw new LauncherError(portInUseMessage(which, ports[which]))
  }

  const env = {
    ...process.env,
    ACCOUNTABLE_API_PORT: String(ports.api),
    ACCOUNTABLE_WEB_PORT: String(ports.web),
  }

  process.on('SIGINT', () => shutdown(0))
  process.on('SIGTERM', () => shutdown(0))

  say('Starting the backend.')
  start(
    'backend',
    'uv',
    ['run', '--offline', 'uvicorn', 'backend.main:create_app', '--factory', '--host', '127.0.0.1', '--port', String(ports.api), '--log-level', 'warning'],
    { cwd: ROOT, env },
  )
  if (!(await waitFor(`http://127.0.0.1:${ports.api}/api/health`, 'backend', 60_000))) {
    if (!stopping) {
      say("The backend didn't answer within a minute. Look above for the reason.")
      await shutdown(1)
    }
    return
  }

  say('Starting the frontend.')
  start('frontend', process.execPath, [viteScript()], { cwd: FRONTEND, env })
  if (!(await waitFor(`http://127.0.0.1:${ports.web}/`, 'frontend', 60_000))) {
    if (!stopping) {
      say("The frontend didn't answer within a minute. Look above for the reason.")
      await shutdown(1)
    }
    return
  }

  const url = `http://localhost:${ports.web}/`
  say(`Accountable is running at ${url}\nPress Ctrl+C to stop it.`)
  openBrowser(url)
}

main().catch(async (error) => {
  if (error instanceof LauncherError) {
    console.error(`\n[accountable] ${error.message}\n`)
  } else {
    console.error(error)
  }
  if (children.size > 0) await shutdown(1)
  process.exit(1)
})
