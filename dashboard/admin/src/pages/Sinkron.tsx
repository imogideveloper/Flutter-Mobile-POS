import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Galat, KepalaHalaman, Kartu, Kerangka, Kosong, Lencana } from '../components/ui'
import { api } from '../lib/api'
import { fTanggalJam } from '../lib/format'
import type { Sinkron as TSinkron, SinkronPerangkat } from '../types'

const label: Record<SinkronPerangkat['status'], { teks: string; nada: 'ok' | 'peringatan' | 'bahaya' | 'info' }> = {
  normal: { teks: 'Normal', nada: 'ok' },
  lama: { teks: 'Lama', nada: 'peringatan' },
  sangat_lama: { teks: 'Sangat lama', nada: 'bahaya' },
  belum: { teks: 'Belum pernah', nada: 'info' },
}

export function Sinkron() {
  const [masalah, setMasalah] = useState(true)
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['sinkron', masalah],
    queryFn: () => api<TSinkron>('/admin/dashboard/sinkron', { query: { hanya_masalah: masalah } }),
  })

  const kartu: { kunci: keyof Omit<TSinkron, 'perangkat'>; judul: string; info: string; warna: string }[] = [
    { kunci: 'normal', judul: 'Normal', info: 'Sinkron dalam 3 hari terakhir', warna: 'border-ok-fg/30' },
    { kunci: 'lama', judul: 'Lama', info: '3 sampai 13 hari tidak sinkron', warna: 'border-warn-fg/40' },
    { kunci: 'sangat_lama', judul: 'Sangat lama', info: '14 hari atau lebih', warna: 'border-bad-fg/40' },
    { kunci: 'belum', judul: 'Belum pernah', info: 'Terpasang tapi belum sinkron', warna: 'border-navy-700/40' },
  ]

  return (
    <div className="muncul">
      <KepalaHalaman judul="Kesehatan sinkron" isi="Perangkat yang lama tidak mengirim data ke server. Transaksinya mungkin belum masuk." />
      {isLoading && <Kerangka className="h-64" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kartu.map((k) => (
              <Kartu key={k.kunci} className={clsx('border-l-4', k.warna)}>
                <p className="text-sm font-medium text-muted">{k.judul}</p>
                <p className="mt-1 text-3xl font-bold text-navy-900">{data[k.kunci]}</p>
                <p className="mt-1 text-xs text-faint">{k.info}</p>
              </Kartu>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={masalah} onChange={(e) => setMasalah(e.target.checked)} /> Tampilkan yang bermasalah saja
          </label>

          {data.perangkat.length === 0 ? (
            <Kosong judul={masalah ? 'Tidak ada perangkat bermasalah' : 'Belum ada perangkat'} isi={masalah ? 'Semua perangkat sinkron dengan baik.' : undefined} />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-navy-50 text-xs text-muted uppercase">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Usaha</th>
                    <th className="px-4 py-3 font-semibold">Perangkat</th>
                    <th className="px-4 py-3 font-semibold">Versi</th>
                    <th className="px-4 py-3 font-semibold">Sinkron terakhir</th>
                    <th className="px-4 py-3 font-semibold">Kondisi</th>
                  </tr>
                </thead>
                <tbody>
                  {data.perangkat.map((p) => (
                    <tr key={p.perangkat_id} className="border-t border-line hover:bg-navy-50">
                      <td className="px-4 py-3">
                        <Link to={`/usaha/${p.toko_id}`} className="font-semibold text-navy-900 hover:underline">
                          {p.toko_nama}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {p.nama} {p.platform && <span className="text-xs text-muted">({p.platform})</span>}
                      </td>
                      <td className="px-4 py-3 text-muted">{p.versi_app ?? '-'}</td>
                      <td className="px-4 py-3 text-muted">
                        {p.terakhir_sync ? `${fTanggalJam(p.terakhir_sync)} (${p.hari_sejak_sync} hari lalu)` : 'Belum pernah'}
                      </td>
                      <td className="px-4 py-3">
                        <Lencana nada={label[p.status].nada}>{label[p.status].teks}</Lencana>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
