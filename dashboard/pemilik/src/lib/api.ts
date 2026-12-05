const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8400').replace(/\/$/, '')

let token: string | null = null
let refreshToken: string | null = null
let saatTidakSah: (() => void) | null = null
let sedangMembaharui: Promise<boolean> | null = null

/** Token hanya di memori halaman: tutup atau muat ulang berarti masuk lagi. */
export function aturToken(akses: string | null, segar: string | null = null) {
  token = akses
  refreshToken = segar
}

export function aturSaatTidakSah(fn: (() => void) | null) {
  saatTidakSah = fn
}

export class ApiError extends Error {
  status: number
  constructor(pesan: string, status: number) {
    super(pesan)
    this.status = status
  }
}

type Opsi = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | null | undefined>
}

function pesanDariDetail(detail: unknown, status: number): string {
  if (typeof detail === 'string') return detail
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const d = detail as { kode?: string; pesan?: string }
    if (d.pesan) return d.pesan
    if (d.kode === 'fitur_terkunci') return 'Fitur ini belum tersedia di paket usaha Anda.'
  }
  if (Array.isArray(detail)) {
    const pesan = detail
      .map((d) => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : ''))
      .filter(Boolean)
    if (pesan.length) return pesan.join('. ')
  }
  return `Server membalas galat (${status})`
}

async function kirim(path: string, opsi: Opsi, pakaiToken: boolean): Promise<Response> {
  const url = new URL(BASE + path)
  for (const [k, v] of Object.entries(opsi.query ?? {})) {
    if (v !== null && v !== undefined && v !== '') url.searchParams.set(k, String(v))
  }
  const headers: Record<string, string> = {}
  if (opsi.body !== undefined) headers['Content-Type'] = 'application/json'
  if (pakaiToken && token) headers.Authorization = `Bearer ${token}`
  if (BASE.includes('ngrok')) headers['ngrok-skip-browser-warning'] = 'true'
  try {
    return await fetch(url, {
      method: opsi.method ?? 'GET',
      headers,
      body: opsi.body === undefined ? undefined : JSON.stringify(opsi.body),
    })
  } catch {
    throw new ApiError('Tidak bisa terhubung ke server. Periksa koneksi internet.', 0)
  }
}

/** Minta token akses baru dengan refresh token. Satu permintaan sekaligus meski banyak panggilan gagal bersamaan. */
function membaharui(): Promise<boolean> {
  if (!refreshToken) return Promise.resolve(false)
  sedangMembaharui ??= (async () => {
    try {
      const resp = await kirim('/auth/refresh', { method: 'POST', body: { refresh_token: refreshToken } }, false)
      if (!resp.ok) return false
      token = ((await resp.json()) as { access_token: string }).access_token
      return true
    } catch {
      return false
    } finally {
      sedangMembaharui = null
    }
  })()
  return sedangMembaharui
}

export async function api<T = unknown>(path: string, opsi: Opsi = {}): Promise<T> {
  let resp = await kirim(path, opsi, true)
  // Token akses habis (30 menit): perbarui sekali lalu ulangi; gagal berarti sesi berakhir.
  if (resp.status === 401 && token && !path.startsWith('/auth/') && (await membaharui())) {
    resp = await kirim(path, opsi, true)
  }
  if (resp.status === 204) return undefined as T
  const data = await resp.json().catch(() => null)
  if (!resp.ok) {
    if (resp.status === 401 && token && !path.startsWith('/auth/')) saatTidakSah?.()
    throw new ApiError(pesanDariDetail(data?.detail, resp.status), resp.status)
  }
  return data as T
}
