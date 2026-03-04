import { app, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { initDb } from './services/db.service'
import { openFileDialog } from './services/book.service'
import { registerBooksIpc } from './ipc/books.ipc'
import { registerTranslateIpc } from './ipc/translate.ipc'
import { registerReaderIpc } from './ipc/reader.ipc'
import { registerSettingsIpc } from './ipc/settings.ipc'
import { startMobileServer, stopMobileServer, getServerInfo } from './server/mobile.server'
import { startNgrokTunnel, stopNgrokTunnel, getNgrokStatus } from './services/ngrok.service'

function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    frame: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0F0F10',
      symbolColor: '#F2F2F2',
      height: 38
    },
    backgroundColor: '#0F0F10',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
      // webSecurity removed — all external calls go through IPC
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.booktranslator')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  initDb()
  startMobileServer()

  registerBooksIpc()
  registerTranslateIpc()
  registerReaderIpc()
  registerSettingsIpc()

  // Dialog — open books (PDF + EPUB)
  ipcMain.handle('dialog:openFile', async () => {
    return openFileDialog()
  })
  // Keep old channel name for backward compat
  ipcMain.handle('dialog:openPDF', async () => {
    return openFileDialog()
  })

  // Mobile server
  ipcMain.handle('server:getInfo', () => {
    return getServerInfo()
  })

  ipcMain.handle('server:ngrokStart', async (_e, authToken: string) => {
    return startNgrokTunnel(authToken)
  })

  ipcMain.handle('server:ngrokStop', async () => {
    await stopNgrokTunnel()
  })

  ipcMain.handle('server:ngrokStatus', () => {
    return getNgrokStatus()
  })

  // Window controls
  ipcMain.on('window:minimize', () => {
    BrowserWindow.getFocusedWindow()?.minimize()
  })
  ipcMain.on('window:maximize', () => {
    const win = BrowserWindow.getFocusedWindow()
    if (win?.isMaximized()) win.unmaximize()
    else win?.maximize()
  })
  ipcMain.on('window:close', () => {
    BrowserWindow.getFocusedWindow()?.close()
  })

  // Fullscreen toggle (#15)
  ipcMain.handle('window:toggleFullscreen', () => {
    const win = BrowserWindow.getFocusedWindow()
    if (!win) return false
    win.setFullScreen(!win.isFullScreen())
    return win.isFullScreen()
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  stopMobileServer()
  if (process.platform !== 'darwin') app.quit()
})
