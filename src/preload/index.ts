import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  AppSettings, Book, Bookmark, Highlight, Note,
  OllamaStatus, Collection, GlossaryEntry, TranslationCache, ReadingProgress
} from '../shared/types'

const api = {
  // Books
  addBook: (filePath: string, mode: 'copy' | 'link'): Promise<Book> =>
    ipcRenderer.invoke('books:add', filePath, mode),
  addBooksBatch: (filePaths: string[], mode: 'copy' | 'link'): Promise<Book[]> =>
    ipcRenderer.invoke('books:addBatch', filePaths, mode),
  removeBook: (id: string): Promise<void> => ipcRenderer.invoke('books:remove', id),
  listBooks: (): Promise<(Book & { coverDataUrl: string | null })[]> =>
    ipcRenderer.invoke('books:list'),
  getBookBuffer: (id: string): Promise<ArrayBuffer | null> =>
    ipcRenderer.invoke('books:getBuffer', id),
  getBookFilePath: (id: string): Promise<string | null> =>
    ipcRenderer.invoke('books:getFilePath', id),
  getAllProgress: (): Promise<Record<string, ReadingProgress>> =>
    ipcRenderer.invoke('books:getAllProgress'),
  updateBookMeta: (id: string, title: string, author: string, pageCount: number): Promise<Book> =>
    ipcRenderer.invoke('books:updateMeta', id, title, author, pageCount),
  saveBookCover: (id: string, dataUrl: string): Promise<string | null> =>
    ipcRenderer.invoke('books:saveCover', id, dataUrl),
  setBookCollection: (bookId: string, collectionId: string | null): Promise<void> =>
    ipcRenderer.invoke('books:setCollection', bookId, collectionId),
  setBookTags: (bookId: string, tags: string): Promise<void> =>
    ipcRenderer.invoke('books:setTags', bookId, tags),

  // Dialog
  openFileDialog: (): Promise<string[]> => ipcRenderer.invoke('dialog:openFile'),
  // Keep old name for backward compat
  openPDFDialog: (): Promise<string[]> => ipcRenderer.invoke('dialog:openPDF'),

  // Translation
  translatePage: (text: string): Promise<{ translatedText: string; model: string }> =>
    ipcRenderer.invoke('translate:page', text),
  translateSelection: (
    text: string,
    context: string
  ): Promise<{ translatedText: string; model: string }> =>
    ipcRenderer.invoke('translate:selection', text, context),
  translatePageWithCache: (
    bookId: string, page: number, text: string
  ): Promise<{ translatedText: string; model: string; cached: boolean }> =>
    ipcRenderer.invoke('translate:pageWithCache', bookId, page, text),
  translateStream: (
    text: string, type: 'page' | 'selection', context: string, requestId: string
  ): Promise<void> =>
    ipcRenderer.invoke('translate:stream', text, type, context, requestId),
  onStreamChunk: (cb: (data: { requestId: string; chunk: string; done: boolean }) => void) => {
    const handler = (_e: any, data: any) => cb(data)
    ipcRenderer.on('translate:streamChunk', handler)
    return () => ipcRenderer.removeListener('translate:streamChunk', handler)
  },
  onStreamDone: (cb: (data: { requestId: string; translatedText: string; model: string }) => void) => {
    const handler = (_e: any, data: any) => cb(data)
    ipcRenderer.on('translate:streamDone', handler)
    return () => ipcRenderer.removeListener('translate:streamDone', handler)
  },
  onStreamError: (cb: (data: { requestId: string; error: string }) => void) => {
    const handler = (_e: any, data: any) => cb(data)
    ipcRenderer.on('translate:streamError', handler)
    return () => ipcRenderer.removeListener('translate:streamError', handler)
  },
  checkOllama: (): Promise<OllamaStatus> => ipcRenderer.invoke('translate:checkOllama'),
  getOllamaModels: (): Promise<string[]> => ipcRenderer.invoke('translate:getModels'),
  getModelGpuInfo: (): Promise<
    Array<{ name: string; size: number; sizeVram: number; gpuPercent: number; running: boolean }>
  > => ipcRenderer.invoke('translate:gpuInfo'),

  // Translation cache
  getCachedTranslation: (bookId: string, page: number, targetLanguage: string): Promise<TranslationCache | null> =>
    ipcRenderer.invoke('cache:get', bookId, page, targetLanguage),
  setCachedTranslation: (
    bookId: string, page: number, sourceLanguage: string,
    targetLanguage: string, originalText: string, translatedText: string, model: string
  ): Promise<void> =>
    ipcRenderer.invoke('cache:set', bookId, page, sourceLanguage, targetLanguage, originalText, translatedText, model),
  clearTranslationCache: (bookId: string): Promise<void> =>
    ipcRenderer.invoke('cache:clear', bookId),

  // Reader - Progress
  getProgress: (bookId: string) => ipcRenderer.invoke('reader:getProgress', bookId),
  setProgress: (bookId: string, page: number, totalPages: number) =>
    ipcRenderer.invoke('reader:setProgress', bookId, page, totalPages),

  // Reader - Bookmarks
  getBookmarks: (bookId: string): Promise<Bookmark[]> =>
    ipcRenderer.invoke('reader:getBookmarks', bookId),
  addBookmark: (bookId: string, page: number, label: string): Promise<Bookmark> =>
    ipcRenderer.invoke('reader:addBookmark', bookId, page, label),
  removeBookmark: (id: string): Promise<void> => ipcRenderer.invoke('reader:removeBookmark', id),

  // Reader - Highlights
  getHighlights: (bookId: string): Promise<Highlight[]> =>
    ipcRenderer.invoke('reader:getHighlights', bookId),
  addHighlight: (highlight: Omit<Highlight, 'id' | 'createdAt'>): Promise<Highlight> =>
    ipcRenderer.invoke('reader:addHighlight', highlight),
  removeHighlight: (id: string): Promise<void> => ipcRenderer.invoke('reader:removeHighlight', id),

  // Reader - Notes
  getNotes: (bookId: string): Promise<Note[]> => ipcRenderer.invoke('reader:getNotes', bookId),
  addNote: (bookId: string, page: number, content: string): Promise<Note> =>
    ipcRenderer.invoke('reader:addNote', bookId, page, content),
  updateNote: (id: string, content: string): Promise<void> =>
    ipcRenderer.invoke('reader:updateNote', id, content),
  removeNote: (id: string): Promise<void> => ipcRenderer.invoke('reader:removeNote', id),

  // Collections
  listCollections: (): Promise<Collection[]> => ipcRenderer.invoke('collections:list'),
  createCollection: (name: string, color: string): Promise<Collection> =>
    ipcRenderer.invoke('collections:create', name, color),
  removeCollection: (id: string): Promise<void> => ipcRenderer.invoke('collections:remove', id),

  // Glossary
  listGlossary: (): Promise<GlossaryEntry[]> => ipcRenderer.invoke('glossary:list'),
  addGlossaryEntry: (source: string, target: string, language: string): Promise<GlossaryEntry> =>
    ipcRenderer.invoke('glossary:add', source, target, language),
  removeGlossaryEntry: (id: string): Promise<void> => ipcRenderer.invoke('glossary:remove', id),

  // Stats / Reading sessions
  startReadingSession: (bookId: string): Promise<string> =>
    ipcRenderer.invoke('stats:startSession', bookId),
  endReadingSession: (sessionId: string, pagesRead: number): Promise<void> =>
    ipcRenderer.invoke('stats:endSession', sessionId, pagesRead),
  getStatsOverview: (): Promise<any> => ipcRenderer.invoke('stats:getOverview'),

  // Export
  exportNotes: (bookId: string, format: 'markdown' | 'json'): Promise<string | null> =>
    ipcRenderer.invoke('export:notes', bookId, format),
  exportHighlights: (bookId: string, format: 'markdown' | 'json'): Promise<string | null> =>
    ipcRenderer.invoke('export:highlights', bookId, format),

  // Settings
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  setSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:set', partial),

  // Window controls
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  maximizeWindow: () => ipcRenderer.send('window:maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  toggleFullscreen: (): Promise<boolean> => ipcRenderer.invoke('window:toggleFullscreen'),

  // Mobile server
  getServerInfo: (): Promise<{ ip: string; port: number; url: string }> =>
    ipcRenderer.invoke('server:getInfo'),
  startNgrok: (
    authToken: string
  ): Promise<{ connected: boolean; url: string | null; error?: string }> =>
    ipcRenderer.invoke('server:ngrokStart', authToken),
  stopNgrok: (): Promise<void> => ipcRenderer.invoke('server:ngrokStop'),
  getNgrokStatus: (): Promise<{ connected: boolean; url: string | null; error?: string }> =>
    ipcRenderer.invoke('server:ngrokStatus'),

  // GPU
  restartOllamaGpu: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ollama:restartGpu')
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore - Electron polyfill
  window.electron = electronAPI
  // @ts-ignore - Electron polyfill
  window.api = api
}
