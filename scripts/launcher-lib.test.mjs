import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  LauncherError,
  browserCommand,
  checkNodeVersion,
  isWsl,
  needsNpmInstall,
  needsUvSync,
  portInUseMessage,
  readPorts,
} from './launcher-lib.mjs'

const URL = 'http://localhost:5173/'

describe('browserCommand', () => {
  test('Windows uses start through cmd, with an empty window title', () => {
    assert.deepEqual(browserCommand(URL, { platform: 'win32' }), {
      command: 'cmd',
      args: ['/c', 'start', '""', URL],
      verbatim: true,
    })
  })

  test('Mac uses open', () => {
    assert.deepEqual(browserCommand(URL, { platform: 'darwin' }), { command: 'open', args: [URL] })
  })

  test('Linux uses xdg-open', () => {
    assert.deepEqual(browserCommand(URL, { platform: 'linux' }), { command: 'xdg-open', args: [URL] })
  })

  test('WSL opens the browser on Windows with wslview when it is installed', () => {
    assert.deepEqual(browserCommand(URL, { platform: 'linux', wsl: true, hasWslview: true }), {
      command: 'wslview',
      args: [URL],
    })
  })

  test("WSL falls back to Windows' cmd.exe", () => {
    assert.deepEqual(browserCommand(URL, { platform: 'linux', wsl: true, hasWslview: false }), {
      command: 'cmd.exe',
      args: ['/c', 'start', '""', URL],
    })
  })
})

describe('isWsl', () => {
  test('finds Microsoft in /proc/version', () => {
    assert.equal(isWsl('Linux version 6.6.87.2-microsoft-standard-WSL2 (root@x) (gcc)'), true)
    assert.equal(isWsl('Linux version 4.4.0-19041-Microsoft (Microsoft@Microsoft.com)'), true)
  })

  test('plain Linux is not WSL', () => {
    assert.equal(isWsl('Linux version 6.8.0-45-generic (buildd@lcy02-amd64-075)'), false)
    assert.equal(isWsl(''), false)
    assert.equal(isWsl(undefined), false)
  })
})

describe('needsNpmInstall', () => {
  test('needed when node_modules has never been installed', () => {
    assert.equal(needsNpmInstall({ lockMtime: 100, installedMtime: null }), true)
  })

  test('needed when package-lock.json changed after the last install', () => {
    assert.equal(needsNpmInstall({ lockMtime: 200, installedMtime: 100 }), true)
  })

  test('not needed when the install is newer than package-lock.json', () => {
    assert.equal(needsNpmInstall({ lockMtime: 100, installedMtime: 101 }), false)
    assert.equal(needsNpmInstall({ lockMtime: 100, installedMtime: 100 }), false)
  })
})

describe('needsUvSync', () => {
  const synced = { venvExists: true, markerMtime: 300, lockMtime: 200, pyprojectMtime: 100 }

  test('needed when there is no .venv', () => {
    assert.equal(needsUvSync({ ...synced, venvExists: false }), true)
  })

  test('needed when the launcher has never synced (no marker)', () => {
    assert.equal(needsUvSync({ ...synced, markerMtime: null }), true)
  })

  test('needed when uv.lock or pyproject.toml changed after the last sync', () => {
    assert.equal(needsUvSync({ ...synced, lockMtime: 400 }), true)
    assert.equal(needsUvSync({ ...synced, pyprojectMtime: 400 }), true)
  })

  test('not needed when the marker is newer than both', () => {
    assert.equal(needsUvSync(synced), false)
  })
})

describe('readPorts', () => {
  test('defaults to 8000 and 5173', () => {
    assert.deepEqual(readPorts({}), { api: 8000, web: 5173 })
    assert.deepEqual(readPorts({ ACCOUNTABLE_API_PORT: '', ACCOUNTABLE_WEB_PORT: ' ' }), { api: 8000, web: 5173 })
  })

  test('reads both settings', () => {
    assert.deepEqual(readPorts({ ACCOUNTABLE_API_PORT: '8001', ACCOUNTABLE_WEB_PORT: '5174' }), { api: 8001, web: 5174 })
  })

  test('refuses something that is not a port, naming the setting', () => {
    for (const bad of ['abc', '0', '70000', '80.5', '-1']) {
      assert.throws(() => readPorts({ ACCOUNTABLE_API_PORT: bad }), (e) => {
        assert.ok(e instanceof LauncherError)
        assert.match(e.message, /ACCOUNTABLE_API_PORT must be a port number/)
        return true
      })
    }
  })

  test('refuses the same port for both servers', () => {
    assert.throws(() => readPorts({ ACCOUNTABLE_API_PORT: '5173' }), /can't both use port 5173/)
  })
})

describe('portInUseMessage', () => {
  test('names the port, the server and the setting to change', () => {
    const message = portInUseMessage('api', 8000, 'linux')
    assert.match(message, /Port 8000 is already in use, so the backend can't start/)
    assert.match(message, /ACCOUNTABLE_API_PORT=8001 npm run dev/)
  })

  test('the frontend port names its own setting', () => {
    const message = portInUseMessage('web', 5173, 'darwin')
    assert.match(message, /Port 5173 is already in use, so the frontend can't start/)
    assert.match(message, /ACCOUNTABLE_WEB_PORT=5174 npm run dev/)
  })

  test('Windows gets the PowerShell way of setting it', () => {
    assert.match(portInUseMessage('api', 8000, 'win32'), /\$env:ACCOUNTABLE_API_PORT=8001; npm run dev/)
  })
})

describe('checkNodeVersion', () => {
  test('accepts Node 24 and later', () => {
    assert.doesNotThrow(() => checkNodeVersion('v24.0.0'))
    assert.doesNotThrow(() => checkNodeVersion('26.1.0'))
  })

  test('refuses older versions and says what to install', () => {
    assert.throws(() => checkNodeVersion('v22.11.0'), /needs Node.js 24 or later.*v22.11.0/s)
  })
})
