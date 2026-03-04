import { useState, useEffect, useCallback, RefObject } from 'react'

export interface SelectionInfo {
  text: string
  context: string
  x: number
  y: number
}

export function useSelection(containerRef: RefObject<HTMLElement | null>) {
  const [selection, setSelection] = useState<SelectionInfo | null>(null)

  const handleMouseUp = useCallback(() => {
    // Small delay on touch so browser finishes updating the selection
    const run = () => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || !sel.toString().trim()) return

      const text = sel.toString().trim()
      if (text.length < 2) return

      const range = sel.getRangeAt(0)
      const rect = range.getBoundingClientRect()

      // Get surrounding context using range offset (handles repeated words correctly)
      const fullText = range.startContainer?.textContent ?? ''
      const startIndex = Math.max(0, range.startOffset - 100)
      const endIndex = Math.min(fullText.length, range.startOffset + text.length + 200)
      const context = fullText.slice(startIndex, endIndex)

      setSelection({
        text,
        context,
        x: rect.left + rect.width / 2,
        y: rect.top - 8
      })
    }
    run()
  }, [])

  const clearSelection = useCallback(() => {
    setSelection(null)
    window.getSelection()?.removeAllRanges()
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    container.addEventListener('mouseup', handleMouseUp)
    container.addEventListener('touchend', handleMouseUp)

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clearSelection()
    }
    document.addEventListener('keydown', handleKeyDown)

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = (e as MouseEvent).target as HTMLElement
      // Don't clear when clicking the selection bubble itself
      if (target.closest('[data-selection-bubble]')) return
      clearSelection()
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)

    return () => {
      container.removeEventListener('mouseup', handleMouseUp)
      container.removeEventListener('touchend', handleMouseUp)
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
    }
  }, [containerRef, handleMouseUp, clearSelection])

  return { selection, clearSelection }
}
