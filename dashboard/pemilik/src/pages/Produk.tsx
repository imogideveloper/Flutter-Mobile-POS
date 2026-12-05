import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Dialog, Galat, Isian, KepalaHalaman, Kerangka, Kosong, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fPersen, fRupiah, num } from '../lib/format'
import type { Kategori, Produk as TProduk } from '../types'

function FormProduk({ produk, kategori, tutup }: { produk?: TProduk; kategori: Kategori[]; tutup: () => void }) {
  const qc = useQueryClient()
  const ubah = !!produk
  const [f, setF] = useState({
    nama: produk?.nama ?? '',
    kategori_id: produk?.kategori_id ?? '',
    sku: produk?.sku ?? '',
    barcode: produk?.barcode ?? '',
    harga_jual: produk ? String(num(produk.harga_jual)) : '',
    hpp: produk ? String(num(produk.hpp)) : '',
  })
  const [aktif, setAktif] = useState(produk?.aktif ?? true)
  const [galat, setGalat] = useState('')
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const simpan = useMutation({
    mutationFn: () => {
      const dasar = {
        nama: f.nama.trim(),
        kategori_id: f.kategori_id || null,
        sku: f.sku.trim() || null,
        barcode: f.barcode.trim() || null,
        harga_jual: Number(f.harga_jual) || 0,
        hpp: Number(f.hpp) || 0,
      }
      if (!ubah) return api('/produk', { method: 'POST', body: { ...dasar, aktif } })
      const body: Record<string, unknown> = {}
      if (dasar.nama !== produk.nama) body.nama = dasar.nama
      if (dasar.kategori_id !== produk.kategori_id) body.kategori_id = dasar.kategori_id
      if (dasar.sku !== produk.sku) body.sku = dasar.sku
      if (dasar.barcode !== produk.barcode) body.barcode = dasar.barcode
      if (dasar.harga_jual !== num(produk.harga_jual)) body.harga_jual = dasar.harga_jual
      if (dasar.hpp !== num(produk.hpp)) body.hpp = dasar.hpp
      if (aktif !== produk.aktif) body.aktif = aktif
      if (Object.keys(body).length === 0) return Promise.resolve(null)
      return api(`/produk/${produk.id}`, { method: 'PATCH', body })
    },
    onSuccess: (r) => {
      toast[r === null ? 'info' : 'success'](r === null ? 'Tidak ada yang diubah' : ubah ? 'Produk disimpan' : 'Produk ditambahkan')
      qc.invalidateQueries({ queryKey: ['produk'] })
      tutup()
    },
    onError: (e: Error) => setGalat(e.message),
  })

  const margin = Number(f.harga_jual) > 0 ? ((Number(f.harga_jual) - Number(f.hpp)) / Number(f.harga_jual)) * 100 : null
  return (
    <Dialog buka tutup={tutup} judul={ubah ? `Ubah ${produk.nama}` : 'Tambah produk'}>
      <div className="space-y-3.5">
        <Isian label="Nama produk" value={f.nama} onChange={set('nama')} autoFocus />
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-muted">Kategori</span>
          <select value={f.kategori_id} onChange={set('kategori_id')} className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm">
            <option value="">Tanpa kategori</option>
            {kategori.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Isian label="Harga jual (Rp)" type="number" min={0} value={f.harga_jual} onChange={set('harga_jual')} />
          <Isian label="Harga pokok / HPP (Rp)" type="number" min={0} value={f.hpp} onChange={set('hpp')} />
        </div>
        {margin !== null && (
          <p className={`text-xs ${margin < 0 ? 'text-bad-fg' : 'text-muted'}`}>Margin {fPersen(margin)}</p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Isian label="SKU (boleh kosong)" value={f.sku} onChange={set('sku')} />
          <Isian label="Barcode (boleh kosong)" value={f.barcode} onChange={set('barcode')} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={aktif} onChange={(e) => setAktif(e.target.checked)} /> Dijual di kasir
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
          disabled={!f.nama.trim() || simpan.isPending}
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

function Hapus({ produk, tutup }: { produk: TProduk; tutup: () => void }) {
  const qc = useQueryClient()
  const hapus = useMutation({
    mutationFn: () => api(`/produk/${produk.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Produk dihapus')
      qc.invalidateQueries({ queryKey: ['produk'] })
      tutup()
    },
    onError: (e: Error) => {
      toast.error(e.message)
      tutup()
    },
  })
  return (
    <Dialog buka tutup={tutup} judul={`Hapus ${produk.nama}?`} isi="Produk hilang dari kasir. Riwayat penjualannya tetap tersimpan. Bila hanya ingin berhenti menjual, nonaktifkan lewat Ubah.">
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

type Dialogan = { jenis: 'baru' } | { jenis: 'ubah' | 'hapus'; p: TProduk }

export function Produk() {
  const { boleh } = useAuth()
  const bolehKelola = boleh('produk.kelola')
  const [cari, setCari] = useState('')
  const [kat, setKat] = useState('')
  const [dialog, setDialog] = useState<Dialogan | null>(null)
  const produk = useQuery({ queryKey: ['produk'], queryFn: () => api<TProduk[]>('/produk') })
  const kategori = useQuery({ queryKey: ['kategori'], queryFn: () => api<Kategori[]>('/kategori') })
  const namaKategori = (id: string | null) => kategori.data?.find((k) => k.id === id)?.nama ?? '-'

  const tampil = useMemo(() => {
    const kunci = cari.trim().toLowerCase()
    return (produk.data ?? [])
      .filter((p) => (!kat || p.kategori_id === kat) && (!kunci || [p.nama, p.sku, p.barcode].some((v) => v?.toLowerCase().includes(kunci))))
      .sort((a, b) => a.nama.localeCompare(b.nama))
  }, [produk.data, cari, kat])

  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Produk"
        isi="Daftar produk yang dijual di kasir beserta harga dan marginnya."
        aksi={bolehKelola && kategori.data && <Tombol onClick={() => setDialog({ jenis: 'baru' })}>Tambah produk</Tombol>}
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <label className="relative min-w-60 flex-1">
          <Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
          <input
            aria-label="Cari produk"
            placeholder="Cari nama, SKU, atau barcode"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            className="w-full rounded-xl border border-line bg-white py-2.5 pr-3.5 pl-10 text-sm focus:border-navy-700 focus:outline-2 focus:outline-gold-500/60"
          />
        </label>
        <select aria-label="Kategori" value={kat} onChange={(e) => setKat(e.target.value)} className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm">
          <option value="">Semua kategori</option>
          {kategori.data?.map((k) => (
            <option key={k.id} value={k.id}>
              {k.nama}
            </option>
          ))}
        </select>
      </div>
      {produk.isLoading && <Kerangka className="h-48" />}
      {produk.error && <Galat pesan={produk.error.message} ulangi={() => produk.refetch()} />}
      {produk.data && tampil.length === 0 && <Kosong judul="Tidak ada produk" isi="Coba ubah kata pencarian atau kategori." />}
      {tampil.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-navy-50 text-xs text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Produk</th>
                <th className="px-4 py-3 font-semibold">Kategori</th>
                <th className="px-4 py-3 text-right font-semibold">Harga jual</th>
                <th className="px-4 py-3 text-right font-semibold">Margin</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {tampil.map((p) => {
                const jual = num(p.harga_jual)
                const margin = jual > 0 ? ((jual - num(p.hpp)) / jual) * 100 : null
                return (
                  <tr key={p.id} className="border-t border-line hover:bg-navy-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">{p.nama}</p>
                      {(p.sku || p.barcode) && <p className="text-xs text-muted">{[p.sku, p.barcode].filter(Boolean).join(' · ')}</p>}
                    </td>
                    <td className="px-4 py-3 text-muted">{namaKategori(p.kategori_id)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{fRupiah(jual)}</td>
                    <td className={`px-4 py-3 text-right tabular-nums ${margin !== null && margin < 0 ? 'text-bad-fg' : 'text-muted'}`}>
                      {margin === null ? '-' : fPersen(margin)}
                    </td>
                    <td className="px-4 py-3">{p.aktif ? <Lencana nada="ok">Dijual</Lencana> : <Lencana>Nonaktif</Lencana>}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {bolehKelola && (
                        <>
                          <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'ubah', p })}>
                            Ubah
                          </Tombol>
                          <Tombol varian="senyap" className="px-3 py-1.5 text-bad-fg" onClick={() => setDialog({ jenis: 'hapus', p })}>
                            Hapus
                          </Tombol>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {dialog?.jenis === 'baru' && kategori.data && <FormProduk kategori={kategori.data} tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'ubah' && kategori.data && <FormProduk produk={dialog.p} kategori={kategori.data} tutup={() => setDialog(null)} />}
      {dialog?.jenis === 'hapus' && <Hapus produk={dialog.p} tutup={() => setDialog(null)} />}
    </div>
  )
}
