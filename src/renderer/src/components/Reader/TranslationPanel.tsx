import { useEffect, useRef, useCallback, useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Copy, Check, Languages, Zap, RefreshCw } from 'lucide-react'
import { useReaderStore } from '../../stores/reader.store'
import { useSettingsStore } from '../../stores/settings.store'
import { cn } from '../../utils/cn'
import { pdfjs } from 'react-pdf'

import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

interface TranslationPanelProps {
  isOpen: boolean
  onClose: () => void
  parallel?: boolean
}

export function TranslationPanel({ isOpen, onClose, parallel = false }: TranslationPanelProps) {
  const {
    book, pdfBuffer, currentPage, totalPages,
    pageTranslation, pageTranslating, streamingText,
    translateCurrentPageCached, startStreamTranslation,
    setTranslatePanelOpen
  } = useReaderStore()

  const { settings } = useSettingsStore()
  const [copied, setCopied] = useState(false)
  const [useStreaming, setUseStreaming] = useState(true)
  const [extractedText, setExtractedText] = useState('')
  const [extracting, setExtracting] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const prevPageRef = useRef<number>(0)

  const fontSize = settings?.fontSize ?? 14
  const sourceLang = settings?.sourceLanguage ?? 'English'
  const targetLang = settings?.targetLanguage ?? 'Indonesian'

  // Extract text from current PDF page
  const extractPageText = useCallback(async () => {
    if (!pdfBuffer || !currentPage) return ''
    try {
      setExtracting(true)
      const doc = await pdfjs.getDocument({ data: pdfBuffer.slice(0) as any }).promise
      const page = await doc.getPage(currentPage)
      const tc = await page.getTextContent()
      const text = tc.items.map((item: any) => item.str).join(' ').trim()
      setExtractedText(text)
      setExtracting(false)
      return text
    } catch {
      setExtracting(false)
      return ''
    }
  }, [pdfBuffer, currentPage])

  // Auto-translate when page changes
  useEffect(() => {
    if (!isOpen || !book) return
    if (currentPage === prevPageRef.current && pageTranslation) return
    prevPageRef.current = currentPage

    let cancelled = false
    async function autoTranslate() {
      const text = await extractPageText()
      if (!text || cancelled) return
      if (useStreaming) {
        startStreamTranslation(text)
      } else {
        translateCurrentPageCached(text)
      }
    }
    autoTranslate()
    return () => { cancelled = true }
  }, [isOpen, currentPage, book])

  // Retranslate with latest text
  const handleRetranslate = useCallback(async () => {
    const text = extractedText || await extractPageText()
    if (!text) return
    if (useStreaming) {
      startStreamTranslation(text)
    } else {
      translateCurrentPageCached(text)
    }
  }, [extractedText, extractPageText, useStreaming, startStreamTranslation, translateCurrentPageCached])

  const handleCopy = useCallback(async () => {
    const text = pageTranslation?.text || streamingText
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch { /* ignore */ }
  }, [pageTranslation, streamingText])

  const handleClose = useCallback(() => {
    setTranslatePanelOpen(false)
    onClose()
  }, [onClose, setTranslatePanelOpen])

  // Display content
  const displayText = useMemo(() => {
    if (streamingText && pageTranslating) return streamingText
    if (pageTranslation?.text) return pageTranslation.text
    return ''
  }, [streamingText, pageTranslating, pageTranslation])

  const _isReady = !pageTranslating && !extracting
  const showContent = displayText || pageTranslating || extracting

  // Parallel (side-by-side) mode
  if (parallel) {
    return (
      <div className="h-full flex flex-col bg-bg border-l border-border" style={{ minWidth: 340, maxWidth: 500 }}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Languages size={16} className="text-accent" />
            <span className="text-sm font-medium">{sourceLang} → {targetLang}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setUseStreaming(!useStreaming)}
              className={cn(
                'p-1.5 rounded-md transition-colors',
                useStreaming ? 'text-accent bg-accent/10' : 'text-text-muted hover:text-text-secondary'
              )}
              title={useStreaming ? 'Streaming mode (live)' : 'Cache mode (faster for revisits)'}
            >
              <Zap size={14} />
            </button>
            <button
              onClick={handleRetranslate}
              disabled={pageTranslating}
              className="p-1.5 rounded-md text-text-muted hover:text-text-secondary transition-colors disabled:opacity-50"
              title="Retranslate"
            >
              <RefreshCw size={14} className={pageTranslating ? 'animate-spin' : ''} />
            </button>
            <button onClick={handleClose} className="p-1.5 rounded-md text-text-muted hover:text-text-secondary transition-colors">
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {extracting && (
            <div className="flex items-center gap-2 text-text-muted text-sm mb-3">
              <div className="w-4 h-4 border-2 border-border border-t-accent rounded-full animate-spin" />
              Extracting text...
            </div>
          )}

          {pageTranslating && !displayText && (
            <TranslationSkeleton />
          )}

          {displayText && (
            <div
              className={cn('text-text-primary leading-relaxed whitespace-pre-wrap', pageTranslating && !streamingText && 'opacity-60')}
              style={{ fontSize }}
            >
              {displayText}
              {pageTranslating && streamingText && (
                <span className="inline-block w-1.5 h-4 bg-accent animate-pulse ml-0.5 rounded-sm" />
              )}
            </div>
          )}

          {!showContent && !extracting && (
            <div className="flex flex-col items-center justify-center h-full text-text-muted">
              <Languages size={32} className="mb-3 opacity-40" />
              <p className="text-sm">Translation will appear here</p>
              <p className="text-xs mt-1 opacity-60">Navigate to a page to auto-translate</p>
            </div>
          )}
        </div>

        {pageTranslation?.model && (
          <div className="px-4 py-2 border-t border-border flex items-center justify-between text-xs text-text-muted">
            <span>Model: {pageTranslation.model}</span>
            <button
              onClick={handleCopy}
              className="flex items-center gap-1 hover:text-text-secondary transition-colors"
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        )}
      </div>
    )
  }

  // Overlay mode (bottom panel)
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ duration: 0.2 }}
          className="absolute bottom-4 left-4 right-4 z-30 max-h-[50vh] bg-elevated border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-border flex-shrink-0">
            <div className="flex items-center gap-2">
              <Languages size={15} className="text-accent" />
              <span className="text-sm font-medium">{sourceLang} → {targetLang}</span>
              <span className="text-xs text-text-muted ml-1">
                Page {currentPage}{totalPages ? ` / ${totalPages}` : ''}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setUseStreaming(!useStreaming)}
                className={cn(
                  'px-2 py-1 rounded text-xs flex items-center gap-1 transition-colors',
                  useStreaming ? 'text-accent bg-accent/10' : 'text-text-muted hover:text-text-secondary'
                )}
                title={useStreaming ? 'Streaming mode' : 'Cached mode'}
              >
                <Zap size={12} />
                {useStreaming ? 'Stream' : 'Cache'}
              </button>
              <button
                onClick={handleRetranslate}
                disabled={pageTranslating}
                className="p-1.5 rounded text-text-muted hover:text-text-secondary disabled:opacity-50 transition-colors"
                title="Retranslate"
              >
                <RefreshCw size={14} className={pageTranslating ? 'animate-spin' : ''} />
              </button>
              {displayText && (
                <button
                  onClick={handleCopy}
                  className="p-1.5 rounded text-text-muted hover:text-text-secondary transition-colors"
                >
                  {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
                </button>
              )}
              <button onClick={handleClose} className="p-1.5 rounded text-text-muted hover:text-text-secondary transition-colors">
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {extracting && (
              <div className="flex items-center gap-2 text-text-muted text-sm">
                <div className="w-4 h-4 border-2 border-border border-t-accent rounded-full animate-spin" />
                Extracting text...
              </div>
            )}

            {pageTranslating && !displayText && <TranslationSkeleton />}

            {displayText && (
              <div
                className="text-text-primary leading-relaxed whitespace-pre-wrap"
                style={{ fontSize }}
              >
                {displayText}
                {pageTranslating && streamingText && (
                  <span className="inline-block w-1.5 h-4 bg-accent animate-pulse ml-0.5 rounded-sm" />
                )}
              </div>
            )}

            {!showContent && !extracting && (
              <div className="text-center text-text-muted text-sm py-4">
                <p>No translation yet</p>
                <p className="text-xs mt-1 opacity-60">Navigate to a page to auto-translate</p>
              </div>
            )}
          </div>

          {/* Footer */}
          {pageTranslation?.model && (
            <div className="px-4 py-1.5 border-t border-border text-xs text-text-muted">
              Model: {pageTranslation.model}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function TranslationSkeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      {[85, 100, 70, 95, 60].map((w, i) => (
        <div key={i} className="h-3.5 rounded-md bg-surface" style={{ width: `${w}%` }} />
      ))}
    </div>
  )
}
