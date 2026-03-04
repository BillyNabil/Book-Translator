import ngrok from '@ngrok/ngrok'

const PORT = 7777

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let activeListener: any = null
let activeUrl: string | null = null

export type NgrokStatus =
  | { connected: false; url: null; error?: string }
  | { connected: true; url: string; error?: undefined }

let _status: NgrokStatus = { connected: false, url: null }

export function getNgrokStatus(): NgrokStatus {
  return _status
}

export async function startNgrokTunnel(authToken: string): Promise<NgrokStatus> {
  if (activeListener) {
    // already running — return current
    return _status
  }
  if (!authToken || authToken.trim() === '') {
    _status = { connected: false, url: null, error: 'Auth token belum diisi.' }
    return _status
  }
  try {
    activeListener = await ngrok.forward({
      addr: PORT,
      authtoken: authToken.trim()
    })
    activeUrl = activeListener.url() as string
    _status = { connected: true, url: activeUrl }
    console.log('[ngrok] tunnel open:', activeUrl)
    return _status
  } catch (err: unknown) {
    activeListener = null
    activeUrl = null
    const msg = err instanceof Error ? err.message : String(err)
    _status = { connected: false, url: null, error: msg }
    console.error('[ngrok] failed:', msg)
    return _status
  }
}

export async function stopNgrokTunnel(): Promise<void> {
  if (activeListener) {
    try {
      await activeListener.close()
    } catch {
      // ignore
    }
    activeListener = null
  }
  if (activeUrl) {
    try {
      await ngrok.disconnect(activeUrl)
    } catch {
      // ignore
    }
    activeUrl = null
  }
  _status = { connected: false, url: null }
  console.log('[ngrok] tunnel closed')
}
