import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Plus, LayoutGrid, List, Search, SlidersHorizontal, Library, Settings, BarChart3 } from 'lucide-react'
import { useLibraryStore, useFilteredBooks } from '../stores/library.store'
import { useReaderStore } from '../stores/reader.store'
import { useUIStore } from '../stores/ui.store'
import { BookCard } from '../components/Library/BookCard'
import { AddBookModal } from '../components/Library/AddBookModal'
import { Button } from '../components/UI/Button'
import { Tooltip } from '../components/UI/Tooltip'
import { ThemeToggle } from '../components/UI/ThemeToggle'
import { cn } from '../utils/cn'
import type { Book } from '@shared/types'

type BookWithCover = Book & { coverDataUrl: string | null }

export function LibraryPage() {
  const navigate = useNavigate()
  const {
    loadBooks,
    viewMode,
    setViewMode,
    sortBy,
    setSortBy,
    books,
    isLoading,
    searchQuery,
    setSearch
  } = useLibraryStore()
  const filteredBooks = useFilteredBooks()
  const openBook = useReaderStore((s) => s.openBook)
  const { ollamaAvailable } = useUIStore()
  const [showAddModal, setShowAddModal] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [showSortMenu, setShowSortMenu] = useState(false)
  const { addBooks, addBooksBatch, collections, filterCollection, setFilterCollection, progressMap } = useLibraryStore()

  useEffect(() => {
    loadBooks()
  }, [])

  async function handleOpenBook(book: BookWithCover) {
    await openBook(book)
    navigate(`/reader/${book.id}`)
  }

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragging(false)
      const files = Array.from(e.dataTransfer.files)
        .filter((f) => {
          const name = f.name.toLowerCase()
          return name.endsWith('.pdf') || name.endsWith('.epub')
        })
        .map((f) => (f as any).path as string)
      if (files.length > 0) {
        if (files.length > 3) {
          await addBooksBatch(files, 'copy')
        } else {
          await addBooks(files, 'copy')
        }
      }
    },
    [addBooks, addBooksBatch]
  )

  return (
    <div
      className="flex flex-col h-full bg-bg"
      onDragEnter={(e) => {
        e.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDragging(false)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Titlebar / Header */}
      <div
        className="flex items-center gap-4 px-6 pb-4 pt-3 glass drag-region shrink-0 sticky top-0 z-20 border-b border-border/40 shadow-sm"
        style={{ paddingTop: 46 }}
      >
        <div className="flex items-center gap-3 no-drag">
          <div className="p-2 rounded-lg bg-accent/10 border border-accent/20">
            <Library size={18} className="text-accent" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-text-primary">Library</h1>
          {books.length > 0 && (
            <span className="text-xs font-medium text-accent bg-accent/10 px-2.5 py-0.5 rounded-full border border-accent/20">
              {books.length}
            </span>
          )}
        </div>

        <div className="flex-1 no-drag px-6">
          <div className="relative max-w-md mx-auto">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted"
            />
            <input
              value={searchQuery}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your library..."
              className="w-full h-9 pl-10 pr-4 text-sm bg-elevated/50 hover:bg-elevated border border-border/50 rounded-full text-text-primary placeholder:text-text-muted outline-none focus:border-accent focus:bg-elevated focus:ring-4 focus:ring-accent/10 transition-all shadow-sm"
            />
          </div>
        </div>

        <div className="flex items-center gap-1 no-drag">
          {/* Ollama status */}
          {ollamaAvailable !== null && (
            <div
              className={cn(
                'flex items-center gap-1.5 text-[10px] px-2 py-1 rounded-full border transition-all',
                ollamaAvailable
                  ? 'text-success border-success/30 bg-success/10'
                  : 'text-text-muted border-border bg-elevated'
              )}
            >
              <span
                className={cn(
                  'w-1.5 h-1.5 rounded-full',
                  ollamaAvailable ? 'bg-[color:var(--color-success)]' : 'bg-text-muted'
                )}
              />
              {ollamaAvailable ? 'AI ready' : 'No AI'}
            </div>
          )}

          {/* Sort */}
          <div className="relative">
            <Tooltip content="Sort" side="bottom">
              <Button variant="ghost" size="icon" onClick={() => setShowSortMenu((m) => !m)}>
                <SlidersHorizontal size={15} />
              </Button>
            </Tooltip>
            {showSortMenu && (
              <div className="absolute right-0 top-full mt-1 z-10 bg-elevated border border-border rounded-md py-1 shadow-(--shadow-md) min-w-[140px] animate-scale-in">
                {(
                  [
                    { value: 'recent', label: 'Recently read' },
                    { value: 'title', label: 'Title A–Z' },
                    { value: 'author', label: 'Author' },
                    { value: 'progress', label: 'Progress' }
                  ] as const
                ).map(({ value, label }) => (
                  <button
                    key={value}
                    className={cn(
                      'w-full text-left px-3 py-2 text-xs transition-colors',
                      sortBy === value
                        ? 'text-accent bg-accent-subtle'
                        : 'text-text-secondary hover:bg-surface'
                    )}
                    onClick={() => {
                      setSortBy(value)
                      setShowSortMenu(false)
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* View mode */}
          <div className="flex items-center bg-elevated rounded-md p-0.5">
            <button
              className={cn(
                'p-1.5 rounded-sm transition-all',
                viewMode === 'grid' ? 'bg-surface text-text-primary shadow-sm' : 'text-text-muted'
              )}
              onClick={() => setViewMode('grid')}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              className={cn(
                'p-1.5 rounded-sm transition-all',
                viewMode === 'list' ? 'bg-surface text-text-primary shadow-sm' : 'text-text-muted'
              )}
              onClick={() => setViewMode('list')}
            >
              <List size={14} />
            </button>
          </div>

          <ThemeToggle />

          <Tooltip content="Stats" side="bottom">
            <Button variant="ghost" size="icon" onClick={() => navigate('/stats')}>
              <BarChart3 size={15} />
            </Button>
          </Tooltip>

          <Tooltip content="Settings" side="bottom">
            <Button variant="ghost" size="icon" onClick={() => navigate('/settings')}>
              <Settings size={15} />
            </Button>
          </Tooltip>

          <Button
            variant="primary"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => setShowAddModal(true)}
          >
            Add Book
          </Button>
        </div>
      </div>

      {/* Collections filter (#18) */}
      {collections.length > 0 && (
        <div className="px-5 pt-3 pb-0 flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setFilterCollection(null)}
            className={cn(
              'px-3 py-1 text-xs rounded-full border transition-colors',
              !filterCollection
                ? 'text-accent border-accent/40 bg-accent/10'
                : 'text-text-muted border-border hover:text-text-secondary'
            )}
          >
            All
          </button>
          {collections.map((col) => (
            <button
              key={col.id}
              onClick={() => setFilterCollection(filterCollection === col.id ? null : col.id)}
              className={cn(
                'px-3 py-1 text-xs rounded-full border transition-colors flex items-center gap-1.5',
                filterCollection === col.id
                  ? 'text-accent border-accent/40 bg-accent/10'
                  : 'text-text-muted border-border hover:text-text-secondary'
              )}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: col.color }} />
              {col.name}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {isLoading ? (
          <div
            className={cn(
              viewMode === 'grid'
                ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5'
                : 'flex flex-col gap-3'
            )}
          >
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i}>
                <div className="skeleton aspect-[2/3] rounded-lg" />
                <div className="mt-2 skeleton h-3 w-3/4" />
                <div className="mt-1 skeleton h-2.5 w-1/2" />
              </div>
            ))}
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-5 text-center py-20 animate-fade-in">
            <div className="relative group cursor-pointer" onClick={() => setShowAddModal(true)}>
              <div className="w-24 h-24 rounded-3xl bg-elevated/60 border border-border/50 flex items-center justify-center shadow-lg group-hover:bg-elevated transition-colors duration-300">
                <Library
                  size={42}
                  className="text-text-muted opacity-50 group-hover:text-accent group-hover:opacity-100 transition-colors"
                />
              </div>
              <div className="absolute -bottom-2 -right-2 w-10 h-10 rounded-full bg-accent flex items-center justify-center shadow-[0_0_20px_var(--color-accent)] transform transition-transform group-hover:scale-110">
                <Plus size={18} className="text-white" />
              </div>
            </div>
            <div>
              <h2 className="text-xl font-semibold text-text-primary tracking-tight">
                {searchQuery ? 'No books found' : 'Your library is empty'}
              </h2>
              <p className="text-sm text-text-muted mt-2 max-w-[260px] mx-auto leading-relaxed">
                {searchQuery
                  ? `We couldn't find any books matching "${searchQuery}". Try a different keyword.`
                  : 'Add PDF books to start your reading journey. Drag and drop files here.'}
              </p>
            </div>
            {!searchQuery && (
              <Button
                variant="primary"
                size="md"
                className="mt-2"
                onClick={() => setShowAddModal(true)}
              >
                Add your first book
              </Button>
            )}
          </div>
        ) : (
          <AnimatePresence>
            <div
              className={cn(
                viewMode === 'grid'
                  ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5'
                  : 'flex flex-col gap-2'
              )}
            >
              {filteredBooks.map((book) => (
                <BookCard
                  key={book.id}
                  book={book}
                  onClick={() => handleOpenBook(book)}
                  progress={
                    progressMap[book.id] && progressMap[book.id].totalPages > 0
                      ? Math.round((progressMap[book.id].currentPage / progressMap[book.id].totalPages) * 100)
                      : 0
                  }
                />
              ))}
            </div>
          </AnimatePresence>
        )}
      </div>

      {/* Drag overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 bg-bg/90 backdrop-blur-sm flex flex-col items-center justify-center gap-3 border-2 border-dashed border-accent rounded-xl m-3 pointer-events-none"
          >
            <Plus size={40} className="text-accent" />
            <p className="text-base font-medium text-text-primary">
              Drop PDF or EPUB files to add to library
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <AddBookModal open={showAddModal} onClose={() => setShowAddModal(false)} />
    </div>
  )
}
