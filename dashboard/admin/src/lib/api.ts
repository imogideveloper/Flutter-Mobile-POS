const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8400').replace(/\/$/, '')

let token: string | null = null
let saatTidakSah: (() => void) | null = null

/** Token hanya di memori halaman: tutup atau muat ulang berarti masuk lagi. */
export function aturToken(nilai: string | null) {
  token = nilai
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
    const d = detail as { kode?: string; jenis?: string; batas?: number; pesan?: string }
    if (d.pesan) return d.pesan
    if (d.kode === 'kuota_habis') return `Kuota ${d.jenis ?? 'paket'} di paket usaha ini penuh (maksimal ${d.batas}). Naikkan paketnya lebih dulu.`
    if (d.kode === 'fitur_terkunci') return 'Fitur ini belum tersedia di paket usaha tersebut.'
  }
  if (Array.isArray(detail)) {
    const pesan = detail
      .map((d) => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : ''))
      .filter(Boolean)
    if (pesan.length) return pesan.join('. ')
  }
  return `Server membalas galat (${status})`
}

export async function api<T = unknown>(path: string, opsi: Opsi = {}): Promise<T> {
  const url = new URL(BASE + path)
  for (const [k, v] of Object.entries(opsi.query ?? {})) {
    if (v !== null && v !== undefined && v !== '') url.searchParams.set(k, String(v))
  }
  const headers: Record<string, string> = {}
  if (opsi.body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  if (BASE.includes('ngrok')) headers['ngrok-skip-browser-warning'] = 'true'

  let resp: Response
  try {
    resp = await fetch(url, {
      method: opsi.method ?? 'GET',
      headers,
      body: opsi.body === undefined ? undefined : JSON.stringify(opsi.body),
    })
  } catch {
    throw new ApiError('Tidak bisa terhubung ke server. Periksa koneksi internet.', 0)
  }

  if (resp.status === 204) return undefined as T
  const data = await resp.json().catch(() => null)
  if (!resp.ok) {
    // 401 di luar layar masuk berarti sesi habis atau akun dinonaktifkan.
    if (resp.status === 401 && token && !path.startsWith('/admin/auth/login')) saatTidakSah?.()
    throw new ApiError(pesanDariDetail(data?.detail, resp.status), resp.status)
  }
  return data as T
}
