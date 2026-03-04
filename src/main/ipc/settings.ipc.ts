import { ipcMain } from 'electron'
import { spawn, execSync } from 'child_process'
import { dbGetSettings, dbSetSettings } from '../services/db.service'
import type { AppSettings } from '../../shared/types'

export function registerSettingsIpc(): void {
  ipcMain.handle('settings:get', () => dbGetSettings())

  ipcMain.handle('settings:set', (_e, partial: Partial<AppSettings>) => {
    dbSetSettings(partial)
    return dbGetSettings()
  })

  ipcMain.handle('ollama:restartGpu', async () => {
    try {
      try { execSync('taskkill /F /IM ollama.exe', { stdio: 'ignore' }) } catch { /* not running */ }
      await new Promise((r) => setTimeout(r, 1200))
      const child = spawn('ollama', ['serve'], {
        detached: true, stdio: 'ignore',
        env: { ...process.env, CUDA_VISIBLE_DEVICES: '0', OLLAMA_NUM_GPU: '99' }
      })
      child.unref()
      return { ok: true }
    } catch (err: any) {
      return { ok: false, error: err.message }
    }
  })
}
