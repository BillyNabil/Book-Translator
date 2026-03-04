import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useReaderStore } from '../stores/reader.store'
import { useLibraryStore } from '../stores/library.store'
import { useSettingsStore } from '../stores/settings.store'
import { ReaderToolbar } from '../components/Reader/ReaderToolbar'
import { PDFViewer } from '../components/Reader/PDFViewer'
import { TranslationPanel } from '../components/Reader/TranslationPanel'
import { ReaderSidebar } from '../components/Reader/ReaderSidebar'
import { ErrorBoundary } from '../components/UI/ErrorBoundary'

const WIDTH_MAP = { normal: 900, wide: 1200, full: 99999 } as const

export function ReaderPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { book, pdfBuffer, translatePanelOpen, openBook } = useReaderStore()
  const { books } = useLibraryStore()
  const { settings } = useSettingsStore()
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(700)
  const resizeObserver = useRef<ResizeObserver | null>(null)

  const readingWidth = settings?.readingWidth ?? 'normal'
  const maxWidth = WIDTH_MAP[readingWidth]

  useEffect(() => {
    // If book isn't loaded (e.g., page refresh), load it
    if (!book && id) {
      const foundBook = books.find((b) => b.id === id)
      if (foundBook) openBook(foundBook)
      else navigate('/')
    }
  }, [id, book, books])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    resizeObserver.current = new ResizeObserver((entries) => {
      const entry = entries[0]
      setContainerWidth(Math.min(entry.contentRect.width - 80, maxWidth))
    })
    resizeObserver.current.observe(el)
    return () => resizeObserver.current?.disconnect()
  }, [maxWidth])

  const isEpub = book?.fileType === 'epub'

  if (!pdfBuffer && !isEpub) {
    return (
      <div className="flex flex-col h-full">
        <div className="h-11 bg-surface border-b border-border flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-border border-t-[var(--color-accent)] rounded-full animate-spin-slow" />
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-border border-t-[var(--color-accent)] rounded-full animate-spin-slow" />
            <p className="text-sm text-text-muted">Loading book...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Toolbar */}
      <div style={{ paddingTop: 38 }}>
        <ReaderToolbar />
      </div>

      {/* Main content area */}
      <div className="flex flex-1 min-h-0">
        {/* Left sidebar */}
        <ReaderSidebar />

        {/* Viewer */}
        <div
          id="pdf-container"
          ref={containerRef}
          className="flex-1 overflow-auto relative flex items-start justify-center"
          style={{ background: 'var(--color-bg)' }}
        >
          <ErrorBoundary>
            {isEpub ? (
              <div className="flex items-center justify-center h-full text-text-muted text-sm">
                EPUB viewer — coming soon
              </div>
            ) : (
              <PDFViewer width={containerWidth} />
            )}
          </ErrorBoundary>
        </div>

        {/* Translation panel (parallel mode) */}
        {translatePanelOpen && (
          <TranslationPanel
            isOpen={translatePanelOpen}
            onClose={() => useReaderStore.getState().setTranslatePanelOpen(false)}
            parallel
          />
        )}
      </div>
    </div>
  )
}
