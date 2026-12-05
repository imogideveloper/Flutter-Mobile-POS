import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, Galat, Isian, KepalaHalaman, Kerangka, Kosong, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Karyawan as TKaryawan, Peran } from '../types'

const sama = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i])
const enamAngka = (v: string) => /^\d{6}$/.test(v)

function FormKaryawan({ karyawan, peran, tutup }: { karyawan?: TKaryawan; peran: Peran[]; tutup: () => void }) {
  const { sesi } = useAuth()
  const qc = useQueryClient()
  const ubah = !!karyawan
  const [f, setF] = useState({
    nama: karyawan?.nama ?? '',
    role_id: karyawan?.role_id ?? peran.find((p) => p.nama === 'Kasir')?.id ?? peran[0]?.id ?? '',
    no_hp: karyawan?.no_hp ?? '',
    pin: '',
  })
  const [aktif, setAktif] = useState(karyawan?.aktif ?? true)
  const [outletIds, setOutletIds] = useState<string[]>(karyawan?.outlet_ids ?? (sesi?.outlet.length === 1 ? [sesi.outlet[0].id] : []))
  const [galat, setGalat] = useState('')

  const simpan = useMutation({
    mutationFn: () => {
      if (!ubah) {
        return api('/pengguna', {
          method: 'POST',
          body: { nama: f.nama.trim(), role_id: f.role_id, no_hp: f.no_hp.trim() || null, pin: f.pin || null, outlet_ids: outletIds },
        })
      }
      const body: Record<string, unknown> = {}
      if (f.nama.trim() !== karyawan.nama) body.nama = f.nama.trim()
      if (f.role_id !== karyawan.role_id) body.role_id = f.role_id
      if (f.no_hp.trim() !== (karyawan.no_hp ?? '')) body.no_hp = f.no_hp.trim() || null
      if (aktif !== karyawan.aktif) body.aktif = aktif
      if (!sama(outletIds, karyawan.outlet_ids)) body.outlet_ids = outletIds
      if (Object.keys(body).length === 0) return Promise.resolve(null)
      return api(`/pengguna/${karyawan.id}`, { method: 'PATCH', body })
    },
    onSuccess: (r) => {
      toast[r === null ? 'info' : 'success'](r === null ? 'Tidak ada yang diubah' : ubah ? 'Karyawan disimpan' : 'Karyawan ditambahkan')
      qc.invalidateQueries({ queryKey: ['karyawan'] })
      tutup()
    },
    onError: (e: Error) => setGalat(e.message),
  })

  const sah = f.nama.trim() && f.role_id && (f.pin === '' || enamAngka(f.pin)) && (ubah || enamAngka(f.pin))
  return (
    <Dialog buka tutup={tutup} judul={ubah ? `Ubah ${karyawan.nama}` : 'Tambah karyawan'}>
      <div className="space-y-3.5">
        <Isian label="Nama" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} autoFocus />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-muted">Peran</span>
          <select
            value={f.role_id}
            onChange={(e) => setF({ ...f, role_id: e.target.value })}
            className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
          >
            {peran.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama}
              </option>
            ))}
          </select>
        </label>
        <Isian label="Nomor HP (boleh kosong)" value={f.no_hp} onChange={(e) => setF({ ...f, no_hp: e.target.value })} inputMode="tel" />
        {!ubah && (
          <Isian
            label="PIN 6 angka untuk masuk di kasir"
            value={f.pin}
            onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            inputMode="numeric"
            galat={f.pin !== '' && f.pin.length < 6 ? 'PIN harus 6 angka' : undefined}
          />
        )}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-muted">Boleh memakai outlet</legend>
          <div className="space-y-1.5">
            {sesi?.outlet.map((o) => (
              <label key={o.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={outletIds.includes(o.id)}
                  onChange={(e) => setOutletIds(e.target.checked ? [...outletIds, o.id] : outletIds.filter((x) => x !== o.id))}
                />
                {o.nama}
              </label>
            ))}
          </div>
        </fieldset>
        {ubah && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} /> Karyawan aktif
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

function ResetPin({ karyawan, tutup }: { karyawan: TKaryawan; tutup: () => void }) {
  const [pin, setPin] = useState('')
  const [galat, setGalat] = useState('')
  const reset = useMutation({
    mutationFn: () => api(`/pengguna/${karyawan.id}/reset-pin`, { method: 'POST', body: { pin } }),
    onSuccess: () => {
      toast.success(`PIN ${karyawan.nama} diganti`)
      tutup()
    },
    onError: (e: Error) => setGalat(e.message),
  })
  return (
    <Dialog buka tutup={tutup} judul={`Ganti PIN ${karyawan.nama}`} isi="PIN lama tidak berlaku lagi. Sampaikan PIN baru langsung ke karyawan.">
      <Isian
        label="PIN baru (6 angka)"
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoFocus
      />
      {galat && (
        <p role="alert" className="mt-3 rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad-fg">
          {galat}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Tombol varian="garis" onClick={tutup}>
          Batal
        </Tombol>
        <Tombol disabled={!enamAngka(pin) || reset.isPending} onClick={() => reset.mutate()}>
          Ganti PIN
        </Tombol>
      </div>
    </Dialog>
  )
}

function Hapus({ karyawan, tutup }: { karyawan: TKaryawan; tutup: () => void }) {
  const qc = useQueryClient()
  const hapus = useMutation({
    mutationFn: () => api(`/pengguna/${karyawan.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Karyawan dihapus')
      qc.invalidateQueries({ queryKey: ['karyawan'] })
      tutup()
    },
    onError: (e: Error) => {
      toast.error(e.message)
      tutup()
    },
  })
  return (
    <Dialog buka tutup={tutup} judul={`Hapus ${karyawan.nama}?`} isi="Karyawan tidak bisa masuk lagi. Riwayat transaksinya tetap tersimpan.">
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

type Dialogan = { jenis: 'baru' } | { jenis: 'ubah' | 'pin' | 'hapus'; k: TKaryawan }

export function Karyawan() {
  const { sesi, boleh } = useAuth()
  const bolehKelola = boleh('pengguna.kelola')
  const [dialog, setDialog] = useState<Dialogan | null>(null)
  const karyawan = useQuery({ queryKey: ['karyawan'], queryFn: () => api<TKaryawan[]>('/pengguna') })
  const peran = useQuery({ queryKey: ['peran'], queryFn: () => api<Peran[]>('/roles') })
  const namaPeran = (id: string) => peran.data?.find((p) => p.id === id)?.nama ?? '-'
  const namaOutlet = (ids: string[]) =>
    ids.length === 0
      ? '-'
      : ids.length === (sesi?.outlet.length ?? 0)
        ? 'Semua outlet'
        : ids.map((id) => sesi?.outlet.find((o) => o.id === id)?.nama).filter(Boolean).join(', ')

  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Karyawan"
        isi="Siapa saja yang bisa memakai kasir dan apa perannya."
        aksi={bolehKelola && peran.data && <Tombol onClick={() => setDialog({ jenis: 'baru' })}>Tambah karyawan</Tombol>}
      />
      {karyawan.isLoading && <Kerangka className="h-48" />}
      {karyawan.error && <Galat pesan={karyawan.error.message} ulangi={() => karyawan.refetch()} />}
      {karyawan.data && karyawan.data.length === 0 && <Kosong judul="Belum ada karyawan" />}
      {karyawan.data && karyawan.data.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-navy-50 text-xs text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama</th>
                <th className="px-4 py-3 font-semibold">Peran</th>
                <th className="px-4 py-3 font-semibold">Outlet</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {karyawan.data.map((k) => (
                <tr key={k.id} className="border-t border-line hover:bg-navy-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-navy-900">
                      {k.nama}
                      {k.id === sesi?.pengguna.id && <span className="ml-1.5 text-xs font-normal text-muted">(Anda)</span>}
                    </p>
                    {k.no_hp && <p className="text-xs text-muted">{k.no_hp}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <Lencana nada="info">{namaPeran(k.role_id)}</Lencana>
                  </td>
                  <td className="px-4 py-3 text-muted">{namaOutlet(k.outlet_ids)}</td>
                  <td className="px-4 py-3">{k.aktif ? <Lencana nada="ok">Aktif</Lencana> : <Lencana>Nonaktif</Lencana>}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {bolehKelola && (
                      <>
                        <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'ubah', k })}>
                          Ubah
                        </Tombol>
                        <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'pin', k })}>
                          Ganti PIN
                        </Tombol>
                        {k.id !== sesi?.pengguna.id && (
                          <Tombol varian="senyap" className="px-3 py-1.5 text-bad-fg" onClick={() => setDialog({ jenis: 'hapus', k })}>
                            Hapus
                          </Tombol>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!bolehKelola && karyawan.data && <p className="mt-3 text-sm text-muted">Hanya pemilik yang bisa menambah atau mengubah karyawan.</p>}
      {dialog?.jenis === 'baru' && peran.data && <FormKaryawan peran={peran.data} tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'ubah' && peran.data && <FormKaryawan karyawan={dialog.k} peran={peran.data} tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'pin' && <ResetPin karyawan={dialog.k} tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'hapus' && <Hapus karyawan={dialog.k} tutup={() => setDialog(null)} />}
    </div>
  )
}
