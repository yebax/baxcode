import type { ElectronApplication, Page } from '@playwright/test'

export async function getMainWindow(electronApp: ElectronApplication): Promise<Page> {
  const findNonDevTools = async () => {
    const windows = electronApp.windows()
    for (const w of windows) {
      const title = await w.title()
      if (title !== 'DevTools') return w
    }
    return null
  }

  let win = await findNonDevTools()
  if (win) return win

  await electronApp.waitForEvent('window')
  win = await findNonDevTools()
  if (win) return win

  const deadline = Date.now() + 3000
  while (Date.now() < deadline) {
    win = await findNonDevTools()
    if (win) return win
    await new Promise((r) => setTimeout(r, 200))
  }
  return electronApp.windows()[0]
}
