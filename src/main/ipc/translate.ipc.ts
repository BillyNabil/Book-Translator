import { ipcMain } from 'electron'
import {
  translateText, translateTextStreamIpc,
  checkOllama, getOllamaModels, getModelGpuInfo
} from '../services/translate.service'
import {
  dbGetTranslationCache, dbSetTranslationCache, dbClearTranslationCache, dbGetSettings
} from '../services/db.service'
import { v4 as uuidv4 } from 'uuid'

export function registerTranslateIpc(): void {
  ipcMain.handle('translate:page', async (_e, text: string) => {
    return translateText(text, '', 'page')
  })

  ipcMain.handle('translate:selection', async (_e, text: string, context: string) => {
    return translateText(text, context, 'selection')
  })

  // Streaming translation via IPC events
  ipcMain.handle('translate:stream', async (_e, text: string, type: 'page' | 'selection', context: string = '', requestId: string) => {
    await translateTextStreamIpc(text, context, type, requestId)
  })

  ipcMain.handle('translate:checkOllama', async () => {
    return checkOllama()
  })

  ipcMain.handle('translate:getModels', async () => {
    return getOllamaModels()
  })

  ipcMain.handle('translate:gpuInfo', async () => {
    return getModelGpuInfo()
  })

  // Translation cache
  ipcMain.handle('cache:get', (_e, bookId: string, page: number, targetLanguage: string) => {
    return dbGetTranslationCache(bookId, page, targetLanguage)
  })

  ipcMain.handle('cache:set', (_e, bookId: string, page: number, sourceLanguage: string, targetLanguage: string, originalText: string, translatedText: string, model: string) => {
    dbSetTranslationCache({
      id: uuidv4(), bookId, page, sourceLanguage, targetLanguage,
      originalText, translatedText, model, createdAt: Date.now()
    })
  })

  ipcMain.handle('cache:clear', (_e, bookId: string) => {
    dbClearTranslationCache(bookId)
  })

  // Translate with cache check
  ipcMain.handle('translate:pageWithCache', async (_e, bookId: string, page: number, text: string) => {
    const settings = dbGetSettings()
    const cached = dbGetTranslationCache(bookId, page, settings.targetLanguage)
    if (cached) {
      return { translatedText: cached.translatedText, model: cached.model, cached: true }
    }
    const result = await translateText(text, '', 'page')
    dbSetTranslationCache({
      id: uuidv4(), bookId, page,
      sourceLanguage: settings.sourceLanguage,
      targetLanguage: settings.targetLanguage,
      originalText: text,
      translatedText: result.translatedText,
      model: result.model, createdAt: Date.now()
    })
    return { ...result, cached: false }
  })
}
