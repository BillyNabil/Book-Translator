import { create } from 'zustand'
import type { Book, Collection, ReadingProgress } from '@shared/types'

type BookWithCover = Book & { coverDataUrl: string | null }

interface LibraryState {
  books: BookWithCover[]
  collections: Collection[]
  progressMap: Record<string, ReadingProgress>
  isLoading: boolean
  searchQuery: string
  viewMode: 'grid' | 'list'
  sortBy: 'recent' | 'title' | 'author' | 'progress'
  filterCollection: string | null

  loadBooks: () => Promise<void>
  loadCollections: () => Promise<void>
  loadProgress: () => Promise<void>
  addBooks: (filePaths: string[], mode: 'copy' | 'link') => Promise<void>
  addBooksBatch: (filePaths: string[], mode: 'copy' | 'link') => Promise<void>
  removeBook: (id: string) => Promise<void>
  updateCover: (id: string, dataUrl: string) => Promise<void>
  updateMeta: (id: string, title: string, author: string, pageCount: number) => Promise<void>
  setSearch: (q: string) => void
  setViewMode: (m: 'grid' | 'list') => void
  setSortBy: (s: 'recent' | 'title' | 'author' | 'progress') => void
  setFilterCollection: (id: string | null) => void
  createCollection: (name: string, color: string) => Promise<void>
  removeCollection: (id: string) => Promise<void>
  setBookCollection: (bookId: string, collectionId: string | null) => Promise<void>
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  books: [],
  collections: [],
  progressMap: {},
  isLoading: false,
  searchQuery: '',
  viewMode: 'grid',
  sortBy: 'recent',
  filterCollection: null,

  loadBooks: async () => {
    set({ isLoading: true })
    try {
      const [books, progressMap, collections] = await Promise.all([
        window.api.listBooks(),
        window.api.getAllProgress(),
        window.api.listCollections()
      ])
      set({ books, progressMap, collections, isLoading: false })
    } catch {
      set({ isLoading: false })
    }
  },

  loadCollections: async () => {
    const collections = await window.api.listCollections()
    set({ collections })
  },

  loadProgress: async () => {
    const progressMap = await window.api.getAllProgress()
    set({ progressMap })
  },

  // Sequential adding (existing behavior)
  addBooks: async (filePaths, mode) => {
    for (const fp of filePaths) {
      const book = await window.api.addBook(fp, mode)
      set((s) => ({ books: [{ ...book, coverDataUrl: null }, ...s.books] }))
    }
  },

  // Parallel batch adding (#29)
  addBooksBatch: async (filePaths, mode) => {
    const books = await window.api.addBooksBatch(filePaths, mode)
    set((s) => ({
      books: [...books.map((b) => ({ ...b, coverDataUrl: null })), ...s.books]
    }))
  },

  removeBook: async (id) => {
    await window.api.removeBook(id)
    set((s) => ({ books: s.books.filter((b) => b.id !== id) }))
  },

  updateCover: async (id, dataUrl) => {
    const coverDataUrl = await window.api.saveBookCover(id, dataUrl)
    set((s) => ({
      books: s.books.map((b) => (b.id === id ? { ...b, coverDataUrl: coverDataUrl ?? dataUrl } : b))
    }))
  },

  updateMeta: async (id, title, author, pageCount) => {
    await window.api.updateBookMeta(id, title, author, pageCount)
    set((s) => ({
      books: s.books.map((b) => (b.id === id ? { ...b, title, author, pageCount } : b))
    }))
  },

  setSearch: (searchQuery) => set({ searchQuery }),
  setViewMode: (viewMode) => set({ viewMode }),
  setSortBy: (sortBy) => set({ sortBy }),
  setFilterCollection: (filterCollection) => set({ filterCollection }),

  createCollection: async (name, color) => {
    const col = await window.api.createCollection(name, color)
    set((s) => ({ collections: [...s.collections, col] }))
  },

  removeCollection: async (id) => {
    await window.api.removeCollection(id)
    set((s) => ({
      collections: s.collections.filter((c) => c.id !== id),
      filterCollection: s.filterCollection === id ? null : s.filterCollection
    }))
  },

  setBookCollection: async (bookId, collectionId) => {
    await window.api.setBookCollection(bookId, collectionId)
    set((s) => ({
      books: s.books.map((b) => (b.id === bookId ? { ...b, collectionId } : b))
    }))
  }
}))

export function useFilteredBooks() {
  const { books, searchQuery, sortBy, filterCollection, progressMap } = useLibraryStore()
  let filtered = [...books]

  // Filter by collection
  if (filterCollection) {
    filtered = filtered.filter((b) => b.collectionId === filterCollection)
  }

  // Filter by search query
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase()
    filtered = filtered.filter(
      (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    )
  }

  // Sort
  filtered.sort((a, b) => {
    if (sortBy === 'title') return a.title.localeCompare(b.title)
    if (sortBy === 'author') return a.author.localeCompare(b.author)
    if (sortBy === 'recent') return (b.lastReadAt ?? b.addedAt) - (a.lastReadAt ?? a.addedAt)
    if (sortBy === 'progress') {
      const pa = progressMap[a.id]
      const pb = progressMap[b.id]
      const percA = pa && pa.totalPages > 0 ? pa.currentPage / pa.totalPages : 0
      const percB = pb && pb.totalPages > 0 ? pb.currentPage / pb.totalPages : 0
      return percB - percA
    }
    return 0
  })

  return filtered
}
