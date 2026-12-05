import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, Galat, Isian, KepalaHalaman, Kerangka, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fTanggalJam } from '../lib/format'
import type { AkunAdmin as TAkun } from '../types'

const peranList = [
  { kode: 'superadmin', label: 'Superadmin', info: 'Semua izin' },
  { kode: 'dukungan', label: 'Dukungan', info: 'Lihat, reset PIN, dan aksi dukungan' },
  { kode: 'pembaca', label: 'Pembaca', info: 'Hanya melihat' },
]

function Form({ akun, tutup }: { akun?: TAkun; tutup: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({ email: akun?.email ?? '', nama: akun?.nama ?? '', password: '', peran: akun?.peran ?? 'dukungan' })
  const [aktif, setAktif] = useState(akun?.aktif ?? true)
  const [galat, setGalat] = useState('')
  const simpan = useMutation({
    mutationFn: () => {
      if (!akun) {
        return api('/admin/akun', { method: 'POST', body: { email: f.email.trim(), nama: f.nama.trim(), password: f.password, peran: f.peran } })
      }
      const body: Record<string, unknown> = {}
      if (f.nama.trim() !== akun.nama) body.nama = f.nama.trim()
      if (f.peran !== akun.peran) body.peran = f.peran
      if (aktif !== akun.aktif) body.aktif = aktif
      if (f.password) body.password_baru = f.password
      if (Object.keys(body).length === 0) return Promise.resolve(null)
      return api(`/admin/akun/${akun.id}`, { method: 'PATCH', body })
    },
    onSuccess: (r) => {
      toast[r === null ? 'info' : 'success'](r === null ? 'Tidak ada yang diubah' : akun ? 'Akun disimpan' : 'Akun dibuat')
      qc.invalidateQueries({ queryKey: ['akun-admin'] })
      tutup()
    },
    onError: (e: Error) => setGalat(e.message),
  })
  const sah = f.nama.trim() && (akun ? f.password === '' || f.password.length >= 10 : f.email.includes('@') && f.password.length >= 10)
  return (
    <Dialog buka tutup={tutup} judul={akun ? `Ubah ${akun.nama}` : 'Tambah akun admin'}>
      <div className="space-y-3.5">
        {!akun && <Isian label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoFocus />}
        <Isian label="Nama" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} />
        <Isian
          label={akun ? 'Password baru (kosong = tidak diganti)' : 'Password (minimal 10 karakter)'}
          type="password"
          autoComplete="new-password"
          value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })}
          galat={f.password && f.password.length < 10 ? 'Minimal 10 karakter' : undefined}
        />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-muted">Peran</legend>
          <div className="space-y-1.5">
            {peranList.map((p) => (
              <label key={p.kode} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="peran"
                  className="mt-1"
                  checked={f.peran === p.kode}
                  onChange={() => setF({ ...f, peran: p.kode as TAkun['peran'] })}
                />
                <span>
                  <b>{p.label}</b> <span className="text-muted">· {p.info}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {akun && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} /> Akun aktif
          </label>
        )}
        {galat && (
          <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad-fg">
            {galat}
          </p>
        )}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Tombol varian="garis" onClick={tutup}>
          Batal
        </Tombol>
        <Tombol
          disabled={!sah || simpan.isPending}
          onClick={() => {
            setGalat('')
            simpan.mutate()
          }}
        >
          Simpan
        </Tombol>
      </div>
    </Dialog>
  )
}

type Dialogan = { jenis: 'baru' } | { jenis: 'ubah'; akun: TAkun } | { jenis: 'hapus'; akun: TAkun }

export function AkunAdmin() {
  const { sesi } = useAuth()
  const qc = useQueryClient()
  const [dialog, setDialog] = useState<Dialogan | null>(null)
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['akun-admin'], queryFn: () => api<TAkun[]>('/admin/akun') })
  const hapus = useMutation({
    mutationFn: (id: string) => api(`/admin/akun/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Akun dihapus')
      qc.invalidateQueries({ queryKey: ['akun-admin'] })
      setDialog(null)
    },
    onError: (e: Error) => {
      toast.error(e.message)
      setDialog(null)
    },
  })
  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Akun admin"
        isi="Siapa saja yang bisa masuk ke dashboard ini, dan apa yang boleh mereka lakukan."
        aksi={<Tombol onClick={() => setDialog({ jenis: 'baru' })}>Tambah akun</Tombol>}
      />
      {isLoading && <Kerangka className="h-40" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-navy-50 text-xs text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama</th>
                <th className="px-4 py-3 font-semibold">Peran</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Masuk terakhir</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id} className="border-t border-line hover:bg-navy-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-navy-900">{a.nama}</p>
                    <p className="text-xs text-muted">{a.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Lencana nada="info">{peranList.find((p) => p.kode === a.peran)?.label ?? a.peran}</Lencana>
                  </td>
                  <td className="px-4 py-3">{a.aktif ? <Lencana nada="ok">Aktif</Lencana> : <Lencana>Nonaktif</Lencana>}</td>
                  <td className="px-4 py-3 text-muted">{a.terakhir_login ? fTanggalJam(a.terakhir_login) : 'Belum pernah'}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'ubah', akun: a })}>
                      Ubah
                    </Tombol>
                    {sesi?.email !== a.email && !a.terakhir_login && (
                      <Tombol varian="senyap" className="px-3 py-1.5 text-bad-fg" onClick={() => setDialog({ jenis: 'hapus', akun: a })}>
                        Hapus
                      </Tombol>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialog?.jenis === 'baru' && <Form tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'ubah' && <Form akun={dialog.akun} tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'hapus' && (
        <Dialog
          buka
          tutup={() => setDialog(null)}
          judul={`Hapus ${dialog.akun.nama}?`}
          isi="Hanya akun yang belum pernah dipakai yang bisa dihapus. Akun lain cukup dinonaktifkan."
        >
          <div className="flex justify-end gap-2">
            <Tombol varian="garis" onClick={() => setDialog(null)}>
              Batal
            </Tombol>
            <Tombol varian="bahaya" disabled={hapus.isPending} onClick={() => hapus.mutate(dialog.akun.id)}>
              Hapus
            </Tombol>
          </div>
        </Dialog>
      )}
    </div>
  )
}
