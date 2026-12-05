import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aturToken } from '../lib/api'
import { AuthProvider, useAuth } from '../lib/auth'
import { FilterProvider } from '../lib/filter'
import { Keuangan } from './Keuangan'
import { Langganan } from './Langganan'

const labaRugi = {
  penjualan_kotor: '2000000',
  diskon: '100000',
  penjualan_bersih: '1900000',
  hpp: '700000',
  laba_kotor: '1200000',
  biaya_operasional: [{ kategori: 'gaji', total: '400000' }],
  total_biaya_operasional: '400000',
  laba_bersih: '800000',
  belanja_bahan: '650000',
  pajak_dipungut: '0',
  service_charge: '0',
  service_charge_dibagikan: '0',
  jumlah_transaksi: 40,
}

const paket = [
  { id: 'g', nama: 'Gratis', urutan: 0, harga_bulanan: '0', harga_tahunan: null, maks_outlet: 1, maks_pengguna: 2, maks_produk: 100, kode_fitur: ['pos'], nama_fitur: { pos: 'Kasir' } },
  { id: 'e', nama: 'Enterprise', urutan: 1, harga_bulanan: '50000', harga_tahunan: null, maks_outlet: null, maks_pengguna: null, maks_produk: null, kode_fitur: ['pos', 'qris'], nama_fitur: { pos: 'Kasir', qris: 'Pembayaran QRIS' } },
]

const saya = {
  paket_id: 'g',
  paket_nama: 'Gratis',
  status: 'aktif',
  periode: 'bulanan',
  jumlah_outlet: 1,
  mulai: '2026-11-01T00:00:00Z',
  berakhir: null,
  pemakaian: { outlet: 1, pengguna: 2, produk: 30 },
  paket_efektif_nama: 'Gratis',
  trial_aktif: false,
  trial_berakhir: null,
  trial_hari_tersisa: null,
}

const panggilan: string[] = []
let statusBayar = 'baru'

function pasang(izin: string[], opsi: { pajakTerkunci?: boolean } = {}) {
  panggilan.length = 0
  statusBayar = 'baru'
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, init?: RequestInit) => {
      const u = new URL(url)
      panggilan.push(`${init?.method ?? 'GET'} ${u.pathname}`)
      const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b })
      if (u.pathname === '/auth/web/masuk')
        return ok({
          access_token: 't', refresh_token: 'r',
          toko: { id: 't1', nama: 'Kopi', jenis_usaha: null }, pengguna: { id: 'p', nama: 'Rina', peran: 'Owner' }, izin, outlet: [],
        })
      if (u.pathname === '/laporan/laba-rugi') return ok(labaRugi)
      if (u.pathname === '/laporan/rekap-pajak') {
        if (opsi.pajakTerkunci) return { ok: false, status: 403, json: async () => ({ detail: { kode: 'fitur_terkunci', fitur: 'tax_recap' } }) }
        return ok({ baris: [{ nama: 'PB1', tipe: 'pajak', persen: '10', jumlah_transaksi: 12, total: '90000' }], total_pajak: '90000', total_service: '0', jumlah_transaksi: 12 })
      }
      if (u.pathname === '/langganan/saya') return ok(saya)
      if (u.pathname === '/paket') return ok(paket)
      if (u.pathname === '/langganan/checkout-upgrade/qris') return ok({ id: 'bayar1', qr_string: '00020101021226...', jumlah_bayar: '50000', status: 'baru' })
      if (u.pathname === '/langganan/checkout-upgrade/bayar1/status') return ok({ status: statusBayar })
      return ok({})
    }),
  )
}

function Masuklah() {
  const { masuk, sesi } = useAuth()
  return sesi ? null : <button onClick={() => masuk('0813', '123456')}>masuk-uji</button>
}

async function tampil(path: string, el: React.ReactElement) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider>
        <FilterProvider>
          <Masuklah />
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path={path} element={el} />
            </Routes>
          </MemoryRouter>
        </FilterProvider>
      </AuthProvider>
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByText('masuk-uji'))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  aturToken(null)
})

describe('keuangan pemilik', () => {
  it('menampilkan laba rugi dan rekap pajak', async () => {
    pasang(['laporan.keuangan'])
    await tampil('/keuangan', <Keuangan />)
    expect(await screen.findByText('Laba bersih')).toBeInTheDocument()
    expect(screen.getByText(/Rp\s?800\.000/)).toBeInTheDocument()
    expect(screen.getByText('Gaji')).toBeInTheDocument()
    expect(await screen.findByText('PB1', { exact: false })).toBeInTheDocument()
  })

  it('rekap pajak terkunci paket: pesan jelas, laba rugi tetap tampil', async () => {
    pasang(['laporan.keuangan'], { pajakTerkunci: true })
    await tampil('/keuangan', <Keuangan />)
    expect(await screen.findByText('Fitur ini belum tersedia di paket usaha Anda.')).toBeInTheDocument()
    expect(screen.getByText('Laba bersih')).toBeInTheDocument()
  })
})

describe('paket langganan pemilik', () => {
  it('menampilkan pemakaian dan paket yang lebih tinggi bisa dipilih pemilik', async () => {
    pasang(['pengaturan.kelola'])
    await tampil('/langganan', <Langganan />)
    expect(await screen.findByText('30 / 100')).toBeInTheDocument()
    expect(screen.getByText('Paket Anda')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Pilih paket ini' })).toBeEnabled()
  })

  it('manajer tidak bisa membayar paket', async () => {
    pasang(['laporan.lihat'])
    await tampil('/langganan', <Langganan />)
    expect(await screen.findByRole('button', { name: 'Pilih paket ini' })).toBeDisabled()
    expect(screen.getByText('Hanya pemilik yang bisa mengganti paket.')).toBeInTheDocument()
  })

  it('bayar QRIS: tampil jumlah, lalu berhasil setelah status lunas', async () => {
    pasang(['pengaturan.kelola'])
    await tampil('/langganan', <Langganan />)
    await userEvent.click(await screen.findByRole('button', { name: 'Pilih paket ini' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(/Rp\s?50\.000/)).toBeInTheDocument()
    expect(panggilan).toContain('POST /langganan/checkout-upgrade/qris')

    statusBayar = 'selesai'
    await act(async () => {
      await new Promise((r) => setTimeout(r, 4300))
    })
    await waitFor(() => expect(screen.getByText('Pembayaran diterima')).toBeInTheDocument(), { timeout: 2000 })
  }, 15000)
})
