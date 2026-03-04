export interface Book {
  id: string
  title: string
  author: string
  filePath: string
  fileType: 'pdf' | 'epub'
  storageMode: 'copy' | 'link'
  coverPath: string | null
  pageCount: number
  addedAt: number
  lastReadAt: number | null
  collectionId: string | null
  tags: string
}

export interface ReadingProgress {
  bookId: string
  currentPage: number
  totalPages: number
  updatedAt: number
}

export interface Bookmark {
  id: string
  bookId: string
  page: number
  label: string
  createdAt: number
}

export interface Highlight {
  id: string
  bookId: string
  page: number
  text: string
  color: 'yellow' | 'green' | 'pink' | 'blue'
  rects: string
  createdAt: number
}

export interface Note {
  id: string
  bookId: string
  page: number
  content: string
  createdAt: number
  updatedAt: number
}

export interface Collection {
  id: string
  name: string
  color: string
  createdAt: number
}

export interface GlossaryEntry {
  id: string
  source: string
  target: string
  language: string
  createdAt: number
}

export interface TranslationCache {
  id: string
  bookId: string
  page: number
  sourceLanguage: string
  targetLanguage: string
  originalText: string
  translatedText: string
  model: string
  createdAt: number
}

export interface ReadingSession {
  id: string
  bookId: string
  startedAt: number
  endedAt: number
  pagesRead: number
}

export interface AppSettings {
  theme: 'dark' | 'light' | 'system'
  defaultStorageMode: 'copy' | 'link'
  primaryModel: string
  fallbackModel: string
  ollamaHost: string
  fontSize: number
  readingWidth: 'normal' | 'wide' | 'full'
  booksFolder: string | null
  ngrokAuthToken: string
  sourceLanguage: string
  targetLanguage: string
  readerViewMode: 'single' | 'continuous' | 'dual'
}

export interface TranslateResult {
  translatedText: string
  originalText: string
  model: string
}

export interface OllamaStatus {
  available: boolean
  models: string[]
  error?: string
}

export interface StatsOverview {
  totalBooks: number
  totalPagesRead: number
  totalReadingTime: number
  booksCompleted: number
  sessionsThisWeek: number
  pagesThisWeek: number
  streakDays: number
  perBookStats: Array<{
    bookId: string
    title: string
    pagesRead: number
    totalTime: number
    sessions: number
    lastRead: number
  }>
}

export type IpcChannels = {
  // Books
  'books:add': { path: string; mode: 'copy' | 'link' }
  'books:remove': { id: string }
  'books:list': void
  'books:getBuffer': { id: string }
  'books:getAllProgress': void
  'books:getFilePath': { id: string }
  // Translate
  'translate:page': { text: string }
  'translate:selection': { text: string; context: string }
  'translate:stream': { text: string; type: 'page' | 'selection'; context?: string }
  'translate:checkOllama': void
  'translate:getModels': void
  // Reader
  'reader:getProgress': { bookId: string }
  'reader:setProgress': { bookId: string; page: number; totalPages: number }
  'reader:getBookmarks': { bookId: string }
  'reader:addBookmark': { bookId: string; page: number; label: string }
  'reader:removeBookmark': { id: string }
  'reader:getHighlights': { bookId: string }
  'reader:addHighlight': Omit<Highlight, 'id' | 'createdAt'>
  'reader:removeHighlight': { id: string }
  'reader:getNotes': { bookId: string }
  'reader:addNote': { bookId: string; page: number; content: string }
  'reader:updateNote': { id: string; content: string }
  'reader:removeNote': { id: string }
  // Settings
  'settings:get': void
  'settings:set': Partial<AppSettings>
  // Dialog
  'dialog:openFile': void
  // Collections
  'collections:list': void
  'collections:create': { name: string; color: string }
  'collections:remove': { id: string }
  'collections:setBook': { bookId: string; collectionId: string | null }
  // Glossary
  'glossary:list': void
  'glossary:add': { source: string; target: string; language: string }
  'glossary:remove': { id: string }
  // Translation cache
  'cache:get': { bookId: string; page: number; targetLanguage: string }
  'cache:set': TranslationCache
  'cache:clear': { bookId: string }
  // Stats
  'stats:startSession': { bookId: string }
  'stats:endSession': { sessionId: string; pagesRead: number }
  'stats:getOverview': void
  // Export
  'export:notes': { bookId: string; format: 'markdown' | 'json' }
  'export:highlights': { bookId: string; format: 'markdown' | 'json' }
  // Window
  'window:toggleFullscreen': void
}
