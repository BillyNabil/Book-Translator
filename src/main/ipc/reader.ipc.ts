import { ipcMain } from 'electron'
import { v4 as uuidv4 } from 'uuid'
import {
  dbGetProgress, dbSetProgress,
  dbGetBookmarks, dbAddBookmark, dbRemoveBookmark,
  dbGetHighlights, dbAddHighlight, dbRemoveHighlight,
  dbGetNotes, dbAddNote, dbUpdateNote, dbRemoveNote,
  dbListCollections, dbAddCollection, dbRemoveCollection,
  dbListGlossary, dbAddGlossaryEntry, dbRemoveGlossaryEntry,
  dbStartSession, dbEndSession, dbGetStatsOverview
} from '../services/db.service'
import type { Bookmark, Highlight, Note, Collection, GlossaryEntry, ReadingSession } from '../../shared/types'

export function registerReaderIpc(): void {
  // Progress
  ipcMain.handle('reader:getProgress', (_e, bookId: string) => dbGetProgress(bookId))
  ipcMain.handle('reader:setProgress', (_e, bookId: string, page: number, totalPages: number) => {
    dbSetProgress(bookId, page, totalPages)
  })

  // Bookmarks
  ipcMain.handle('reader:getBookmarks', (_e, bookId: string) => dbGetBookmarks(bookId))
  ipcMain.handle('reader:addBookmark', (_e, bookId: string, page: number, label: string) => {
    const bm: Bookmark = { id: uuidv4(), bookId, page, label, createdAt: Date.now() }
    dbAddBookmark(bm)
    return bm
  })
  ipcMain.handle('reader:removeBookmark', (_e, id: string) => dbRemoveBookmark(id))

  // Highlights
  ipcMain.handle('reader:getHighlights', (_e, bookId: string) => dbGetHighlights(bookId))
  ipcMain.handle('reader:addHighlight', (_e, highlight: Omit<Highlight, 'id' | 'createdAt'>) => {
    const hl: Highlight = { ...highlight, id: uuidv4(), createdAt: Date.now() }
    dbAddHighlight(hl)
    return hl
  })
  ipcMain.handle('reader:removeHighlight', (_e, id: string) => dbRemoveHighlight(id))

  // Notes
  ipcMain.handle('reader:getNotes', (_e, bookId: string) => dbGetNotes(bookId))
  ipcMain.handle('reader:addNote', (_e, bookId: string, page: number, content: string) => {
    const note: Note = { id: uuidv4(), bookId, page, content, createdAt: Date.now(), updatedAt: Date.now() }
    dbAddNote(note)
    return note
  })
  ipcMain.handle('reader:updateNote', (_e, id: string, content: string) => dbUpdateNote(id, content))
  ipcMain.handle('reader:removeNote', (_e, id: string) => dbRemoveNote(id))

  // Collections
  ipcMain.handle('collections:list', () => dbListCollections())
  ipcMain.handle('collections:create', (_e, name: string, color: string) => {
    const col: Collection = { id: uuidv4(), name, color, createdAt: Date.now() }
    dbAddCollection(col)
    return col
  })
  ipcMain.handle('collections:remove', (_e, id: string) => dbRemoveCollection(id))

  // Glossary
  ipcMain.handle('glossary:list', () => dbListGlossary())
  ipcMain.handle('glossary:add', (_e, source: string, target: string, language: string) => {
    const entry: GlossaryEntry = { id: uuidv4(), source, target, language, createdAt: Date.now() }
    dbAddGlossaryEntry(entry)
    return entry
  })
  ipcMain.handle('glossary:remove', (_e, id: string) => dbRemoveGlossaryEntry(id))

  // Reading sessions
  ipcMain.handle('stats:startSession', (_e, bookId: string) => {
    const session: ReadingSession = { id: uuidv4(), bookId, startedAt: Date.now(), endedAt: 0, pagesRead: 0 }
    dbStartSession(session)
    return session.id
  })
  ipcMain.handle('stats:endSession', (_e, sessionId: string, pagesRead: number) => {
    dbEndSession(sessionId, pagesRead)
  })
  ipcMain.handle('stats:getOverview', () => dbGetStatsOverview())
}
