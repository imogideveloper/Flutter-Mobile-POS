import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, aturSaatTidakSah, aturToken } from './api'

function balas(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  aturToken(null)
  aturSaatTidakSah(null)
})

describe('api', () => {
  it('mengirim token dan query, mengabaikan nilai kosong', async () => {
    balas(200, { ok: true })
    aturToken('abc')
    await api('/admin/dashboard/usaha', { query: { q: 'kopi', jenis_usaha: '', halaman: null } })
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(String(url)).toContain('/admin/dashboard/usaha?q=kopi')
    expect(String(url)).not.toContain('jenis_usaha')
    expect(init.headers.Authorization).toBe('Bearer abc')
  })

  it('memakai pesan detail dari server', async () => {
    balas(401, { detail: 'Email atau password salah' })
    await expect(api('/admin/auth/login', { method: 'POST', body: {} })).rejects.toThrow('Email atau password salah')
  })

  it('menggabungkan pesan validasi 422', async () => {
    balas(422, { detail: [{ msg: 'Nomor HP tidak valid' }, { msg: 'Nama kosong' }] })
    await expect(api('/x')).rejects.toThrow('Nomor HP tidak valid. Nama kosong')
  })

  it('memanggil penanganan sesi habis untuk 401 saat sudah masuk, bukan saat login', async () => {
    const habis = vi.fn()
    aturSaatTidakSah(habis)
    aturToken('abc')
    balas(401, { detail: 'Token admin tidak valid' })
    await expect(api('/admin/usaha/1')).rejects.toBeInstanceOf(ApiError)
    expect(habis).toHaveBeenCalledTimes(1)
    await expect(api('/admin/auth/login', { method: 'POST' })).rejects.toBeInstanceOf(ApiError)
    expect(habis).toHaveBeenCalledTimes(1)
  })

  it('memberi pesan jelas bila server tidak terjangkau', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('gagal')))
    await expect(api('/x')).rejects.toThrow('Tidak bisa terhubung ke server')
  })
})
