# Book Translator

A cross-platform desktop application built with **Electron + React + TypeScript** that lets you read PDF books and translate them in real-time using a locally running [Ollama](https://ollama.ai) LLM — no cloud, no API keys required.

---

## Features

### 📚 Library
- **Add books** via file picker, drag & drop, or batch import (PDF & EPUB)
- **Grid / List view** with cover images, progress indicators, and metadata
- **Collections** — group books into color-coded collections
- **Tags** — freely tag books for organization
- **Sort & search** by title, author, recently added, or last read
- **Dual storage modes** — copy file into app's managed folder, or link to the original file

### 📖 Reader
- **PDF rendering** powered by `pdf.js` via `react-pdf`
- **Three view modes** — Single page, Dual page (side-by-side), Continuous scroll
- **Zoom** — buttons, Ctrl+Scroll, or fit-to-width
- **Keyboard navigation** — Arrow keys for page turns, F11 for fullscreen
- **Alt+Drag** — pan the page when zoomed in
- **Reading progress** — automatically saved and restored per book
- **Page history** — back/forward navigation within a reading session
- **Text search** — search across all pages, jump to first match
- **Table of contents** sidebar (from PDF outline)

### 🌐 Translation
- **Page translation** — translates the full text of the current page
- **Streaming mode** — live token-by-token output via Ollama
- **Cached mode** — previously translated pages are served instantly from SQLite cache
- **Selection translation** — select any text, get a pop-up translation
- **Parallel panel** — side-by-side translation panel next to the PDF
- **Custom glossary** — define terms that are always translated a specific way
- **Language pair** — configurable source and target language
- **Primary + fallback model** — automatic fallback if the primary model is unavailable

### 🗒️ Annotations
- **Bookmarks** — bookmark any page with a custom label
- **Highlights** — 4 colors (yellow, green, pink, blue)
- **Notes** — page-level notes, editable and deletable
- **Export** — export notes and highlights per book as Markdown or JSON

### 📊 Reading Statistics
- Total books, pages read, reading time, daily streak
- Sessions and pages this week
- Per-book breakdown: pages, sessions, total time, last read date

### 📱 Mobile Access
- Built-in Express server (port `7777`) — browse and read your library from any browser on the same Wi-Fi
- **ngrok tunnel** — expose your library over the internet with a single click
- Byte-range PDF streaming for efficient page-by-page delivery

### ⚙️ Settings
- Ollama host, models, GPU/VRAM usage monitor
- Theme (Dark / Light / System)
- Font size, reading width, default view mode
- Books folder location, ngrok auth token

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Electron 39 |
| Frontend | React 19 + TypeScript |
| Bundler | electron-vite (Vite 7) |
| Styling | Tailwind CSS v4 |
| PDF Rendering | react-pdf + pdfjs-dist |
| State | Zustand |
| Animations | Framer Motion |
| Icons | Lucide React |
| Database | better-sqlite3 (local SQLite) |
| Translation | Ollama (local LLM) |
| Mobile Server | Express + compression |
| Tunnel | @ngrok/ngrok |
| Router | React Router v7 |

---

## Prerequisites

- [Node.js](https://nodejs.org) 18+
- [Ollama](https://ollama.ai) installed and running locally

```bash
# Pull a translation-capable model
ollama pull gemma3:4b
```

---

## Getting Started

```bash
# Clone the repo
git clone https://github.com/BillyNabil/Book-Translator.git
cd Book-Translator

# Install dependencies
npm install

# Start in development mode
npm run dev
```

---

## Build

```bash
# Windows installer
npm run build:win

# macOS DMG
npm run build:mac

# Linux (AppImage / Snap / Deb)
npm run build:linux
```

---

## Project Structure

```
src/
├── main/                    # Electron main process
│   ├── index.ts             # App entry, window creation
│   ├── ipc/                 # IPC handlers (books, reader, settings, translate)
│   ├── server/
│   │   └── mobile.server.ts # Express server for mobile/browser access
│   └── services/
│       ├── book.service.ts
│       ├── db.service.ts    # SQLite via better-sqlite3
│       ├── ngrok.service.ts
│       └── translate.service.ts  # Ollama streaming + glossary + caching
├── preload/
│   └── index.ts             # Context bridge (window.api)
├── renderer/src/            # React frontend
│   ├── pages/               # LibraryPage, ReaderPage, SettingsPage, StatsPage
│   ├── components/
│   │   ├── Library/         # BookCard, AddBookModal, CoverPickerModal
│   │   ├── Reader/          # PDFViewer, TranslationPanel, ReaderToolbar, ReaderSidebar, SelectionBubble
│   │   └── UI/              # Button, Modal, Tooltip, ThemeToggle, OllamaSetup, ErrorBoundary
│   ├── stores/              # Zustand stores (library, reader, settings, ui)
│   └── hooks/               # useSelection, useTranslate
└── shared/
    └── types.ts             # Shared TypeScript interfaces
```

---

## Translation Setup

1. Start Ollama: `ollama serve`
2. Pull a model: `ollama pull gemma3:4b`
3. Open **Settings → AI Translation** in the app
4. Set the **Ollama Host** (default: `http://localhost:11434`)
5. Select your **Primary Model** and optional **Fallback Model**
6. Set **Source** and **Target Language**
7. In the reader, click the **Translate** button (globe icon) to open the translation panel

---

## Mobile Access

1. Open **Settings → Mobile Access**
2. Your local URL is shown (e.g. `http://192.168.1.10:7777`)
3. Open it in any mobile browser on the same Wi-Fi
4. For remote access, enter your ngrok auth token and click **Connect**

---

## License

MIT
