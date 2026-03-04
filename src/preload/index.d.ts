import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  AppSettings, Book, Bookmark, Highlight, Note,
  OllamaStatus, Collection, GlossaryEntry, TranslationCache, ReadingProgress
} from '../shared/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      // Books
      addBook: (filePath: string, mode: 'copy' | 'link') => Promise<Book>
      addBooksBatch: (filePaths: string[], mode: 'copy' | 'link') => Promise<Book[]>
      removeBook: (id: string) => Promise<void>
      listBooks: () => Promise<(Book & { coverDataUrl: string | null })[]>
      getBookBuffer: (id: string) => Promise<ArrayBuffer | null>
      getBookFilePath: (id: string) => Promise<string | null>
      getAllProgress: () => Promise<Record<string, ReadingProgress>>
      updateBookMeta: (id: string, title: string, author: string, pageCount: number) => Promise<Book>
      saveBookCover: (id: string, dataUrl: string) => Promise<string | null>
      setBookCollection: (bookId: string, collectionId: string | null) => Promise<void>
      setBookTags: (bookId: string, tags: string) => Promise<void>

      // Dialog
      openFileDialog: () => Promise<string[]>
      openPDFDialog: () => Promise<string[]>

      // Translation
      translatePage: (text: string) => Promise<{ translatedText: string; model: string }>
      translateSelection: (text: string, context: string) => Promise<{ translatedText: string; model: string }>
      translatePageWithCache: (bookId: string, page: number, text: string) => Promise<{ translatedText: string; model: string; cached: boolean }>
      translateStream: (text: string, type: 'page' | 'selection', context: string, requestId: string) => Promise<void>
      onStreamChunk: (cb: (data: { requestId: string; chunk: string; done: boolean }) => void) => () => void
      onStreamDone: (cb: (data: { requestId: string; translatedText: string; model: string }) => void) => () => void
      onStreamError: (cb: (data: { requestId: string; error: string }) => void) => () => void
      checkOllama: () => Promise<OllamaStatus>
      getOllamaModels: () => Promise<string[]>
      getModelGpuInfo: () => Promise<Array<{ name: string; size: number; sizeVram: number; gpuPercent: number; running: boolean }>>

      // Translation cache
      getCachedTranslation: (bookId: string, page: number, targetLanguage: string) => Promise<TranslationCache | null>
      setCachedTranslation: (bookId: string, page: number, sourceLanguage: string, targetLanguage: string, originalText: string, translatedText: string, model: string) => Promise<void>
      clearTranslationCache: (bookId: string) => Promise<void>

      // Reader - Progress
      getProgress: (bookId: string) => Promise<ReadingProgress | null>
      setProgress: (bookId: string, page: number, totalPages: number) => Promise<void>

      // Reader - Bookmarks
      getBookmarks: (bookId: string) => Promise<Bookmark[]>
      addBookmark: (bookId: string, page: number, label: string) => Promise<Bookmark>
      removeBookmark: (id: string) => Promise<void>

      // Reader - Highlights
      getHighlights: (bookId: string) => Promise<Highlight[]>
      addHighlight: (highlight: Omit<Highlight, 'id' | 'createdAt'>) => Promise<Highlight>
      removeHighlight: (id: string) => Promise<void>

      // Reader - Notes
      getNotes: (bookId: string) => Promise<Note[]>
      addNote: (bookId: string, page: number, content: string) => Promise<Note>
      updateNote: (id: string, content: string) => Promise<void>
      removeNote: (id: string) => Promise<void>

      // Collections
      listCollections: () => Promise<Collection[]>
      createCollection: (name: string, color: string) => Promise<Collection>
      removeCollection: (id: string) => Promise<void>

      // Glossary
      listGlossary: () => Promise<GlossaryEntry[]>
      addGlossaryEntry: (source: string, target: string, language: string) => Promise<GlossaryEntry>
      removeGlossaryEntry: (id: string) => Promise<void>

      // Stats
      startReadingSession: (bookId: string) => Promise<string>
      endReadingSession: (sessionId: string, pagesRead: number) => Promise<void>
      getStatsOverview: () => Promise<any>

      // Export
      exportNotes: (bookId: string, format: 'markdown' | 'json') => Promise<string | null>
      exportHighlights: (bookId: string, format: 'markdown' | 'json') => Promise<string | null>

      // Settings
      getSettings: () => Promise<AppSettings>
      setSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>

      // Window
      minimizeWindow: () => void
      maximizeWindow: () => void
      closeWindow: () => void
      toggleFullscreen: () => Promise<boolean>

      // Mobile server
      getServerInfo: () => Promise<{ ip: string; port: number; url: string }>
      startNgrok: (authToken: string) => Promise<{ connected: boolean; url: string | null; error?: string }>
      stopNgrok: () => Promise<void>
      getNgrokStatus: () => Promise<{ connected: boolean; url: string | null; error?: string }>

      // GPU
      restartOllamaGpu: () => Promise<{ ok: boolean; error?: string }>
    }
  }
}
