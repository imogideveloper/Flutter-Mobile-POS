import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Galat, KepalaHalaman, Kerangka, Kosong, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { daftarAksiAdmin, fAksi, fTanggalJam } from '../lib/format'
import type { Audit as TAudit } from '../types'

const ringkas = (d: Record<string, unknown> | null) =>
  d
    ? Object.entries(d)
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
        .join(' · ')
    : ''

export function Audit() {
  const [aksi, setAksi] = useState('')
  const [batas, setBatas] = useState(50)
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['audit', aksi, batas],
    queryFn: () => api<TAudit[]>('/admin/audit', { query: { aksi, batas } }),
  })
  return (
    <div className="muncul">
      <KepalaHalaman judul="Jejak audit" isi="Catatan semua tindakan penting: siapa, apa, dan kapan." />
      <div className="mb-4">
        <select
          aria-label="Jenis tindakan"
          value={aksi}
          onChange={(e) => {
            setAksi(e.target.value)
            setBatas(50)
          }}
          className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
        >
          <option value="">Semua tindakan</option>
          {daftarAksiAdmin.map((a) => (
            <option key={a.kode} value={a.kode}>
              {a.label}
            </option>
          ))}
        </select>
      </div>
      {isLoading && <Kerangka className="h-48" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && data.length === 0 && <Kosong judul="Belum ada catatan" />}
      {data && data.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-navy-50 text-xs text-muted uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Waktu</th>
                  <th className="px-4 py-3 font-semibold">Pelaku</th>
                  <th className="px-4 py-3 font-semibold">Tindakan</th>
                  <th className="px-4 py-3 font-semibold">Usaha</th>
                  <th className="px-4 py-3 font-semibold">Rincian</th>
                </tr>
              </thead>
              <tbody>
                {data.map((a) => (
                  <tr key={a.id} className="border-t border-line align-top hover:bg-navy-50">
                    <td className="px-4 py-3 whitespace-nowrap text-muted">{fTanggalJam(a.created_at)}</td>
                    <td className="px-4 py-3">{a.admin_nama ?? <span className="text-muted">Sistem</span>}</td>
                    <td className="px-4 py-3 font-semibold text-navy-900">{fAksi(a.aksi)}</td>
                    <td className="px-4 py-3">
                      {a.toko_id ? (
                        <Link to={`/usaha/${a.toko_id}`} className="hover:underline">
                          {a.toko_nama ?? 'Lihat usaha'}
                        </Link>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-xs break-words text-muted">{ringkas(a.data_baru)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.length >= batas && (
            <div className="mt-4 text-center">
              <Tombol varian="garis" disabled={isFetching} onClick={() => setBatas(batas + 50)}>
                Muat lebih banyak
              </Tombol>
            </div>
          )}
        </>
      )}
    </div>
  )
}
