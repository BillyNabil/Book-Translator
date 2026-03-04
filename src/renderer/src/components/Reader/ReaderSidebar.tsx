import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  List, BookmarkIcon, StickyNote, ChevronRight, ChevronDown,
  Plus, Trash2, Edit3, Check, X, FileText, FileJson
} from 'lucide-react'
import { useReaderStore } from '../../stores/reader.store'
import { cn } from '../../utils/cn'

type SidebarTab = 'toc' | 'bookmarks' | 'notes'

export function ReaderSidebar() {
  const { sidebarTab, setSidebarTab } = useReaderStore()

  if (!sidebarTab) return null

  return (
    <AnimatePresence>
      <motion.div
        key="sidebar"
        initial={{ width: 0, opacity: 0 }}
        animate={{ width: 320, opacity: 1 }}
        exit={{ width: 0, opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="h-full border-r border-border bg-bg flex flex-col overflow-hidden flex-shrink-0"
      >
        {/* Tabs */}
        <div className="flex border-b border-border flex-shrink-0">
          {([
            { id: 'toc' as SidebarTab, icon: List, label: 'Contents' },
            { id: 'bookmarks' as SidebarTab, icon: BookmarkIcon, label: 'Bookmarks' },
            { id: 'notes' as SidebarTab, icon: StickyNote, label: 'Notes' }
          ]).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => setSidebarTab(id)}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors',
                sidebarTab === id
                  ? 'text-accent border-b-2 border-accent bg-accent/5'
                  : 'text-text-muted hover:text-text-secondary'
              )}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {sidebarTab === 'toc' && <TOCPanel />}
          {sidebarTab === 'bookmarks' && <BookmarksPanel />}
          {sidebarTab === 'notes' && <NotesPanel />}
        </div>
      </motion.div>
    </AnimatePresence>
  )
}

/* ─── TOC Panel (#2) ─── */
function TOCPanel() {
  const { outline } = useReaderStore()

  if (outline.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-text-muted px-6 text-center">
        <List size={28} className="mb-2 opacity-40" />
        <p className="text-sm">No table of contents</p>
        <p className="text-xs mt-1 opacity-60">This PDF doesn't have an outline/TOC</p>
      </div>
    )
  }

  return (
    <div className="py-2">
      {outline.map((item, i) => (
        <TOCItem key={i} item={item} depth={0} />
      ))}
    </div>
  )
}

function TOCItem({ item, depth }: { item: any; depth: number }) {
  const [expanded, setExpanded] = useState(depth < 2)
  const { setPage, currentPage } = useReaderStore()
  const hasChildren = item.items && item.items.length > 0
  const isActive = item.page === currentPage

  return (
    <div>
      <button
        onClick={() => {
          if (item.page > 0) setPage(item.page)
          if (hasChildren) setExpanded(!expanded)
        }}
        className={cn(
          'w-full flex items-center gap-1.5 px-3 py-1.5 text-left text-sm transition-colors hover:bg-surface',
          isActive && 'text-accent bg-accent/5',
          !isActive && 'text-text-secondary'
        )}
        style={{ paddingLeft: 12 + depth * 16 }}
      >
        {hasChildren ? (
          expanded ? <ChevronDown size={12} className="flex-shrink-0" /> : <ChevronRight size={12} className="flex-shrink-0" />
        ) : (
          <span className="w-3 flex-shrink-0" />
        )}
        <span className="truncate flex-1">{item.title}</span>
        {item.page > 0 && (
          <span className="text-xs text-text-muted flex-shrink-0">{item.page}</span>
        )}
      </button>
      {hasChildren && expanded && (
        <div>
          {item.items.map((child: any, i: number) => (
            <TOCItem key={i} item={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── Bookmarks Panel ─── */
function BookmarksPanel() {
  const { bookmarks, currentPage, addBookmark, removeBookmark, setPage } = useReaderStore()
  const [showAdd, setShowAdd] = useState(false)
  const [newLabel, setNewLabel] = useState('')

  const isCurrentPageBookmarked = bookmarks.some((b) => b.page === currentPage)
  const sorted = [...bookmarks].sort((a, b) => a.page - b.page)

  const handleAdd = async () => {
    const label = newLabel.trim() || `Page ${currentPage}`
    await addBookmark(currentPage, label)
    setNewLabel('')
    setShowAdd(false)
  }

  return (
    <div className="flex flex-col h-full">
      {/* Add bookmark */}
      <div className="px-3 py-2 border-b border-border">
        {showAdd ? (
          <div className="flex items-center gap-1.5">
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
              placeholder={`Page ${currentPage}`}
              className="flex-1 px-2 py-1 text-sm bg-surface rounded border border-border focus:border-accent outline-none"
              autoFocus
            />
            <button onClick={handleAdd} className="p-1 text-green-400 hover:bg-surface rounded">
              <Check size={14} />
            </button>
            <button onClick={() => setShowAdd(false)} className="p-1 text-text-muted hover:bg-surface rounded">
              <X size={14} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowAdd(true)}
            disabled={isCurrentPageBookmarked}
            className={cn(
              'w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded transition-colors',
              isCurrentPageBookmarked
                ? 'text-text-muted cursor-not-allowed'
                : 'text-accent hover:bg-accent/10'
            )}
          >
            <Plus size={14} />
            {isCurrentPageBookmarked ? 'Page already bookmarked' : 'Bookmark this page'}
          </button>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-text-muted px-6 text-center">
            <BookmarkIcon size={28} className="mb-2 opacity-40" />
            <p className="text-sm">No bookmarks yet</p>
            <p className="text-xs mt-1 opacity-60">Add bookmarks to quickly return to pages</p>
          </div>
        ) : (
          sorted.map((bm) => (
            <div
              key={bm.id}
              className={cn(
                'flex items-center px-3 py-2 hover:bg-surface transition-colors cursor-pointer group',
                bm.page === currentPage && 'bg-accent/5'
              )}
              onClick={() => setPage(bm.page)}
            >
              <BookmarkIcon size={14} className="text-accent mr-2 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-text-primary truncate">{bm.label}</p>
                <p className="text-xs text-text-muted">Page {bm.page}</p>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); removeBookmark(bm.id) }}
                className="opacity-0 group-hover:opacity-100 p-1 text-text-muted hover:text-red-400 transition-all"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

/* ─── Notes Panel with Export (#24) ─── */
function NotesPanel() {
  const { notes, currentPage, addNote, updateNote, removeNote, setPage, book } = useReaderStore()
  const [showAdd, setShowAdd] = useState(false)
  const [newContent, setNewContent] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [exporting, setExporting] = useState(false)

  const sorted = [...notes].sort((a, b) => a.page - b.page)

  const handleAdd = async () => {
    if (!newContent.trim()) return
    await addNote(currentPage, newContent.trim())
    setNewContent('')
    setShowAdd(false)
  }

  const handleSaveEdit = async () => {
    if (!editingId || !editContent.trim()) return
    await updateNote(editingId, editContent.trim())
    setEditingId(null)
    setEditContent('')
  }

  const handleExport = useCallback(async (type: 'notes' | 'highlights', format: 'markdown' | 'json') => {
    if (!book) return
    setExporting(true)
    try {
      if (type === 'notes') {
        await window.api.exportNotes(book.id, format)
      } else {
        await window.api.exportHighlights(book.id, format)
      }
    } catch { /* ignore */ }
    setExporting(false)
  }, [book])

  return (
    <div className="flex flex-col h-full">
      {/* Add note */}
      <div className="px-3 py-2 border-b border-border">
        {showAdd ? (
          <div className="flex flex-col gap-1.5">
            <textarea
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Write a note..."
              className="w-full px-2 py-1.5 text-sm bg-surface rounded border border-border focus:border-accent outline-none resize-none"
              rows={3}
              autoFocus
            />
            <div className="flex items-center gap-1.5 justify-end">
              <button onClick={() => setShowAdd(false)} className="px-2 py-1 text-xs text-text-muted hover:bg-surface rounded">
                Cancel
              </button>
              <button
                onClick={handleAdd}
                disabled={!newContent.trim()}
                className="px-2 py-1 text-xs text-accent bg-accent/10 hover:bg-accent/20 rounded disabled:opacity-50"
              >
                Add Note
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowAdd(true)}
            className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-accent hover:bg-accent/10 rounded transition-colors"
          >
            <Plus size={14} />
            Add note for page {currentPage}
          </button>
        )}
      </div>

      {/* Notes list */}
      <div className="flex-1 overflow-y-auto">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-text-muted px-6 text-center">
            <StickyNote size={28} className="mb-2 opacity-40" />
            <p className="text-sm">No notes yet</p>
            <p className="text-xs mt-1 opacity-60">Add notes to remember important details</p>
          </div>
        ) : (
          sorted.map((note) => (
            <div
              key={note.id}
              className={cn(
                'px-3 py-2 border-b border-border/50 hover:bg-surface transition-colors group',
                note.page === currentPage && 'bg-accent/5'
              )}
            >
              <div className="flex items-center justify-between mb-1">
                <button
                  onClick={() => setPage(note.page)}
                  className="text-xs text-accent hover:underline"
                >
                  Page {note.page}
                </button>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => { setEditingId(note.id); setEditContent(note.content) }}
                    className="p-1 text-text-muted hover:text-text-secondary rounded"
                  >
                    <Edit3 size={11} />
                  </button>
                  <button
                    onClick={() => removeNote(note.id)}
                    className="p-1 text-text-muted hover:text-red-400 rounded"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              </div>

              {editingId === note.id ? (
                <div className="flex flex-col gap-1">
                  <textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="w-full px-2 py-1 text-sm bg-surface rounded border border-border focus:border-accent outline-none resize-none"
                    rows={3}
                    autoFocus
                  />
                  <div className="flex items-center gap-1 justify-end">
                    <button onClick={() => setEditingId(null)} className="p-1 text-text-muted">
                      <X size={12} />
                    </button>
                    <button onClick={handleSaveEdit} className="p-1 text-green-400">
                      <Check size={12} />
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-text-secondary whitespace-pre-wrap">{note.content}</p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Export buttons (#24) */}
      {(notes.length > 0 || book) && (
        <div className="px-3 py-2 border-t border-border flex-shrink-0">
          <p className="text-xs text-text-muted mb-2">Export</p>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => handleExport('notes', 'markdown')}
              disabled={exporting || notes.length === 0}
              className="flex items-center gap-1 px-2 py-1 text-xs text-text-secondary bg-surface rounded hover:bg-elevated transition-colors disabled:opacity-40"
            >
              <FileText size={11} />
              Notes (.md)
            </button>
            <button
              onClick={() => handleExport('notes', 'json')}
              disabled={exporting || notes.length === 0}
              className="flex items-center gap-1 px-2 py-1 text-xs text-text-secondary bg-surface rounded hover:bg-elevated transition-colors disabled:opacity-40"
            >
              <FileJson size={11} />
              Notes (.json)
            </button>
            <button
              onClick={() => handleExport('highlights', 'markdown')}
              disabled={exporting}
              className="flex items-center gap-1 px-2 py-1 text-xs text-text-secondary bg-surface rounded hover:bg-elevated transition-colors disabled:opacity-40"
            >
              <FileText size={11} />
              Highlights (.md)
            </button>
            <button
              onClick={() => handleExport('highlights', 'json')}
              disabled={exporting}
              className="flex items-center gap-1 px-2 py-1 text-xs text-text-secondary bg-surface rounded hover:bg-elevated transition-colors disabled:opacity-40"
            >
              <FileJson size={11} />
              Highlights (.json)
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
