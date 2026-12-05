import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Package, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Dialog, Galat, Isian, KepalaHalaman, Kartu, Kerangka, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fRupiah } from '../lib/format'
import type { Paket as TPaket } from '../types'

const batas = (n: number | null) => (n === null ? 'Tanpa batas' : String(n))

export function FormPaket({ paket, tutup, selesai }: { paket?: TPaket; tutup: () => void; selesai?: (id: string) => void }) {
  const qc = useQueryClient()
  const [f, setF] = useState({
    nama: paket?.nama ?? '',
    urutan: String(paket?.urutan ?? 0),
    harga_bulanan: String(paket?.harga_bulanan ?? 0),
    harga_tahunan: paket?.harga_tahunan == null ? '' : String(paket.harga_tahunan),
    maks_outlet: paket?.maks_outlet == null ? '' : String(paket.maks_outlet),
    maks_pengguna: paket?.maks_pengguna == null ? '' : String(paket.maks_pengguna),
    maks_produk: paket?.maks_produk == null ? '' : String(paket.maks_produk),
  })
  const [aktif, setAktif] = useState(paket?.aktif ?? true)
  const [galat, setGalat] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const angka = (v: string) => (v.trim() === '' ? null : Number(v))

  const simpan = useMutation({
    mutationFn: () => {
      const body = {
        nama: f.nama.trim(),
        urutan: Number(f.urutan) || 0,
        harga_bulanan: Number(f.harga_bulanan) || 0,
        harga_tahunan: angka(f.harga_tahunan),
        maks_outlet: angka(f.maks_outlet),
        maks_pengguna: angka(f.maks_pengguna),
        maks_produk: angka(f.maks_produk),
        aktif,
      }
      return paket
        ? api<TPaket>(`/admin/paket/${paket.id}`, { method: 'PATCH', body })
        : api<TPaket>('/admin/paket', { method: 'POST', body })
    },
    onSuccess: (hasil) => {
      toast.success(paket ? 'Paket disimpan' : 'Paket dibuat')
      qc.invalidateQueries({ queryKey: ['paket'] })
      qc.invalidateQueries({ queryKey: ['paket-detail', paket?.id] })
      tutup()
      selesai?.(hasil.id)
    },
    onError: (e: Error) => setGalat(e.message),
  })

  return (
    <Dialog buka tutup={tutup} judul={paket ? `Ubah ${paket.nama}` : 'Tambah paket'} isi="Kosongkan batas bila tanpa batas.">
      <div className="space-y-3.5">
        <Isian label="Nama paket" value={f.nama} onChange={set('nama')} autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Isian label="Harga per bulan (Rp)" type="number" min={0} value={f.harga_bulanan} onChange={set('harga_bulanan')} />
          <Isian label="Harga per tahun (Rp)" type="number" min={0} value={f.harga_tahunan} onChange={set('harga_tahunan')} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Isian label="Maks outlet" type="number" min={1} value={f.maks_outlet} onChange={set('maks_outlet')} />
          <Isian label="Maks pengguna" type="number" min={1} value={f.maks_pengguna} onChange={set('maks_pengguna')} />
          <Isian label="Maks produk" type="number" min={1} value={f.maks_produk} onChange={set('maks_produk')} />
        </div>
        <Isian label="Urutan (0 = paling rendah)" type="number" min={0} value={f.urutan} onChange={set('urutan')} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} /> Paket aktif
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
        <Tombol disabled={!f.nama.trim() || simpan.isPending} onClick={() => { setGalat(''); simpan.mutate() }}>
          Simpan
        </Tombol>
      </div>
    </Dialog>
  )
}

export function PaketDaftar() {
  const { boleh } = useAuth()
  const navigate = useNavigate()
  const [tambah, setTambah] = useState(false)
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ['paket'], queryFn: () => api<TPaket[]>('/admin/paket') })

  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Paket"
        isi="Atur harga, batas, dan fitur tiap paket langganan."
        aksi={
          boleh('paket.kelola') && (
            <Tombol onClick={() => setTambah(true)}>
              <Plus size={16} /> Tambah paket
            </Tombol>
          )
        }
      />
      {tambah && <FormPaket tutup={() => setTambah(false)} selesai={(id) => navigate(`/paket/${id}`)} />}
      {isLoading && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Kerangka key={i} className="h-44" />
          ))}
        </div>
      )}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.map((p) => (
          <Link key={p.id} to={`/paket/${p.id}`} className="group block">
            <Kartu className="h-full transition group-hover:-translate-y-0.5 group-hover:border-navy-700">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="grid size-9 place-items-center rounded-xl bg-gold-100 text-gold-600">
                    <Package size={18} />
                  </span>
                  <h2 className="text-lg font-bold text-navy-900">{p.nama}</h2>
                </div>
                {p.aktif ? <Lencana nada="ok">Aktif</Lencana> : <Lencana>Nonaktif</Lencana>}
              </div>
              <p className="mt-4 text-2xl font-bold text-navy-900">
                {fRupiah(p.harga_bulanan)}
                <span className="text-sm font-medium text-muted"> / bulan</span>
              </p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-xs text-muted">
                <div>
                  <dt>Outlet</dt>
                  <dd className="text-sm font-semibold text-ink">{batas(p.maks_outlet)}</dd>
                </div>
                <div>
                  <dt>Pengguna</dt>
                  <dd className="text-sm font-semibold text-ink">{batas(p.maks_pengguna)}</dd>
                </div>
                <div>
                  <dt>Produk</dt>
                  <dd className="text-sm font-semibold text-ink">{batas(p.maks_produk)}</dd>
                </div>
              </dl>
              <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
                {p.jumlah_fitur} fitur · {p.jumlah_langganan} langganan aktif
              </p>
            </Kartu>
          </Link>
        ))}
      </div>
    </div>
  )
}
