import { BrowserWindow } from 'electron'
import { dbGetSettings, dbListGlossary } from './db.service'
import type { OllamaStatus } from '../../shared/types'

interface OllamaResponse {
  model: string
  response: string
  done: boolean
}

interface OllamaModelsResponse {
  models: Array<{ name: string; modified_at: string; size: number }>
}

async function ollamaRequest(host: string, endpoint: string, body: object): Promise<Response> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 60000)
  try {
    const response = await fetch(`${host}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    })
    clearTimeout(timeout)
    return response
  } catch (err) {
    clearTimeout(timeout)
    throw err
  }
}

export async function checkOllama(): Promise<OllamaStatus> {
  const settings = dbGetSettings()
  try {
    const res = await fetch(`${settings.ollamaHost}/api/tags`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return { available: false, models: [] }
    const data: OllamaModelsResponse = await res.json()
    const models = data.models?.map((m) => m.name) ?? []
    return { available: true, models }
  } catch (err: any) {
    return { available: false, models: [], error: err.message }
  }
}

export async function getOllamaModels(): Promise<string[]> {
  const status = await checkOllama()
  return status.models
}

export interface ModelGpuInfo {
  name: string
  size: number
  sizeVram: number
  gpuPercent: number
  running: boolean
}

export async function getModelGpuInfo(): Promise<ModelGpuInfo[]> {
  const settings = dbGetSettings()
  try {
    const res = await fetch(`${settings.ollamaHost}/api/ps`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return []
    const data = (await res.json()) as { models?: Array<{ name: string; size: number; size_vram: number }> }
    return (data.models ?? []).map((m) => ({
      name: m.name, size: m.size, sizeVram: m.size_vram,
      gpuPercent: m.size > 0 ? Math.round((m.size_vram / m.size) * 100) : 0, running: true
    }))
  } catch { return [] }
}

// ─── Glossary injection ──────────────────────────────────────────────────────

function getGlossaryString(sourceLang: string, targetLang: string): string {
  const entries = dbListGlossary()
  const relevant = entries.filter(
    (e) => !e.language || e.language === targetLang || e.language === sourceLang
  )
  if (relevant.length === 0) return ''
  const terms = relevant.map((e) => `"${e.source}" → "${e.target}"`).join(', ')
  return `\n\nIMPORTANT: Use these specific translations for the following terms: ${terms}\n`
}

// ─── Non-streaming translation ───────────────────────────────────────────────

export async function translateText(
  text: string,
  context: string = '',
  type: 'page' | 'selection' = 'selection',
  sourceLang?: string,
  targetLang?: string
): Promise<{ translatedText: string; model: string }> {
  const settings = dbGetSettings()
  const srcLang = sourceLang ?? settings.sourceLanguage
  const tgtLang = targetLang ?? settings.targetLanguage

  const glossary = getGlossaryString(srcLang, tgtLang)
  const prompt = buildTranslationPrompt(text, context, type, srcLang, tgtLang, glossary)

  for (const model of [settings.primaryModel, settings.fallbackModel]) {
    if (!model) continue
    try {
      const res = await ollamaRequest(settings.ollamaHost, '/api/generate', {
        model, prompt, stream: false,
        options: { num_gpu: -1, temperature: 0.3, top_p: 0.9 }
      })
      if (!res.ok) continue
      const data: OllamaResponse = await res.json()
      const cleaned = cleanTranslation(data.response)
      if (cleaned) return { translatedText: cleaned, model }
    } catch { continue }
  }
  throw new Error('Ollama tidak tersedia. Pastikan Ollama sudah dijalankan.')
}

// ─── Streaming translation ───────────────────────────────────────────────────

export async function translateTextStream(
  text: string,
  context: string = '',
  type: 'page' | 'selection' = 'page',
  sourceLang?: string,
  targetLang?: string,
  onChunk?: (chunk: string, done: boolean) => void
): Promise<{ translatedText: string; model: string }> {
  const settings = dbGetSettings()
  const srcLang = sourceLang ?? settings.sourceLanguage
  const tgtLang = targetLang ?? settings.targetLanguage

  const glossary = getGlossaryString(srcLang, tgtLang)
  const prompt = buildTranslationPrompt(text, context, type, srcLang, tgtLang, glossary)

  for (const model of [settings.primaryModel, settings.fallbackModel]) {
    if (!model) continue
    try {
      const res = await ollamaRequest(settings.ollamaHost, '/api/generate', {
        model, prompt, stream: true,
        options: { num_gpu: -1, temperature: 0.3, top_p: 0.9 }
      })
      if (!res.ok) continue

      const reader = res.body?.getReader()
      if (!reader) continue

      let fullText = ''
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        const lines = chunk.split('\n').filter((l) => l.trim())

        for (const line of lines) {
          try {
            const json = JSON.parse(line) as OllamaResponse
            if (json.response) {
              fullText += json.response
              onChunk?.(fullText, json.done)
            }
            if (json.done) {
              const cleaned = cleanTranslation(fullText)
              onChunk?.(cleaned, true)
              return { translatedText: cleaned, model }
            }
          } catch { /* skip malformed line */ }
        }
      }

      const cleaned = cleanTranslation(fullText)
      if (cleaned) return { translatedText: cleaned, model }
    } catch { continue }
  }
  throw new Error('Ollama tidak tersedia. Pastikan Ollama sudah dijalankan.')
}

// Send streaming translation updates to renderer via IPC events
export async function translateTextStreamIpc(
  text: string,
  context: string,
  type: 'page' | 'selection',
  requestId: string
): Promise<void> {
  const win = BrowserWindow.getAllWindows()[0]
  if (!win) return

  try {
    const result = await translateTextStream(text, context, type, undefined, undefined, (chunk, done) => {
      win.webContents.send('translate:streamChunk', { requestId, chunk, done })
    })
    win.webContents.send('translate:streamDone', { requestId, ...result })
  } catch (err: any) {
    win.webContents.send('translate:streamError', { requestId, error: err.message })
  }
}

// ─── Prompt building ─────────────────────────────────────────────────────────

function buildTranslationPrompt(
  text: string, context: string, type: 'page' | 'selection',
  sourceLang: string, targetLang: string, glossary: string
): string {
  if (type === 'page') {
    return `Translate the following ${sourceLang} text to natural, fluent ${targetLang}. Preserve the original paragraph structure and line breaks. Only respond with the translation, nothing else.${glossary}

Text to translate:
${text}`
  }

  if (context) {
    return `Translate the selected ${sourceLang} text to natural ${targetLang}. Use the surrounding context to ensure the translation is accurate and contextually appropriate.${glossary}

Context (surrounding text):
"${context}"

Selected text to translate:
"${text}"

Respond with ONLY the ${targetLang} translation of the selected text.`
  }

  return `Translate this ${sourceLang} text to natural ${targetLang}. Respond with ONLY the translation:${glossary}

"${text}"`
}

function cleanTranslation(raw: string): string {
  return raw
    .replace(/^(Here is the translation:|Translation:|Terjemahan:)/i, '')
    .replace(/^["']|["']$/g, '')
    .trim()
}
