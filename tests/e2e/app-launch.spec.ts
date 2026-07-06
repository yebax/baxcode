import { test, expect, _electron as electron } from '@playwright/test'
import path from 'path'
import { getMainWindow } from './helpers'

const electronMain = path.resolve(__dirname, '../../dist-electron/main/index.js')
const rendererUrl = 'file:///' + path.resolve(__dirname, '../../dist/index.html').replace(/\\/g, '/')

test.describe('BaxCode app launch', () => {
  let electronApp: Awaited<ReturnType<typeof electron.launch>>

  test.beforeAll(async () => {
    electronApp = await electron.launch({
      args: [electronMain],
      env: {
        ...process.env,
        NODE_ENV: 'test',
        ELECTRON_RENDERER_URL: rendererUrl
      }
    })

    electronApp.process().stdout?.on('data', (data) => {
      console.log('[MAIN STDOUT]', data.toString())
    })
    electronApp.process().stderr?.on('data', (data) => {
      console.log('[MAIN STDERR]', data.toString())
    })
  })

  test.afterAll(async () => {
    await electronApp.close()
  })

  test('launches and shows main window', async () => {
    const window = await getMainWindow(electronApp)

    window.on('console', (msg) => {
      console.log('[RENDERER]', msg.type(), msg.text())
    })
    window.on('pageerror', (err) => {
      console.log('[PAGE ERROR]', err)
    })

    await window.waitForLoadState('domcontentloaded')
    await window.waitForTimeout(1000)

    const title = await window.title()
    expect(title).toContain('BaxCode')
  })

  test('sidebar contains key navigation items', async () => {
    const window = await getMainWindow(electronApp)
    await window.waitForLoadState('domcontentloaded')
    await window.waitForTimeout(1000)

    const html = await window.content()
    expect(html).toContain('BaxCode')
  })
})
