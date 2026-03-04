import express from 'express'
import compression from 'compression'
import { createServer, Server } from 'http'
import os from 'os'
import fs from 'fs'
import path from 'path'
import { dbListBooks, dbGetBook, dbGetSettings, dbGetProgress, dbSetProgress, dbGetAllProgress } from '../services/db.service'
import { translateText } from '../services/translate.service'
import { addBook } from '../services/book.service'

let httpServer: Server | null = null
const PORT = 7777

export function getLocalIp(): string {
  const interfaces = os.networkInterfaces()
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] ?? []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address
      }
    }
  }
  return '127.0.0.1'
}

export function getServerInfo(): { ip: string; port: number; url: string } {
  const ip = getLocalIp()
  return { ip, port: PORT, url: `http://${ip}:${PORT}` }
}

export function startMobileServer(): void {
  const app = express()

  // gzip all text/json responses
  app.use(compression())
  app.use(express.json({ limit: '2mb' }))

  // CORS + expose Range headers so PDF.js can make byte-range requests
  app.use((_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range')
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length')
    if (_req.method === 'OPTIONS') { res.sendStatus(204); return }
    next()
  })

  // ── Books list (lightweight — only fields the UI needs) ────────────────────
  app.get('/api/books', (_req, res) => {
    try {
      const books = dbListBooks().map((b) => ({
        id: b.id, title: b.title, author: b.author, pageCount: b.pageCount
      }))
      res.setHeader('Cache-Control', 'no-store')
      res.json(books)
    } catch (err) { res.status(500).json({ error: String(err) }) }
  })

  // ── PDF — streaming with byte-range support ────────────────────────────────
  // PDF.js will fire Range requests so only bytes for the current page are
  // transferred — a 50 MB PDF loads the first page in ~200 KB, not 50 MB.
  app.get('/api/books/:id/pdf', (req, res) => {
    try {
      const book = dbGetBook(req.params.id)
      if (!book) { res.status(404).json({ error: 'Book not found' }); return }
      if (!fs.existsSync(book.filePath)) { res.status(404).json({ error: 'File not found' }); return }

      const stat = fs.statSync(book.filePath)
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Accept-Ranges', 'bytes')
      res.setHeader('Cache-Control', 'public, max-age=3600, immutable')
      res.setHeader('Content-Disposition', 'inline')

      const rangeHeader = req.headers.range
      if (rangeHeader) {
        const [s, e] = rangeHeader.replace(/bytes=/, '').split('-')
        const start = parseInt(s, 10)
        const end = e ? parseInt(e, 10) : stat.size - 1
        res.status(206)
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`)
        res.setHeader('Content-Length', end - start + 1)
        fs.createReadStream(book.filePath, { start, end }).pipe(res)
      } else {
        res.setHeader('Content-Length', stat.size)
        fs.createReadStream(book.filePath).pipe(res)
      }
    } catch (err) { res.status(500).json({ error: String(err) }) }
  })

  // ── Cover image (streamed, cached aggressively) ────────────────────────────
  app.get('/api/books/:id/cover', (req, res) => {
    try {
      const book = dbGetBook(req.params.id)
      if (!book?.coverPath || !fs.existsSync(book.coverPath)) { res.status(404).end(); return }
      const ext = path.extname(book.coverPath).toLowerCase()
      res.setHeader('Content-Type', ext === '.png' ? 'image/png' : 'image/jpeg')
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable')
      fs.createReadStream(book.coverPath).pipe(res)
    } catch { res.status(500).end() }
  })

  // ── Translation ────────────────────────────────────────────────────────────
  app.post('/api/translate', async (req, res) => {
    try {
      const { text, type = 'page' } = req.body as { text: string; type?: 'page' | 'selection' }
      if (!text?.trim()) { res.status(400).json({ error: 'text required' }); return }
      const result = await translateText(text.trim(), '', type)
      res.setHeader('Cache-Control', 'no-store')
      res.json(result)
    } catch (err) { res.status(503).json({ error: String(err) }) }
  })

  // ── Settings ───────────────────────────────────────────────────────────────
  app.get('/api/settings', (_req, res) => {
    try {
      const s = dbGetSettings()
      res.setHeader('Cache-Control', 'no-store')
      res.json({ primaryModel: s.primaryModel, fallbackModel: s.fallbackModel })
    } catch (err) { res.status(500).json({ error: String(err) }) }
  })

  // ── Mobile SPA ─────────────────────────────────────────────────────────────
  // -- Upload PDF from mobile ---------------------------------------------------
  app.post('/api/books/upload',
    express.raw({ type: 'application/pdf', limit: '300mb' }),
    (req, res) => {
      try {
        const rawName = String(req.query.name ?? 'upload.pdf').replace(/[^\w\s.-]/g, '_')
        const fileName = rawName.toLowerCase().endsWith('.pdf') ? rawName : rawName + '.pdf'
        const buf = req.body as Buffer
        if (!buf || !buf.length) { res.status(400).json({ error: 'empty body' }); return }
        const tmpPath = path.join(os.tmpdir(), `bt-${Date.now()}-${fileName}`)
        fs.writeFileSync(tmpPath, buf)
        const book = addBook(tmpPath, 'copy')
        try { fs.unlinkSync(tmpPath) } catch { /* ignore */ }
        res.json({ book })
      } catch (err) { res.status(500).json({ error: String(err) }) }
    }
  )

  // ── Progress sync (#33) ─────────────────────────────────────────────────────
  app.get('/api/progress', (_req, res) => {
    try {
      const progress = dbGetAllProgress()
      res.setHeader('Cache-Control', 'no-store')
      res.json(progress)
    } catch (err) { res.status(500).json({ error: String(err) }) }
  })

  app.get('/api/progress/:bookId', (req, res) => {
    try {
      const p = dbGetProgress(req.params.bookId)
      res.setHeader('Cache-Control', 'no-store')
      if (p) res.json(p)
      else res.status(404).json({ error: 'No progress found' })
    } catch (err) { res.status(500).json({ error: String(err) }) }
  })

  app.post('/api/progress/:bookId', (req, res) => {
    try {
      const { currentPage, totalPages } = req.body as { currentPage: number; totalPages: number }
      if (!currentPage || !totalPages) { res.status(400).json({ error: 'currentPage and totalPages required' }); return }
      dbSetProgress(req.params.bookId, currentPage, totalPages)
      res.json({ ok: true })
    } catch (err) { res.status(500).json({ error: String(err) }) }
  })

  app.get('/{*path}', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.send(getMobileHtml())
  })

  httpServer = createServer(app)
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[MobileServer] http://0.0.0.0:${PORT}`)
  })
}

export function stopMobileServer(): void {
  httpServer?.close()
  httpServer = null
}

// ── Mobile HTML ──────────────────────────────────────────────────────────────
// • PDF.js loaded via URL + Range requests → only downloads bytes for current
//   page, NOT the entire PDF file. A 50 MB book costs ~200 KB per page view.
// • gzip via compression() middleware cuts HTML transfer by ~70%
// • System-ui font stack — no external font download
// ─────────────────────────────────────────────────────────────────────────────


function getMobileHtml(): string {
  return /* html */ `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<meta name="theme-color" content="#0f0f10"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
<title>BookTranslator</title>
<style>
:root{--bg:#0f0f10;--sf:#1a1a1d;--el:#242428;--bd:#2e2e35;--ac:#6c63ff;--ac2:rgba(108,99,255,.13);--t1:#f2f2f2;--t2:#a0a0ae;--t3:#6b6b7a;--ok:#22c55e;--er:#ef4444;--sb:env(safe-area-inset-bottom,0px);--st:env(safe-area-inset-top,0px)}
*,*::before,*::after{box-sizing:border-box;-webkit-tap-highlight-color:transparent;margin:0;padding:0}
html,body{height:100%;overflow:hidden;background:var(--bg);color:var(--t1);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;font-size:15px;line-height:1.5;-webkit-font-smoothing:antialiased}
::-webkit-scrollbar{width:3px}::-webkit-scrollbar-thumb{background:var(--bd);border-radius:99px}
#app{display:flex;flex-direction:column;height:100dvh}
#nav{display:flex;align-items:center;gap:8px;padding:10px 12px;padding-top:calc(10px + var(--st));background:var(--sf);border-bottom:1px solid var(--bd);flex-shrink:0}
#nav-back{display:none;width:36px;height:36px;border:none;background:var(--el);border-radius:10px;color:var(--t2);cursor:pointer;align-items:center;justify-content:center;flex-shrink:0}
#nav-back.v{display:flex}
#nav-title{font-size:16px;font-weight:600;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nbv{width:36px;height:36px;border:none;background:var(--el);border-radius:10px;color:var(--t2);cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .15s,color .15s}
.nbv:active,.nbv.on{background:var(--ac);color:#fff}
.view{flex:1;display:none;flex-direction:column;overflow:hidden;min-height:0}
.view.active{display:flex}
#lib-view{position:relative}
#searchbar{display:none;align-items:center;gap:8px;padding:9px 14px;border-bottom:1px solid var(--bd);flex-shrink:0}
#searchbar.v{display:flex}
#si{flex:1;height:36px;background:var(--el);border:1.5px solid transparent;border-radius:10px;padding:0 12px;color:var(--t1);font-size:14px;outline:none;font-family:inherit;transition:border-color .15s}
#si:focus{border-color:var(--ac)}
#si::placeholder{color:var(--t3)}
#lib-grid{flex:1;overflow-y:auto;padding:14px;display:grid;grid-template-columns:repeat(auto-fill,minmax(138px,1fr));gap:12px;align-content:start;-webkit-overflow-scrolling:touch}
#empty{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:40px;text-align:center;pointer-events:none}
#empty.v{display:flex}
.ei{width:60px;height:60px;background:var(--el);border-radius:16px;display:flex;align-items:center;justify-content:center;color:var(--t3)}
#empty h3{font-size:16px;font-weight:600;color:var(--t2)}
#empty p{font-size:13px;color:var(--t3);line-height:1.6;max-width:230px}
#empty-up{pointer-events:auto;display:flex;align-items:center;gap:8px;padding:10px 22px;background:var(--ac);border:none;border-radius:12px;color:#fff;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit;margin-top:2px}
.bc{background:var(--sf);border-radius:12px;border:1px solid var(--bd);overflow:hidden;cursor:pointer;display:flex;flex-direction:column;transition:transform .12s}
.bc:active{transform:scale(.96)}
.bcov{width:100%;aspect-ratio:3/4;display:flex;align-items:center;justify-content:center;overflow:hidden}
.bcov img{width:100%;height:100%;object-fit:cover}
.bph{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center}
.bph-l{font-size:38px;font-weight:700}
.binfo{padding:9px 10px 11px;display:flex;flex-direction:column;gap:2px}
.bt{font-size:12px;font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ba{font-size:11px;color:var(--t2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp{font-size:10px;color:var(--t3);margin-top:1px}
#reader-view{background:var(--bg)}
#pdf-wrap{flex:1;overflow:hidden;display:flex;align-items:center;justify-content:center;position:relative;min-height:0;touch-action:none;cursor:default}
#cv-inner{display:flex;align-items:center;justify-content:center;transform-origin:center center;will-change:transform}
#cv-wrap{position:relative;display:inline-flex}
#pdf-canvas{display:none;border-radius:6px;box-shadow:0 4px 32px rgba(0,0,0,.7);touch-action:none}
#pdf-load{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;color:var(--t2);font-size:13px}
.spin{width:28px;height:28px;border:2.5px solid var(--bd);border-top-color:var(--ac);border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
#zbadge{position:absolute;top:10px;right:10px;background:rgba(0,0,0,.72);color:#fff;font-size:11px;font-weight:600;padding:3px 9px;border-radius:99px;pointer-events:none;opacity:0;transition:opacity .25s;z-index:10}
#tlayer{position:absolute;top:0;left:0;overflow:hidden;pointer-events:none;user-select:none;-webkit-user-select:none;line-height:1}
#tlayer.on{pointer-events:auto;user-select:text;-webkit-user-select:text;cursor:text}
#tlayer span{position:absolute;white-space:pre;color:transparent;font-family:inherit;transform-origin:0% 100%}
#tlayer span::selection{background:rgba(108,99,255,.45)}
#rbar{background:var(--sf);border-top:1px solid var(--bd);padding:10px 14px;padding-bottom:calc(10px + var(--sb));flex-shrink:0;display:flex;flex-direction:column;gap:9px}
.pnav{display:flex;align-items:center;gap:6px}
.pb{width:40px;height:40px;border:1px solid var(--bd);background:var(--el);border-radius:10px;color:var(--t1);cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .12s,border-color .12s}
.pb:disabled{opacity:.3;cursor:default}
.pb:not(:disabled):active{background:var(--ac);border-color:var(--ac)}
#pinfo{flex:1;text-align:center;font-size:13px;font-weight:500;color:var(--t2);cursor:pointer;padding:4px 2px;border-radius:6px}
#pinfo:active{background:var(--el)}
#pinput{display:none;flex:1;height:36px;background:var(--el);border:1.5px solid var(--ac);border-radius:9px;text-align:center;color:var(--t1);font-size:14px;font-family:inherit;outline:none}
.tbtn{width:100%;height:42px;background:var(--ac);border:none;border-radius:11px;color:#fff;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;transition:opacity .15s;font-family:inherit}
.tbtn:active{opacity:.8}.tbtn:disabled{opacity:.4;cursor:default}
#overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100;display:none;opacity:0;transition:opacity .2s;touch-action:none}
#overlay.v{display:block;opacity:1}
#sheet,#usheet{position:fixed;bottom:0;left:0;right:0;z-index:101;background:var(--sf);border-radius:20px 20px 0 0;border-top:1px solid var(--bd);display:flex;flex-direction:column;transform:translateY(100%);transition:transform .28s cubic-bezier(.16,1,.3,1);padding-bottom:var(--sb)}
#sheet{max-height:80dvh}#usheet{max-height:88dvh}
#sheet.v,#usheet.v{transform:translateY(0)}
.shdl{width:36px;height:4px;background:var(--bd);border-radius:99px;margin:10px auto 2px;flex-shrink:0}
.shdr{display:flex;align-items:center;justify-content:space-between;padding:4px 16px 10px;flex-shrink:0;border-bottom:1px solid var(--bd)}
.sht{font-size:14px;font-weight:600}
.shbadge{font-size:11px;color:var(--ac);background:var(--ac2);padding:2px 9px;border-radius:99px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.shx{width:28px;height:28px;background:var(--el);border:none;border-radius:99px;color:var(--t2);cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:16px}
#tcontent{flex:1;overflow-y:auto;padding:14px 16px 16px;-webkit-overflow-scrolling:touch}
.tpara{font-size:15px;line-height:1.8;color:var(--t1);margin-bottom:10px}
.tpara:last-child{margin-bottom:0}
.sk{height:13px;border-radius:5px;margin-bottom:9px;background:linear-gradient(90deg,var(--el) 25%,var(--bd) 50%,var(--el) 75%);background-size:200% 100%;animation:sk 1.4s infinite}
@keyframes sk{0%{background-position:-200% 0}100%{background-position:200% 0}}
.terr{color:var(--er);font-size:13px;line-height:1.6;padding:8px 0}
.uh{padding:0 18px 18px;overflow-y:auto;flex:1;-webkit-overflow-scrolling:touch}
.uzone{display:block;border:2px dashed var(--bd);border-radius:14px;padding:36px 20px;text-align:center;color:var(--t3);cursor:pointer;transition:border-color .15s,color .15s;margin-top:8px}
.uzone:active,.uzone.drag{border-color:var(--ac);color:var(--ac)}
.uzone svg{margin:0 auto 10px;display:block}
.uzone p{font-size:14px;font-weight:500;color:var(--t2);margin-bottom:4px}
.uzone small{font-size:12px}
#uprog{display:none;padding:14px 0 0}
#uprog-lbl{font-size:13px;color:var(--t2);margin-bottom:8px}
.pbar{height:4px;background:var(--el);border-radius:99px;overflow:hidden}
.pfill{height:100%;background:var(--ac);border-radius:99px;transition:width .3s;width:0%}
#selbar{position:fixed;display:none;align-items:center;background:var(--el);border:1px solid var(--bd);border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.65);z-index:200;overflow:hidden;transform:translate(-50%,-110%)}
#selbar.v{display:flex}
#selbar button{padding:10px 16px;border:none;background:transparent;color:var(--t1);font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap;font-family:inherit}
#selbar button:active{background:var(--ac);color:#fff}
.sd{width:1px;height:20px;background:var(--bd);flex-shrink:0}
.pill{font-size:10px;padding:2px 8px;border-radius:99px;border:1px solid;display:inline-flex;align-items:center;gap:4px;font-weight:500}
.p-ok{color:var(--ok);border-color:rgba(34,197,94,.3);background:rgba(34,197,94,.1)}
.p-er{color:var(--er);border-color:rgba(239,68,68,.3);background:rgba(239,68,68,.1)}
.dot{width:5px;height:5px;border-radius:50%;display:inline-block;flex-shrink:0}
.d-ok{background:var(--ok)}.d-er{background:var(--er)}
</style>
</head>
<body>
<div id="app">
<div id="nav">
  <button id="nav-back" class="nbv" onclick="goBack()"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><polyline points="15 18 9 12 15 6"/></svg></button>
  <span id="nav-title">BookTranslator</span>
  <div id="aip"></div>
  <button id="btn-s" class="nbv" onclick="toggleSearch()" title="Cari" style="display:none"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></button>
  <button id="btn-u" class="nbv" onclick="openUpload()" title="Tambah PDF" style="display:none"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>
  <button id="btn-t" class="nbv" onclick="toggleSel()" title="Pilih teks" style="display:none"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16c0 1.1.9 2 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="12" y2="17"/></svg></button>
</div>
<div class="view active" id="lib-view">
  <div id="searchbar">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--t3);flex-shrink:0"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
    <input id="si" type="search" placeholder="Cari judul atau penulis..." oninput="filterBooks(this.value)" autocomplete="off" spellcheck="false"/>
    <button onclick="toggleSearch()" style="background:none;border:none;color:var(--t2);font-size:13px;cursor:pointer;padding:4px 2px;font-family:inherit">Batal</button>
  </div>
  <div id="lib-grid"></div>
  <div id="empty">
    <div class="ei"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></div>
    <h3>Perpustakaan kosong</h3>
    <p>Tambah PDF dari app desktop atau unggah langsung dari HP.</p>
    <button id="empty-up" onclick="openUpload()"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>Tambah PDF</button>
  </div>
</div>
<div class="view" id="reader-view">
  <div id="pdf-wrap">
    <div id="pdf-load"><div class="spin"></div></div>
    <div id="cv-inner"><div id="cv-wrap"><canvas id="pdf-canvas"></canvas><div id="tlayer"></div></div></div>
    <div id="zbadge">100%</div>
  </div>
  <div id="rbar">
    <div class="pnav">
      <button class="pb" id="pbtn" onclick="changePage(-1)" disabled><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><polyline points="15 18 9 12 15 6"/></svg></button>
      <span id="pinfo" onclick="startPgInput()">-- / --</span>
      <input id="pinput" type="number" min="1" onblur="commitPgInput(this)" onkeydown="if(event.key==='Enter')this.blur()"/>
      <button class="pb" id="nbtn" onclick="changePage(1)" disabled><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><polyline points="9 6 15 12 9 18"/></svg></button>
    </div>
    <button class="tbtn" id="trbtn" onclick="translatePage()">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 8l6 6M4 14l6-6 2-2M2 5h12M7 2h1"/><path d="M22 22l-5-10-5 10M14 18h6"/></svg>
      Terjemahkan Halaman
    </button>
  </div>
</div>
</div>
<div id="selbar">
  <button onclick="translateSel()"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" style="display:inline;vertical-align:-1px;margin-right:3px"><path d="M5 8l6 6M4 14l6-6 2-2M2 5h12M7 2h1"/><path d="M22 22l-5-10-5 10M14 18h6"/></svg>Terjemahkan</button>
  <div class="sd"></div>
  <button onclick="hideSelBar()" style="padding:10px 12px;font-size:16px">&#215;</button>
</div>
<div id="overlay" onclick="closeAny()"></div>
<div id="sheet">
  <div class="shdl"></div>
  <div class="shdr">
    <span class="sht" id="sh-ttl">Terjemahan</span>
    <span class="shbadge" id="sh-mdl"></span>
    <button class="shx" onclick="closeSheet()">&#215;</button>
  </div>
  <div id="tcontent"><div id="ttext"></div></div>
</div>
<div id="usheet">
  <div class="shdl"></div>
  <div class="shdr">
    <span class="sht">Tambah PDF</span>
    <span></span>
    <button class="shx" onclick="closeUpload()">&#215;</button>
  </div>
  <div class="uh">
    <label class="uzone" id="uzone">
      <input type="file" accept="application/pdf,.pdf" multiple id="finput" style="display:none" onchange="handleFiles(this.files)"/>
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
      <p>Pilih atau seret file PDF</p>
      <small>Bisa beberapa file sekaligus</small>
    </label>
    <div id="uprog">
      <p id="uprog-lbl">Mengunggah...</p>
      <div class="pbar"><div class="pfill" id="pfill"></div></div>
    </div>
  </div>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
<script>
'use strict';
var S={view:'library',books:[],book:null,pdf:null,page:1,total:0,busy:false,sel:false};
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
var CC=[['#1e3a5f','#3b82f6'],['#3b1f5e','#a855f7'],['#5e1f2e','#f43f5e'],['#1f4d3b','#10b981'],['#5e3b1f','#f59e0b'],['#1f3d5e','#06b6d4'],['#3d1f5e','#8b5cf6'],['#1f5e3b','#34d399']];
function cCol(t){var h=0;for(var i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))&0xffffff;return CC[h%CC.length];}
function skel(){return[100,88,94,72].map(function(w){return'<div class="sk" style="width:'+w+'%"></div>';}).join('');}
async function init(){checkAI();await loadBooks();}
async function checkAI(){
  var el=document.getElementById('aip');
  try{var r=await fetch('/api/settings',{cache:'no-store'});if(!r.ok)throw 0;var s=await r.json();el.innerHTML='<span class="pill p-ok"><span class="dot d-ok"></span>'+esc(s.primaryModel)+'</span>';}
  catch(e){el.innerHTML='<span class="pill p-er"><span class="dot d-er"></span>Offline</span>';}
}
async function loadBooks(){
  var g=document.getElementById('lib-grid'),em=document.getElementById('empty');
  g.innerHTML='';em.classList.remove('v');
  for(var i=0;i<4;i++){var ph=document.createElement('div');ph.className='bc';ph.innerHTML='<div class="bcov" style="background:var(--el)"></div><div class="binfo"><div class="sk" style="width:80%;height:11px;margin-bottom:5px"></div><div class="sk" style="width:50%;height:10px"></div></div>';g.appendChild(ph);}
  try{
    var r=await fetch('/api/books',{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);
    S.books=await r.json();renderBooks(S.books);
  }catch(e){g.innerHTML='';em.querySelector('h3').textContent='Gagal memuat';em.querySelector('p').textContent=String(e);em.classList.add('v');}
}
function renderBooks(books){
  var g=document.getElementById('lib-grid'),em=document.getElementById('empty');
  g.innerHTML='';
  if(!books.length){em.classList.add('v');return;}
  em.classList.remove('v');
  books.forEach(function(b){
    var cl=cCol(b.title||'?');
    var card=document.createElement('div');card.className='bc';
    var cov=document.createElement('div');cov.className='bcov';
    cov.innerHTML='<div class="bph" style="background:linear-gradient(145deg,'+cl[0]+','+cl[1]+'33)"><span class="bph-l" style="color:'+cl[1]+'">'+esc((b.title||'?').charAt(0).toUpperCase())+'</span></div>';
    var img=new Image();img.loading='lazy';img.alt='';
    img.onload=function(){cov.innerHTML='';img.style.cssText='width:100%;height:100%;object-fit:cover';cov.appendChild(img);};
    img.src='/api/books/'+b.id+'/cover';
    var info=document.createElement('div');info.className='binfo';
    var tt=document.createElement('div');tt.className='bt';tt.textContent=b.title||'Tanpa Judul';info.appendChild(tt);
    if(b.author){var aa=document.createElement('div');aa.className='ba';aa.textContent=b.author;info.appendChild(aa);}
    if(b.pageCount){var pp=document.createElement('div');pp.className='bp';pp.textContent=b.pageCount+' hal.';info.appendChild(pp);}
    card.appendChild(cov);card.appendChild(info);card.onclick=function(){openBook(b);};
    g.appendChild(card);
  });
}
var _st=null;
function filterBooks(q){
  clearTimeout(_st);_st=setTimeout(function(){
    var lq=q.toLowerCase().trim();
    renderBooks(!lq?S.books:S.books.filter(function(b){return(b.title||'').toLowerCase().includes(lq)||(b.author||'').toLowerCase().includes(lq);}));
  },150);
}
function toggleSearch(){
  var bar=document.getElementById('searchbar'),inp=document.getElementById('si'),btn=document.getElementById('btn-s');
  if(bar.classList.contains('v')){bar.classList.remove('v');btn.classList.remove('on');inp.value='';renderBooks(S.books);}
  else{bar.classList.add('v');btn.classList.add('on');inp.focus();}
}
function goBack(){if(S.view==='reader'){closeSheet();showView('library');}}
function showView(v){
  S.view=v;
  document.getElementById('lib-view').classList.toggle('active',v==='library');
  document.getElementById('reader-view').classList.toggle('active',v==='reader');
  document.getElementById('nav-back').classList.toggle('v',v!=='library');
  document.getElementById('nav-title').textContent=v==='library'?'BookTranslator':(S.book?S.book.title:'Reader');
  document.getElementById('btn-u').style.display=v==='library'?'flex':'none';
  document.getElementById('btn-s').style.display=v==='library'?'flex':'none';
  document.getElementById('btn-t').style.display=v==='reader'?'flex':'none';
}
async function openBook(b){
  if(typeof pdfjsLib!=='undefined')pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  S.book=b;S.page=1;S.pdf=null;S.total=0;S.busy=false;
  if(S.sel)exitSel();
  document.getElementById('tlayer').innerHTML='';
  document.getElementById('btn-t').classList.remove('on');
  resetZoom();showView('reader');closeSheet();
  var load=document.getElementById('pdf-load'),cv=document.getElementById('pdf-canvas');
  load.innerHTML='<div class="spin"></div>';load.style.display='flex';cv.style.display='none';updateNav();
  try{
    S.pdf=await pdfjsLib.getDocument({url:'/api/books/'+b.id+'/pdf',rangeChunkSize:65536,disableAutoFetch:true,disableStream:false}).promise;
    S.total=S.pdf.numPages;updateNav();await renderPage(1);
  }catch(e){load.innerHTML='<span style="color:var(--er);font-size:13px;padding:20px;text-align:center">'+esc(String(e))+'</span>';}
}
async function renderPage(n){
  if(!S.pdf||S.busy)return;S.busy=true;hideSelBar();
  try{window.getSelection().removeAllRanges();}catch(e){}
  var load=document.getElementById('pdf-load'),cv=document.getElementById('pdf-canvas');
  load.innerHTML='<div class="spin"></div>';load.style.display='flex';cv.style.display='none';
  try{
    var page=await S.pdf.getPage(n);
    var wrap=document.getElementById('pdf-wrap');
    var mw=wrap.clientWidth-24,mh=wrap.clientHeight-16;
    var vp0=page.getViewport({scale:1});
    var sc=Math.min(mw/vp0.width,mh/vp0.height);
    var vp=page.getViewport({scale:sc});
    var dpr=window.devicePixelRatio||1;
    cv.width=Math.floor(vp.width*dpr);cv.height=Math.floor(vp.height*dpr);
    cv.style.width=vp.width+'px';cv.style.height=vp.height+'px';
    var ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
    await page.render({canvasContext:ctx,viewport:vp}).promise;
    load.style.display='none';cv.style.display='block';
    S.page=n;updateNav();updatePinfo();
    var tl=document.getElementById('tlayer');tl.innerHTML='';
    tl.style.width=vp.width+'px';tl.style.height=vp.height+'px';
    try{
      var tc=await page.getTextContent({normalizeWhitespace:true});
      tc.items.forEach(function(item){
        if(!item.str||!item.str.trim())return;
        var tx=item.transform;
        var fs=Math.abs(tx[3])*sc;if(fs<1)return;
        var x=tx[4]*sc,y=vp.height-tx[5]*sc;
        var ang=Math.atan2(tx[1],tx[0])*180/Math.PI;
        var span=document.createElement('span');span.textContent=item.str;
        var st='left:'+x+'px;top:'+(y-fs)+'px;font-size:'+fs+'px;';
        if(ang)st+='transform:rotate('+ang+'deg);';
        span.style.cssText=st;tl.appendChild(span);
      });
    }catch(e){}
  }catch(e){load.innerHTML='<span style="color:var(--er);font-size:13px;padding:20px;text-align:center">'+esc(String(e))+'</span>';}
  S.busy=false;
}
function changePage(d){var n=S.page+d;if(n<1||n>S.total||S.busy)return;renderPage(n);}
function updateNav(){document.getElementById('pbtn').disabled=S.page<=1||S.busy;document.getElementById('nbtn').disabled=!S.pdf||S.page>=S.total||S.busy;}
function updatePinfo(){document.getElementById('pinfo').textContent=S.pdf?(S.page+' / '+S.total):'-- / --';}
function startPgInput(){
  if(!S.pdf)return;
  var pi=document.getElementById('pinfo'),pw=document.getElementById('pinput');
  pi.style.display='none';pw.style.display='block';pw.max=S.total;pw.value=S.page;pw.select();pw.focus();
}
function commitPgInput(el){
  var pi=document.getElementById('pinfo');
  var n=parseInt(el.value,10);el.style.display='none';pi.style.display='';
  if(n>=1&&n<=S.total&&n!==S.page)renderPage(n);else updatePinfo();
}
async function translatePage(){
  if(S.busy||!S.pdf)return;
  var txt='';
  try{var pg=await S.pdf.getPage(S.page);var ct=await pg.getTextContent();txt=ct.items.map(function(i){return i.str;}).join(' ').replace(/\s+/g,' ').trim();}catch(e){}
  if(!txt){openSheet('<span class="terr">Halaman ini tidak memiliki teks (PDF berbasis gambar).</span>','','Terjemahan Halaman');return;}
  openSheet(skel(),'','Terjemahan Halaman');
  S.busy=true;document.getElementById('trbtn').disabled=true;
  try{
    var r=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:txt,type:'page'})});
    var d=await r.json();if(!r.ok)throw new Error(d.error||'Gagal');
    document.getElementById('sh-mdl').textContent=d.model||'';
    var ps=(d.translatedText||'').split(/\n+/).filter(function(p){return p.trim();});
    document.getElementById('ttext').innerHTML=ps.map(function(p){return'<p class="tpara">'+esc(p)+'</p>';}).join('');
  }catch(e){document.getElementById('ttext').innerHTML='<span class="terr">&#10006; '+esc(String(e))+'</span>';document.getElementById('sh-mdl').textContent='';}
  S.busy=false;document.getElementById('trbtn').disabled=false;
}
async function translateSel(){
  var sel=window.getSelection(),txt=sel?sel.toString().trim():'';
  if(!txt)return;sel.removeAllRanges();hideSelBar();
  openSheet(skel(),'','Terjemahan Teks');
  try{
    var r=await fetch('/api/translate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:txt,type:'selection'})});
    var d=await r.json();if(!r.ok)throw new Error(d.error||'Gagal');
    document.getElementById('sh-mdl').textContent=d.model||'';
    var ps=(d.translatedText||'').split(/\n+/).filter(function(p){return p.trim();});
    document.getElementById('ttext').innerHTML=ps.map(function(p){return'<p class="tpara">'+esc(p)+'</p>';}).join('');
  }catch(e){document.getElementById('ttext').innerHTML='<span class="terr">&#10006; '+esc(String(e))+'</span>';}
}
function openSheet(html,badge,title){document.getElementById('sh-ttl').textContent=title||'Terjemahan';document.getElementById('sh-mdl').textContent=badge||'';document.getElementById('ttext').innerHTML=html;document.getElementById('overlay').classList.add('v');document.getElementById('sheet').classList.add('v');}
function closeSheet(){document.getElementById('overlay').classList.remove('v');document.getElementById('sheet').classList.remove('v');}
function openUpload(){document.getElementById('overlay').classList.add('v');document.getElementById('usheet').classList.add('v');}
function closeUpload(){document.getElementById('overlay').classList.remove('v');document.getElementById('usheet').classList.remove('v');document.getElementById('uprog').style.display='none';document.getElementById('pfill').style.width='0%';var fi=document.getElementById('finput');if(fi)fi.value='';}
function closeAny(){if(document.getElementById('usheet').classList.contains('v'))closeUpload();else closeSheet();}
function toggleSel(){if(S.sel)exitSel();else enterSel();}
function enterSel(){
  S.sel=true;
  var wrap=document.getElementById('pdf-wrap'),tl=document.getElementById('tlayer'),btn=document.getElementById('btn-t');
  wrap.style.touchAction='auto';wrap.style.userSelect='text';wrap.style.webkitUserSelect='text';
  tl.classList.add('on');btn.classList.add('on');btn.title='Keluar pilih teks';
}
function exitSel(){
  S.sel=false;
  var wrap=document.getElementById('pdf-wrap'),tl=document.getElementById('tlayer'),btn=document.getElementById('btn-t');
  wrap.style.touchAction='none';wrap.style.userSelect='';wrap.style.webkitUserSelect='';
  tl.classList.remove('on');btn.classList.remove('on');btn.title='Pilih teks';
  hideSelBar();try{window.getSelection().removeAllRanges();}catch(e){}
}
function hideSelBar(){document.getElementById('selbar').classList.remove('v');}
document.addEventListener('selectionchange',function(){
  if(!S.sel)return;
  var sel=window.getSelection();
  if(!sel||sel.isCollapsed||!sel.toString().trim()){hideSelBar();return;}
  try{
    var r=sel.getRangeAt(0).getBoundingClientRect();
    if(!r||r.width===0)return;
    var bar=document.getElementById('selbar');
    bar.style.left=Math.max(80,Math.min(window.innerWidth-80,r.left+r.width/2))+'px';
    bar.style.top=Math.max(52,r.top-4)+'px';
    bar.classList.add('v');
  }catch(e){}
});
async function handleFiles(files){
  if(!files||!files.length)return;
  var prog=document.getElementById('uprog'),lbl=document.getElementById('uprog-lbl'),fill=document.getElementById('pfill');
  prog.style.display='block';
  var ok=0;
  for(var i=0;i<files.length;i++){
    var f=files[i];
    if(!f.name.toLowerCase().endsWith('.pdf')){ok++;continue;}
    lbl.textContent='Mengunggah '+(i+1)+' / '+files.length+': '+f.name;fill.style.width='0%';
    try{await uploadFile(f,function(p){fill.style.width=p+'%';});ok++;}
    catch(e){lbl.textContent='Gagal: '+String(e);await new Promise(function(r){setTimeout(r,1500);});}
  }
  lbl.textContent=ok+' file berhasil ditambahkan';fill.style.width='100%';
  setTimeout(function(){closeUpload();loadBooks();},900);
}
function uploadFile(file,onP){
  return new Promise(function(res,rej){
    var x=new XMLHttpRequest();
    x.upload.onprogress=function(e){if(e.lengthComputable)onP(Math.round(e.loaded/e.total*100));};
    x.onload=function(){if(x.status<300)res();else{try{rej(new Error(JSON.parse(x.responseText).error||'Gagal'));}catch(e){rej(new Error('Upload gagal'));}}};
    x.onerror=function(){rej(new Error('Koneksi gagal'));};
    x.open('POST','/api/books/upload?name='+encodeURIComponent(file.name));
    x.setRequestHeader('Content-Type','application/pdf');x.send(file);
  });
}
(function(){
  var dz=document.getElementById('uzone');if(!dz)return;
  dz.addEventListener('dragover',function(e){e.preventDefault();dz.classList.add('drag');});
  dz.addEventListener('dragleave',function(){dz.classList.remove('drag');});
  dz.addEventListener('drop',function(e){e.preventDefault();dz.classList.remove('drag');handleFiles(e.dataTransfer.files);});
})();
var _zt=null;
function applyT(){document.getElementById('cv-inner').style.transform='translate('+S.panX+'px,'+S.panY+'px) scale('+S.zoom+')';}
function clampP(){
  if(S.zoom<=1.01){S.panX=0;S.panY=0;return;}
  var cv=document.getElementById('pdf-canvas');
  var mx=cv.offsetWidth*(S.zoom-1)/2,my=cv.offsetHeight*(S.zoom-1)/2;
  S.panX=Math.max(-mx,Math.min(mx,S.panX));S.panY=Math.max(-my,Math.min(my,S.panY));
}
function resetZoom(){S.zoom=1;S.panX=0;S.panY=0;applyT();}
function showZB(){
  var b=document.getElementById('zbadge');b.textContent=Math.round(S.zoom*100)+'%';b.style.opacity='1';
  clearTimeout(_zt);_zt=setTimeout(function(){b.style.opacity='0';},1200);
}
(function(){
  var wrap=document.getElementById('pdf-wrap');
  var T={n:0,sx:0,sy:0,spx:0,spy:0,sd:0,sz:1,lt:0};
  function td(e){var dx=e.touches[0].clientX-e.touches[1].clientX,dy=e.touches[0].clientY-e.touches[1].clientY;return Math.sqrt(dx*dx+dy*dy);}
  function tm(e){return{x:(e.touches[0].clientX+e.touches[1].clientX)/2,y:(e.touches[0].clientY+e.touches[1].clientY)/2};}
  wrap.addEventListener('touchstart',function(e){
    if(S.view!=='reader'||S.sel)return;
    T.n=e.touches.length;
    if(T.n===1){
      T.sx=e.touches[0].clientX;T.sy=e.touches[0].clientY;T.spx=S.panX;T.spy=S.panY;
      var now=Date.now();
      if(now-T.lt<280){e.preventDefault();if(S.zoom>1.1)resetZoom();else{S.zoom=2;clampP();applyT();}showZB();T.lt=0;return;}
      T.lt=now;
    }else if(T.n===2){e.preventDefault();T.sd=td(e);T.sz=S.zoom;var m=tm(e);T.sx=m.x;T.sy=m.y;T.spx=S.panX;T.spy=S.panY;}
  },{passive:false});
  wrap.addEventListener('touchmove',function(e){
    if(S.view!=='reader'||S.sel)return;
    if(document.getElementById('sheet').classList.contains('v'))return;
    e.preventDefault();
    if(e.touches.length===2){var nd=td(e);S.zoom=Math.max(0.5,Math.min(5,T.sz*(nd/T.sd)));var m=tm(e);S.panX=T.spx+(m.x-T.sx);S.panY=T.spy+(m.y-T.sy);clampP();applyT();showZB();}
    else if(e.touches.length===1&&S.zoom>1.05){S.panX=T.spx+(e.touches[0].clientX-T.sx);S.panY=T.spy+(e.touches[0].clientY-T.sy);clampP();applyT();}
  },{passive:false});
  wrap.addEventListener('touchend',function(e){
    if(S.view!=='reader'||S.sel)return;
    if(document.getElementById('sheet').classList.contains('v'))return;
    if(T.n===1&&S.zoom<=1.05){var dx=e.changedTouches[0].clientX-T.sx,dy=e.changedTouches[0].clientY-T.sy;if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>50)changePage(dx<0?1:-1);}
    clampP();applyT();
  },{passive:true});
  wrap.addEventListener('wheel',function(e){
    if(S.view!=='reader'||!S.pdf)return;e.preventDefault();
    var f=e.deltaMode===1?0.15:0.001,nz=Math.max(0.5,Math.min(5,S.zoom*(1-e.deltaY*f)));
    var rc=wrap.getBoundingClientRect(),mx=e.clientX-rc.left-rc.width/2,my=e.clientY-rc.top-rc.height/2,rt=nz/S.zoom;
    S.panX=mx+(S.panX-mx)*rt;S.panY=my+(S.panY-my)*rt;S.zoom=nz;clampP();applyT();showZB();
  },{passive:false});
  var M={d:false,sx:0,sy:0,spx:0,spy:0};
  wrap.addEventListener('mousedown',function(e){if(S.zoom<=1.05||S.sel)return;M.d=true;M.sx=e.clientX;M.sy=e.clientY;M.spx=S.panX;M.spy=S.panY;wrap.style.cursor='grabbing';});
  window.addEventListener('mousemove',function(e){if(!M.d)return;S.panX=M.spx+(e.clientX-M.sx);S.panY=M.spy+(e.clientY-M.sy);clampP();applyT();});
  window.addEventListener('mouseup',function(){M.d=false;if(!S.sel)wrap.style.cursor=S.zoom>1.05?'grab':'default';});
})();
document.addEventListener('touchstart',function(e){if(!S.sel&&e.touches.length>1)e.preventDefault();},{passive:false});
(function(){var lt=0;document.addEventListener('touchend',function(e){if(S.sel)return;var n=Date.now();if(n-lt<340)e.preventDefault();lt=n;},{passive:false});})();
init();
</script>
</body>
</html>`;
}
