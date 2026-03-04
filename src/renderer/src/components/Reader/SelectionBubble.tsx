import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Globe, Highlighter, X, ChevronDown, Copy, Check } from 'lucide-react'
import type { SelectionInfo } from '../../hooks/useSelection'
import { useTranslate } from '../../hooks/useTranslate'
import { useReaderStore } from '../../stores/reader.store'
import { cn } from '../../utils/cn'

interface SelectionBubbleProps {
  selection: SelectionInfo
  onClose: () => void
}

const HIGHLIGHT_COLORS = [
  { id: 'yellow' as const, bg: 'rgba(251,211,59,0.7)', label: 'Yellow' },
  { id: 'green' as const, bg: 'rgba(52,211,153,0.7)', label: 'Green' },
  { id: 'pink' as const, bg: 'rgba(249,115,148,0.7)', label: 'Pink' },
  { id: 'blue' as const, bg: 'rgba(96,165,250,0.7)', label: 'Blue' }
]

import { createPortal } from 'react-dom'

export function SelectionBubble({ selection, onClose }: SelectionBubbleProps) {
  const { translateSelection, translatedText, model, isLoading, error } = useTranslate()
  const { addHighlight, book, currentPage } = useReaderStore()
  const [showTranslation, setShowTranslation] = useState(false)
  const [showHighlightPicker, setShowHighlightPicker] = useState(false)
  const [copied, setCopied] = useState(false)

  // selection.x / y are viewport coordinates — use position:fixed so no offset math needed
  const x = selection.x
  const y = selection.y

  const handleCopy = useCallback(async () => {
    if (!translatedText) return
    try {
      await navigator.clipboard.writeText(translatedText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* ignore */
    }
  }, [translatedText])

  async function handleTranslate() {
    setShowTranslation(true)
    setShowHighlightPicker(false)
    await translateSelection(selection.text, selection.context)
  }

  async function handleHighlight(color: (typeof HIGHLIGHT_COLORS)[number]['id']) {
    if (!book) return
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    const range = sel.getRangeAt(0)
    // Find the page wrapper for the current page, then get the canvas within it
    const pageWrapper = document.querySelector(`[data-page="${currentPage}"]`)
    const pageEl = pageWrapper
      ? pageWrapper.querySelector('.react-pdf__Page')
      : document.querySelector('.react-pdf__Page')
    if (!pageEl) return
    const pageRect = pageEl.getBoundingClientRect()

    const clientRects = Array.from(range.getClientRects()).map((r) => ({
      left: ((r.left - pageRect.left) / pageRect.width) * 100,
      top: ((r.top - pageRect.top) / pageRect.height) * 100,
      width: (r.width / pageRect.width) * 100,
      height: (r.height / pageRect.height) * 100,
      isPercentage: true
    }))

    await addHighlight({
      bookId: book.id,
      page: currentPage,
      text: selection.text,
      color,
      rects: JSON.stringify(clientRects)
    })
    onClose()
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      data-selection-bubble
      className="fixed z-40 pointer-events-auto"
      style={{ left: x, top: y, transform: 'translate(-50%, -100%)' }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 4 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92 }}
        transition={{ duration: 0.15 }}
        className="relative"
      >
        {/* Main action bar */}
        <div className="flex items-center gap-0.5 px-1 py-1 rounded-lg bg-elevated border border-border shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
          <button
            onClick={handleTranslate}
            disabled={isLoading}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all no-drag',
              'hover:bg-accent-subtle text-text-secondary hover:text-accent',
              showTranslation && 'bg-accent-subtle text-accent'
            )}
          >
            {isLoading ? (
              <span className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin-slow" />
            ) : (
              <Globe size={13} />
            )}
            Translate
          </button>

          <div className="w-px h-4 bg-border" />

          <button
            onClick={() => {
              setShowHighlightPicker((p) => !p)
              setShowTranslation(false)
            }}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all no-drag',
              'hover:bg-elevated text-text-secondary hover:text-text-primary',
              showHighlightPicker && 'bg-elevated text-text-primary'
            )}
          >
            <Highlighter size={13} />
            Highlight
            <ChevronDown
              size={11}
              className={cn('transition-transform', showHighlightPicker && 'rotate-180')}
            />
          </button>

          <div className="w-px h-4 bg-border" />

          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-text-muted hover:text-text-primary hover:bg-elevated transition-all no-drag"
          >
            <X size={12} />
          </button>
        </div>

        {/* Highlight color picker */}
        <AnimatePresence>
          {showHighlightPicker && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12 }}
              className="absolute top-full left-0 mt-1.5 flex gap-2 px-3 py-2.5 rounded-lg bg-elevated border border-border shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
            >
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => handleHighlight(c.id)}
                  title={c.label}
                  className="w-5 h-5 rounded-full transition-transform hover:scale-110 no-drag border border-white/20"
                  style={{ background: c.bg }}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Translation result */}
        <AnimatePresence>
          {showTranslation && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 w-[340px] max-w-[calc(100vw-32px)] p-4 rounded-xl bg-elevated border border-border shadow-[0_8px_32px_rgba(0,0,0,0.7)]"
            >
              {isLoading ? (
                <div className="space-y-2">
                  <div className="skeleton h-3 w-full" />
                  <div className="skeleton h-3 w-4/5" />
                  <div className="skeleton h-3 w-3/5" />
                </div>
              ) : error ? (
                <div className="text-xs text-red-400 flex flex-col gap-1">
                  <span className="font-medium">Translation failed</span>
                  <span className="opacity-70">Make sure Ollama is running</span>
                </div>
              ) : translatedText ? (
                <div>
                  <div className="flex items-center justify-between mb-3 border-b border-border/50 pb-2">
                    <p className="text-[11px] text-text-muted font-semibold uppercase tracking-wider">
                      Terjemahan
                    </p>
                    <div className="flex items-center gap-2">
                      {model && (
                        <span className="text-[10px] text-accent/90 border border-accent/20 bg-accent/10 px-2 py-0.5 rounded-full max-w-[120px] truncate">
                          {model}
                        </span>
                      )}
                      <button
                        onClick={handleCopy}
                        title="Salin terjemahan"
                        className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface transition-all no-drag"
                      >
                        {copied ? <Check size={12} className="text-success" /> : <Copy size={12} />}
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-text-primary leading-relaxed">{translatedText}</p>
                  <p className="border-l-2 border-border pl-2 text-[11px] text-text-muted mt-3 line-clamp-2 italic opacity-70 bg-surface/30 py-1.5 px-2 rounded-r-sm">
                    {selection.text}
                  </p>
                </div>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>,
    document.body
  )
}
