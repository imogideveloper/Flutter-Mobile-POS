import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aturToken } from '../lib/api'
import { AuthProvider, useAuth } from '../lib/auth'
import { AkunAdmin } from './AkunAdmin'
import { PaketDetail } from './PaketDetail'
import { PembayaranDaftar } from './Pembayaran'
import { Ringkasan } from './Ringkasan'

const paket = {
  id: 'pk1',
  nama: 'Penuh',
  urutan: 1,
  harga_bulanan: 50000,
  harga_tahunan: null,
  maks_outlet: null,
  maks_pengguna: 10,
  maks_produk: null,
  aktif: true,
  jumlah_fitur: 1,
  jumlah_langganan: 3,
  fitur: [
    { kode: 'pos', nama: 'Kasir', modul: 'penjualan', tingkat: 0, terbuka: true, batas: null },
    { kode: 'qris', nama: 'QRIS', modul: 'penjualan', tingkat: 1, terbuka: false, batas: null },
  ],
}

const statistik = {
  usaha_per_bulan: [{ bulan: '2026-12', jumlah: 4 }],
  pendapatan_per_bulan: [{ bulan: '2026-12', jumlah: 50000 }],
  pendapatan_total: 150000,
  pembayaran_menunggu: 2,
  usaha_diblokir: 1,
  perhatian: [{ id: 'u9', nama: 'Warung Sari', alasan: 'diblokir', keterangan: 'Tunggakan' }],
  aktivitas: [{ waktu: '2026-12-04T10:00:00Z', admin_nama: 'Rina', aksi: 'admin_blokir_usaha', toko_id: 'u9', toko_nama: 'Warung Sari' }],
}

const ringkasan = {
  total_usaha: 12,
  usaha_baru_30_hari: 3,
  total_pengguna: 40,
  per_paket: [{ kode: 'p', nama: 'Penuh', jumlah: 5 }],
  per_jenis_usaha: [{ kode: 'CAF', nama: 'Kafe', jumlah: 5 }],
  trial: { aktif_diatur: true, durasi_bulan: 4, usaha_dalam_trial: 6, usaha_trial_berakhir: 0, usaha_hampir_berakhir: 2, batas_notifikasi_hari: 7 },
}

const panggilan: string[] = []
let bodyTerakhir: unknown = null

function pasang(izin: string[]) {
  panggilan.length = 0
  bodyTerakhir = null
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, init?: RequestInit) => {
      const u = new URL(url)
      const p = u.pathname
      panggilan.push(`${init?.method ?? 'GET'} ${p}${u.search}`)
      if (init?.body) bodyTerakhir = JSON.parse(String(init.body))
      const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b })
      if (p === '/admin/auth/login') return ok({ access_token: 't' })
      if (p === '/admin/auth/saya') return ok({ nama: 'Admin', email: 'a@x.test', peran: 'uji', izin })
      if (p === '/admin/dashboard/statistik') return ok(statistik)
      if (p === '/admin/dashboard/ringkasan') return ok(ringkasan)
      if (p === '/admin/paket/pk1') return ok(paket)
      if (p === '/admin/pembayaran' && init?.method === 'GET')
        return ok([
          { id: 'b1', toko_id: 'u1', toko_nama: 'Kopi Senja', paket_nama: 'Penuh', periode: 'bulanan', status: 'baru', metode_bayar: 'qris', jumlah_bayar: 50000, dibuat: '2026-12-04T10:00:00Z', diperbarui: '2026-12-04T10:00:00Z' },
        ])
      if (p.endsWith('/cek-status')) return ok({ ...{ id: 'b1', toko_id: 'u1', toko_nama: 'Kopi Senja', paket_nama: 'Penuh', periode: 'bulanan', metode_bayar: 'qris', jumlah_bayar: 50000, dibuat: '', diperbarui: '' }, status: 'selesai' })
      if (p === '/admin/akun' && init?.method === 'GET')
        return ok([
          { id: 'a1', email: 'boss@x.test', nama: 'Boss', peran: 'superadmin', aktif: true, terakhir_login: '2026-12-04T10:00:00Z' },
          { id: 'a2', email: 'baru@x.test', nama: 'Baru', peran: 'dukungan', aktif: true, terakhir_login: null },
        ])
      return ok({})
    }),
  )
}

function Masuklah() {
  const { masuk, sesi } = useAuth()
  return sesi ? null : <button onClick={() => masuk('a@x.test', 'x')}>masuk-uji</button>
}

async function tampil(rute: string, path: string, el: React.ReactElement) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider>
        <Masuklah />
        <MemoryRouter initialEntries={[rute]}>
          <Routes>
            <Route path={path} element={el} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByText('masuk-uji'))
}

afterEach(() => {
  vi.unstubAllGlobals()
  aturToken(null)
})

describe('halaman admin', () => {
  it('ringkasan menampilkan angka, perlu perhatian, dan aktivitas terbaru', async () => {
    pasang([])
    await tampil('/', '/', <Ringkasan />)
    expect(await screen.findByText('Warung Sari', { selector: 'p' })).toBeInTheDocument()
    expect(screen.getByText('Tunggakan')).toBeInTheDocument()
    expect(screen.getByText(/Memblokir usaha/)).toBeInTheDocument()
    expect(screen.getByText(/Ada 1 hal yang perlu diperhatikan/)).toBeInTheDocument()
    expect(screen.getByText(/Rp\s?150\.000/)).toBeInTheDocument()
  })

  it('detail paket: pembaca hanya melihat, tanpa tombol simpan atau ubah', async () => {
    pasang(['usaha.lihat'])
    await tampil('/paket/pk1', '/paket/:id', <PaketDetail />)
    expect(await screen.findByRole('heading', { name: 'Penuh' })).toBeInTheDocument()
    expect(screen.queryByText('Simpan fitur')).not.toBeInTheDocument()
    expect(screen.queryByText('Ubah paket')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Kasir')).toBeDisabled()
  })

  it('detail paket: superadmin membuka fitur dan menyimpan seluruh daftar', async () => {
    pasang(['usaha.lihat', 'paket.kelola'])
    await tampil('/paket/pk1', '/paket/:id', <PaketDetail />)
    const simpan = await screen.findByRole('button', { name: 'Simpan fitur' })
    expect(simpan).toBeDisabled()
    await userEvent.click(screen.getByLabelText('QRIS'))
    expect(simpan).toBeEnabled()
    await userEvent.type(await screen.findByLabelText('Batas QRIS'), '5')
    await userEvent.click(simpan)
    await waitFor(() => expect(panggilan).toContain('PUT /admin/paket/pk1/fitur'))
    expect(bodyTerakhir).toEqual({ fitur: [{ kode: 'pos', batas: null }, { kode: 'qris', batas: 5 }] })
  })

  it('pembayaran: tombol cek status hanya untuk yang berizin dan memanggil server', async () => {
    pasang(['usaha.lihat'])
    await tampil('/pembayaran', '/pembayaran', <PembayaranDaftar />)
    expect(await screen.findByText('Kopi Senja')).toBeInTheDocument()
    expect(screen.queryByText('Cek status')).not.toBeInTheDocument()
  })

  it('pembayaran: superadmin mengecek status menunggu bayar', async () => {
    pasang(['usaha.lihat', 'langganan.kelola'])
    await tampil('/pembayaran', '/pembayaran', <PembayaranDaftar />)
    await userEvent.click(await screen.findByText('Cek status'))
    await waitFor(() => expect(panggilan).toContain('POST /admin/pembayaran/b1/cek-status'))
  })

  it('akun admin: tambah akun butuh password 10 karakter dan mengirim peran', async () => {
    pasang(['admin.kelola'])
    await tampil('/akun-admin', '/akun-admin', <AkunAdmin />)
    await userEvent.click(await screen.findByText('Tambah akun'))
    const simpan = await screen.findByRole('button', { name: 'Simpan' })
    expect(simpan).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Email'), 'tim@x.test')
    await userEvent.type(screen.getByLabelText('Nama'), 'Tim')
    await userEvent.type(screen.getByLabelText(/Password/), 'pendek')
    expect(simpan).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Password/), 'cukup-panjang-1')
    await userEvent.click(screen.getByLabelText(/Pembaca/))
    await userEvent.click(simpan)
    await waitFor(() => expect(panggilan).toContain('POST /admin/akun'))
    expect(bodyTerakhir).toMatchObject({ email: 'tim@x.test', nama: 'Tim', peran: 'pembaca' })
  })

  it('akun admin: akun yang belum pernah masuk bisa dihapus, yang sudah pernah tidak', async () => {
    pasang(['admin.kelola'])
    await tampil('/akun-admin', '/akun-admin', <AkunAdmin />)
    await screen.findByText('Boss')
    expect(screen.getAllByRole('button', { name: 'Hapus' })).toHaveLength(1)
  })
})
