import { useState, useEffect, useRef } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import { MoreHorizontal, Trash2, Clock, Image, Pencil } from 'lucide-react'
import { motion } from 'framer-motion'
import type { Book } from '@shared/types'
import { cn } from '../../utils/cn'
import { useLibraryStore } from '../../stores/library.store'
import { CoverPickerModal } from './CoverPickerModal'

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString()

type BookWithCover = Book & { coverDataUrl: string | null }

interface BookCardProps {
  book: BookWithCover
  onClick: () => void
  progress?: number
}

function formatRelativeTime(ts: number | null): string {
  if (!ts) return 'Never read'
  const diff = Date.now() - ts
  const days = Math.floor(diff / 86400000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  if (days < 30) return `${Math.floor(days / 7)}w ago`
  return `${Math.floor(days / 30)}mo ago`
}

export function BookCard({ book, onClick, progress = 0 }: BookCardProps) {
  const { updateCover, updateMeta, removeBook } = useLibraryStore()
  const [coverLoaded, setCoverLoaded] = useState(!!book.coverDataUrl)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [coverPickerOpen, setCoverPickerOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const renameInputRef = useRef<HTMLInputElement>(null)

  // Load buffer for cover extraction if no cover yet
  useEffect(() => {
    if (coverLoaded || book.coverDataUrl) return
    async function loadCover() {
      const buf = await window.api.getBookBuffer(book.id)
      if (buf) setBuffer(buf)
    }
    loadCover()
  }, [book.id, book.coverDataUrl, coverLoaded])

  function openRename() {
    setRenameValue(book.title)
    setMenuOpen(false)
    setRenameOpen(true)
    setTimeout(() => renameInputRef.current?.select(), 50)
  }

  async function handleRenameConfirm() {
    const trimmed = renameValue.trim()
    if (trimmed && trimmed !== book.title) {
      await updateMeta(book.id, trimmed, book.author, book.pageCount)
    }
    setRenameOpen(false)
  }

  async function openCoverPicker() {
    setMenuOpen(false)
    if (!buffer) {
      const buf = await window.api.getBookBuffer(book.id)
      if (buf) setBuffer(buf)
    }
    setCoverPickerOpen(true)
  }

  async function handleCoverConfirm(dataUrl: string) {
    setCoverPickerOpen(false)
    await updateCover(book.id, dataUrl)
  }

  function onPDFLoad({ numPages }: { numPages: number }) {
    if (book.pageCount === 0) {
      updateMeta(book.id, book.title, book.author, numPages)
    }
  }

  function onRenderSuccess() {
    const canvas = canvasRef.current
    if (!canvas || coverLoaded || book.coverDataUrl) return
    setCoverLoaded(true)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.7)
    updateCover(book.id, dataUrl)
  }

  useEffect(() => {
    if (!menuOpen) return
    const handler = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [menuOpen])

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="group relative cursor-pointer transition-transform duration-300 hover:-translate-y-1"
      onClick={onClick}
    >
      {/* Cover */}
      <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-elevated/50 border border-border/50 shadow-md transition-all duration-300 group-hover:shadow-[var(--shadow-card-hover)] group-hover:border-accent/40">
        {book.coverDataUrl ? (
          <img
            src={book.coverDataUrl}
            alt={book.title}
            className="w-full h-full object-cover transform transition-transform duration-500 group-hover:scale-105"
          />
        ) : buffer ? (
          <div className="opacity-0 absolute inset-0 pointer-events-none [&_.react-pdf\\_\\_Page__canvas]:!w-full [&_.react-pdf\\_\\_Page__canvas]:!h-full">
            <Document file={buffer} onLoadSuccess={onPDFLoad} loading={null} error={null}>
              <Page
                pageNumber={1}
                width={160}
                renderAnnotationLayer={false}
                renderTextLayer={false}
                canvasRef={canvasRef}
                onRenderSuccess={onRenderSuccess}
              />
            </Document>
          </div>
        ) : (
          <div className="skeleton absolute inset-0" />
        )}

        {/* Shine / Gloss effect overlay */}
        <div className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/0 to-white/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none mix-blend-overlay" />

        {/* Dark bottom gradient for progress bar legibility */}
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

        {/* Progress bar */}
        {progress > 0 && progress < 100 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/40 backdrop-blur-sm">
            <div
              className="h-full bg-accent transition-all duration-300 rounded-r-full shadow-[0_0_10px_var(--color-accent)]"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {progress === 100 && (
          <div className="absolute top-2 right-2 bg-success/90 backdrop-blur-md text-white border border-white/20 shadow-lg text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
            Done
          </div>
        )}

        {/* Context menu button */}
        <button
          className={cn(
            'absolute top-3 right-3 h-8 w-8 rounded-full flex items-center justify-center no-drag z-10',
            'bg-black/40 backdrop-blur-md text-white opacity-0 -translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 hover:bg-black/60 hover:scale-105 border border-white/10 shadow-lg',
            menuOpen && 'opacity-100 translate-y-0 bg-accent/80 text-white'
          )}
          onClick={(e) => {
            e.stopPropagation()
            setMenuOpen((m) => !m)
          }}
        >
          <MoreHorizontal size={16} />
        </button>

        {/* Dropdown menu */}
        {menuOpen && (
          <div
            ref={menuRef}
            className="absolute top-12 right-3 z-20 bg-elevated/95 backdrop-blur-xl border border-white/10 rounded-xl py-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.6)] min-w-[160px] no-drag animate-scale-in origin-top-right overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-text-primary hover:bg-elevated transition-colors"
              onClick={openRename}
            >
              <Pencil size={15} />
              Rename
            </button>
            <button
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-text-primary hover:bg-elevated transition-colors"
              onClick={openCoverPicker}
            >
              <Image size={15} />
              Change Cover
            </button>
            <div className="mx-3 my-1 h-px bg-border/50" />
            <button
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-500 hover:bg-red-500/10 transition-colors font-medium"
              onClick={() => {
                setMenuOpen(false)
                removeBook(book.id)
              }}
            >
              <Trash2 size={15} />
              Delete Book
            </button>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="mt-2.5 px-0.5">
        <h3 className="text-sm font-medium text-text-primary line-clamp-2 leading-snug">
          {book.title || 'Untitled'}
        </h3>
        {book.author && <p className="mt-0.5 text-xs text-text-muted truncate">{book.author}</p>}
        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-text-muted">
          <Clock size={10} />
          <span>{formatRelativeTime(book.lastReadAt)}</span>
          {progress > 0 && <span className="ml-auto text-accent">{progress}%</span>}
        </div>
      </div>

      {/* Cover picker modal */}
      {coverPickerOpen && buffer && (
        <CoverPickerModal
          buffer={buffer}
          totalPages={book.pageCount}
          onConfirm={handleCoverConfirm}
          onClose={() => setCoverPickerOpen(false)}
        />
      )}

      {/* Rename modal */}
      {renameOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setRenameOpen(false)}
        >
          <div
            className="bg-elevated border border-border/60 rounded-2xl shadow-2xl p-6 w-80 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-text-primary">Rename Book</h2>
            <input
              ref={renameInputRef}
              className="w-full rounded-lg bg-bg border border-border/60 px-3 py-2 text-sm text-text-primary outline-none focus:border-accent/70 transition-colors"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRenameConfirm()
                if (e.key === 'Escape') setRenameOpen(false)
              }}
              autoFocus
            />
            <div className="flex gap-2 justify-end">
              <button
                className="px-4 py-1.5 text-sm rounded-lg text-text-muted hover:bg-elevated transition-colors"
                onClick={() => setRenameOpen(false)}
              >
                Cancel
              </button>
              <button
                className="px-4 py-1.5 text-sm rounded-lg bg-accent text-white hover:bg-accent/80 transition-colors font-medium"
                onClick={handleRenameConfirm}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  )
}
