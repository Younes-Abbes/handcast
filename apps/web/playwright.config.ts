import { defineConfig } from '@playwright/test'

// Tests the production build under a sub-path, which is how GitHub Pages serves it.
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/fakeCamera.ts',
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://localhost:4173/handcast/' },
  webServer: {
    command: 'npm run preview -- --base /handcast/ --port 4173 --strictPort',
    url: 'http://localhost:4173/handcast/',
  },
})
