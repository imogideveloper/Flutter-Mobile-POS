import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Dialog, Galat, Kartu, Kerangka, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fRupiah } from '../lib/format'
import type { PaketDetail as TDetail } from '../types'
import { FormPaket } from './Paket'

export function PaketDetail() {
  const { id = '' } = useParams()
  const { boleh } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const bolehUbah = boleh('paket.kelola')
  const { data: p, error, isLoading, refetch } = useQuery({ queryKey: ['paket-detail', id], queryFn: () => api<TDetail>(`/admin/paket/${id}`) })

  const [terbuka, setTerbuka] = useState<Record<string, number | null>>({})
  const [ubah, setUbah] = useState(false)
  const [hapus, setHapus] = useState(false)
  useEffect(() => {
    if (p) setTerbuka(Object.fromEntries(p.fitur.filter((f) => f.terbuka).map((f) => [f.kode, f.batas])))
  }, [p])

  const awal = useMemo(() => JSON.stringify(Object.fromEntries((p?.fitur ?? []).filter((f) => f.terbuka).map((f) => [f.kode, f.batas]).sort())), [p])
  const berubah = JSON.stringify(Object.fromEntries(Object.entries(terbuka).sort())) !== awal

  const simpan = useMutation({
    mutationFn: () => api<TDetail>(`/admin/paket/${id}/fitur`, { method: 'PUT', body: { fitur: Object.entries(terbuka).map(([kode, batas]) => ({ kode, batas })) } }),
    onSuccess: () => {
      toast.success('Fitur paket disimpan')
      qc.invalidateQueries({ queryKey: ['paket-detail', id] })
      qc.invalidateQueries({ queryKey: ['paket'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const hapusPaket = useMutation({
    mutationFn: () => api(`/admin/paket/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Paket dihapus')
      qc.invalidateQueries({ queryKey: ['paket'] })
      navigate('/paket')
    },
    onError: (e: Error) => {
      toast.error(e.message)
      setHapus(false)
    },
  })

  const modul = useMemo(() => {
    const peta = new Map<string, TDetail['fitur']>()
    for (const f of p?.fitur ?? []) peta.set(f.modul, [...(peta.get(f.modul) ?? []), f])
    return [...peta.entries()]
  }, [p])

  return (
    <div className="muncul">
      <Link to="/paket" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft size={16} /> Semua paket
      </Link>
      {isLoading && <Kerangka className="h-64" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {p && (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-navy-900">{p.nama}</h1>
              {p.aktif ? <Lencana nada="ok">Aktif</Lencana> : <Lencana>Nonaktif</Lencana>}
            </div>
            {bolehUbah && (
              <div className="flex gap-2">
                <Tombol varian="garis" onClick={() => setUbah(true)}>
                  Ubah paket
                </Tombol>
                <Tombol varian="bahaya" onClick={() => setHapus(true)}>
                  Hapus
                </Tombol>
              </div>
            )}
          </div>

          <Kartu className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-muted">Harga per bulan</p>
              <p className="font-bold text-navy-900">{fRupiah(p.harga_bulanan)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Harga per tahun</p>
              <p className="font-bold text-navy-900">{fRupiah(p.harga_tahunan)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Batas outlet / pengguna / produk</p>
              <p className="font-bold text-navy-900">
                {[p.maks_outlet, p.maks_pengguna, p.maks_produk].map((n) => n ?? '∞').join(' / ')}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Langganan aktif</p>
              <p className="font-bold text-navy-900">{p.jumlah_langganan}</p>
            </div>
          </Kartu>

          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold text-navy-900">
              Fitur ({Object.keys(terbuka).length} dari {p.fitur.length} terbuka)
            </h2>
            {bolehUbah && (
              <Tombol disabled={!berubah || simpan.isPending} onClick={() => simpan.mutate()}>
                {simpan.isPending ? 'Menyimpan...' : 'Simpan fitur'}
              </Tombol>
            )}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {modul.map(([nama, daftar]) => (
              <Kartu key={nama}>
                <h3 className="mb-2 text-sm font-bold text-muted uppercase">{nama}</h3>
                <ul className="divide-y divide-line">
                  {daftar.map((f) => {
                    const on = f.kode in terbuka
                    return (
                      <li key={f.kode} className="flex items-center gap-3 py-2">
                        <label className="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
                          <input
                            type="checkbox"
                            disabled={!bolehUbah}
                            checked={on}
                            onChange={(e) => {
                              const baru = { ...terbuka }
                              if (e.target.checked) baru[f.kode] = null
                              else delete baru[f.kode]
                              setTerbuka(baru)
                            }}
                          />
                          <span className="truncate">{f.nama}</span>
                        </label>
                        {on && bolehUbah && (
                          <input
                            aria-label={`Batas ${f.nama}`}
                            type="number"
                            min={0}
                            placeholder="Batas"
                            value={terbuka[f.kode] ?? ''}
                            onChange={(e) => setTerbuka({ ...terbuka, [f.kode]: e.target.value === '' ? null : Number(e.target.value) })}
                            className="w-20 rounded-lg border border-line px-2 py-1 text-sm"
                          />
                        )}
                        {on && !bolehUbah && terbuka[f.kode] !== null && <Lencana nada="info">Batas {terbuka[f.kode]}</Lencana>}
                      </li>
                    )
                  })}
                </ul>
              </Kartu>
            ))}
          </div>

          {ubah && <FormPaket paket={p} tutup={() => setUbah(false)} />}
          <Dialog
            buka={hapus}
            tutup={() => setHapus(false)}
            judul={`Hapus paket ${p.nama}?`}
            isi="Hanya bisa untuk paket yang belum pernah dipakai langganan. Selain itu, nonaktifkan lewat Ubah paket."
          >
            <div className="flex justify-end gap-2">
              <Tombol varian="garis" onClick={() => setHapus(false)}>
                Batal
              </Tombol>
              <Tombol varian="bahaya" disabled={hapusPaket.isPending} onClick={() => hapusPaket.mutate()}>
                Hapus
              </Tombol>
            </div>
          </Dialog>
        </>
      )}
    </div>
  )
}
