import { app, dialog } from 'electron'
import path from 'path'
import fs from 'fs'
import { v4 as uuidv4 } from 'uuid'
import type { Book } from '../../shared/types'
import { dbAddBook, dbRemoveBook, dbGetBook, dbGetSettings } from './db.service'

function getBooksFolder(): string {
  const settings = dbGetSettings()
  const folder = settings.booksFolder ?? path.join(app.getPath('userData'), 'books')
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true })
  return folder
}

function detectFileType(filePath: string): 'pdf' | 'epub' {
  const ext = path.extname(filePath).toLowerCase()
  if (ext === '.epub') return 'epub'
  return 'pdf'
}

export function addBook(filePath: string, mode: 'copy' | 'link'): Book {
  let finalPath = filePath
  const fileType = detectFileType(filePath)

  if (mode === 'copy') {
    const booksFolder = getBooksFolder()
    const ext = path.extname(filePath)
    const fileName = `${uuidv4()}${ext}`
    finalPath = path.join(booksFolder, fileName)
    fs.copyFileSync(filePath, finalPath)
  }

  const rawName = path.basename(filePath, path.extname(filePath))
  const title = rawName.replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim()

  const book: Book = {
    id: uuidv4(),
    title,
    author: '',
    filePath: finalPath,
    fileType,
    storageMode: mode,
    coverPath: null,
    pageCount: 0,
    addedAt: Date.now(),
    lastReadAt: null,
    collectionId: null,
    tags: ''
  }

  dbAddBook(book)
  return book
}

// Parallel batch add: add multiple books concurrently
export async function addBooksParallel(filePaths: string[], mode: 'copy' | 'link'): Promise<Book[]> {
  const results = await Promise.all(
    filePaths.map(async (fp) => {
      try {
        return addBook(fp, mode)
      } catch (err) {
        console.error(`Failed to add book: ${fp}`, err)
        return null
      }
    })
  )
  return results.filter((b): b is Book => b !== null)
}

export function removeBook(id: string): void {
  const book = dbGetBook(id)
  if (!book) return

  if (book.storageMode === 'copy' && fs.existsSync(book.filePath)) {
    try { fs.unlinkSync(book.filePath) } catch { /* ignore */ }
  }

  if (book.coverPath && fs.existsSync(book.coverPath)) {
    try { fs.unlinkSync(book.coverPath) } catch { /* ignore */ }
  }

  dbRemoveBook(id)
}

export async function openFileDialog(): Promise<string[]> {
  const result = await dialog.showOpenDialog({
    title: 'Select Book(s)',
    filters: [
      { name: 'Books', extensions: ['pdf', 'epub'] },
      { name: 'PDF Files', extensions: ['pdf'] },
      { name: 'EPUB Files', extensions: ['epub'] }
    ],
    properties: ['openFile', 'multiSelections']
  })
  return result.filePaths
}

export function getFileBuffer(id: string): Buffer | null {
  const book = dbGetBook(id)
  if (!book) return null
  if (!fs.existsSync(book.filePath)) return null
  return fs.readFileSync(book.filePath)
}

export function getBookFilePath(id: string): string | null {
  const book = dbGetBook(id)
  if (!book) return null
  if (!fs.existsSync(book.filePath)) return null
  return book.filePath
}

export function saveCover(bookId: string, dataUrl: string): string {
  const coversFolder = path.join(app.getPath('userData'), 'covers')
  if (!fs.existsSync(coversFolder)) fs.mkdirSync(coversFolder, { recursive: true })

  const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '')
  const coverPath = path.join(coversFolder, `${bookId}.jpg`)
  fs.writeFileSync(coverPath, Buffer.from(base64, 'base64'))
  return coverPath
}

export function getCoverDataUrl(coverPath: string): string | null {
  if (!coverPath || !fs.existsSync(coverPath)) return null
  const data = fs.readFileSync(coverPath)
  return `data:image/jpeg;base64,${data.toString('base64')}`
}

// Export notes to markdown or JSON
export function exportToMarkdown(
  bookTitle: string,
  items: Array<{ page: number; text?: string; content?: string; color?: string; createdAt: number }>,
  type: 'notes' | 'highlights'
): string {
  let md = `# ${type === 'notes' ? 'Notes' : 'Highlights'} — ${bookTitle}\n\n`
  md += `Exported on ${new Date().toLocaleDateString()}\n\n---\n\n`

  for (const item of items) {
    md += `## Page ${item.page}\n\n`
    if (type === 'highlights') {
      md += `> ${item.text ?? ''}\n\n`
      if (item.color) md += `*Color: ${item.color}*\n\n`
    } else {
      md += `${item.content ?? ''}\n\n`
    }
    md += `*${new Date(item.createdAt).toLocaleString()}*\n\n---\n\n`
  }
  return md
}

export function exportToJson(
  bookTitle: string,
  items: Array<any>,
  type: 'notes' | 'highlights'
): string {
  return JSON.stringify({ bookTitle, type, exportedAt: new Date().toISOString(), items }, null, 2)
}
