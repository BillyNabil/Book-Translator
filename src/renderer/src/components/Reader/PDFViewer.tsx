import { useRef, useState, useEffect, useCallback, useMemo } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/Page/TextLayer.css'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useReaderStore } from '../../stores/reader.store'
import { useSelection } from '../../hooks/useSelection'
import { SelectionBubble } from './SelectionBubble'
import { cn } from '../../utils/cn'

import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

interface PDFViewerProps {
  width?: number
}

const HIGHLIGHT_COLORS: Record<string, string> = {
  yellow: 'rgba(251,211,59,0.35)',
  green: 'rgba(52,211,153,0.35)',
  pink: 'rgba(249,115,148,0.35)',
  blue: 'rgba(96,165,250,0.35)'
}

export function PDFViewer({ width = 700 }: PDFViewerProps) {
  const {
    pdfBuffer, currentPage, totalPages, zoom, viewMode,
    setPage, setTotalPages, book, highlights, searchQuery, setSearchResults, setOutline
  } = useReaderStore()

  const pageRef = useRef<HTMLDivElement>(null)
  const { selection, clearSelection } = useSelection(pageRef as any)
  const [isLoading, setIsLoading] = useState(true)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const pdfDocRef = useRef<any>(null)

  // Pass a fresh copy of the buffer to react-pdf on each view mode change
  // so the store's Uint8Array is never detached
  const fileData = useMemo(() => {
    if (!pdfBuffer) return null
    return { data: new Uint8Array(pdfBuffer) }
  }, [pdfBuffer, viewMode])

  const pageWidth = Math.round(width * zoom)

  function onDocumentLoad(pdf: { numPages: number }) {
    setIsLoading(false)
    setTotalPages(pdf.numPages)
    pdfDocRef.current = pdf

    // Extract outline/TOC (#2)
    if ((pdf as any)._pdfInfo?.fingerprints) {
      // pdfjs proxy object — try to get outline
    }
    extractOutline(pdf)
  }

  async function extractOutline(_pdf: any) {
    try {
      // Use the internal pdfjs document to get outline
      const loadingTask = pdfjs.getDocument({ data: pdfBuffer!.slice(0) as any })
      const pdfDoc = await loadingTask.promise
      const outline = await pdfDoc.getOutline()
      if (outline && outline.length > 0) {
        const items = await resolveOutline(pdfDoc, outline)
        setOutline(items)
      }
    } catch {
      // No outline available
    }
  }

  async function resolveOutline(pdfDoc: any, items: any[]): Promise<any[]> {
    const result: any[] = []
    for (const item of items) {
      let page = 0
      try {
        if (item.dest) {
          const dest = typeof item.dest === 'string'
            ? await pdfDoc.getDestination(item.dest)
            : item.dest
          if (dest && dest[0]) {
            const pageIndex = await pdfDoc.getPageIndex(dest[0])
            page = pageIndex + 1
          }
        }
      } catch { /* ignore */ }
      const children = item.items?.length > 0 ? await resolveOutline(pdfDoc, item.items) : []
      result.push({ title: item.title, page, items: children })
    }
    return result
  }

  const goNext = useCallback(() => {
    const step = viewMode === 'dual' ? 2 : 1
    if (currentPage + step <= totalPages) setPage(currentPage + step)
    else if (currentPage < totalPages) setPage(totalPages)
  }, [currentPage, totalPages, setPage, viewMode])

  const goPrev = useCallback(() => {
    const step = viewMode === 'dual' ? 2 : 1
    if (currentPage - step >= 1) setPage(currentPage - step)
    else if (currentPage > 1) setPage(1)
  }, [currentPage, setPage, viewMode])

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') goNext()
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') goPrev()
      // F11 fullscreen (#15)
      if (e.key === 'F11') {
        e.preventDefault()
        useReaderStore.getState().toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goNext, goPrev])

  // Mouse wheel zoom (Ctrl+scroll)
  const lastZoomRef = useRef(0)
  const onWheel = useCallback((e: WheelEvent) => {
    if (!e.ctrlKey) return
    e.preventDefault()
    const now = Date.now()
    if (now - lastZoomRef.current < 80) return
    lastZoomRef.current = now
    const { zoomIn, zoomOut } = useReaderStore.getState()
    e.deltaY < 0 ? zoomIn() : zoomOut()
  }, [])

  useEffect(() => {
    const el = document.getElementById('pdf-container')
    if (!el) return
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [onWheel])

  // Alt + Drag to Pan
  const [isPanning, setIsPanning] = useState(false)
  const panStart = useRef({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 })

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (!e.altKey) return
    e.preventDefault()
    setIsPanning(true)
    const container = document.getElementById('pdf-container')
    if (!container) return
    panStart.current = {
      x: e.clientX, y: e.clientY,
      scrollLeft: container.scrollLeft, scrollTop: container.scrollTop
    }
  }, [])

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isPanning || !e.altKey) return
      const container = document.getElementById('pdf-container')
      if (!container) return
      container.scrollLeft = panStart.current.scrollLeft - (e.clientX - panStart.current.x)
      container.scrollTop = panStart.current.scrollTop - (e.clientY - panStart.current.y)
    },
    [isPanning]
  )

  const handleMouseUp = useCallback(() => setIsPanning(false), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        const container = document.getElementById('pdf-container')
        if (container) container.style.cursor = e.type === 'keydown' ? (isPanning ? 'grabbing' : 'grab') : ''
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey) }
  }, [isPanning])

  // Search (#1) — simple text-based search across pages
  useEffect(() => {
    if (!searchQuery.trim() || !pdfBuffer) {
      setSearchResults([])
      return
    }
    let cancelled = false
    async function search() {
      try {
        const doc = await pdfjs.getDocument({ data: pdfBuffer!.slice(0) as any }).promise
        const results: number[] = []
        const q = searchQuery.toLowerCase()
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i)
          const tc = await page.getTextContent()
          const text = tc.items.map((item: any) => item.str).join(' ').toLowerCase()
          if (text.includes(q)) results.push(i)
        }
        if (!cancelled) {
          setSearchResults(results)
          // Navigate to first result if not already on a result page
          if (results.length > 0 && !results.includes(currentPage)) {
            setPage(results[0])
          }
        }
      } catch { /* ignore */ }
    }
    const t = setTimeout(search, 500)
    return () => { cancelled = true; clearTimeout(t) }
  }, [searchQuery, pdfBuffer])

  const currentPageHighlights = highlights.filter(
    (h) => h.bookId === book?.id && h.page === currentPage
  )

  // Pages to render based on view mode
  const pagesToRender = useMemo(() => {
    if (viewMode === 'continuous') {
      // Render a window of pages around current page for performance
      const start = Math.max(1, currentPage - 2)
      const end = Math.min(totalPages, currentPage + 5)
      return Array.from({ length: end - start + 1 }, (_, i) => start + i)
    }
    if (viewMode === 'dual') {
      const pages = [currentPage]
      if (currentPage + 1 <= totalPages) pages.push(currentPage + 1)
      return pages
    }
    return [currentPage]
  }, [viewMode, currentPage, totalPages])

  if (!pdfBuffer) return null

  // Continuous scroll mode (#12)
  if (viewMode === 'continuous') {
    return (
      <div
        ref={pageRef}
        className="relative w-full animate-fade-in py-4"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{ cursor: isPanning ? 'grabbing' : undefined }}
      >
        <Document
          file={fileData}
          onLoadSuccess={onDocumentLoad}
          onLoadError={(err) => { setIsLoading(false); setPdfError(String(err)) }}
          loading={null}
          error={<div className="p-10 text-sm text-red-500">Failed to load PDF</div>}
        >
          <div className="flex flex-col items-center gap-4">
            {pagesToRender.map((pageNum) => (
              <div
                key={pageNum}
                data-page={pageNum}
                className="relative"
              >
                <Page
                  pageNumber={pageNum}
                  width={pageWidth}
                  renderAnnotationLayer={false}
                  renderTextLayer={true}
                  loading={
                    <div className="flex items-center justify-center bg-surface rounded-lg" style={{ width: pageWidth, height: Math.round(pageWidth * 1.414) }}>
                      <div className="w-7 h-7 border-2 border-border border-t-accent rounded-full animate-spin-slow" />
                    </div>
                  }
                />
                <div className="absolute bottom-2 right-3 text-[10px] text-text-muted bg-bg/80 px-2 py-0.5 rounded">
                  {pageNum}
                </div>
              </div>
            ))}
          </div>
        </Document>
        {selection && <SelectionBubble selection={selection} onClose={clearSelection} />}
      </div>
    )
  }

  // Dual page mode (#13)
  if (viewMode === 'dual') {
    return (
      <div
        ref={pageRef}
        className={cn('relative flex items-start justify-center w-full group animate-fade-in py-6 gap-2', !isPanning && 'select-text')}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{ cursor: isPanning ? 'grabbing' : undefined }}
      >
        <button
          onClick={goPrev}
          disabled={currentPage <= 1}
          className="absolute left-6 z-20 h-14 w-14 flex items-center justify-center rounded-full glass opacity-0 -translate-x-4 group-hover:translate-x-0 group-hover:opacity-100 text-text-secondary hover:text-accent hover:scale-105 hover:bg-elevated transition-all duration-300 disabled:!opacity-0 disabled:!pointer-events-none no-drag shadow-lg"
        >
          <ChevronLeft size={24} />
        </button>

        <Document
          file={fileData}
          onLoadSuccess={onDocumentLoad}
          loading={null}
          error={<div className="p-10 text-sm text-red-500">Failed to load PDF</div>}
        >
          <div className="flex gap-2">
            {pagesToRender.map((pageNum) => (
              <div key={pageNum} data-page={pageNum} className="relative">
                <Page
                  pageNumber={pageNum}
                  width={Math.round(pageWidth * 0.5)}
                  renderAnnotationLayer={false}
                  renderTextLayer={true}
                  onRenderSuccess={() => setIsLoading(false)}
                  loading={
                    <div className="flex items-center justify-center bg-surface rounded-lg"
                      style={{ width: Math.round(pageWidth * 0.5), height: Math.round(pageWidth * 0.5 * 1.414) }}>
                      <div className="w-7 h-7 border-2 border-border border-t-accent rounded-full animate-spin-slow" />
                    </div>
                  }
                />
              </div>
            ))}
          </div>
        </Document>

        <button
          onClick={goNext}
          disabled={currentPage >= totalPages}
          className="absolute right-6 z-20 h-14 w-14 flex items-center justify-center rounded-full glass opacity-0 translate-x-4 group-hover:translate-x-0 group-hover:opacity-100 text-text-secondary hover:text-accent hover:scale-105 hover:bg-elevated transition-all duration-300 disabled:!opacity-0 disabled:!pointer-events-none no-drag shadow-lg"
        >
          <ChevronRight size={24} />
        </button>

        {selection && <SelectionBubble selection={selection} onClose={clearSelection} />}
      </div>
    )
  }

  // Single page mode (default)
  return (
    <div
      className={cn('relative flex items-center justify-center w-full group animate-fade-in py-6', !isPanning && 'select-text')}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      style={{ cursor: isPanning ? 'grabbing' : undefined }}
    >
      <button
        onClick={goPrev}
        disabled={currentPage <= 1}
        className="absolute left-6 z-20 h-14 w-14 flex items-center justify-center rounded-full glass opacity-0 -translate-x-4 group-hover:translate-x-0 group-hover:opacity-100 text-text-secondary hover:text-accent hover:scale-105 hover:bg-elevated transition-all duration-300 disabled:!opacity-0 disabled:!pointer-events-none no-drag shadow-lg"
        aria-label="Previous page"
      >
        <ChevronLeft size={24} className="ml-[-2px]" />
      </button>

      <div
        ref={pageRef}
        className="relative"
        data-page={currentPage}
        style={{ opacity: isLoading ? 0.4 : 1, transition: 'opacity 0.2s' }}
      >
        <Document
          file={fileData}
          onLoadSuccess={onDocumentLoad}
          onLoadError={(err) => {
            setIsLoading(false)
            setPdfError(err.message || String(err))
          }}
          loading={null}
          error={
            <div className="flex flex-col items-center gap-2 py-20 text-text-muted">
              <p className="text-sm">Failed to load PDF</p>
              <p className="text-xs text-red-500 max-w-md text-center">{pdfError}</p>
            </div>
          }
        >
          <Page
            key={currentPage}
            pageNumber={currentPage}
            width={pageWidth}
            renderAnnotationLayer={false}
            renderTextLayer={true}
            onRenderSuccess={() => setIsLoading(false)}
            onRenderError={() => setIsLoading(false)}
            loading={
              <div
                className="flex items-center justify-center bg-surface rounded-lg"
                style={{ width: pageWidth, height: Math.round(pageWidth * 1.414) }}
              >
                <div className="w-7 h-7 border-2 border-border border-t-accent rounded-full animate-spin-slow" />
              </div>
            }
          />

          {/* Highlights overlay */}
          {currentPageHighlights.map((hl) => {
            try {
              const rects = JSON.parse(hl.rects) as any[]
              return rects.map((rect, ri) => (
                <div
                  key={`${hl.id}-${ri}`}
                  className="absolute pointer-events-none"
                  style={{
                    left: rect.isPercentage ? `${rect.left}%` : rect.left,
                    top: rect.isPercentage ? `${rect.top}%` : rect.top,
                    width: rect.isPercentage ? `${rect.width}%` : rect.width,
                    height: rect.isPercentage ? `${rect.height}%` : rect.height,
                    background: HIGHLIGHT_COLORS[hl.color] ?? HIGHLIGHT_COLORS.yellow,
                    mixBlendMode: 'multiply'
                  }}
                />
              ))
            } catch {
              return null
            }
          })}
        </Document>

        {selection && <SelectionBubble selection={selection} onClose={clearSelection} />}
      </div>

      <button
        onClick={goNext}
        disabled={currentPage >= totalPages}
        className="absolute right-6 z-20 h-14 w-14 flex items-center justify-center rounded-full glass opacity-0 translate-x-4 group-hover:translate-x-0 group-hover:opacity-100 text-text-secondary hover:text-accent hover:scale-105 hover:bg-elevated transition-all duration-300 disabled:!opacity-0 disabled:!pointer-events-none no-drag shadow-lg"
        aria-label="Next page"
      >
        <ChevronRight size={24} className="mr-[-2px]" />
      </button>
    </div>
  )
}
