import { defineConfig, devices } from '@playwright/test'
import path from 'path'

const electronMain = path.resolve(__dirname, 'dist-electron/main/index.js')

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    trace: 'on-first-retry'
  },
  projects: [
    {
      name: 'electron',
      use: {
        ...devices['Desktop Chrome']
      }
    }
  ]
})

export { electronMain }
