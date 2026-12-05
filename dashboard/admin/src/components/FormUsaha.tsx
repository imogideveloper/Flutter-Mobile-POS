import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '../lib/api'
import type { OutletUsaha, Peran, PenggunaUsaha } from '../types'
import { AreaTeks, Dialog, Isian, Tombol } from './ui'

const sama = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i])

function Aksi({ tutup, proses, label, onClick, nonaktif }: { tutup: () => void; proses: boolean; label: string; onClick: () => void; nonaktif?: boolean }) {
  return (
    <div className="mt-5 flex justify-end gap-2">
      <Tombol varian="garis" onClick={tutup}>
        Batal
      </Tombol>
      <Tombol disabled={proses || nonaktif} onClick={onClick}>
        {proses ? 'Menyimpan...' : label}
      </Tombol>
    </div>
  )
}

/** Tambah atau ubah pengguna di sebuah usaha. Dipasang hanya saat dibuka, jadi isiannya selalu segar. */
export function FormPengguna({
  usahaId,
  outlet,
  pengguna,
  tutup,
}: {
  usahaId: string
  outlet: OutletUsaha[]
  pengguna?: PenggunaUsaha
  tutup: () => void
}) {
  const qc = useQueryClient()
  const ubah = !!pengguna
  const peranQ = useQuery({ queryKey: ['peran', usahaId], queryFn: () => api<Peran[]>(`/admin/usaha/${usahaId}/peran`) })
  const [f, setF] = useState({
    nama: pengguna?.nama ?? '',
    role_id: pengguna?.role_id ?? '',
    no_hp: pengguna?.no_hp ?? '',
    email: pengguna?.email ?? '',
    pin: '',
  })
  const [aktif, setAktif] = useState(pengguna?.aktif ?? true)
  const [outletIds, setOutletIds] = useState<string[]>(pengguna?.outlet_ids ?? [])
  const [galat, setGalat] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const roleId = f.role_id || peranQ.data?.find((p) => p.nama === 'Kasir')?.id || ''

  const simpan = useMutation({
    mutationFn: () => {
      if (!ubah) {
        return api(`/admin/usaha/${usahaId}/pengguna`, {
          method: 'POST',
          body: {
            nama: f.nama.trim(),
            role_id: roleId,
            no_hp: f.no_hp.trim() || null,
            email: f.email.trim() || null,
            pin: f.pin || null,
            outlet_ids: outletIds,
          },
        })
      }
      const body: Record<string, unknown> = {}
      if (f.nama.trim() !== pengguna.nama) body.nama = f.nama.trim()
      if (roleId !== pengguna.role_id) body.role_id = roleId
      if (f.no_hp.trim() !== (pengguna.no_hp ?? '')) body.no_hp = f.no_hp.trim() || null
      if (f.email.trim() !== (pengguna.email ?? '')) body.email = f.email.trim() || null
      if (aktif !== pengguna.aktif) body.aktif = aktif
      if (!sama(outletIds, pengguna.outlet_ids)) body.outlet_ids = outletIds
      if (Object.keys(body).length === 0) return Promise.resolve(null)
      return api(`/admin/usaha/${usahaId}/pengguna/${pengguna.id}`, { method: 'PATCH', body })
    },
    onSuccess: (hasil) => {
      toast.success(hasil === null ? 'Tidak ada yang diubah' : ubah ? 'Pengguna disimpan' : 'Pengguna ditambahkan')
      qc.invalidateQueries({ queryKey: ['usaha-detail', usahaId] })
      tutup()
    },
    onError: (e: Error) => setGalat(e.message),
  })

  const valid = f.nama.trim().length > 0 && !!roleId && (f.pin === '' || /^\d{6}$/.test(f.pin))

  return (
    <Dialog buka tutup={tutup} judul={ubah ? `Ubah ${pengguna.nama}` : 'Tambah pengguna'}>
      <div className="space-y-3.5">
        <Isian label="Nama" value={f.nama} onChange={set('nama')} autoFocus />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-muted">Peran</span>
          <select
            value={roleId}
            onChange={set('role_id')}
            className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
          >
            {peranQ.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama}
              </option>
            ))}
          </select>
        </label>
        <Isian label="Nomor HP (boleh kosong)" value={f.no_hp} onChange={set('no_hp')} inputMode="tel" />
        <Isian label="Email (boleh kosong)" value={f.email} onChange={set('email')} />
        {!ubah && (
          <Isian
            label="PIN 6 angka (boleh kosong)"
            value={f.pin}
            onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            inputMode="numeric"
            galat={f.pin !== '' && f.pin.length < 6 ? 'PIN harus 6 angka' : undefined}
          />
        )}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-muted">Boleh memakai outlet</legend>
          <div className="space-y-1.5">
            {outlet
              .filter((o) => o.aktif)
              .map((o) => (
                <label key={o.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={outletIds.includes(o.id)}
                    onChange={(e) => setOutletIds(e.target.checked ? [...outletIds, o.id] : outletIds.filter((x) => x !== o.id))}
                  />
                  {o.nama} <span className="text-muted">({o.kode})</span>
                </label>
              ))}
          </div>
        </fieldset>
        {ubah && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} />
            Pengguna aktif
          </label>
        )}
        {galat && (
          <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad-fg">
            {galat}
          </p>
        )}
      </div>
      <Aksi tutup={tutup} proses={simpan.isPending} label="Simpan" nonaktif={!valid} onClick={() => { setGalat(''); simpan.mutate() }} />
    </Dialog>
  )
}

export function HapusPengguna({ usahaId, pengguna, tutup }: { usahaId: string; pengguna: PenggunaUsaha; tutup: () => void }) {
  const qc = useQueryClient()
  const hapus = useMutation({
    mutationFn: () => api(`/admin/usaha/${usahaId}/pengguna/${pengguna.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Pengguna dihapus')
      qc.invalidateQueries({ queryKey: ['usaha-detail', usahaId] })
      tutup()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Dialog
      buka
      tutup={tutup}
      judul={`Hapus ${pengguna.nama}?`}
      isi="Pengguna tidak bisa masuk lagi dan nomor HP-nya bisa dipakai mendaftar lagi. Data transaksinya tetap tersimpan."
    >
      <div className="flex justify-end gap-2">
        <Tombol varian="garis" onClick={tutup}>
          Batal
        </Tombol>
        <Tombol varian="bahaya" disabled={hapus.isPending} onClick={() => hapus.mutate()}>
          Hapus
        </Tombol>
      </div>
    </Dialog>
  )
}

/** Tambah atau ubah outlet. Outlet tidak dihapus, hanya dinonaktifkan. */
export function FormOutlet({ usahaId, outlet, tutup }: { usahaId: string; outlet?: OutletUsaha; tutup: () => void }) {
  const qc = useQueryClient()
  const ubah = !!outlet
  const [kode, setKode] = useState(outlet?.kode ?? '')
  const [nama, setNama] = useState(outlet?.nama ?? '')
  const [alamat, setAlamat] = useState('')
  const [aktif, setAktif] = useState(outlet?.aktif ?? true)
  const [galat, setGalat] = useState('')

  const simpan = useMutation({
    mutationFn: () => {
      if (!ubah) {
        return api(`/admin/usaha/${usahaId}/outlet`, {
          method: 'POST',
          body: { kode: kode.trim(), nama: nama.trim(), alamat: alamat.trim() || null },
        })
      }
      const body: Record<string, unknown> = {}
      if (nama.trim() !== outlet.nama) body.nama = nama.trim()
      if (alamat.trim()) body.alamat = alamat.trim()
      if (aktif !== outlet.aktif) body.aktif = aktif
      if (Object.keys(body).length === 0) return Promise.resolve(null)
      return api(`/admin/usaha/${usahaId}/outlet/${outlet.id}`, { method: 'PATCH', body })
    },
    onSuccess: (hasil) => {
      toast.success(hasil === null ? 'Tidak ada yang diubah' : ubah ? 'Outlet disimpan' : 'Outlet ditambahkan')
      qc.invalidateQueries({ queryKey: ['usaha-detail', usahaId] })
      tutup()
    },
    onError: (e: Error) => setGalat(e.message),
  })

  return (
    <Dialog buka tutup={tutup} judul={ubah ? `Ubah ${outlet.nama}` : 'Tambah outlet'}>
      <div className="space-y-3.5">
        {!ubah && <Isian label="Kode (mis. CAB2)" value={kode} onChange={(e) => setKode(e.target.value)} maxLength={20} autoFocus />}
        <Isian label="Nama outlet" value={nama} onChange={(e) => setNama(e.target.value)} />
        <AreaTeks label={ubah ? 'Alamat baru (kosongkan bila tidak diubah)' : 'Alamat (boleh kosong)'} value={alamat} onChange={(e) => setAlamat(e.target.value)} />
        {ubah && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} />
            Outlet aktif
          </label>
        )}
        {galat && (
          <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad-fg">
            {galat}
          </p>
        )}
      </div>
      <Aksi
        tutup={tutup}
        proses={simpan.isPending}
        label="Simpan"
        nonaktif={!nama.trim() || (!ubah && !kode.trim())}
        onClick={() => { setGalat(''); simpan.mutate() }}
      />
    </Dialog>
  )
}

/** Daftarkan usaha baru atas nama pemilik. PIN awal tampil sekali di jawaban. */
export function FormUsahaBaru({ tutup, selesai }: { tutup: () => void; selesai: (id: string, pin: string | null) => void }) {
  const qc = useQueryClient()
  const jenisQ = useQuery({
    queryKey: ['jenis-usaha'],
    queryFn: () => api<{ kode: string; nama: string }[]>('/admin/dashboard/jenis-usaha'),
  })
  const [f, setF] = useState({ nama_usaha: '', jenis_usaha: '', nama_pemilik: '', no_hp: '', pin: '' })
  const [galat, setGalat] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const buat = useMutation({
    mutationFn: () =>
      api<{ id: string; pin_awal: string | null }>('/admin/usaha', {
        method: 'POST',
        body: {
          nama_usaha: f.nama_usaha.trim(),
          jenis_usaha: f.jenis_usaha || null,
          nama_pemilik: f.nama_pemilik.trim(),
          no_hp: f.no_hp.trim(),
          pin: f.pin || null,
        },
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['usaha'] })
      qc.invalidateQueries({ queryKey: ['ringkasan'] })
      selesai(r.id, r.pin_awal)
    },
    onError: (e: Error) => setGalat(e.message),
  })

  const valid = f.nama_usaha.trim() && f.nama_pemilik.trim() && f.no_hp.trim().length >= 8 && (f.pin === '' || f.pin.length === 6)
  return (
    <Dialog buka tutup={tutup} judul="Tambah usaha" isi="Pemilik lalu masuk di HP-nya dengan nomor ini lewat kode OTP.">
      <div className="space-y-3.5">
        <Isian label="Nama usaha" value={f.nama_usaha} onChange={set('nama_usaha')} autoFocus />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-muted">Jenis usaha</span>
          <select value={f.jenis_usaha} onChange={set('jenis_usaha')} className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm">
            <option value="">Kafe & Kedai Kopi (bawaan)</option>
            {jenisQ.data?.map((j) => (
              <option key={j.kode} value={j.kode}>
                {j.nama}
              </option>
            ))}
          </select>
        </label>
        <Isian label="Nama pemilik" value={f.nama_pemilik} onChange={set('nama_pemilik')} />
        <Isian label="Nomor HP pemilik" value={f.no_hp} onChange={set('no_hp')} inputMode="tel" />
        <Isian
          label="PIN 6 angka (kosong = dibuatkan otomatis)"
          value={f.pin}
          onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
          inputMode="numeric"
        />
        {galat && (
          <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad-fg">
            {galat}
          </p>
        )}
      </div>
      <Aksi tutup={tutup} proses={buat.isPending} label="Buat usaha" nonaktif={!valid} onClick={() => { setGalat(''); buat.mutate() }} />
    </Dialog>
  )
}
