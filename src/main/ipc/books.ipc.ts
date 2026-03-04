import { ipcMain } from 'electron'
import {
  addBook, addBooksParallel, removeBook, getFileBuffer, getBookFilePath,
  saveCover, getCoverDataUrl, exportToMarkdown, exportToJson
} from '../services/book.service'
import {
  dbListBooks, dbGetBook, dbUpdateBookMeta, dbUpdateLastRead,
  dbGetAllProgress, dbSetBookCollection, dbSetBookTags,
  dbExportNotes, dbExportHighlights
} from '../services/db.service'

export function registerBooksIpc(): void {
  ipcMain.handle('books:add', (_e, filePath: string, mode: 'copy' | 'link') => {
    return addBook(filePath, mode)
  })

  ipcMain.handle('books:addBatch', async (_e, filePaths: string[], mode: 'copy' | 'link') => {
    return addBooksParallel(filePaths, mode)
  })

  ipcMain.handle('books:remove', (_e, id: string) => {
    removeBook(id)
  })

  ipcMain.handle('books:list', () => {
    const books = dbListBooks()
    return books.map((book) => {
      const cover = book.coverPath ? getCoverDataUrl(book.coverPath) : null
      return { ...book, coverDataUrl: cover }
    })
  })

  ipcMain.handle('books:getBuffer', (_e, id: string) => {
    const buf = getFileBuffer(id)
    if (!buf) return null
    dbUpdateLastRead(id)
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  })

  ipcMain.handle('books:getFilePath', (_e, id: string) => {
    return getBookFilePath(id)
  })

  ipcMain.handle('books:getAllProgress', () => {
    return dbGetAllProgress()
  })

  ipcMain.handle('books:updateMeta', (_e, id: string, title: string, author: string, pageCount: number) => {
    dbUpdateBookMeta(id, title, author, pageCount, null)
    return dbGetBook(id)
  })

  ipcMain.handle('books:saveCover', (_e, id: string, dataUrl: string) => {
    const coverPath = saveCover(id, dataUrl)
    const book = dbGetBook(id)
    dbUpdateBookMeta(id, book?.title ?? '', book?.author ?? '', book?.pageCount ?? 0, coverPath)
    return getCoverDataUrl(coverPath)
  })

  ipcMain.handle('books:setCollection', (_e, bookId: string, collectionId: string | null) => {
    dbSetBookCollection(bookId, collectionId)
  })

  ipcMain.handle('books:setTags', (_e, bookId: string, tags: string) => {
    dbSetBookTags(bookId, tags)
  })

  // Export
  ipcMain.handle('export:notes', (_e, bookId: string, format: 'markdown' | 'json') => {
    const book = dbGetBook(bookId)
    if (!book) return null
    const notes = dbExportNotes(bookId)
    if (format === 'markdown') return exportToMarkdown(book.title, notes, 'notes')
    return exportToJson(book.title, notes, 'notes')
  })

  ipcMain.handle('export:highlights', (_e, bookId: string, format: 'markdown' | 'json') => {
    const book = dbGetBook(bookId)
    if (!book) return null
    const highlights = dbExportHighlights(bookId)
    if (format === 'markdown') return exportToMarkdown(book.title, highlights, 'highlights')
    return exportToJson(book.title, highlights, 'highlights')
  })
}
