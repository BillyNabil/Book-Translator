import { create } from 'zustand'
import type { Book, Bookmark, Highlight, Note } from '@shared/types'

type ViewMode = 'single' | 'continuous' | 'dual'

interface OutlineItem {
  title: string
  dest: any
  items?: OutlineItem[]
  page?: number
}

interface ReaderState {
  book: (Book & { coverDataUrl: string | null }) | null
  pdfBuffer: Uint8Array | null
  currentPage: number
  totalPages: number
  zoom: number
  viewMode: ViewMode
  sidebarTab: 'toc' | 'bookmarks' | 'notes' | null
  translatePanelOpen: boolean
  pageTranslation: { text: string; model: string } | null
  pageTranslating: boolean
  streamingText: string
  streamingRequestId: string | null
  bookmarks: Bookmark[]
  highlights: Highlight[]
  notes: Note[]
  searchQuery: string
  searchResults: number[]
  outline: OutlineItem[]
  isFullscreen: boolean
  pageHistory: number[]
  pageHistoryIndex: number
  readingSessionId: string | null
  sessionStartPage: number

  openBook: (book: Book & { coverDataUrl: string | null }) => Promise<void>
  closeBook: () => void
  setPage: (page: number) => void
  setTotalPages: (n: number) => void
  setZoom: (z: number) => void
  zoomIn: () => void
  zoomOut: () => void
  zoomFit: () => void
  setViewMode: (mode: ViewMode) => void
  setSidebarTab: (tab: 'toc' | 'bookmarks' | 'notes' | null) => void
  setTranslatePanelOpen: (open: boolean) => void
  translateCurrentPage: (text: string) => Promise<void>
  translateCurrentPageCached: (text: string) => Promise<void>
  startStreamTranslation: (text: string) => void
  setStreamingText: (text: string) => void
  addBookmark: (page: number, label: string) => Promise<void>
  removeBookmark: (id: string) => Promise<void>
  addHighlight: (highlight: Omit<Highlight, 'id' | 'createdAt'>) => Promise<void>
  removeHighlight: (id: string) => Promise<void>
  addNote: (page: number, content: string) => Promise<void>
  updateNote: (id: string, content: string) => Promise<void>
  removeNote: (id: string) => Promise<void>
  setSearchQuery: (q: string) => void
  setSearchResults: (pages: number[]) => void
  setOutline: (outline: OutlineItem[]) => void
  toggleFullscreen: () => Promise<void>
  goBack: () => void
  goForward: () => void
}

let cleanupStreamListeners: (() => void) | null = null

export const useReaderStore = create<ReaderState>((set, get) => ({
  book: null,
  pdfBuffer: null,
  currentPage: 1,
  totalPages: 0,
  zoom: 1.0,
  viewMode: 'single',
  sidebarTab: null,
  translatePanelOpen: false,
  pageTranslation: null,
  pageTranslating: false,
  streamingText: '',
  streamingRequestId: null,
  bookmarks: [],
  highlights: [],
  notes: [],
  searchQuery: '',
  searchResults: [],
  outline: [],
  isFullscreen: false,
  pageHistory: [1],
  pageHistoryIndex: 0,
  readingSessionId: null,
  sessionStartPage: 1,

  openBook: async (book) => {
    const rawBuffer = await window.api.getBookBuffer(book.id)
    const buffer = rawBuffer ? new Uint8Array(rawBuffer) : null
    const progress = await window.api.getProgress(book.id)
    const bookmarks = await window.api.getBookmarks(book.id)
    const highlights = await window.api.getHighlights(book.id)
    const notes = await window.api.getNotes(book.id)

    const startPage = progress?.currentPage ?? 1

    // Start reading session (#19)
    let sessionId: string | null = null
    try {
      sessionId = await window.api.startReadingSession(book.id)
    } catch { /* ignore */ }

    // Setup streaming listeners
    if (cleanupStreamListeners) cleanupStreamListeners()
    const unsub1 = window.api.onStreamChunk((data) => {
      const state = get()
      if (data.requestId === state.streamingRequestId) {
        set({ streamingText: data.chunk })
      }
    })
    const unsub2 = window.api.onStreamDone((data) => {
      const state = get()
      if (data.requestId === state.streamingRequestId) {
        set({
          pageTranslation: { text: data.translatedText, model: data.model },
          pageTranslating: false,
          streamingText: '',
          streamingRequestId: null
        })
      }
    })
    const unsub3 = window.api.onStreamError((data) => {
      const state = get()
      if (data.requestId === state.streamingRequestId) {
        set({ pageTranslating: false, streamingText: '', streamingRequestId: null })
      }
    })
    cleanupStreamListeners = () => { unsub1(); unsub2(); unsub3() }

    set({
      book,
      pdfBuffer: buffer,
      currentPage: startPage,
      totalPages: progress?.totalPages ?? 0,
      bookmarks,
      highlights,
      notes,
      pageTranslation: null,
      translatePanelOpen: false,
      sidebarTab: null,
      searchQuery: '',
      searchResults: [],
      outline: [],
      pageHistory: [startPage],
      pageHistoryIndex: 0,
      readingSessionId: sessionId,
      sessionStartPage: startPage,
      streamingText: '',
      streamingRequestId: null
    })
  },

  closeBook: () => {
    const { book, currentPage, totalPages, readingSessionId, sessionStartPage } = get()
    if (book && currentPage > 0) {
      window.api.setProgress(book.id, currentPage, totalPages)
    }
    // End reading session
    if (readingSessionId) {
      const pagesRead = Math.abs(currentPage - sessionStartPage) + 1
      window.api.endReadingSession(readingSessionId, pagesRead).catch(() => {})
    }
    if (cleanupStreamListeners) {
      cleanupStreamListeners()
      cleanupStreamListeners = null
    }
    set({
      book: null,
      pdfBuffer: null,
      currentPage: 1,
      totalPages: 0,
      pageTranslation: null,
      readingSessionId: null,
      streamingText: '',
      streamingRequestId: null,
      outline: []
    })
  },

  setPage: (page) => {
    const { book, totalPages, pageHistory, pageHistoryIndex } = get()

    // Add to page history (#17)
    const newHistory = pageHistory.slice(0, pageHistoryIndex + 1)
    if (newHistory[newHistory.length - 1] !== page) {
      newHistory.push(page)
    }

    set({
      currentPage: page,
      pageTranslation: null,
      streamingText: '',
      pageHistory: newHistory,
      pageHistoryIndex: newHistory.length - 1
    })
    if (book) window.api.setProgress(book.id, page, totalPages)
  },

  setTotalPages: (n) => set({ totalPages: n }),

  setZoom: (z) => set({ zoom: Math.min(3, Math.max(0.5, z)) }),
  zoomIn: () => get().setZoom(Math.round((get().zoom + 0.05) * 100) / 100),
  zoomOut: () => get().setZoom(Math.round((get().zoom - 0.05) * 100) / 100),
  zoomFit: () => set({ zoom: 1.0 }),

  setViewMode: (viewMode) => set({ viewMode }),

  setSidebarTab: (tab) => set((s) => ({ sidebarTab: s.sidebarTab === tab ? null : tab })),

  setTranslatePanelOpen: (open) => {
    if (!open) set({ translatePanelOpen: false, pageTranslation: null, streamingText: '' })
    else set({ translatePanelOpen: true })
  },

  translateCurrentPage: async (text) => {
    set({ pageTranslating: true, pageTranslation: null, streamingText: '' })
    try {
      const result = await window.api.translatePage(text)
      set({
        pageTranslation: { text: result.translatedText, model: result.model },
        pageTranslating: false
      })
    } catch {
      set({ pageTranslating: false })
    }
  },

  // Translate with cache (#9)
  translateCurrentPageCached: async (text) => {
    const { book, currentPage } = get()
    if (!book) return
    set({ pageTranslating: true, pageTranslation: null, streamingText: '' })
    try {
      const result = await window.api.translatePageWithCache(book.id, currentPage, text)
      set({
        pageTranslation: { text: result.translatedText, model: result.model },
        pageTranslating: false
      })
    } catch {
      set({ pageTranslating: false })
    }
  },

  // Streaming translation (#8)
  startStreamTranslation: (text) => {
    const requestId = `stream-${Date.now()}-${Math.random().toString(36).slice(2)}`
    set({
      pageTranslating: true,
      pageTranslation: null,
      streamingText: '',
      streamingRequestId: requestId
    })
    window.api.translateStream(text, 'page', '', requestId)
  },

  setStreamingText: (streamingText) => set({ streamingText }),

  addBookmark: async (page, label) => {
    const { book } = get()
    if (!book) return
    const bm = await window.api.addBookmark(book.id, page, label)
    set((s) => ({ bookmarks: [...s.bookmarks, bm] }))
  },

  removeBookmark: async (id) => {
    await window.api.removeBookmark(id)
    set((s) => ({ bookmarks: s.bookmarks.filter((b) => b.id !== id) }))
  },

  addHighlight: async (highlight) => {
    const hl = await window.api.addHighlight(highlight)
    set((s) => ({ highlights: [...s.highlights, hl] }))
  },

  removeHighlight: async (id) => {
    await window.api.removeHighlight(id)
    set((s) => ({ highlights: s.highlights.filter((h) => h.id !== id) }))
  },

  addNote: async (page, content) => {
    const { book } = get()
    if (!book) return
    const note = await window.api.addNote(book.id, page, content)
    set((s) => ({ notes: [...s.notes, note] }))
  },

  updateNote: async (id, content) => {
    await window.api.updateNote(id, content)
    set((s) => ({
      notes: s.notes.map((n) => (n.id === id ? { ...n, content, updatedAt: Date.now() } : n))
    }))
  },

  removeNote: async (id) => {
    await window.api.removeNote(id)
    set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }))
  },

  setSearchQuery: (q) => set({ searchQuery: q }),
  setSearchResults: (pages) => set({ searchResults: pages }),
  setOutline: (outline) => set({ outline }),

  toggleFullscreen: async () => {
    const isFs = await window.api.toggleFullscreen()
    set({ isFullscreen: isFs })
  },

  // Page history navigation (#17)
  goBack: () => {
    const { pageHistory, pageHistoryIndex } = get()
    if (pageHistoryIndex > 0) {
      const newIndex = pageHistoryIndex - 1
      const page = pageHistory[newIndex]
      set({
        currentPage: page,
        pageHistoryIndex: newIndex,
        pageTranslation: null,
        streamingText: ''
      })
      const { book, totalPages } = get()
      if (book) window.api.setProgress(book.id, page, totalPages)
    }
  },

  goForward: () => {
    const { pageHistory, pageHistoryIndex } = get()
    if (pageHistoryIndex < pageHistory.length - 1) {
      const newIndex = pageHistoryIndex + 1
      const page = pageHistory[newIndex]
      set({
        currentPage: page,
        pageHistoryIndex: newIndex,
        pageTranslation: null,
        streamingText: ''
      })
      const { book, totalPages } = get()
      if (book) window.api.setProgress(book.id, page, totalPages)
    }
  }
}))
