import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aturToken } from '../lib/api'
import { AuthProvider, useAuth } from '../lib/auth'
import { Pengaturan } from './Pengaturan'
import { Pengumuman } from './Pengumuman'
import { Sinkron } from './Sinkron'

const sinkron = {
  normal: 5,
  lama: 1,
  sangat_lama: 1,
  belum: 1,
  perangkat: [
    { toko_id: 'u1', toko_nama: 'Kopi Senja', perangkat_id: 'd1', nama: 'HP Kasir', platform: 'android', versi_app: '1.0.0', terakhir_sync: '2026-11-01T10:00:00Z', hari_sejak_sync: 34, status: 'sangat_lama' },
    { toko_id: 'u2', toko_nama: 'Warung Sari', perangkat_id: 'd2', nama: 'HP Dapur', platform: 'android', versi_app: null, terakhir_sync: null, hari_sejak_sync: null, status: 'belum' },
  ],
}

const pengumuman = [
  { id: 'n1', judul: 'Perawatan server', isi: 'Sabtu malam', tingkat: 'penting', berlaku_dari: '2026-12-01T00:00:00Z', berlaku_sampai: null, aktif: true },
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
      if (u.pathname === '/admin/auth/login') return ok({ access_token: 't' })
      if (u.pathname === '/admin/auth/saya') return ok({ nama: 'Admin', email: 'a@x.test', peran: 'uji', izin })
      if (u.pathname === '/admin/dashboard/sinkron') return ok(sinkron)
      if (u.pathname === '/admin/pengumuman' && init?.method === 'GET') return ok(pengumuman)
      if (u.pathname === '/admin/pengaturan-platform' && init?.method === 'GET')
        return ok({ usia_akun_bulan: 4, trial_notifikasi_hari: 7, versi_minimum_app: '1.1.0' })
      return ok({})
    }),
  )
}

function Masuklah() {
  const { masuk, sesi } = useAuth()
  return sesi ? null : <button onClick={() => masuk('a@x.test', 'x')}>masuk-uji</button>
}

async function tampil(el: React.ReactElement) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider>
        <Masuklah />
        <MemoryRouter>
          <Routes>
            <Route path="/" element={el} />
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

describe('kesehatan sinkron', () => {
  it('menampilkan hitungan, perangkat bermasalah, dan meminta hanya yang bermasalah secara bawaan', async () => {
    pasang(['usaha.lihat'])
    await tampil(<Sinkron />)
    expect(await screen.findByText('Kopi Senja')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText(/34 hari lalu/)).toBeInTheDocument()
    expect(screen.getAllByText('Sangat lama')).toHaveLength(2) // judul kartu dan lencana baris
    expect(screen.getAllByText('Belum pernah').length).toBeGreaterThanOrEqual(1)
    expect(panggilan.some((p) => p.includes('/admin/dashboard/sinkron') && p.includes('hanya_masalah=true'))).toBe(true)
    await userEvent.click(screen.getByLabelText('Tampilkan yang bermasalah saja'))
    await waitFor(() => expect(panggilan.some((p) => p.includes('hanya_masalah=false'))).toBe(true))
  })
})

describe('pengumuman', () => {
  it('pembaca hanya melihat daftar', async () => {
    pasang(['usaha.lihat'])
    await tampil(<Pengumuman />)
    expect(await screen.findByText('Perawatan server')).toBeInTheDocument()
    expect(screen.getByText('Tayang')).toBeInTheDocument()
    expect(screen.queryByText('Buat pengumuman')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hapus' })).not.toBeInTheDocument()
  })

  it('superadmin membuat pengumuman setelah judul dan isi terisi', async () => {
    pasang(['usaha.lihat', 'platform.ubah'])
    await tampil(<Pengumuman />)
    await userEvent.click(await screen.findByText('Buat pengumuman'))
    const simpan = await screen.findByRole('button', { name: 'Simpan' })
    expect(simpan).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Judul'), 'Fitur baru')
    await userEvent.type(screen.getByLabelText('Isi pesan'), 'Sekarang ada laporan di web')
    await userEvent.selectOptions(screen.getByLabelText('Tingkat'), 'penting')
    await userEvent.click(simpan)
    await waitFor(() => expect(panggilan).toContain('POST /admin/pengumuman'))
    expect(bodyTerakhir).toMatchObject({ judul: 'Fitur baru', isi: 'Sekarang ada laporan di web', tingkat: 'penting', aktif: true })
  })

  it('menghapus meminta konfirmasi', async () => {
    pasang(['usaha.lihat', 'platform.ubah'])
    await tampil(<Pengumuman />)
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hapus' }))
    await waitFor(() => expect(panggilan).toContain('DELETE /admin/pengumuman/n1'))
  })
})

describe('pengaturan versi minimum', () => {
  it('memuat versi sekarang, menolak format salah, dan mengirim versi baru', async () => {
    pasang(['usaha.lihat', 'platform.ubah'])
    await tampil(<Pengaturan />)
    const versi = await screen.findByLabelText(/Versi minimum/)
    expect(versi).toHaveValue('1.1.0')
    await userEvent.clear(versi)
    await userEvent.type(versi, 'baru')
    expect(screen.getByText('Gunakan angka dipisah titik, mis. 1.2.0')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeDisabled()
    await userEvent.clear(versi)
    await userEvent.type(versi, '1.2.0')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(panggilan).toContain('PUT /admin/pengaturan-platform'))
    expect(bodyTerakhir).toMatchObject({ versi_minimum_app: '1.2.0', usia_akun_bulan: 4 })
  })
})
