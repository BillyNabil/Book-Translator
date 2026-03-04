import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'
import type {
  Book,
  ReadingProgress,
  Bookmark,
  Highlight,
  Note,
  AppSettings,
  Collection,
  GlossaryEntry,
  TranslationCache,
  ReadingSession
} from '../../shared/types'

let db: Database.Database

export function initDb(): void {
  const dbPath = path.join(app.getPath('userData'), 'booktranslator.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  createTables()
  runMigrations()
}

function createTables(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      file_path TEXT NOT NULL,
      file_type TEXT NOT NULL DEFAULT 'pdf',
      storage_mode TEXT NOT NULL DEFAULT 'copy',
      cover_path TEXT,
      page_count INTEGER NOT NULL DEFAULT 0,
      added_at INTEGER NOT NULL,
      last_read_at INTEGER,
      collection_id TEXT,
      tags TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS reading_progress (
      book_id TEXT PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
      current_page INTEGER NOT NULL DEFAULT 1,
      total_pages INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      page INTEGER NOT NULL,
      label TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS highlights (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      page INTEGER NOT NULL,
      text TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT 'yellow',
      rects TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      page INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS collections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#6c63ff',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS glossary_entries (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      target TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS translation_cache (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      page INTEGER NOT NULL,
      source_language TEXT NOT NULL DEFAULT 'English',
      target_language TEXT NOT NULL DEFAULT 'Indonesian',
      original_text TEXT NOT NULL,
      translated_text TEXT NOT NULL,
      model TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(book_id, page, source_language, target_language)
    );

    CREATE TABLE IF NOT EXISTS reading_sessions (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      started_at INTEGER NOT NULL,
      ended_at INTEGER NOT NULL DEFAULT 0,
      pages_read INTEGER NOT NULL DEFAULT 0
    );
  `)
}

function runMigrations(): void {
  const migrations = [
    `ALTER TABLE books ADD COLUMN file_type TEXT NOT NULL DEFAULT 'pdf'`,
    `ALTER TABLE books ADD COLUMN collection_id TEXT`,
    `ALTER TABLE books ADD COLUMN tags TEXT NOT NULL DEFAULT ''`
  ]
  for (const sql of migrations) {
    try { db.exec(sql) } catch { /* column already exists */ }
  }
}

// ─── Books ───────────────────────────────────────────────────────────────────

export function dbAddBook(book: Book): void {
  db.prepare(
    `INSERT OR REPLACE INTO books (id, title, author, file_path, file_type, storage_mode, cover_path, page_count, added_at, last_read_at, collection_id, tags)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    book.id, book.title, book.author, book.filePath, book.fileType,
    book.storageMode, book.coverPath, book.pageCount, book.addedAt,
    book.lastReadAt, book.collectionId, book.tags
  )
}

export function dbRemoveBook(id: string): void {
  db.prepare('DELETE FROM books WHERE id = ?').run(id)
}

export function dbListBooks(): Book[] {
  const rows = db.prepare('SELECT * FROM books ORDER BY added_at DESC').all() as any[]
  return rows.map(rowToBook)
}

export function dbGetBook(id: string): Book | null {
  const row = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as any
  return row ? rowToBook(row) : null
}

export function dbUpdateLastRead(id: string): void {
  db.prepare('UPDATE books SET last_read_at = ? WHERE id = ?').run(Date.now(), id)
}

export function dbUpdateBookMeta(
  id: string, title: string, author: string, pageCount: number, coverPath: string | null
): void {
  db.prepare(
    'UPDATE books SET title = ?, author = ?, page_count = ?, cover_path = ? WHERE id = ?'
  ).run(title, author, pageCount, coverPath, id)
}

export function dbSetBookCollection(bookId: string, collectionId: string | null): void {
  db.prepare('UPDATE books SET collection_id = ? WHERE id = ?').run(collectionId, bookId)
}

export function dbSetBookTags(bookId: string, tags: string): void {
  db.prepare('UPDATE books SET tags = ? WHERE id = ?').run(tags, bookId)
}

// ─── Progress ─────────────────────────────────────────────────────────────────

export function dbGetProgress(bookId: string): ReadingProgress | null {
  const row = db.prepare('SELECT * FROM reading_progress WHERE book_id = ?').get(bookId) as any
  return row ? { bookId: row.book_id, currentPage: row.current_page, totalPages: row.total_pages, updatedAt: row.updated_at } : null
}

export function dbGetAllProgress(): Record<string, ReadingProgress> {
  const rows = db.prepare('SELECT * FROM reading_progress').all() as any[]
  const result: Record<string, ReadingProgress> = {}
  for (const row of rows) {
    result[row.book_id] = { bookId: row.book_id, currentPage: row.current_page, totalPages: row.total_pages, updatedAt: row.updated_at }
  }
  return result
}

export function dbSetProgress(bookId: string, currentPage: number, totalPages: number): void {
  db.prepare(
    `INSERT INTO reading_progress (book_id, current_page, total_pages, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(book_id) DO UPDATE SET current_page = ?, total_pages = ?, updated_at = ?`
  ).run(bookId, currentPage, totalPages, Date.now(), currentPage, totalPages, Date.now())
}

// ─── Bookmarks ─────────────────────────────────────────────────────────────────

export function dbGetBookmarks(bookId: string): Bookmark[] {
  const rows = db.prepare('SELECT * FROM bookmarks WHERE book_id = ? ORDER BY page ASC').all(bookId) as any[]
  return rows.map((r) => ({ id: r.id, bookId: r.book_id, page: r.page, label: r.label, createdAt: r.created_at }))
}

export function dbAddBookmark(bm: Bookmark): void {
  db.prepare('INSERT INTO bookmarks (id, book_id, page, label, created_at) VALUES (?, ?, ?, ?, ?)').run(bm.id, bm.bookId, bm.page, bm.label, bm.createdAt)
}

export function dbRemoveBookmark(id: string): void {
  db.prepare('DELETE FROM bookmarks WHERE id = ?').run(id)
}

// ─── Highlights ────────────────────────────────────────────────────────────────

export function dbGetHighlights(bookId: string): Highlight[] {
  const rows = db.prepare('SELECT * FROM highlights WHERE book_id = ? ORDER BY page ASC').all(bookId) as any[]
  return rows.map((r) => ({ id: r.id, bookId: r.book_id, page: r.page, text: r.text, color: r.color, rects: r.rects, createdAt: r.created_at }))
}

export function dbAddHighlight(hl: Highlight): void {
  db.prepare('INSERT INTO highlights (id, book_id, page, text, color, rects, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(hl.id, hl.bookId, hl.page, hl.text, hl.color, hl.rects, hl.createdAt)
}

export function dbRemoveHighlight(id: string): void {
  db.prepare('DELETE FROM highlights WHERE id = ?').run(id)
}

// ─── Notes ─────────────────────────────────────────────────────────────────────

export function dbGetNotes(bookId: string): Note[] {
  const rows = db.prepare('SELECT * FROM notes WHERE book_id = ? ORDER BY page ASC').all(bookId) as any[]
  return rows.map((r) => ({ id: r.id, bookId: r.book_id, page: r.page, content: r.content, createdAt: r.created_at, updatedAt: r.updated_at }))
}

export function dbAddNote(note: Note): void {
  db.prepare('INSERT INTO notes (id, book_id, page, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(note.id, note.bookId, note.page, note.content, note.createdAt, note.updatedAt)
}

export function dbUpdateNote(id: string, content: string): void {
  db.prepare('UPDATE notes SET content = ?, updated_at = ? WHERE id = ?').run(content, Date.now(), id)
}

export function dbRemoveNote(id: string): void {
  db.prepare('DELETE FROM notes WHERE id = ?').run(id)
}

// ─── Collections ──────────────────────────────────────────────────────────────

export function dbListCollections(): Collection[] {
  const rows = db.prepare('SELECT * FROM collections ORDER BY name ASC').all() as any[]
  return rows.map((r) => ({ id: r.id, name: r.name, color: r.color, createdAt: r.created_at }))
}

export function dbAddCollection(col: Collection): void {
  db.prepare('INSERT INTO collections (id, name, color, created_at) VALUES (?, ?, ?, ?)').run(col.id, col.name, col.color, col.createdAt)
}

export function dbRemoveCollection(id: string): void {
  db.prepare('UPDATE books SET collection_id = NULL WHERE collection_id = ?').run(id)
  db.prepare('DELETE FROM collections WHERE id = ?').run(id)
}

// ─── Glossary ─────────────────────────────────────────────────────────────────

export function dbListGlossary(): GlossaryEntry[] {
  const rows = db.prepare('SELECT * FROM glossary_entries ORDER BY source ASC').all() as any[]
  return rows.map((r) => ({ id: r.id, source: r.source, target: r.target, language: r.language, createdAt: r.created_at }))
}

export function dbAddGlossaryEntry(entry: GlossaryEntry): void {
  db.prepare('INSERT INTO glossary_entries (id, source, target, language, created_at) VALUES (?, ?, ?, ?, ?)').run(entry.id, entry.source, entry.target, entry.language, entry.createdAt)
}

export function dbRemoveGlossaryEntry(id: string): void {
  db.prepare('DELETE FROM glossary_entries WHERE id = ?').run(id)
}

// ─── Translation Cache ────────────────────────────────────────────────────────

export function dbGetTranslationCache(bookId: string, page: number, targetLanguage: string): TranslationCache | null {
  const row = db.prepare('SELECT * FROM translation_cache WHERE book_id = ? AND page = ? AND target_language = ?').get(bookId, page, targetLanguage) as any
  return row ? {
    id: row.id, bookId: row.book_id, page: row.page, sourceLanguage: row.source_language,
    targetLanguage: row.target_language, originalText: row.original_text,
    translatedText: row.translated_text, model: row.model, createdAt: row.created_at
  } : null
}

export function dbSetTranslationCache(cache: TranslationCache): void {
  db.prepare(
    `INSERT OR REPLACE INTO translation_cache (id, book_id, page, source_language, target_language, original_text, translated_text, model, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(cache.id, cache.bookId, cache.page, cache.sourceLanguage, cache.targetLanguage, cache.originalText, cache.translatedText, cache.model, cache.createdAt)
}

export function dbClearTranslationCache(bookId: string): void {
  db.prepare('DELETE FROM translation_cache WHERE book_id = ?').run(bookId)
}

// ─── Reading Sessions ─────────────────────────────────────────────────────────

export function dbStartSession(session: ReadingSession): void {
  db.prepare('INSERT INTO reading_sessions (id, book_id, started_at, ended_at, pages_read) VALUES (?, ?, ?, 0, 0)').run(session.id, session.bookId, session.startedAt)
}

export function dbEndSession(id: string, pagesRead: number): void {
  db.prepare('UPDATE reading_sessions SET ended_at = ?, pages_read = ? WHERE id = ?').run(Date.now(), pagesRead, id)
}

export function dbGetSessions(bookId?: string): ReadingSession[] {
  const query = bookId
    ? 'SELECT * FROM reading_sessions WHERE book_id = ? ORDER BY started_at DESC'
    : 'SELECT * FROM reading_sessions ORDER BY started_at DESC'
  const rows = (bookId ? db.prepare(query).all(bookId) : db.prepare(query).all()) as any[]
  return rows.map((r) => ({ id: r.id, bookId: r.book_id, startedAt: r.started_at, endedAt: r.ended_at, pagesRead: r.pages_read }))
}

export function dbGetStatsOverview(): any {
  const books = dbListBooks()
  const sessions = dbGetSessions()
  const allProgress = dbGetAllProgress()
  const now = Date.now()
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000

  const sessionsThisWeek = sessions.filter((s) => s.startedAt >= weekAgo)
  const pagesThisWeek = sessionsThisWeek.reduce((sum, s) => sum + s.pagesRead, 0)
  const totalPagesRead = sessions.reduce((sum, s) => sum + s.pagesRead, 0)
  const totalReadingTime = sessions.reduce((sum, s) => sum + (s.endedAt > 0 ? s.endedAt - s.startedAt : 0), 0)

  const daySet = new Set<string>()
  for (const s of sessions) {
    if (s.endedAt > 0) daySet.add(new Date(s.startedAt).toDateString())
  }
  let streakDays = 0
  const d = new Date()
  while (daySet.has(d.toDateString())) { streakDays++; d.setDate(d.getDate() - 1) }

  const booksCompleted = Object.values(allProgress).filter((p) => p.totalPages > 0 && p.currentPage >= p.totalPages).length

  const perBookStats = books.map((book) => {
    const bs = sessions.filter((s) => s.bookId === book.id)
    return {
      bookId: book.id, title: book.title,
      pagesRead: bs.reduce((sum, s) => sum + s.pagesRead, 0),
      totalTime: bs.reduce((sum, s) => sum + (s.endedAt > 0 ? s.endedAt - s.startedAt : 0), 0),
      sessions: bs.length, lastRead: book.lastReadAt ?? 0
    }
  })

  return { totalBooks: books.length, totalPagesRead, totalReadingTime, booksCompleted, sessionsThisWeek: sessionsThisWeek.length, pagesThisWeek, streakDays, perBookStats }
}

// ─── Settings ──────────────────────────────────────────────────────────────────

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  defaultStorageMode: 'copy',
  primaryModel: 'translategemma:4b',
  fallbackModel: 'qwen3.5:4b',
  ollamaHost: 'http://localhost:11434',
  fontSize: 16,
  readingWidth: 'normal',
  booksFolder: null,
  ngrokAuthToken: '',
  sourceLanguage: 'English',
  targetLanguage: 'Indonesian',
  readerViewMode: 'single'
}

export function dbGetSettings(): AppSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
  const result = { ...DEFAULT_SETTINGS }
  for (const row of rows) {
    try { result[row.key as keyof AppSettings] = JSON.parse(row.value) as never }
    catch { result[row.key as keyof AppSettings] = row.value as never }
  }
  return result
}

export function dbSetSettings(partial: Partial<AppSettings>): void {
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
  for (const [key, value] of Object.entries(partial)) {
    stmt.run(key, JSON.stringify(value))
  }
}

// ─── Export helpers ─────────────────────────────────────────────────────────────

export function dbExportNotes(bookId: string): Array<{ page: number; content: string; createdAt: number }> {
  return dbGetNotes(bookId).map((n) => ({ page: n.page, content: n.content, createdAt: n.createdAt }))
}

export function dbExportHighlights(bookId: string): Array<{ page: number; text: string; color: string; createdAt: number }> {
  return dbGetHighlights(bookId).map((h) => ({ page: h.page, text: h.text, color: h.color, createdAt: h.createdAt }))
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function rowToBook(row: any): Book {
  return {
    id: row.id, title: row.title, author: row.author, filePath: row.file_path,
    fileType: row.file_type ?? 'pdf', storageMode: row.storage_mode,
    coverPath: row.cover_path, pageCount: row.page_count, addedAt: row.added_at,
    lastReadAt: row.last_read_at, collectionId: row.collection_id ?? null, tags: row.tags ?? ''
  }
}
