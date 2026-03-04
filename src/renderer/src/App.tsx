import React, { useEffect } from 'react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { useUIStore } from './stores/ui.store'
import { useSettingsStore } from './stores/settings.store'
import { LibraryPage } from './pages/LibraryPage'
import { ReaderPage } from './pages/ReaderPage'
import { SettingsPage } from './pages/SettingsPage'
import { StatsPage } from './pages/StatsPage'

function App(): React.JSX.Element {
  const { setTheme, setOllamaAvailable } = useUIStore()
  const { loadSettings } = useSettingsStore()

  useEffect(() => {
    // Load persisted theme (now supports 'system')
    const saved = localStorage.getItem('theme') as 'dark' | 'light' | 'system' | null
    if (saved) setTheme(saved)

    // Load settings from DB
    loadSettings()

    // Check Ollama availability
    window.api.checkOllama().then((status) => {
      setOllamaAvailable(status.available)
    })
  }, [])

  return (
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<LibraryPage />} />
        <Route path="/reader/:id" element={<ReaderPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/stats" element={<StatsPage />} />
      </Routes>
    </MemoryRouter>
  )
}

export default App
