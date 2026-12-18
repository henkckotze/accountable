import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { defineConfig } from '@playwright/test'
import { API_PORT, TODAY, WEB_PORT } from './constants'

const root = path.resolve(import.meta.dirname, '..')

// One database folder per run, made once: the workers load this file too and inherit the variable.
process.env.ACCOUNTABLE_E2E_DIR ??= mkdtempSync(path.join(tmpdir(), 'accountable-e2e-'))
const dbPath = path.join(process.env.ACCOUNTABLE_E2E_DIR, 'accountable.db')

// The servers never get the settings that reach the team's Supabase project. They sign in through the
// backend's stand-in for Supabase Auth, which the frontend reaches at /stand-in-auth on its own address.
const outside = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY']
const shell = Object.fromEntries(Object.entries(process.env).filter(([name]) => !outside.includes(name)))

const env = {
  ...shell,
  ACCOUNTABLE_STAND_IN_AUTH: '1',
  SUPABASE_URL: '/stand-in-auth',
  SUPABASE_PUBLISHABLE_KEY: 'stand-in',
  ACCOUNTABLE_TEST_MODE: '1',
  ACCOUNTABLE_TODAY: TODAY,
  ACCOUNTABLE_DB_PATH: dbPath,
  ACCOUNTABLE_API_PORT: String(API_PORT),
  ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
} as Record<string, string>

export default defineConfig({
  testDir: '.',
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // With CI set, also an HTML report. The GitHub workflow doesn't run these tests, so nothing uploads it.
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: path.join(root, 'playwright-report') }]]
    : [['list']],
  outputDir: path.join(root, 'test-results'),
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'app', testIgnore: /speed\.spec\.ts/ },
    // No trace for the speed tests: recording one slows the page they measure.
    { name: 'speed', testMatch: /speed\.spec\.ts/, dependencies: ['app'], use: { trace: 'off' } },
  ],
  // The tests start their own servers, with their own ports and database, and never reuse a running app.
  webServer: [
    {
      command: `uv run --offline uvicorn backend.main:create_app --factory --host 127.0.0.1 --port ${API_PORT} --log-level warning`,
      cwd: root,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      env,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      // --bypass-lock: Vite 8 otherwise refuses to start while the user's own npm run dev is running.
      command: 'node ../node_modules/vite/bin/vite.js --bypass-lock',
      cwd: path.join(root, 'frontend'),
      url: `http://127.0.0.1:${WEB_PORT}/`,
      env,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
