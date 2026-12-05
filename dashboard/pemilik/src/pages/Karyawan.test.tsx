import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aturToken } from '../lib/api'
import { AuthProvider, useAuth } from '../lib/auth'
import { Karyawan } from './Karyawan'

const peran = [
  { id: 'r-owner', nama: 'Owner', is_system: true },
  { id: 'r-kasir', nama: 'Kasir', is_system: true },
]
const karyawan = [
  { id: 'p1', nama: 'Rina', email: null, no_hp: '6281200001111', aktif: true, role_id: 'r-owner', outlet_ids: ['o1'] },
  { id: 'p2', nama: 'Dewi', email: null, no_hp: null, aktif: true, role_id: 'r-kasir', outlet_ids: ['o1'] },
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
      panggilan.push(`${init?.method ?? 'GET'} ${u.pathname}`)
      if (init?.body) bodyTerakhir = JSON.parse(String(init.body))
      const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b })
      if (u.pathname === '/auth/web/masuk')
        return ok({
          access_token: 't', refresh_token: 'r',
          toko: { id: 't1', nama: 'Kopi', jenis_usaha: null }, pengguna: { id: 'p1', nama: 'Rina', peran: 'Owner' }, izin,
          outlet: [{ id: 'o1', kode: 'OUT1', nama: 'Pusat' }],
        })
      if (u.pathname === '/pengguna' && (init?.method ?? 'GET') === 'GET') return ok(karyawan)
      if (u.pathname === '/roles') return ok(peran)
      return ok({})
    }),
  )
}

function Masuklah() {
  const { masuk, sesi } = useAuth()
  return sesi ? null : <button onClick={() => masuk('0813', '123456')}>masuk-uji</button>
}

async function tampil() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider>
        <Masuklah />
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<Karyawan />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByText('masuk-uji'))
  await screen.findByText('Dewi')
}

afterEach(() => {
  vi.unstubAllGlobals()
  aturToken(null)
})

describe('karyawan pemilik', () => {
  it('manajer hanya melihat daftar tanpa tombol kelola', async () => {
    pasang(['laporan.lihat'])
    await tampil()
    expect(screen.queryByText('Tambah karyawan')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ubah' })).not.toBeInTheDocument()
    expect(screen.getByText('Hanya pemilik yang bisa menambah atau mengubah karyawan.')).toBeInTheDocument()
  })

  it('menambah karyawan: PIN wajib 6 angka, peran bawaan Kasir, outlet terpilih', async () => {
    pasang(['laporan.lihat', 'pengguna.kelola'])
    await tampil()
    await userEvent.click(screen.getByText('Tambah karyawan'))
    const simpan = await screen.findByRole('button', { name: 'Simpan' })
    expect(simpan).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Nama'), 'Sari')
    await userEvent.type(screen.getByLabelText(/PIN 6 angka/), '123')
    expect(simpan).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/PIN 6 angka/), '456')
    expect(simpan).toBeEnabled()
    await userEvent.click(simpan)
    await waitFor(() => expect(panggilan).toContain('POST /pengguna'))
    expect(bodyTerakhir).toMatchObject({ nama: 'Sari', role_id: 'r-kasir', pin: '123456', outlet_ids: ['o1'], no_hp: null })
  })

  it('mengubah karyawan hanya mengirim yang berubah', async () => {
    pasang(['pengguna.kelola'])
    await tampil()
    await userEvent.click(screen.getAllByRole('button', { name: 'Ubah' })[1])
    const nama = await screen.findByLabelText('Nama')
    await userEvent.clear(nama)
    await userEvent.type(nama, 'Dewi Lestari')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(panggilan).toContain('PATCH /pengguna/p2'))
    expect(bodyTerakhir).toEqual({ nama: 'Dewi Lestari' })
  })

  it('ganti PIN butuh 6 angka dan mengirim PIN baru', async () => {
    pasang(['pengguna.kelola'])
    await tampil()
    await userEvent.click(screen.getAllByRole('button', { name: 'Ganti PIN' })[1])
    const tombol = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Ganti PIN' })
    expect(tombol).toBeDisabled()
    await userEvent.type(screen.getByLabelText('PIN baru (6 angka)'), '654321')
    await userEvent.click(tombol)
    await waitFor(() => expect(panggilan).toContain('POST /pengguna/p2/reset-pin'))
    expect(bodyTerakhir).toEqual({ pin: '654321' })
  })

  it('pemilik tidak bisa menghapus dirinya sendiri', async () => {
    pasang(['pengguna.kelola'])
    await tampil()
    expect(screen.getAllByRole('button', { name: 'Hapus' })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Hapus' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hapus' }))
    await waitFor(() => expect(panggilan).toContain('DELETE /pengguna/p2'))
  })
})
