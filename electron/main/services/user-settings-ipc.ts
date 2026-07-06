import { ipcMain } from 'electron'
import { userSettingsService } from './user-settings'

export function registerUserSettingsIPC(): void {
  ipcMain.handle('user-settings:getAll', () => {
    return userSettingsService.getAll()
  })

  ipcMain.handle('user-settings:get', (_, key: string) => {
    return userSettingsService.get(key as any)
  })

  ipcMain.handle('user-settings:set', (_, key: string, value: any) => {
    userSettingsService.set(key as any, value)
  })
}
