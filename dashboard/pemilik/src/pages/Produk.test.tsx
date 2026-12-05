import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aturToken } from '../lib/api'
import { AuthProvider, useAuth } from '../lib/auth'
import { FilterProvider } from '../lib/filter'
import { Produk } from './Produk'
import { Riwayat } from './Riwayat'

const kategori = [
  { id: 'k1', nama: 'Minuman', warna: null, urutan: 0 },
  { id: 'k2', nama: 'Makanan', warna: null, urutan: 1 },
]
const produk = [
  { id: 'a', kategori_id: 'k1', sku: 'KS-01', barcode: null, nama: 'Kopi Susu', deskripsi: null, tipe: 'barang', hpp: '5000', harga_jual: '18000', aktif: true },
  { id: 'b', kategori_id: 'k2', sku: null, barcode: null, nama: 'Roti Bakar', deskripsi: null, tipe: 'barang', hpp: '9000', harga_jual: '15000', aktif: false },
]
const transaksi = [
  { id: 't1', outlet_id: 'o1', nomor_struk: 'STR-001', tanggal: '2026-12-04T10:00:00Z', status: 'selesai', subtotal: '20000', total_diskon: '0', total_pajak: '0', total: '20000', total_bayar: '20000', total_refund: '5000', status_bayar: 'lunas', sisa_tagihan: '0', alasan_void: null },
  { id: 't2', outlet_id: 'o1', nomor_struk: 'STR-002', tanggal: '2026-12-04T11:00:00Z', status: 'void', subtotal: '10000', total_diskon: '0', total_pajak: '0', total: '10000', total_bayar: '0', total_refund: '0', status_bayar: 'lunas', sisa_tagihan: '0', alasan_void: 'Salah pesan' },
  { id: 't3', outlet_id: 'o1', nomor_struk: 'STR-003', tanggal: '2026-12-04T12:00:00Z', status: 'selesai', subtotal: '30000', total_diskon: '0', total_pajak: '0', total: '30000', total_bayar: '10000', total_refund: '0', status_bayar: 'belum_lunas', sisa_tagihan: '20000', alasan_void: null },
]

const panggilan: string[] = []
let bodyTerakhir: unknown = null

function pasang(izin: string[]) {
  panggilan.length = 0
  bodyTerakhir = null
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, init?: RequestInit) => {
      const u = new URL(url)
      panggilan.push(`${init?.method ?? 'GET'} ${u.pathname}${u.search}`)
      if (init?.body) bodyTerakhir = JSON.parse(String(init.body))
      const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b })
      if (u.pathname === '/auth/web/masuk')
        return ok({ access_token: 't', refresh_token: 'r', toko: { id: 't', nama: 'Kopi', jenis_usaha: null }, pengguna: { id: 'p', nama: 'Rina', peran: 'Owner' }, izin, outlet: [] })
      if (u.pathname === '/produk' && (init?.method ?? 'GET') === 'GET') return ok(produk)
      if (u.pathname === '/kategori') return ok(kategori)
      if (u.pathname === '/transaksi') return ok({ items: transaksi, has_more: true })
      return ok({})
    }),
  )
}

function Masuklah() {
  const { masuk, sesi } = useAuth()
  return sesi ? null : <button onClick={() => masuk('0813', '123456')}>masuk-uji</button>
}

async function tampil(el: React.ReactElement) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider>
        <FilterProvider>
          <Masuklah />
          <MemoryRouter>
            <Routes>
              <Route path="/" element={el} />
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
  aturToken(null)
})

describe('produk pemilik', () => {
  it('menampilkan produk dengan margin dan bisa dicari serta disaring kategori', async () => {
    pasang(['produk.kelola'])
    await tampil(<Produk />)
    expect(await screen.findByText('Kopi Susu')).toBeInTheDocument()
    expect(screen.getByText('72,22%')).toBeInTheDocument() // (18000-5000)/18000
    expect(screen.getByText('Nonaktif')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Cari produk'), 'roti')
    expect(screen.queryByText('Kopi Susu')).not.toBeInTheDocument()
    expect(screen.getByText('Roti Bakar')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Cari produk'))
    await userEvent.selectOptions(screen.getByLabelText('Kategori'), 'k1')
    expect(screen.queryByText('Roti Bakar')).not.toBeInTheDocument()
  })

  it('tanpa izin kelola tidak ada tombol tambah, ubah, hapus', async () => {
    pasang(['laporan.lihat'])
    await tampil(<Produk />)
    await screen.findByText('Kopi Susu')
    expect(screen.queryByText('Tambah produk')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ubah' })).not.toBeInTheDocument()
  })

  it('menambah produk mengirim harga sebagai angka', async () => {
    pasang(['produk.kelola'])
    await tampil(<Produk />)
    await userEvent.click(await screen.findByText('Tambah produk'))
    const simpan = await screen.findByRole('button', { name: 'Simpan' })
    expect(simpan).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Nama produk'), 'Es Teh')
    await userEvent.type(screen.getByLabelText('Harga jual (Rp)'), '6000')
    await userEvent.type(screen.getByLabelText('Harga pokok / HPP (Rp)'), '2000')
    await userEvent.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Kategori'), 'k1')
    await userEvent.click(simpan)
    await waitFor(() => expect(panggilan).toContain('POST /produk'))
    expect(bodyTerakhir).toMatchObject({ nama: 'Es Teh', harga_jual: 6000, hpp: 2000, kategori_id: 'k1', aktif: true })
  })

  it('mengubah produk hanya mengirim yang berubah, dan menghapus meminta konfirmasi', async () => {
    pasang(['produk.kelola'])
    await tampil(<Produk />)
    await userEvent.click((await screen.findAllByRole('button', { name: 'Ubah' }))[0])
    const harga = await screen.findByLabelText('Harga jual (Rp)')
    await userEvent.clear(harga)
    await userEvent.type(harga, '20000')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(panggilan).toContain('PATCH /produk/a'))
    expect(bodyTerakhir).toEqual({ harga_jual: 20000 })

    await userEvent.click((await screen.findAllByRole('button', { name: 'Hapus' }))[1])
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hapus' }))
    await waitFor(() => expect(panggilan).toContain('DELETE /produk/b'))
  })
})

describe('riwayat transaksi pemilik', () => {
  it('menampilkan status, refund, alasan batal, dan sisa tagihan', async () => {
    pasang(['laporan.lihat'])
    await tampil(<Riwayat />)
    expect(await screen.findByText('STR-001')).toBeInTheDocument()
    expect(screen.getByText(/Refund\s+Rp\s?5\.000/)).toBeInTheDocument()
    expect(screen.getByText('Dibatalkan')).toBeInTheDocument()
    expect(screen.getByText('Salah pesan')).toBeInTheDocument()
    expect(screen.getByText(/Sisa\s+Rp\s?20\.000/)).toBeInTheDocument()
    expect(panggilan.some((p) => p.startsWith('GET /transaksi?') && p.includes('dari_tanggal=') && p.includes('limit=50'))).toBe(true)
  })

  it('muat lebih banyak menaikkan batas, dan pencarian menyaring nomor struk', async () => {
    pasang(['laporan.lihat'])
    await tampil(<Riwayat />)
    await screen.findByText('STR-001')
    await userEvent.click(screen.getByRole('button', { name: 'Muat lebih banyak' }))
    await waitFor(() => expect(panggilan.some((p) => p.includes('limit=100'))).toBe(true))
    await userEvent.type(screen.getByLabelText('Cari nomor struk'), '002')
    expect(screen.queryByText('STR-001')).not.toBeInTheDocument()
    expect(screen.getByText('STR-002')).toBeInTheDocument()
  })
})
