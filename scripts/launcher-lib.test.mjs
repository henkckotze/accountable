import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  CONFIRM_PROMPT,
  LauncherError,
  NOTHING_CHANGED,
  UPDATE_WARNING,
  browserCommand,
  checkNodeVersion,
  commandEnv,
  isWsl,
  isYes,
  missingSettings,
  missingSettingsMessage,
  missingUvMessage,
  needsNpmInstall,
  needsUvSync,
  portInUseMessage,
  readPorts,
  readSettingsFile,
  startDecision,
  testEnv,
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
    assert.deepEqual(readPorts({ ACCOUNTABLE_API_PORT: '8001', ACCOUNTABLE_WEB_PORT: '5174' }), {
      api: 8001,
      web: 5174,
    })
  })

  test('refuses something that is not a port, naming the setting', () => {
    for (const bad of ['abc', '0', '70000', '80.5', '-1']) {
      assert.throws(
        () => readPorts({ ACCOUNTABLE_API_PORT: bad }),
        (e) => {
          assert.ok(e instanceof LauncherError)
          assert.match(e.message, /ACCOUNTABLE_API_PORT must be a port number/)
          return true
        },
      )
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

describe('the command named in the messages', () => {
  test('npm start and npm run dev:offline name themselves', () => {
    assert.match(portInUseMessage('api', 8000, 'linux', 'npm start'), /ACCOUNTABLE_API_PORT=8001 npm start/)
    assert.throws(() => checkNodeVersion('v22.11.0', 'npm start'), /then run npm start again/)
    assert.match(missingUvMessage('npm run dev:offline'), /then run npm run dev:offline again/)
  })
})

// Made-up values: the tests never see real settings.
const SETTINGS_TEXT = [
  '# The team on Supabase',
  'SUPABASE_URL=https://abcd.supabase.co',
  'SUPABASE_PUBLISHABLE_KEY="sb_publishable_made_up"',
  "DATABASE_URL='postgresql://postgres.abcd:made-up@pooler.example:5432/postgres'",
  '',
].join('\n')
const FROM_FILE = {
  SUPABASE_URL: 'https://abcd.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_made_up',
  DATABASE_URL: 'postgresql://postgres.abcd:made-up@pooler.example:5432/postgres',
}

describe('the settings file', () => {
  test('is read with its comments and quotes', () => {
    assert.deepEqual(readSettingsFile(SETTINGS_TEXT), FROM_FILE)
  })

  test('holds nothing when there is no file', () => {
    assert.deepEqual(readSettingsFile(null), {})
  })
})

describe('the settings each command needs', () => {
  test('npm run dev needs the Supabase address and publishable key', () => {
    assert.deepEqual(missingSettings('dev', {}), ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'])
    assert.deepEqual(missingSettings('dev', { SUPABASE_URL: 'https://abcd.supabase.co' }), ['SUPABASE_PUBLISHABLE_KEY'])
    assert.deepEqual(missingSettings('dev', FROM_FILE), [])
  })

  test('npm start needs the team database too', () => {
    assert.deepEqual(missingSettings('start', { ...FROM_FILE, DATABASE_URL: '' }), ['DATABASE_URL'])
    assert.deepEqual(missingSettings('start', FROM_FILE), [])
  })

  test('npm run dev:offline needs none', () => {
    assert.deepEqual(missingSettings('offline', {}), [])
  })

  test('a blank setting counts as missing', () => {
    assert.deepEqual(missingSettings('dev', { SUPABASE_URL: '  ', SUPABASE_PUBLISHABLE_KEY: 'key' }), ['SUPABASE_URL'])
  })

  test('the message names the missing setting and where to find out more', () => {
    const message = missingSettingsMessage('dev', ['SUPABASE_PUBLISHABLE_KEY'])
    assert.match(
      message,
      /^npm run dev needs SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in \.env, and SUPABASE_PUBLISHABLE_KEY isn't set\./,
    )
    assert.match(message, /docs\/STATUS\.md/)
    assert.match(message, /npm run dev:offline/)
  })

  test('the message for npm start lists all three, and the missing ones', () => {
    const message = missingSettingsMessage('start', ['DATABASE_URL', 'SUPABASE_URL'])
    assert.match(
      message,
      /^npm start needs DATABASE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in \.env, and DATABASE_URL and SUPABASE_URL aren't set\./,
    )
    assert.doesNotMatch(message, /dev:offline/)
  })
})

describe('the environment each command passes on', () => {
  const shell = { PATH: '/usr/bin', ACCOUNTABLE_API_PORT: '8100' }

  test('npm run dev never passes on DATABASE_URL, from the settings file or from the shell', () => {
    const env = commandEnv('dev', { ...shell, DATABASE_URL: 'postgresql://from-the-shell' }, FROM_FILE)
    assert.equal('DATABASE_URL' in env, false)
    assert.equal(env.SUPABASE_URL, 'https://abcd.supabase.co')
    assert.equal(env.SUPABASE_PUBLISHABLE_KEY, 'sb_publishable_made_up')
    assert.equal(env.ACCOUNTABLE_API_PORT, '8100')
    assert.equal(env.PATH, '/usr/bin')
  })

  test('npm run dev never turns on the stand-in', () => {
    const env = commandEnv('dev', { ...shell, ACCOUNTABLE_STAND_IN_AUTH: '1' }, FROM_FILE)
    assert.equal('ACCOUNTABLE_STAND_IN_AUTH' in env, false)
  })

  test("the shell's own setting wins over the file's", () => {
    const env = commandEnv('dev', { SUPABASE_URL: 'https://other.supabase.co' }, FROM_FILE)
    assert.equal(env.SUPABASE_URL, 'https://other.supabase.co')
  })

  test('npm run dev:offline turns on the stand-in, with no Supabase project and no team database', () => {
    const env = commandEnv('offline', { ...shell, ...FROM_FILE }, {})
    assert.equal('DATABASE_URL' in env, false)
    assert.equal(env.ACCOUNTABLE_STAND_IN_AUTH, '1')
    assert.equal(env.SUPABASE_URL, '/stand-in-auth')
    assert.equal(env.SUPABASE_PUBLISHABLE_KEY, 'stand-in')
  })

  test('npm start passes on the team database, without the stand-in or test mode', () => {
    const env = commandEnv('start', { ...shell, ACCOUNTABLE_STAND_IN_AUTH: '1', ACCOUNTABLE_TEST_MODE: '1' }, FROM_FILE)
    assert.equal(env.DATABASE_URL, FROM_FILE.DATABASE_URL)
    assert.equal(env.SUPABASE_URL, FROM_FILE.SUPABASE_URL)
    assert.equal('ACCOUNTABLE_STAND_IN_AUTH' in env, false)
    assert.equal('ACCOUNTABLE_TEST_MODE' in env, false)
  })

  test('the tests get none of the three Supabase settings', () => {
    assert.deepEqual(testEnv({ ...shell, ...FROM_FILE }), shell)
  })
})

describe('npm start and the team database', () => {
  test('starts at once on a new or current database', () => {
    assert.equal(startDecision('new\n'), 'go')
    assert.equal(startDecision('current\n'), 'go')
  })

  test('asks before updating a database that is behind', () => {
    assert.equal(startDecision('behind\n'), 'ask')
    assert.equal(
      UPDATE_WARNING,
      "The team's database on Supabase will be updated to this version's tables. This can't be undone.",
    )
    assert.equal(CONFIRM_PROMPT, 'Type yes to continue: ')
    assert.equal(NOTHING_CHANGED, 'Nothing changed.')
  })

  test('stops on tables from a version it does not know, or an answer it cannot read', () => {
    assert.throws(
      () => startDecision('unknown'),
      (error) => error instanceof LauncherError && /newer branch/.test(error.message),
    )
    assert.throws(() => startDecision(''), /Couldn't read the state/)
  })

  test('only yes goes ahead, in any case and ignoring spaces', () => {
    for (const answer of ['yes', 'YES', ' Yes ', 'yes\n']) assert.equal(isYes(answer), true, answer)
    for (const answer of ['', 'y', 'no', 'yes please', 'ye s', undefined, null]) {
      assert.equal(isYes(answer), false, String(answer))
    }
  })
})
