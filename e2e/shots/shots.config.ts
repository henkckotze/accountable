// The screenshot runs for dark mode (docs/changes/dark-mode/plan.md). They reuse the end-to-end
// servers, ports, database and pinned "today", with the backend's clock stopped so every run has the
// same data. `npm test` never runs them: its config matches only *.spec.ts, and this one only *.shots.ts.
//
//   npx playwright test -c e2e/shots/shots.config.ts light-mode        compare light mode with the baselines
//   npx playwright test -c e2e/shots/shots.config.ts both-modes        save the four screenshots of both modes

import path from 'node:path'
import { defineConfig, type PlaywrightTestConfig } from '@playwright/test'
import base from '../playwright.config'
import { API_PORT } from '../constants'
import { FROZEN_AT } from './helpers'

const root = path.resolve(import.meta.dirname, '../..')
const [backend, frontend] = base.webServer as NonNullable<PlaywrightTestConfig['webServer']>[]

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: /\.shots\.ts$/,
  projects: [{ name: 'shots' }],
  // GPU off: with it on, Chrome drew the anti-aliased corners of some fields one colour step differently
  // from one screenshot to the next, on main as on this branch.
  use: { ...base.use, launchOptions: { args: ['--disable-gpu', '--disable-partial-raster', '--num-raster-threads=1'] } },
  snapshotPathTemplate: path.join(root, 'docs/changes/dark-mode/light-compare/{arg}{ext}'),
  expect: {
    ...base.expect,
    // Pixel for pixel: no colour tolerance and no pixels allowed to differ.
    toHaveScreenshot: { threshold: 0, maxDiffPixels: 0, animations: 'disabled', caret: 'hide', scale: 'css' },
  },
  webServer: [
    {
      ...(backend as object),
      command: `uv run --offline python -m e2e.shots.frozen_backend ${API_PORT} ${FROZEN_AT.toISOString()}`,
    },
    frontend,
  ],
})
