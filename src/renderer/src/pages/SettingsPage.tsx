import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Cpu,
  HardDrive,
  Palette,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Smartphone,
  Copy,
  Check,
  Wifi,
  Zap,
  Monitor,
  Globe,
  Link2,
  Link2Off,
  PlayCircle,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Languages,
  Trash2,
  Plus
} from 'lucide-react'
import { useSettingsStore } from '../stores/settings.store'
import { useUIStore } from '../stores/ui.store'
import { Button } from '../components/UI/Button'
import { cn } from '../utils/cn'
import type { GlossaryEntry } from '@shared/types'

export function SettingsPage() {
  const navigate = useNavigate()
  const { settings, loadSettings, updateSettings } = useSettingsStore()
  const { theme, setOllamaAvailable } = useUIStore()
  const [models, setModels] = useState<string[]>([])
  const [checkingOllama, setCheckingOllama] = useState(false)
  const [ollamaStatus, setOllamaStatus] = useState<{ ok: boolean; msg: string } | null>(null)
  const [gpuInfo, setGpuInfo] = useState<
    Array<{ name: string; size: number; sizeVram: number; gpuPercent: number; running: boolean }>
  >([])
  const [loadingGpu, setLoadingGpu] = useState(false)
  const [restartingGpu, setRestartingGpu] = useState(false)
  const [restartGpuResult, setRestartGpuResult] = useState<{ ok: boolean; error?: string } | null>(null)
  const [serverInfo, setServerInfo] = useState<{ ip: string; port: number; url: string } | null>(
    null
  )
  const [copied, setCopied] = useState(false)

  type NgrokStatus = { connected: boolean; url: string | null; error?: string }
  const [ngrokStatus, setNgrokStatus] = useState<NgrokStatus>({ connected: false, url: null })
  const [ngrokLoading, setNgrokLoading] = useState(false)
  const [ngrokToken, setNgrokToken] = useState('')
  const [copiedNgrok, setCopiedNgrok] = useState(false)

  useEffect(() => {
    loadSettings()

    async function fetchModels() {
      const m = await window.api.getOllamaModels()
      setModels(m)
    }

    async function fetchServerInfo() {
      try {
        const info = await window.api.getServerInfo()
        setServerInfo(info)
      } catch {
        // ignore
      }
    }

    async function fetchGpuInfo() {
      try {
        const info = await window.api.getModelGpuInfo()
        setGpuInfo(info)
      } catch {
        // ignore
      }
    }

    async function fetchNgrokStatus() {
      try {
        const s = await window.api.getNgrokStatus()
        setNgrokStatus(s)
      } catch {
        /* ignore */
      }
    }

    fetchModels()
    fetchServerInfo()
    fetchGpuInfo()
    fetchNgrokStatus()
  }, [loadSettings])

  // Sync ngrokToken input with saved setting
  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    if (settings?.ngrokAuthToken) setNgrokToken(settings.ngrokAuthToken)
  }, [settings?.ngrokAuthToken])

  async function handleNgrokStart() {
    const token = ngrokToken.trim()
    if (!token) return
    setNgrokLoading(true)
    await updateSettings({ ngrokAuthToken: token })
    const result = await window.api.startNgrok(token)
    setNgrokStatus(result)
    setNgrokLoading(false)
  }

  async function handleNgrokStop() {
    setNgrokLoading(true)
    await window.api.stopNgrok()
    setNgrokStatus({ connected: false, url: null })
    setNgrokLoading(false)
  }

  function copyNgrokUrl() {
    if (!ngrokStatus.url) return
    navigator.clipboard.writeText(ngrokStatus.url).then(() => {
      setCopiedNgrok(true)
      setTimeout(() => setCopiedNgrok(false), 2000)
    })
  }

  async function checkOllama() {
    setCheckingOllama(true)
    setOllamaStatus(null)
    const status = await window.api.checkOllama()
    setCheckingOllama(false)
    setOllamaAvailable(status.available)
    if (status.available) {
      setOllamaStatus({ ok: true, msg: `Connected — ${status.models.length} model(s) available` })
      setModels(status.models)
    } else {
      setOllamaStatus({
        ok: false,
        msg: status.error ?? 'Ollama not found. Make sure it is running.'
      })
    }
  }

  async function refreshGpuInfo() {
    setLoadingGpu(true)
    const info = await window.api.getModelGpuInfo()
    setGpuInfo(info)
    setLoadingGpu(false)
  }

  async function handleRestartOllamaGpu() {
    setRestartingGpu(true)
    setRestartGpuResult(null)
    const result = await window.api.restartOllamaGpu()
    setRestartGpuResult(result)
    setRestartingGpu(false)
    if (result.ok) {
      // Wait 2s then refresh GPU info
      setTimeout(async () => {
        const info = await window.api.getModelGpuInfo()
        setGpuInfo(info)
      }, 2000)
    }
  }

  function copyUrl() {
    if (!serverInfo) return
    navigator.clipboard.writeText(serverInfo.url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  if (!settings) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="w-6 h-6 border-2 border-border border-t-[var(--color-accent)] rounded-full animate-spin-slow" />
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <div
        className="flex items-center gap-3 px-5 border-b border-border bg-surface shrink-0 no-drag"
        style={{ paddingTop: 42, paddingBottom: 12 }}
      >
        <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
          <ArrowLeft size={16} />
        </Button>
        <h1 className="text-base font-semibold text-text-primary">Settings</h1>
      </div>

      <div className="flex-1 overflow-y-auto p-5 max-w-2xl mx-auto w-full space-y-5">
        {/* Translation */}
        <Section icon={Cpu} title="Translation" desc="Configure the AI translation engine">
          <div className="space-y-4">
            <SettingRow label="Ollama Host" desc="URL where Ollama is running">
              <input
                className="w-56 h-8 px-3 text-sm bg-elevated border border-border rounded-md text-text-primary outline-none focus:border-accent transition-colors"
                value={settings.ollamaHost}
                onChange={(e) => updateSettings({ ollamaHost: e.target.value })}
              />
            </SettingRow>

            <SettingRow label="Primary Model" desc="Used for all translations (best quality)">
              <select
                className="w-56 h-8 px-3 text-sm bg-elevated border border-border rounded-md text-text-primary outline-none focus:border-accent transition-colors"
                value={settings.primaryModel}
                onChange={(e) => updateSettings({ primaryModel: e.target.value })}
              >
                <option value={settings.primaryModel}>{settings.primaryModel}</option>
                {models
                  .filter((m) => m !== settings.primaryModel)
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>
            </SettingRow>

            <SettingRow label="Fallback Model" desc="Used if primary model fails">
              <select
                className="w-56 h-8 px-3 text-sm bg-elevated border border-border rounded-md text-text-primary outline-none focus:border-accent transition-colors"
                value={settings.fallbackModel}
                onChange={(e) => updateSettings({ fallbackModel: e.target.value })}
              >
                <option value={settings.fallbackModel}>{settings.fallbackModel}</option>
                {models
                  .filter((m) => m !== settings.fallbackModel)
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>
            </SettingRow>

            {/* Ollama status check */}
            <div className="flex items-center gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={checkOllama}
                loading={checkingOllama}
                icon={<RefreshCw size={13} />}
              >
                Test Connection
              </Button>
              {ollamaStatus && (
                <div
                  className={cn(
                    'flex items-center gap-1.5 text-xs',
                    ollamaStatus.ok ? 'text-[var(--color-success)]' : 'text-red-400'
                  )}
                >
                  {ollamaStatus.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                  {ollamaStatus.msg}
                </div>
              )}
            </div>

            {/* GPU status */}
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-elevated border-b border-border">
                <div className="flex items-center gap-2">
                  <Zap size={13} className="text-accent" />
                  <span className="text-xs font-semibold text-text-primary">GPU Acceleration</span>
                </div>
                <button
                  onClick={refreshGpuInfo}
                  className="text-text-muted hover:text-text-primary transition-colors"
                  title="Refresh"
                >
                  <RefreshCw size={12} className={loadingGpu ? 'animate-spin' : ''} />
                </button>
              </div>
              {/* Always show enforcement badge */}
              <div className="px-3 pt-2.5 pb-1 flex items-center gap-2">
                <span className="text-[10px] px-2 py-0.5 rounded-full border font-medium text-success border-success/30 bg-success/10">
                  ⚡ num_gpu: -1 (paksa semua layer ke GPU)
                </span>
              </div>
              {gpuInfo.length === 0 ? (
                <div className="px-3 py-2.5 flex items-center gap-2 text-xs text-text-muted">
                  <Monitor size={13} className="shrink-0" />
                  <span>
                    Model belum dimuat — lakukan terjemahan dulu, lalu klik refresh untuk melihat
                    status VRAM.
                  </span>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {gpuInfo.map((m) => {
                    const fullyGpu = m.gpuPercent === 100
                    const partialGpu = m.gpuPercent > 0 && m.gpuPercent < 100
                    const cpuOnly = m.gpuPercent === 0
                    return (
                      <div key={m.name} className="px-3 py-2.5 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-text-primary truncate">
                            {m.name}
                          </span>
                          <span
                            className={cn(
                              'text-[10px] px-2 py-0.5 rounded-full border font-medium shrink-0',
                              fullyGpu && 'text-success border-success/30 bg-success/10',
                              partialGpu && 'text-warning border-warning/30 bg-warning/10',
                              cpuOnly && 'text-error border-error/30 bg-error/10'
                            )}
                          >
                            {fullyGpu
                              ? '⚡ GPU 100%'
                              : partialGpu
                                ? `⚡ GPU ${m.gpuPercent}% + CPU`
                                : '⚠ CPU only'}
                          </span>
                        </div>
                        {/* VRAM bar */}
                        <div className="space-y-1">
                          <div className="h-1.5 rounded-full bg-border overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all',
                                fullyGpu ? 'bg-success' : partialGpu ? 'bg-warning' : 'bg-error'
                              )}
                              style={{ width: `${m.gpuPercent}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[10px] text-text-muted">
                            <span>VRAM: {(m.sizeVram / 1024 / 1024 / 1024).toFixed(2)} GB</span>
                            <span>Total: {(m.size / 1024 / 1024 / 1024).toFixed(2)} GB</span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 p-3 bg-elevated rounded-md text-xs text-text-muted">
              <span>Need Ollama?</span>
              <a
                href="https://ollama.com"
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline flex items-center gap-1"
                onClick={(e) => {
                  e.preventDefault()
                  window.open('https://ollama.com', '_blank')
                }}
              >
                ollama.com <ExternalLink size={10} />
              </a>
              <span className="ml-1">
                · Recommended: <code className="text-accent">translategemma:4b</code>
              </span>
            </div>

            {/* RTX / GPU restart helper */}
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="flex items-center gap-2 px-3 py-2 bg-elevated border-b border-border">
                <PlayCircle size={13} className="text-accent" />
                <span className="text-xs font-semibold text-text-primary">Launch Ollama (GPU)</span>
                <span className="ml-auto text-[10px] text-text-muted">CUDA_VISIBLE_DEVICES=0</span>
              </div>
              <div className="p-3 space-y-3">
                <p className="text-xs text-text-muted">
                  Matikan Ollama yang sedang berjalan lalu jalankan ulang dengan GPU dipaksa ke device 0.
                  Cocok untuk RTX 3050/3060/4060 dll.
                </p>
                <button
                  onClick={handleRestartOllamaGpu}
                  disabled={restartingGpu}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg bg-accent text-white hover:bg-accent/80 transition-colors disabled:opacity-50"
                >
                  {restartingGpu ? (
                    <><RefreshCw size={12} className="animate-spin" /> Merestart Ollama…</>
                  ) : (
                    <><PlayCircle size={12} /> Restart Ollama dengan RTX GPU</>
                  )}
                </button>
                {restartGpuResult && (
                  <div className={cn(
                    'flex items-start gap-2 p-2 rounded-md border text-xs',
                    restartGpuResult.ok
                      ? 'bg-success/10 border-success/20 text-success'
                      : 'bg-error/10 border-error/20 text-error'
                  )}>
                    {restartGpuResult.ok
                      ? <CheckCircle2 size={13} className="shrink-0 mt-0.5" />
                      : <XCircle size={13} className="shrink-0 mt-0.5" />}
                    <span>
                      {restartGpuResult.ok
                        ? 'Ollama berhasil direstart dengan GPU. Coba terjemahkan lalu klik refresh.'
                        : restartGpuResult.error ?? 'Gagal merestart Ollama.'}
                    </span>
                  </div>
                )}
                {/* Model recommendations for 4GB VRAM */}
                <div className="space-y-1.5 pt-1">
                  <p className="text-[10px] font-semibold text-text-muted uppercase tracking-wide">Rekomendasi model untuk 4 GB VRAM</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { name: 'gemma:2b', vram: '~1.5 GB', ok: true },
                      { name: 'gemma2:2b', vram: '~1.7 GB', ok: true },
                      { name: 'llama3.2:3b', vram: '~2.0 GB', ok: true },
                      { name: 'phi3:mini', vram: '~2.2 GB', ok: true },
                      { name: 'gemma:7b', vram: '~5 GB', ok: false },
                      { name: 'llama3:8b', vram: '~5 GB', ok: false },
                    ].map((m) => (
                      <div key={m.name} className={cn(
                        'flex items-center justify-between px-2 py-1 rounded-md border text-[10px]',
                        m.ok ? 'border-success/20 bg-success/5 text-success' : 'border-error/20 bg-error/5 text-text-muted'
                      )}>
                        <code>{m.name}</code>
                        <span className="flex items-center gap-1">
                          {!m.ok && <AlertTriangle size={9} />}
                          {m.vram}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Section>

        {/* Appearance */}
        <Section icon={Palette} title="Appearance" desc="Customize the look and feel">
          <div className="space-y-4">
            <SettingRow label="Theme" desc="Light, dark, or system interface">
              <div className="flex items-center gap-2 bg-elevated p-1 rounded-md">
                {(['dark', 'light', 'system'] as const).map((t) => (
                  <button
                    key={t}
                    className={cn(
                      'px-3 py-1.5 text-sm rounded-sm transition-all capitalize no-drag',
                      theme === t
                        ? 'bg-surface text-text-primary shadow-sm'
                        : 'text-text-muted hover:text-text-secondary'
                    )}
                    onClick={() => {
                      if (theme !== t) {
                        // cycle until we reach the desired theme
                        const { setTheme } = useUIStore.getState()
                        setTheme(t)
                        updateSettings({ theme: t })
                      }
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </SettingRow>

            <SettingRow label="Font Size" desc="Text size for translated content">
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={10}
                  max={24}
                  step={1}
                  value={settings.fontSize}
                  onChange={(e) => updateSettings({ fontSize: Number(e.target.value) })}
                  className="w-32 accent-[var(--color-accent)]"
                />
                <span className="text-xs text-text-muted w-8 text-right">{settings.fontSize}px</span>
              </div>
            </SettingRow>

            <SettingRow label="Reading Width" desc="PDF display width in reader">
              <div className="flex items-center gap-2 bg-elevated p-1 rounded-md">
                {(['normal', 'wide', 'full'] as const).map((w) => (
                  <button
                    key={w}
                    className={cn(
                      'px-3 py-1.5 text-sm rounded-sm transition-all capitalize no-drag',
                      settings.readingWidth === w
                        ? 'bg-surface text-text-primary shadow-sm'
                        : 'text-text-muted hover:text-text-secondary'
                    )}
                    onClick={() => updateSettings({ readingWidth: w })}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </SettingRow>
          </div>
        </Section>

        {/* Language & Glossary (#10) */}
        <Section icon={Languages} title="Language & Glossary" desc="Translation language and custom glossary">
          <div className="space-y-4">
            <SettingRow label="Source Language" desc="Language of your books">
              <input
                className="w-44 h-8 px-3 text-sm bg-elevated border border-border rounded-md text-text-primary outline-none focus:border-accent transition-colors"
                value={settings.sourceLanguage}
                onChange={(e) => updateSettings({ sourceLanguage: e.target.value })}
              />
            </SettingRow>

            <SettingRow label="Target Language" desc="Language to translate into">
              <input
                className="w-44 h-8 px-3 text-sm bg-elevated border border-border rounded-md text-text-primary outline-none focus:border-accent transition-colors"
                value={settings.targetLanguage}
                onChange={(e) => updateSettings({ targetLanguage: e.target.value })}
              />
            </SettingRow>

            <GlossaryManager />
          </div>
        </Section>

        {/* Stats Link (#19) */}
        <Section icon={BarChart3} title="Reading Statistics" desc="Track your reading habits">
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              icon={<BarChart3 size={13} />}
              onClick={() => navigate('/stats')}
            >
              View Reading Stats
            </Button>
            <span className="text-xs text-text-muted">See time spent, pages read, streaks, and more</span>
          </div>
        </Section>

        {/* Storage */}
        <Section icon={HardDrive} title="Storage" desc="Control how books are stored">
          <div className="space-y-4">
            <SettingRow label="Default Storage Mode" desc="How new books are stored by default">
              <div className="flex items-center gap-2 bg-elevated p-1 rounded-md">
                {(['copy', 'link'] as const).map((m) => (
                  <button
                    key={m}
                    className={cn(
                      'px-4 py-1.5 text-sm rounded-sm transition-all no-drag',
                      settings.defaultStorageMode === m
                        ? 'bg-surface text-text-primary shadow-sm'
                        : 'text-text-muted hover:text-text-secondary'
                    )}
                    onClick={() => updateSettings({ defaultStorageMode: m })}
                  >
                    {m === 'copy' ? 'Copy files' : 'Keep original'}
                  </button>
                ))}
              </div>
            </SettingRow>
          </div>
        </Section>

        {/* Mobile Access */}
        <Section
          icon={Smartphone}
          title="Mobile Access"
          desc="Akses buku dari hp, tablet, atau browser mana saja"
        >
          <div className="space-y-4">
            {/* Local Wi-Fi */}
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="flex items-center gap-2 px-3 py-2 bg-elevated border-b border-border">
                <Wifi size={13} className="text-accent" />
                <span className="text-xs font-semibold text-text-primary">
                  Jaringan Lokal (Wi-Fi)
                </span>
              </div>
              {serverInfo ? (
                <div className="p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-xs text-accent bg-accent-subtle px-2 py-1.5 rounded-md border border-accent/20 select-all truncate">
                      {serverInfo.url}
                    </code>
                    <button
                      onClick={copyUrl}
                      className={cn(
                        'h-8 w-8 flex items-center justify-center rounded-md border transition-all shrink-0',
                        copied
                          ? 'text-success border-success/30 bg-success/10'
                          : 'text-text-muted border-border bg-elevated hover:text-text-primary hover:border-accent hover:bg-accent-subtle'
                      )}
                      title="Copy URL"
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                  <p className="text-[10px] text-text-muted">
                    Hp harus terhubung ke Wi-Fi yang sama.
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs text-text-muted p-3">
                  <div className="w-3.5 h-3.5 border-2 border-border border-t-accent rounded-full animate-spin-slow shrink-0" />
                  Detecting local IP…
                </div>
              )}
            </div>

            {/* Ngrok tunnel */}
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 bg-elevated border-b border-border">
                <div className="flex items-center gap-2">
                  <Globe size={13} className="text-accent" />
                  <span className="text-xs font-semibold text-text-primary">Ngrok Tunnel</span>
                  <span className="text-[10px] text-text-muted">(akses dari mana saja)</span>
                </div>
                <span
                  className={cn(
                    'text-[10px] px-2 py-0.5 rounded-full border font-medium',
                    ngrokStatus.connected
                      ? 'text-success border-success/30 bg-success/10'
                      : 'text-text-muted border-border bg-transparent'
                  )}
                >
                  {ngrokStatus.connected ? '● Online' : '○ Offline'}
                </span>
              </div>
              <div className="p-3 space-y-3">
                {/* Auth token input */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-text-muted uppercase tracking-wide">
                    Ngrok Auth Token
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      className="flex-1 h-8 px-3 text-sm bg-elevated border border-border rounded-md text-text-primary outline-none focus:border-accent transition-colors font-mono"
                      placeholder="2abc...xyz (dari ngrok.com/authtokens)"
                      value={ngrokToken}
                      onChange={(e) => setNgrokToken(e.target.value)}
                      disabled={ngrokStatus.connected}
                    />
                    {ngrokStatus.connected ? (
                      <button
                        onClick={handleNgrokStop}
                        disabled={ngrokLoading}
                        className="h-8 px-3 text-xs font-medium rounded-md border border-error/40 text-error bg-error/10 hover:bg-error/20 transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                      >
                        <Link2Off size={12} />
                        {ngrokLoading ? 'Stopping…' : 'Disconnect'}
                      </button>
                    ) : (
                      <button
                        onClick={handleNgrokStart}
                        disabled={ngrokLoading || !ngrokToken.trim()}
                        className="h-8 px-3 text-xs font-medium rounded-md border border-accent/40 text-accent bg-accent-subtle hover:bg-accent/20 transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                      >
                        <Link2 size={12} />
                        {ngrokLoading ? 'Connecting…' : 'Connect'}
                      </button>
                    )}
                  </div>
                  {!ngrokStatus.connected && (
                    <p className="text-[10px] text-text-muted">
                      Daftar gratis di{' '}
                      <a
                        className="text-accent hover:underline cursor-pointer"
                        onClick={() =>
                          window.open('https://dashboard.ngrok.com/authtokens', '_blank')
                        }
                      >
                        dashboard.ngrok.com/authtokens
                      </a>
                    </p>
                  )}
                </div>

                {/* Connected URL */}
                {ngrokStatus.connected && ngrokStatus.url && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-text-muted uppercase tracking-wide">
                      Public URL
                    </label>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 text-xs text-accent bg-accent-subtle px-2 py-1.5 rounded-md border border-accent/20 select-all truncate">
                        {ngrokStatus.url}
                      </code>
                      <button
                        onClick={copyNgrokUrl}
                        className={cn(
                          'h-8 w-8 flex items-center justify-center rounded-md border transition-all shrink-0',
                          copiedNgrok
                            ? 'text-success border-success/30 bg-success/10'
                            : 'text-text-muted border-border bg-elevated hover:text-text-primary hover:border-accent hover:bg-accent-subtle'
                        )}
                        title="Copy URL"
                      >
                        {copiedNgrok ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>
                )}

                {/* QR for ngrok URL */}
                {ngrokStatus.connected && ngrokStatus.url && (
                  <div className="flex flex-col items-center gap-2 pt-1">
                    <div className="p-2 bg-white rounded-xl shadow-md inline-block">
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=0&data=${encodeURIComponent(ngrokStatus.url)}`}
                        alt="QR ngrok"
                        width={140}
                        height={140}
                        style={{ display: 'block' }}
                      />
                    </div>
                    <p className="text-[10px] text-text-muted">
                      Scan untuk buka dari hp (koneksi internet dibutuhkan)
                    </p>
                  </div>
                )}

                {/* Error */}
                {ngrokStatus.error && (
                  <div className="flex items-start gap-2 p-2 bg-error/10 rounded-md border border-error/20">
                    <XCircle size={13} className="text-error shrink-0 mt-0.5" />
                    <p className="text-xs text-error">{ngrokStatus.error}</p>
                  </div>
                )}
              </div>
            </div>

            {/* QR code for local URL */}
            {serverInfo && (
              <div className="flex flex-col items-center gap-3 pt-1">
                <p className="text-xs text-text-muted self-start">QR — URL lokal:</p>
                <div className="p-3 bg-white rounded-xl shadow-md inline-block">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=0&data=${encodeURIComponent(serverInfo.url)}`}
                    alt="QR local"
                    width={160}
                    height={160}
                    style={{ display: 'block' }}
                  />
                </div>
                <p className="text-[10px] text-text-muted">
                  Butuh koneksi internet untuk generate QR
                </p>
              </div>
            )}
          </div>
        </Section>
      </div>
    </div>
  )
}

function Section({
  icon: Icon,
  title,
  desc,
  children
}: {
  icon: React.ElementType
  title: string
  desc: string
  children: React.ReactNode
}) {
  return (
    <div className="bg-surface border border-border rounded-xl p-5">
      <div className="flex items-center gap-2.5 mb-4 pb-4 border-b border-border">
        <div className="h-7 w-7 rounded-md bg-accent-subtle flex items-center justify-center">
          <Icon size={14} className="text-accent" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-text-primary">{title}</h2>
          <p className="text-xs text-text-muted">{desc}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

function SettingRow({
  label,
  desc,
  children
}: {
  label: string
  desc: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-text-primary">{label}</p>
        <p className="text-xs text-text-muted">{desc}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function GlossaryManager() {
  const [entries, setEntries] = useState<GlossaryEntry[]>([])
  const [source, setSource] = useState('')
  const [target, setTarget] = useState('')
  const [language, setLanguage] = useState('')

  useEffect(() => {
    loadEntries()
  }, [])

  async function loadEntries() {
    try {
      const list = await window.api.listGlossary()
      setEntries(list)
    } catch { /* ignore */ }
  }

  async function handleAdd() {
    if (!source.trim() || !target.trim()) return
    try {
      const entry = await window.api.addGlossaryEntry(source.trim(), target.trim(), language.trim())
      setEntries((prev) => [...prev, entry])
      setSource('')
      setTarget('')
    } catch { /* ignore */ }
  }

  async function handleRemove(id: string) {
    try {
      await window.api.removeGlossaryEntry(id)
      setEntries((prev) => prev.filter((e) => e.id !== id))
    } catch { /* ignore */ }
  }

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 bg-elevated border-b border-border">
        <BookOpen size={13} className="text-accent" />
        <span className="text-xs font-semibold text-text-primary">Custom Glossary</span>
        <span className="text-[10px] text-text-muted ml-1">({entries.length} entries)</span>
      </div>

      {/* Add form */}
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2">
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="Source term"
            className="flex-1 h-7 px-2 text-xs bg-elevated border border-border rounded text-text-primary outline-none focus:border-accent"
          />
          <span className="text-text-muted text-xs">→</span>
          <input
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="Translation"
            className="flex-1 h-7 px-2 text-xs bg-elevated border border-border rounded text-text-primary outline-none focus:border-accent"
          />
          <input
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder="Lang"
            className="w-16 h-7 px-2 text-xs bg-elevated border border-border rounded text-text-primary outline-none focus:border-accent"
          />
          <button
            onClick={handleAdd}
            disabled={!source.trim() || !target.trim()}
            className="h-7 px-2 rounded bg-accent text-white text-xs hover:bg-accent/80 transition-colors disabled:opacity-40"
          >
            <Plus size={12} />
          </button>
        </div>
      </div>

      {/* Entries list */}
      <div className="max-h-48 overflow-y-auto">
        {entries.length === 0 ? (
          <div className="p-3 text-xs text-text-muted text-center">
            No glossary entries. Add terms that should always be translated consistently.
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="flex items-center gap-2 px-3 py-1.5 border-b border-border/50 group hover:bg-surface">
              <span className="text-xs text-text-primary flex-1 truncate">{entry.source}</span>
              <span className="text-[10px] text-text-muted">→</span>
              <span className="text-xs text-accent flex-1 truncate">{entry.target}</span>
              {entry.language && (
                <span className="text-[10px] text-text-muted px-1 py-0.5 bg-elevated rounded">{entry.language}</span>
              )}
              <button
                onClick={() => handleRemove(entry.id)}
                className="opacity-0 group-hover:opacity-100 p-1 text-text-muted hover:text-red-400 transition-all"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
