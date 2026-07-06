import { test, expect, _electron as electron } from '@playwright/test'
import path from 'path'
import fs from 'fs'
import os from 'os'
import { getMainWindow } from './helpers'

const electronMain = path.resolve(__dirname, '../../dist-electron/main/index.js')
const rendererUrl = 'file:///' + path.resolve(__dirname, '../../dist/index.html').replace(/\\/g, '/')

test.describe('BaxCode project flow', () => {
  let electronApp: Awaited<ReturnType<typeof electron.launch>>
  let testProjectDir: string

  test.beforeAll(async () => {
    testProjectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'baxcode-e2e-project-'))

    electronApp = await electron.launch({
      args: [electronMain],
      env: {
        ...process.env,
        NODE_ENV: 'test',
        ELECTRON_RENDERER_URL: rendererUrl
      }
    })

    // Mock the directory selection dialog to return our temp directory
    await electronApp.evaluate(({ ipcMain }, dir) => {
      const channel = 'project:selectDirectory'
      ipcMain.removeHandler(channel)
      ipcMain.handle(channel, async () => dir)
    }, testProjectDir)
  })

  test.afterAll(async () => {
    await electronApp.close()
    try {
      fs.rmSync(testProjectDir, { recursive: true, force: true })
    } catch {
      // ignore cleanup errors
    }
  })

  test('opens project creation form', async () => {
    const window = await getMainWindow(electronApp)
    await window.waitForLoadState('domcontentloaded')
    await window.waitForTimeout(1000)

    await window.getByTestId('create-project-btn').click()

    await expect(window.getByTestId('project-name-input')).toBeVisible()
    await expect(window.getByTestId('project-path-input')).toBeVisible()
    await expect(window.getByTestId('project-select-dir-btn')).toBeVisible()
    await expect(window.getByTestId('project-submit-btn')).toBeVisible()

    // Close the modal so subsequent tests start clean
    await window.locator('.config-form-overlay').click({ position: { x: 10, y: 10 } })
    await window.waitForTimeout(300)
  })

  test('creates a new project and shows it in the list', async () => {
    const window = await getMainWindow(electronApp)
    await window.waitForLoadState('domcontentloaded')
    await window.waitForTimeout(1000)

    await window.getByTestId('create-project-btn').click()

    const projectName = `E2E Test Project ${Date.now()}`
    await window.getByTestId('project-name-input').fill(projectName)
    await window.getByTestId('project-select-dir-btn').click()
    await window.getByTestId('project-submit-btn').click()

    // Wait for project creation and list update
    await window.waitForTimeout(1500)

    // The project name should appear in the sidebar project list
    const sidebarText = await window.locator('.project-list').textContent()
    expect(sidebarText).toContain(projectName)
  })
})
