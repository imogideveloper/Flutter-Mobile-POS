import { useQuery } from '@tanstack/react-query'
import { Galat, KepalaHalaman, Kerangka, Kosong, Lencana } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Karyawan as TKaryawan, Peran } from '../types'

export function Karyawan() {
  const { sesi } = useAuth()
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
      <KepalaHalaman judul="Karyawan" isi="Daftar karyawan dan perannya. Untuk menambah atau mengubah, gunakan aplikasi imogi POS di HP." />
      {karyawan.isLoading && <Kerangka className="h-48" />}
      {karyawan.error && <Galat pesan={karyawan.error.message} ulangi={() => karyawan.refetch()} />}
      {karyawan.data && karyawan.data.length === 0 && <Kosong judul="Belum ada karyawan" />}
      {karyawan.data && karyawan.data.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="bg-navy-50 text-xs text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama</th>
                <th className="px-4 py-3 font-semibold">Peran</th>
                <th className="px-4 py-3 font-semibold">Outlet</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {karyawan.data.map((k) => (
                <tr key={k.id} className="border-t border-line hover:bg-navy-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-navy-900">{k.nama}</p>
                    {k.no_hp && <p className="text-xs text-muted">{k.no_hp}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <Lencana nada="info">{namaPeran(k.role_id)}</Lencana>
                  </td>
                  <td className="px-4 py-3 text-muted">{namaOutlet(k.outlet_ids)}</td>
                  <td className="px-4 py-3">{k.aktif ? <Lencana nada="ok">Aktif</Lencana> : <Lencana>Nonaktif</Lencana>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
