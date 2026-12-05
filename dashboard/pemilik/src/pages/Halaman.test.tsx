import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Layout } from '../components/Layout'
import { aturToken } from '../lib/api'
import { AuthProvider } from '../lib/auth'
import { FilterProvider } from '../lib/filter'
import { Beranda } from './Beranda'
import { Masuk } from './Masuk'

const penjualan = {
  penjualan_bersih: '1250000.00',
  penjualan_kotor: '1300000.00',
  diskon: '50000.00',
  service_charge: '0',
  pajak: '0',
  total_penerimaan: '1250000.00',
  kas_diterima: '1100000.00',
  laba_kotor: '700000.00',
  jumlah_transaksi: 25,
  rata_rata: '50000.00',
  jam_ramai: [{ jam: 12, total: '400000' }],
  metode_bayar: [{ metode_bayar_id: 'm1', nama: 'Tunai', total: '1000000', persen: '80' }],
  penjualan_harian: [{ tanggal: '2026-12-04', total: '600000' }],
  omzet_produk: [],
  omzet_kategori: [],
  margin_produk: [],
}

const panggilan: string[] = []
let bodyTerakhir: unknown = null

function pasang(opsi: { kodeBenar?: string } = {}) {
  panggilan.length = 0
  bodyTerakhir = null
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, init?: RequestInit) => {
      const u = new URL(url)
      panggilan.push(`${init?.method ?? 'GET'} ${u.pathname}${u.search}`)
      if (init?.body) bodyTerakhir = JSON.parse(String(init.body))
      const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b })
      const gagal = (s: number, d: string) => ({ ok: false, status: s, json: async () => ({ detail: d }) })
      if (u.pathname === '/auth/otp/request') return ok({ expires_in: 300 })
      if (u.pathname === '/auth/web/masuk') {
        if ((bodyTerakhir as { kode: string }).kode !== (opsi.kodeBenar ?? '123456')) return gagal(400, 'Kode OTP salah atau sudah kedaluwarsa')
        return ok({
          access_token: 't',
          refresh_token: 'r',
          toko: { id: 't1', nama: 'Kopi Senja', jenis_usaha: 'CAF' },
          pengguna: { id: 'p1', nama: 'Rina', peran: 'Owner' },
          izin: ['laporan.lihat'],
          outlet: [
            { id: 'o1', kode: 'OUT1', nama: 'Pusat' },
            { id: 'o2', kode: 'OUT2', nama: 'Cabang' },
          ],
        })
      }
      if (u.pathname === '/pengumuman')
        return ok([{ id: 'n1', judul: 'Perawatan server', isi: 'Sabtu malam', tingkat: 'penting' }])
      if (u.pathname === '/laporan/penjualan') return ok(penjualan)
      if (u.pathname === '/laporan/produk-terlaris') return ok([{ produk_id: 'x', nama_produk: 'Kopi Susu', qty: '40', total: '800000' }])
      if (u.pathname === '/laporan/piutang') return ok({ total_piutang: '150000', jumlah_pelanggan: 2, jumlah_lewat_jatuh_tempo: 1 })
      return ok({})
    }),
  )
}

function aplikasi(rute: string) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider>
        <FilterProvider>
          <MemoryRouter initialEntries={[rute]}>
            <Routes>
              <Route path="/masuk" element={<Masuk />} />
              <Route element={<Layout />}>
                <Route index element={<Beranda />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </FilterProvider>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  aturToken(null)
})

describe('masuk pemilik', () => {
  it('meminta kode (mode masuk), memverifikasi, lalu membuka beranda dengan penjualan', async () => {
    pasang()
    aplikasi('/masuk')
    await userEvent.type(screen.getByLabelText('Nomor HP'), '0813 2222 0001')
    await userEvent.click(screen.getByRole('button', { name: 'Kirim kode' }))
    await waitFor(() => expect(panggilan).toContain('POST /auth/otp/request'))
    expect(bodyTerakhir).toEqual({ no_hp: '081322220001', mode: 'masuk' })

    const masuk = await screen.findByRole('button', { name: 'Masuk' })
    expect(masuk).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Kode'), '123456')
    await userEvent.click(masuk)
    await waitFor(() => expect(panggilan).toContain('POST /auth/web/masuk'))
  })

  it('kode salah menampilkan pesan server dan tetap di layar kode', async () => {
    pasang()
    aplikasi('/masuk')
    await userEvent.type(screen.getByLabelText('Nomor HP'), '081322220001')
    await userEvent.click(screen.getByRole('button', { name: 'Kirim kode' }))
    await userEvent.type(await screen.findByLabelText('Kode'), '000000')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByText('Kode OTP salah atau sudah kedaluwarsa')).toBeInTheDocument()
    expect(screen.getByLabelText('Kode')).toBeInTheDocument()
  })

  it('nomor terlalu pendek ditolak sebelum meminta kode', async () => {
    pasang()
    aplikasi('/masuk')
    await userEvent.type(screen.getByLabelText('Nomor HP'), '08123')
    await userEvent.click(screen.getByRole('button', { name: 'Kirim kode' }))
    expect(await screen.findByText('Masukkan nomor HP yang valid.')).toBeInTheDocument()
    expect(panggilan).not.toContain('POST /auth/otp/request')
  })
})

describe('beranda pemilik', () => {
  async function masukDulu() {
    pasang()
    aplikasi('/masuk')
    await userEvent.type(screen.getByLabelText('Nomor HP'), '081322220001')
    await userEvent.click(screen.getByRole('button', { name: 'Kirim kode' }))
    await userEvent.type(await screen.findByLabelText('Kode'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
  }

  it('menampilkan angka penjualan dan produk terlaris dari server', async () => {
    await masukDulu()
    expect(await screen.findByText('Perawatan server')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Tutup pengumuman/ }))
    expect(screen.queryByText('Perawatan server')).not.toBeInTheDocument()
    expect(await screen.findByText(/25 transaksi dengan penjualan bersih/)).toBeInTheDocument()
    expect(await screen.findByText('Kopi Susu')).toBeInTheDocument()
    expect(screen.getByText(/Selamat (pagi|siang|sore|malam), Rina/)).toBeInTheDocument()
    // Dua outlet: pemilih outlet tampil, dan periode bawaan 7 hari dikirim ke server.
    expect(screen.getByLabelText('Outlet')).toBeInTheDocument()
    expect(panggilan.some((p) => p.startsWith('GET /laporan/penjualan?dari=') && p.includes('tz_menit='))).toBe(true)
    await userEvent.selectOptions(screen.getByLabelText('Outlet'), 'o2')
    await waitFor(() => expect(panggilan.some((p) => p.includes('/laporan/penjualan') && p.includes('outlet_id=o2'))).toBe(true))
  })
})
