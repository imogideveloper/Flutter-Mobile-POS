import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Megaphone } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { AreaTeks, Dialog, Galat, Isian, KepalaHalaman, Kartu, Kerangka, Kosong, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fTanggal } from '../lib/format'
import type { Pengumuman as TPengumuman } from '../types'

const tanggalInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '')

function Form({ p, tutup }: { p?: TPengumuman; tutup: () => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    judul: p?.judul ?? '',
    isi: p?.isi ?? '',
    tingkat: p?.tingkat ?? 'info',
    dari: tanggalInput(p?.berlaku_dari ?? null),
    sampai: tanggalInput(p?.berlaku_sampai ?? null),
  })
  const [aktif, setAktif] = useState(p?.aktif ?? true)
  const [galat, setGalat] = useState('')
  const iso = (tgl: string, akhir = false) => (tgl ? new Date(`${tgl}T${akhir ? '23:59:59' : '00:00:00'}`).toISOString() : null)

  const simpan = useMutation({
    mutationFn: () => {
      const body = {
        judul: f.judul.trim(),
        isi: f.isi.trim(),
        tingkat: f.tingkat,
        berlaku_dari: iso(f.dari),
        berlaku_sampai: iso(f.sampai, true),
        aktif,
      }
      return p ? api(`/admin/pengumuman/${p.id}`, { method: 'PATCH', body }) : api('/admin/pengumuman', { method: 'POST', body })
    },
    onSuccess: () => {
      toast.success(p ? 'Pengumuman disimpan' : 'Pengumuman dibuat')
      qc.invalidateQueries({ queryKey: ['pengumuman'] })
      tutup()
    },
    onError: (e: Error) => setGalat(e.message),
  })

  return (
    <Dialog buka tutup={tutup} judul={p ? 'Ubah pengumuman' : 'Pengumuman baru'} isi="Tampil di dashboard pemilik semua usaha selama masa berlaku.">
      <div className="space-y-3.5">
        <Isian label="Judul" value={f.judul} onChange={(e) => setF({ ...f, judul: e.target.value })} maxLength={150} autoFocus />
        <AreaTeks label="Isi pesan" value={f.isi} onChange={(e) => setF({ ...f, isi: e.target.value })} maxLength={2000} />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-muted">Tingkat</span>
          <select
            value={f.tingkat}
            onChange={(e) => setF({ ...f, tingkat: e.target.value as TPengumuman['tingkat'] })}
            className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
          >
            <option value="info">Info</option>
            <option value="penting">Penting</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Isian label="Mulai (kosong = sekarang)" type="date" value={f.dari} onChange={(e) => setF({ ...f, dari: e.target.value })} />
          <Isian label="Berakhir (boleh kosong)" type="date" value={f.sampai} onChange={(e) => setF({ ...f, sampai: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} /> Aktif
        </label>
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
          disabled={!f.judul.trim() || !f.isi.trim() || simpan.isPending}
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

export function Pengumuman() {
  const { boleh } = useAuth()
  const qc = useQueryClient()
  const bolehUbah = boleh('platform.ubah')
  const [dialog, setDialog] = useState<{ jenis: 'baru' } | { jenis: 'ubah' | 'hapus'; p: TPengumuman } | null>(null)
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['pengumuman'], queryFn: () => api<TPengumuman[]>('/admin/pengumuman') })
  const hapus = useMutation({
    mutationFn: (id: string) => api(`/admin/pengumuman/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Pengumuman dihapus')
      qc.invalidateQueries({ queryKey: ['pengumuman'] })
      setDialog(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const sekarang = Date.now()
  const status = (p: TPengumuman) =>
    !p.aktif
      ? { teks: 'Nonaktif', nada: 'netral' as const }
      : p.berlaku_sampai && new Date(p.berlaku_sampai).getTime() < sekarang
        ? { teks: 'Berakhir', nada: 'netral' as const }
        : new Date(p.berlaku_dari).getTime() > sekarang
          ? { teks: 'Terjadwal', nada: 'info' as const }
          : { teks: 'Tayang', nada: 'ok' as const }

  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Pengumuman"
        isi="Pesan untuk semua pemilik usaha, misalnya jadwal perawatan atau fitur baru."
        aksi={bolehUbah && <Tombol onClick={() => setDialog({ jenis: 'baru' })}>Buat pengumuman</Tombol>}
      />
      {isLoading && <Kerangka className="h-40" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && data.length === 0 && <Kosong judul="Belum ada pengumuman" isi="Pengumuman yang Anda buat akan tampil di dashboard pemilik." />}
      <div className="space-y-3">
        {data?.map((p) => {
          const st = status(p)
          return (
            <Kartu key={p.id} className="flex gap-4">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${p.tingkat === 'penting' ? 'bg-warn-bg text-warn-fg' : 'bg-navy-100 text-navy-800'}`}>
                <Megaphone size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-bold text-navy-900">{p.judul}</h2>
                  {p.tingkat === 'penting' && <Lencana nada="peringatan">Penting</Lencana>}
                  <Lencana nada={st.nada}>{st.teks}</Lencana>
                </div>
                <p className="mt-1 text-sm whitespace-pre-line text-muted">{p.isi}</p>
                <p className="mt-2 text-xs text-faint">
                  Berlaku {fTanggal(p.berlaku_dari)}
                  {p.berlaku_sampai ? ` sampai ${fTanggal(p.berlaku_sampai)}` : ' tanpa batas akhir'}
                </p>
              </div>
              {bolehUbah && (
                <div className="flex shrink-0 flex-col items-end">
                  <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'ubah', p })}>
                    Ubah
                  </Tombol>
                  <Tombol varian="senyap" className="px-3 py-1.5 text-bad-fg" onClick={() => setDialog({ jenis: 'hapus', p })}>
                    Hapus
                  </Tombol>
                </div>
              )}
            </Kartu>
          )
        })}
      </div>
      {dialog?.jenis === 'baru' && <Form tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'ubah' && <Form p={dialog.p} tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'hapus' && (
        <Dialog buka tutup={() => setDialog(null)} judul={`Hapus "${dialog.p.judul}"?`} isi="Pengumuman langsung hilang dari dashboard pemilik.">
          <div className="flex justify-end gap-2">
            <Tombol varian="garis" onClick={() => setDialog(null)}>
              Batal
            </Tombol>
            <Tombol varian="bahaya" disabled={hapus.isPending} onClick={() => hapus.mutate(dialog.p.id)}>
              Hapus
            </Tombol>
          </div>
        </Dialog>
      )}
    </div>
  )
}
