import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'

import { defineConfig, devices } from '@playwright/test'

/*
  The whole application as one: this build of the site, the real API and a real MongoDB on
  localhost:27017 (see "Tests" in docs/development.md). Both servers are started from here.
*/
const API = 'http://localhost:8765'
const SITE = 'http://localhost:4174'

// Made up for every run; the workers inherit it from here.
process.env.E2E_PASSWORD ??= randomUUID()

const venv = ['.venv/Scripts/python.exe', '.venv/bin/python'].find((path) => existsSync(`../backend/${path}`))

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: SITE, trace: 'retain-on-failure', locale: 'en-GB' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'], grepInvert: /@phone/ },
    { name: 'phone', use: devices['Pixel 7'], grep: /@phone/ },
  ],
  webServer: [
    {
      command: `"${venv ?? 'python'}" -m tests.e2e_server`,
      cwd: '../backend',
      url: `${API}/api/health/ready`,
      stdout: 'pipe',
    },
    {
      command: 'npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4174 --strictPort',
      env: { VITE_API_URL: API },
      url: SITE,
    },
  ],
})
