/// <reference types="vitest/config" />
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = path.dirname(fileURLToPath(import.meta.url))
const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT || 5173)
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT || 8000)

// 127.0.0.1 everywhere: Node may resolve "localhost" to ::1 first and miss a backend on 127.0.0.1.
const server = {
  host: '127.0.0.1',
  port: webPort,
  strictPort: true,
  open: false, // the launcher opens the browser
  proxy: { '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false } },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(here, 'src') } },
  server,
  preview: server,
  // Bundle every package when the server starts. Otherwise Vite finds some only when a page first
  // asks for them, bundles them again, and the browser logs "504 (Outdated Optimize Dep)" errors.
  optimizeDeps: {
    include: [
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
      '@hookform/resolvers/zod',
      '@tanstack/react-query',
      '@tanstack/react-table',
      'class-variance-authority',
      'clsx',
      'cmdk',
      'date-fns',
      'lucide-react',
      'radix-ui',
      'react',
      'react/jsx-dev-runtime',
      'react/jsx-runtime',
      'react-day-picker',
      'react-dom',
      'react-dom/client',
      'react-hook-form',
      'react-router',
      'recharts',
      'sonner',
      'tailwind-merge',
      'zod',
    ],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // No CSS for the components. index.css is read as text by the tests of the colour tokens.
    css: { include: [/src\/index\.css/] },
    // Fixed so the date and time formats give the same results on every computer.
    env: { TZ: 'Africa/Johannesburg' },
    // Measured only when asked for (npm test does), so a run of one test file isn't failed for the rest.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
})
