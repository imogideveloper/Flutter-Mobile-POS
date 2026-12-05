import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, aturSaatTidakSah, aturToken } from './api'
import { batasRentang } from './format'

function respons(status: number, body: unknown) {
  return { ok: status < 400, status, json: async () => body }
}

afterEach(() => {
  vi.unstubAllGlobals()
  aturToken(null)
  aturSaatTidakSah(null)
})

describe('api', () => {
  it('memperbarui token saat 401 lalu mengulang permintaan sekali', async () => {
    aturToken('lama', 'segar')
    const fetchPalsu = vi
      .fn()
      .mockResolvedValueOnce(respons(401, { detail: 'Token tidak valid' }))
      .mockResolvedValueOnce(respons(200, { access_token: 'baru' }))
      .mockResolvedValueOnce(respons(200, { ok: true }))
    vi.stubGlobal('fetch', fetchPalsu)

    expect(await api('/laporan/penjualan')).toEqual({ ok: true })
    expect(fetchPalsu).toHaveBeenCalledTimes(3)
    expect(String(fetchPalsu.mock.calls[1][0])).toContain('/auth/refresh')
    expect(fetchPalsu.mock.calls[2][1].headers.Authorization).toBe('Bearer baru')
  })

  it('keluar bila token tidak bisa diperbarui', async () => {
    const habis = vi.fn()
    aturSaatTidakSah(habis)
    aturToken('lama', 'segar')
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(respons(401, { detail: 'x' }))
        .mockResolvedValueOnce(respons(401, { detail: 'Refresh token tidak valid' })),
    )
    await expect(api('/laporan/penjualan')).rejects.toBeInstanceOf(ApiError)
    expect(habis).toHaveBeenCalledTimes(1)
  })

  it('tidak mencoba memperbarui untuk jalur masuk', async () => {
    aturToken('lama', 'segar')
    const fetchPalsu = vi.fn().mockResolvedValue(respons(400, { detail: 'Kode OTP salah atau sudah kedaluwarsa' }))
    vi.stubGlobal('fetch', fetchPalsu)
    await expect(api('/auth/web/masuk', { method: 'POST', body: {} })).rejects.toThrow('Kode OTP salah')
    expect(fetchPalsu).toHaveBeenCalledTimes(1)
  })
})

describe('batasRentang', () => {
  const sekarang = new Date(2026, 11, 5, 15, 30) // 5 Des 2026

  it('hari ini sampai besok', () => {
    const { dari, sampai } = batasRentang('hari-ini', sekarang)
    expect(dari).toEqual(new Date(2026, 11, 5))
    expect(sampai).toEqual(new Date(2026, 11, 6))
  })

  it('7 hari mencakup hari ini dan 6 hari sebelumnya', () => {
    const { dari, sampai } = batasRentang('7-hari', sekarang)
    expect(dari).toEqual(new Date(2026, 11, -1 + 0, 0)) // 29 Nov
    expect(sampai).toEqual(new Date(2026, 11, 6))
  })

  it('bulan lalu: tanggal 1 sampai tanggal 1 bulan ini', () => {
    const { dari, sampai } = batasRentang('bulan-lalu', sekarang)
    expect(dari).toEqual(new Date(2026, 10, 1))
    expect(sampai).toEqual(new Date(2026, 11, 1))
  })

  it('bulan ini dimulai tanggal 1', () => {
    expect(batasRentang('bulan-ini', sekarang).dari).toEqual(new Date(2026, 11, 1))
  })
})
