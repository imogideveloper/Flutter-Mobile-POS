import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FormUsahaBaru } from '../components/FormUsaha'
import { Dialog, Galat, KepalaHalaman, Kerangka, Kosong, Lencana, Tombol } from '../components/ui'
import { useAuth } from '../lib/auth'
import { api } from '../lib/api'
import { fTanggal } from '../lib/format'
import type { ItemJumlah, Usaha as TUsaha } from '../types'

export function Usaha() {
  const [cari, setCari] = useState('')
  const [jenis, setJenis] = useState('')
  const { boleh } = useAuth()
  const navigate = useNavigate()
  const [tambah, setTambah] = useState(false)
  const [pinAwal, setPinAwal] = useState<{ id: string; pin: string } | null>(null)

  const jenisQ = useQuery({
    queryKey: ['jenis-usaha'],
    queryFn: () => api<ItemJumlah[]>('/admin/dashboard/jenis-usaha'),
  })
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['usaha', jenis, cari],
    queryFn: () => api<TUsaha[]>('/admin/dashboard/usaha', { query: { jenis_usaha: jenis, q: cari.trim() } }),
  })

  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Usaha"
        isi="Semua usaha yang terdaftar. Pilih satu untuk melihat detail dan mengelolanya."
        aksi={boleh('usaha.ubah') && <Tombol onClick={() => setTambah(true)}>Tambah usaha</Tombol>}
      />
      {tambah && (
        <FormUsahaBaru
          tutup={() => setTambah(false)}
          selesai={(id, pin) => {
            setTambah(false)
            if (pin) setPinAwal({ id, pin })
            else navigate(`/usaha/${id}`)
          }}
        />
      )}
      <Dialog
        buka={!!pinAwal}
        tutup={() => {
          const id = pinAwal?.id
          setPinAwal(null)
          if (id) navigate(`/usaha/${id}`)
        }}
        judul="Usaha dibuat"
        isi="Sampaikan PIN awal ini ke pemilik. PIN tidak bisa dilihat lagi setelah ditutup."
      >
        <p aria-label="PIN awal" className="rounded-xl bg-navy-50 py-4 text-center text-4xl font-bold tracking-[0.3em] text-navy-900 select-all">
          {pinAwal?.pin}
        </p>
        <div className="mt-5 flex justify-end">
          <Tombol onClick={() => { const id = pinAwal?.id; setPinAwal(null); if (id) navigate(`/usaha/${id}`) }}>Lihat usaha</Tombol>
        </div>
      </Dialog>

      <div className="mb-4 flex flex-wrap gap-3">
        <label className="relative min-w-60 flex-1">
          <Search size={16} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-faint" />
          <input
            aria-label="Cari usaha"
            placeholder="Cari nama usaha, pemilik, atau email"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            className="w-full rounded-xl border border-line bg-white py-2.5 pr-3.5 pl-10 text-sm focus:border-navy-700 focus:outline-2 focus:outline-gold-500/60"
          />
        </label>
        <select
          aria-label="Jenis usaha"
          value={jenis}
          onChange={(e) => setJenis(e.target.value)}
          className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
        >
          <option value="">Semua jenis</option>
          {jenisQ.data?.map((j) => (
            <option key={j.kode} value={j.kode}>
              {j.nama}
            </option>
          ))}
        </select>
      </div>

      {isLoading && (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Kerangka key={i} className="h-14" />
          ))}
        </div>
      )}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && data.length === 0 && <Kosong judul="Tidak ada usaha" isi="Coba ubah kata pencarian atau jenis usaha." />}
      {data && data.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-navy-50 text-xs text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Usaha</th>
                <th className="px-4 py-3 font-semibold">Paket</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Pengguna</th>
                <th className="px-4 py-3 font-semibold">Terdaftar</th>
                <th className="px-4 py-3 font-semibold">Sinkron terakhir</th>
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className="border-t border-line transition hover:bg-navy-50">
                  <td className="px-4 py-3">
                    <Link to={`/usaha/${u.id}`} className="font-semibold text-navy-900 hover:underline">
                      {u.nama}
                    </Link>
                    <p className="text-xs text-muted">
                      {[u.jenis_usaha_nama, u.pemilik_nama].filter(Boolean).join(' · ')}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Lencana nada="info">{u.paket}</Lencana>
                  </td>
                  <td className="px-4 py-3">
                    {u.status === 'diblokir' ? <Lencana nada="bahaya">Diblokir</Lencana> : <Lencana nada="ok">Aktif</Lencana>}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{u.jumlah_pengguna}</td>
                  <td className="px-4 py-3 text-muted">{fTanggal(u.terdaftar)}</td>
                  <td className="px-4 py-3 text-muted">{u.terakhir_sync ? fTanggal(u.terakhir_sync) : 'Belum pernah'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
