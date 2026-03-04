import { useState, useRef, useCallback } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import { ChevronLeft, ChevronRight, Check, X, Image } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '../../utils/cn'

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString()

interface CoverPickerModalProps {
  buffer: ArrayBuffer
  totalPages: number
  onConfirm: (dataUrl: string) => void
  onClose: () => void
}

export function CoverPickerModal({
  buffer,
  totalPages,
  onConfirm,
  onClose
}: CoverPickerModalProps) {
  const [page, setPage] = useState(1)
  const [numPages, setNumPages] = useState(totalPages || 1)
  const [pageInput, setPageInput] = useState('')
  const [showInput, setShowInput] = useState(false)
  const [isRendering, setIsRendering] = useState(true)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const goPrev = useCallback(() => {
    setPage((p) => {
      if (p <= 1) return p
      setIsRendering(true)
      return p - 1
    })
  }, [])

  const goNext = useCallback(() => {
    setPage((p) => {
      if (p >= numPages) return p
      setIsRendering(true)
      return p + 1
    })
  }, [numPages])

  function handlePickPage() {
    const canvas = canvasRef.current
    if (!canvas) return
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    onConfirm(dataUrl)
  }

  function handlePageSubmit() {
    const n = parseInt(pageInput)
    if (n >= 1 && n <= numPages) {
      setPage(n)
      setIsRendering(true)
    }
    setShowInput(false)
    setPageInput('')
  }

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

        {/* Modal */}
        <motion.div
          className="relative z-10 flex flex-col items-center gap-4 bg-surface border border-border/60 rounded-2xl shadow-2xl p-6 w-[380px]"
          initial={{ scale: 0.92, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.92, opacity: 0, y: 16 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {/* Header */}
          <div className="w-full flex items-center justify-between">
            <div className="flex items-center gap-2 text-text-primary">
              <Image size={16} className="text-accent" />
              <span className="text-sm font-semibold">Choose Cover Page</span>
            </div>
            <button
              className="h-7 w-7 rounded-lg flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-elevated transition-colors"
              onClick={onClose}
            >
              <X size={15} />
            </button>
          </div>

          {/* Page preview */}
          <div className="relative w-full flex items-center justify-center">
            {/* Prev */}
            <button
              onClick={goPrev}
              disabled={page <= 1}
              className="absolute left-0 z-10 h-10 w-10 flex items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60 disabled:opacity-20 disabled:pointer-events-none transition-all"
            >
              <ChevronLeft size={20} />
            </button>

            {/* PDF Page */}
            <div
              className={cn(
                'relative rounded-lg overflow-hidden border border-border/40 shadow-lg transition-opacity duration-200',
                isRendering ? 'opacity-40' : 'opacity-100'
              )}
              style={{ width: 240, minHeight: 340 }}
            >
              <Document
                file={buffer}
                onLoadSuccess={({ numPages: n }) => setNumPages(n)}
                loading={null}
                error={null}
              >
                <Page
                  key={page}
                  pageNumber={page}
                  width={240}
                  renderAnnotationLayer={false}
                  renderTextLayer={false}
                  canvasRef={canvasRef}
                  onRenderSuccess={() => setIsRendering(false)}
                  onRenderError={() => setIsRendering(false)}
                  loading={
                    <div
                      className="flex items-center justify-center bg-elevated"
                      style={{ width: 240, height: 340 }}
                    >
                      <div className="w-6 h-6 border-2 border-border border-t-accent rounded-full animate-spin" />
                    </div>
                  }
                />
              </Document>

              {/* Rendering spinner overlay */}
              {isRendering && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                  <div className="w-6 h-6 border-2 border-border border-t-accent rounded-full animate-spin" />
                </div>
              )}
            </div>

            {/* Next */}
            <button
              onClick={goNext}
              disabled={page >= numPages}
              className="absolute right-0 z-10 h-10 w-10 flex items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/60 disabled:opacity-20 disabled:pointer-events-none transition-all"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          {/* Page indicator */}
          <div className="flex items-center gap-2">
            {showInput ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handlePageSubmit()
                }}
                className="flex items-center gap-1"
              >
                <input
                  autoFocus
                  type="number"
                  min={1}
                  max={numPages}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={handlePageSubmit}
                  className="w-16 text-center text-sm bg-elevated border border-border rounded-lg px-2 py-1 text-text-primary focus:outline-none focus:border-accent"
                />
                <span className="text-xs text-text-muted">/ {numPages}</span>
              </form>
            ) : (
              <button
                className="text-sm text-text-muted hover:text-text-primary transition-colors"
                onClick={() => {
                  setShowInput(true)
                  setPageInput(String(page))
                }}
              >
                Page <span className="text-text-primary font-medium">{page}</span> / {numPages}
              </button>
            )}
          </div>

          {/* Actions */}
          <div className="w-full flex gap-2 pt-1">
            <button
              className="flex-1 py-2 rounded-xl border border-border/60 text-sm text-text-muted hover:text-text-primary hover:bg-elevated transition-colors"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="flex-1 py-2 rounded-xl bg-accent text-white text-sm font-medium hover:bg-accent/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              disabled={isRendering}
              onClick={handlePickPage}
            >
              <Check size={15} />
              Set as Cover
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
