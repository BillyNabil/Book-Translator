import { useState } from 'react'
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  FileText,
  Hash,
  ZoomIn,
  ZoomOut,
  Languages,
  Search,
  X,
  Maximize,
  Minimize,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Columns2,
  File as FileIcon
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useReaderStore } from '../../stores/reader.store'
import { useSettingsStore } from '../../stores/settings.store'
import { Button } from '../UI/Button'
import { Tooltip } from '../UI/Tooltip'
import { cn } from '../../utils/cn'

export function ReaderToolbar() {
  const navigate = useNavigate()
  const {
    book,
    currentPage,
    totalPages,
    zoom,
    viewMode,
    setPage,
    setViewMode,
    zoomIn,
    zoomOut,
    zoomFit,
    closeBook,
    sidebarTab,
    setSidebarTab,
    translatePanelOpen,
    setTranslatePanelOpen,
    bookmarks,
    addBookmark,
    removeBookmark,
    searchQuery,
    setSearchQuery,
    isFullscreen,
    toggleFullscreen,
    goBack,
    goForward,
    pageHistory,
    pageHistoryIndex
  } = useReaderStore()

  const { updateSettings, settings } = useSettingsStore()

  const [pageInput, setPageInput] = useState('')
  const [showPageInput, setShowPageInput] = useState(false)
  const [addingBookmark, setAddingBookmark] = useState(false)
  const [bookmarkLabel, setBookmarkLabel] = useState('')
  const [showSearch, setShowSearch] = useState(false)

  const isBookmarked = bookmarks.some((b) => b.page === currentPage)
  const progress = totalPages > 0 ? Math.round((currentPage / totalPages) * 100) : 0
  const canGoBack = pageHistoryIndex > 0
  const canGoForward = pageHistoryIndex < pageHistory.length - 1

  function handleBack() {
    closeBook()
    navigate('/')
  }

  function handlePageSubmit() {
    const n = parseInt(pageInput)
    if (n >= 1 && n <= totalPages) setPage(n)
    setShowPageInput(false)
    setPageInput('')
  }

  async function handleBookmark() {
    if (isBookmarked) {
      const bm = bookmarks.find((b) => b.page === currentPage)
      if (bm) await removeBookmark(bm.id)
    } else {
      setAddingBookmark(true)
      setBookmarkLabel(`Page ${currentPage}`)
    }
  }

  async function confirmBookmark() {
    await addBookmark(currentPage, bookmarkLabel || `Page ${currentPage}`)
    setAddingBookmark(false)
    setBookmarkLabel('')
  }

  function handleViewModeChange() {
    const modes: Array<'single' | 'continuous' | 'dual'> = ['single', 'continuous', 'dual']
    const idx = modes.indexOf(viewMode)
    const next = modes[(idx + 1) % modes.length]
    setViewMode(next)
    if (settings) updateSettings({ readerViewMode: next })
  }

  const _viewModeIcon = viewMode === 'single' ? FileIcon : viewMode === 'continuous' ? Monitor : Columns2
  const viewModeLabel = viewMode === 'single' ? 'Single page' : viewMode === 'continuous' ? 'Continuous' : 'Dual page'

  return (
    <div className="h-14 flex items-center gap-2 px-4 shadow-sm border-b border-border/40 glass drag-region shrink-0 relative z-30 pointer-events-auto">
      {/* Back */}
      <Tooltip content="Back to Library" side="bottom">
        <Button variant="ghost" size="icon" onClick={handleBack}>
          <ArrowLeft size={16} />
        </Button>
      </Tooltip>

      {/* Page history nav (#17) */}
      <Tooltip content="Go back" side="bottom">
        <Button variant="ghost" size="icon" onClick={goBack} disabled={!canGoBack}>
          <ChevronLeft size={16} />
        </Button>
      </Tooltip>
      <Tooltip content="Go forward" side="bottom">
        <Button variant="ghost" size="icon" onClick={goForward} disabled={!canGoForward}>
          <ChevronRight size={16} />
        </Button>
      </Tooltip>

      <div className="w-px h-5 bg-border mx-1" />

      {/* Book title */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary truncate">{book?.title}</p>
        {book?.author && <p className="text-[11px] text-text-muted truncate">{book.author}</p>}
      </div>

      {/* Progress */}
      <span className="text-xs text-text-muted shrink-0">{progress}%</span>

      <div className="w-px h-5 bg-border mx-1" />

      {/* Search (#1) */}
      {showSearch ? (
        <div className="flex items-center gap-1 no-drag">
          <input
            autoFocus
            className="w-40 h-7 text-xs px-2 bg-elevated border border-accent rounded-md text-text-primary outline-none"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setShowSearch(false)
                setSearchQuery('')
              }
            }}
            placeholder="Search in PDF..."
          />
          <Button variant="ghost" size="icon" onClick={() => { setShowSearch(false); setSearchQuery('') }}>
            <X size={13} />
          </Button>
        </div>
      ) : (
        <Tooltip content="Search in PDF" side="bottom">
          <Button variant="ghost" size="icon" onClick={() => setShowSearch(true)}>
            <Search size={15} />
          </Button>
        </Tooltip>
      )}

      {/* Page input */}
      <div className="flex items-center gap-1 no-drag relative z-40">
        {showPageInput ? (
          <input
            autoFocus
            className="w-16 h-8 flex items-center justify-center text-center text-[13px] font-medium bg-elevated border border-accent rounded-md shadow-[0_0_10px_var(--color-accent-subtle)] text-text-primary outline-none transition-all"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={() => {
              handlePageSubmit()
              setShowPageInput(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handlePageSubmit()
              if (e.key === 'Escape') {
                setShowPageInput(false)
                setPageInput('')
              }
            }}
            placeholder={String(currentPage)}
          />
        ) : (
          <button
            className="px-3 h-8 flex items-center justify-center text-[13px] font-medium text-text-primary bg-elevated/50 hover:bg-elevated border border-border/30 hover:border-border rounded-md transition-all shadow-sm active:scale-95"
            onClick={() => setShowPageInput(true)}
          >
            {currentPage} <span className="opacity-40 font-normal ml-1">/ {totalPages}</span>
          </button>
        )}
      </div>

      <div className="w-px h-5 bg-border mx-1" />

      {/* View mode toggle (#12, #13) */}
      <Tooltip content={viewModeLabel} side="bottom">
        <Button variant="ghost" size="icon" onClick={handleViewModeChange}>
          {viewMode === 'single' && <FileIcon size={15} />}
          {viewMode === 'continuous' && <Monitor size={15} />}
          {viewMode === 'dual' && <Columns2 size={15} />}
        </Button>
      </Tooltip>

      {/* Zoom controls */}
      <Tooltip content="Zoom out" side="bottom">
        <Button variant="ghost" size="icon" onClick={zoomOut} disabled={zoom <= 0.5}>
          <ZoomOut size={15} />
        </Button>
      </Tooltip>
      <button
        className="text-xs text-text-muted hover:text-text-primary px-1 no-drag w-10 text-center"
        onClick={zoomFit}
      >
        {Math.round(zoom * 100)}%
      </button>
      <Tooltip content="Zoom in" side="bottom">
        <Button variant="ghost" size="icon" onClick={zoomIn} disabled={zoom >= 3}>
          <ZoomIn size={15} />
        </Button>
      </Tooltip>

      <div className="w-px h-5 bg-border mx-1" />

      {/* Fullscreen (#15) */}
      <Tooltip content={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'} side="bottom">
        <Button variant="ghost" size="icon" onClick={toggleFullscreen}>
          {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
        </Button>
      </Tooltip>

      {/* Translate toggle */}
      <Tooltip content={translatePanelOpen ? 'Close translation' : 'Translate page'} side="bottom">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTranslatePanelOpen(!translatePanelOpen)}
          className={cn(translatePanelOpen && 'bg-accent-subtle text-accent')}
        >
          <Languages size={16} />
        </Button>
      </Tooltip>

      {/* Bookmark */}
      {addingBookmark ? (
        <div className="flex items-center gap-1.5 no-drag">
          <input
            autoFocus
            className="w-32 h-7 text-xs px-2 bg-elevated border border-accent rounded-sm text-text-primary outline-none"
            value={bookmarkLabel}
            onChange={(e) => setBookmarkLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') confirmBookmark()
              if (e.key === 'Escape') setAddingBookmark(false)
            }}
            placeholder="Bookmark label"
          />
          <Button variant="primary" size="sm" onClick={confirmBookmark}>
            Save
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setAddingBookmark(false)}>
            ×
          </Button>
        </div>
      ) : (
        <Tooltip content={isBookmarked ? 'Remove bookmark' : 'Add bookmark'} side="bottom">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleBookmark}
            className={cn(isBookmarked && 'text-accent')}
          >
            {isBookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
          </Button>
        </Tooltip>
      )}

      <div className="w-px h-5 bg-border mx-1" />

      {/* Sidebar tabs */}
      <Tooltip content="Table of Contents" side="bottom">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setSidebarTab('toc')}
          className={cn(sidebarTab === 'toc' && 'bg-accent-subtle text-accent')}
        >
          <Hash size={16} />
        </Button>
      </Tooltip>
      <Tooltip content="Bookmarks" side="bottom">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setSidebarTab('bookmarks')}
          className={cn(sidebarTab === 'bookmarks' && 'bg-accent-subtle text-accent')}
        >
          <BookOpen size={16} />
        </Button>
      </Tooltip>
      <Tooltip content="Notes" side="bottom">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setSidebarTab('notes')}
          className={cn(sidebarTab === 'notes' && 'bg-accent-subtle text-accent')}
        >
          <FileText size={16} />
        </Button>
      </Tooltip>
    </div>
  )
}
