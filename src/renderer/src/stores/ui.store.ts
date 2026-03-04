import { create } from 'zustand'

type Theme = 'dark' | 'light' | 'system'
type ResolvedTheme = 'dark' | 'light'

interface UIState {
  theme: Theme
  resolvedTheme: ResolvedTheme
  ollamaAvailable: boolean | null
  toggleTheme: () => void
  setTheme: (t: Theme) => void
  setOllamaAvailable: (v: boolean) => void
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme === 'system') return getSystemTheme()
  return theme
}

function applyTheme(resolved: ResolvedTheme): void {
  if (resolved === 'light') {
    document.documentElement.classList.add('light')
  } else {
    document.documentElement.classList.remove('light')
  }
}

const savedTheme = (localStorage.getItem('theme') ?? 'dark') as Theme
const initialResolved = resolveTheme(savedTheme)
applyTheme(initialResolved)

// Listen for system theme changes
if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    const state = useUIStore.getState()
    if (state.theme === 'system') {
      const resolved = getSystemTheme()
      applyTheme(resolved)
      useUIStore.setState({ resolvedTheme: resolved })
    }
  })
}

export const useUIStore = create<UIState>((set, get) => ({
  theme: savedTheme,
  resolvedTheme: initialResolved,
  ollamaAvailable: null,

  toggleTheme: () =>
    set((s) => {
      const order: Theme[] = ['dark', 'light', 'system']
      const idx = order.indexOf(s.theme)
      const next = order[(idx + 1) % order.length]
      const resolved = resolveTheme(next)
      applyTheme(resolved)
      localStorage.setItem('theme', next)
      return { theme: next, resolvedTheme: resolved }
    }),

  setTheme: (theme) =>
    set(() => {
      const resolved = resolveTheme(theme)
      applyTheme(resolved)
      localStorage.setItem('theme', theme)
      return { theme, resolvedTheme: resolved }
    }),

  setOllamaAvailable: (v) => set({ ollamaAvailable: v })
}))
