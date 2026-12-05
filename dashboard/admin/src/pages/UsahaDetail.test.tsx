import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aturToken } from '../lib/api'
import { AuthProvider, useAuth } from '../lib/auth'
import { UsahaDetail } from './UsahaDetail'

const detail = {
  id: 'u1',
  nama: 'Kedai Uji',
  jenis_usaha: 'CAF',
  pemilik_nama: 'Budi',
  email: null,
  no_hp: '6281200001111',
  alamat: null,
  status: 'aktif',
  catatan_status: null,
  diblokir_pada: null,
  terdaftar: '2026-11-01T10:00:00Z',
  pengguna: [
    { id: 'p1', nama: 'Budi', peran: 'Owner', no_hp: null, aktif: true, punya_pin: true, role_id: 'r-owner', email: null, outlet_ids: ['o1'] },
  ],
  outlet: [{ id: 'o1', kode: 'OUT1', nama: 'Outlet Pusat', aktif: true }],
  perangkat: [{ id: 'd1', nama: 'HP Kasir', platform: 'android', versi_app: '1.0', aktif: true, terakhir_sync: null }],
  langganan_status: 'aktif',
  langganan_berakhir: null,
}

const panggilan: string[] = []
let bodyTerakhir: unknown = null

function pasangFetch(izin: string[]) {
  panggilan.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL, init?: RequestInit) => {
      const p = new URL(url).pathname + new URL(url).search
      const m = init?.method ?? 'GET'
      panggilan.push(`${m} ${p}`)
      if (init?.body) bodyTerakhir = JSON.parse(String(init.body))
      const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body })
      if (p === '/admin/auth/login') return ok({ access_token: 't' })
      if (p === '/admin/auth/saya') return ok({ nama: 'Admin', email: 'a@x.test', peran: 'uji', izin })
      if (p.endsWith('/reset-pin')) return ok({ pin_baru: '482913' })
      if (p.endsWith('/peran'))
        return ok([
          { id: 'r-owner', nama: 'Owner', is_system: true },
          { id: 'r-kasir', nama: 'Kasir', is_system: true },
        ])
      return ok(detail)
    }),
  )
}

function Masuklah() {
  const { masuk, sesi } = useAuth()
  return sesi ? null : <button onClick={() => masuk('a@x.test', 'x')}>masuk-uji</button>
}

async function tampil() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider>
        <Masuklah />
        <MemoryRouter initialEntries={['/usaha/u1']}>
          <Routes>
            <Route path="/usaha/:id" element={<UsahaDetail />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByText('masuk-uji'))
  await screen.findByRole('heading', { name: 'Kedai Uji' })
}

afterEach(() => {
  vi.unstubAllGlobals()
  aturToken(null)
})

describe('UsahaDetail', () => {
  it('pembaca hanya melihat data tanpa tombol aksi', async () => {
    pasangFetch([])
    await tampil()
    expect(screen.queryByText('Blokir usaha')).not.toBeInTheDocument()
    expect(screen.queryByText('Hapus usaha')).not.toBeInTheDocument()
    expect(screen.queryByText('Reset PIN')).not.toBeInTheDocument()
    expect(screen.queryByText('Keluarkan')).not.toBeInTheDocument()
  })

  it('dukungan boleh reset PIN dan menampilkan PIN baru sekali', async () => {
    pasangFetch(['dukungan.aksi'])
    await tampil()
    expect(screen.queryByText('Blokir usaha')).not.toBeInTheDocument()
    await userEvent.click(screen.getByText('Reset PIN'))
    await userEvent.click(await screen.findByRole('button', { name: 'Reset PIN' }))
    expect(await screen.findByText('482913')).toBeInTheDocument()
    expect(panggilan).toContain('POST /admin/usaha/u1/pengguna/p1/reset-pin')
  })

  it('superadmin memblokir usaha hanya setelah alasan diisi', async () => {
    pasangFetch(['usaha.ubah', 'dukungan.aksi'])
    await tampil()
    await userEvent.click(screen.getByText('Blokir usaha'))
    const tombol = await screen.findByRole('button', { name: 'Blokir' })
    expect(tombol).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Alasan (wajib)'), 'Tunggakan')
    expect(tombol).toBeEnabled()
    await userEvent.click(tombol)
    await waitFor(() => expect(panggilan).toContain('POST /admin/usaha/u1/blokir'))
  })

  it('hapus usaha butuh nama yang diketik persis', async () => {
    pasangFetch(['usaha.ubah'])
    await tampil()
    await userEvent.click(screen.getByText('Hapus usaha'))
    const hapus = await screen.findByRole('button', { name: 'Hapus' })
    expect(hapus).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Ketik/), 'Kedai Uji')
    expect(hapus).toBeEnabled()
    await userEvent.click(hapus)
    await waitFor(() => expect(panggilan.some((c) => c.startsWith('DELETE /admin/usaha/u1?konfirmasi_nama=Kedai+Uji'))).toBe(true))
  })
})

describe('UsahaDetail: kelola pengguna dan outlet', () => {
  it('pembaca dan dukungan tidak melihat tombol tambah, ubah, hapus', async () => {
    pasangFetch(['dukungan.aksi'])
    await tampil()
    expect(screen.queryByText('Tambah pengguna')).not.toBeInTheDocument()
    expect(screen.queryByText('Tambah outlet')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ubah' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hapus' })).not.toBeInTheDocument()
  })

  it('menambah pengguna: peran bawaan Kasir, hanya kirim isian yang diisi', async () => {
    pasangFetch(['usaha.ubah'])
    await tampil()
    await userEvent.click(screen.getByText('Tambah pengguna'))
    const simpan = await screen.findByRole('button', { name: 'Simpan' })
    expect(simpan).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Nama'), 'Sari')
    await waitFor(() => expect(simpan).toBeEnabled())
    await userEvent.type(screen.getByLabelText(/PIN 6 angka/), '12')
    expect(simpan).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/PIN 6 angka/), '3456')
    await userEvent.click(screen.getByLabelText(/Outlet Pusat/))
    await userEvent.click(simpan)
    await waitFor(() => expect(panggilan).toContain('POST /admin/usaha/u1/pengguna'))
    expect(bodyTerakhir).toMatchObject({ nama: 'Sari', role_id: 'r-kasir', pin: '123456', outlet_ids: ['o1'], no_hp: null })
  })

  it('mengubah pengguna hanya mengirim yang berubah', async () => {
    pasangFetch(['usaha.ubah'])
    await tampil()
    await userEvent.click(screen.getAllByRole('button', { name: 'Ubah' })[0])
    const nama = await screen.findByLabelText('Nama')
    await userEvent.clear(nama)
    await userEvent.type(nama, 'Budi Santoso')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(panggilan).toContain('PATCH /admin/usaha/u1/pengguna/p1'))
    expect(bodyTerakhir).toEqual({ nama: 'Budi Santoso' })
  })

  it('menghapus pengguna meminta konfirmasi lalu memanggil DELETE', async () => {
    pasangFetch(['usaha.ubah'])
    await tampil()
    await userEvent.click(screen.getByRole('button', { name: 'Hapus' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Hapus', hidden: false }))
    await waitFor(() => expect(panggilan).toContain('DELETE /admin/usaha/u1/pengguna/p1'))
  })

  it('menambah outlet mengirim kode dan nama', async () => {
    pasangFetch(['usaha.ubah'])
    await tampil()
    await userEvent.click(screen.getByText('Tambah outlet'))
    await userEvent.type(await screen.findByLabelText('Kode (mis. CAB2)'), 'CAB2')
    await userEvent.type(screen.getByLabelText('Nama outlet'), 'Cabang 2')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(panggilan).toContain('POST /admin/usaha/u1/outlet'))
    expect(bodyTerakhir).toMatchObject({ kode: 'CAB2', nama: 'Cabang 2' })
  })
})
