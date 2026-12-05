import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Galat, KepalaHalaman, Kerangka, Kosong, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fRupiah, fTanggalJam } from '../lib/format'
import type { Pembayaran as TPembayaran } from '../types'

const nada = (s: string) => (s === 'selesai' ? 'ok' : s === 'baru' ? 'peringatan' : s === 'batal' ? 'bahaya' : 'netral')
const label: Record<string, string> = { baru: 'Menunggu bayar', selesai: 'Lunas', batal: 'Batal', dihubungi: 'Diproses' }

export function PembayaranDaftar() {
  const { boleh } = useAuth()
  const qc = useQueryClient()
  const [status, setStatus] = useState('')
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['pembayaran', status],
    queryFn: () => api<TPembayaran[]>('/admin/pembayaran', { query: { status, batas: 200 } }),
  })
  const cek = useMutation({
    mutationFn: (id: string) => api<TPembayaran>(`/admin/pembayaran/${id}/cek-status`, { method: 'POST' }),
    onSuccess: (p) => {
      toast.success(`Status sekarang: ${label[p.status] ?? p.status}`)
      qc.invalidateQueries({ queryKey: ['pembayaran'] })
      qc.invalidateQueries({ queryKey: ['statistik'] })
      qc.invalidateQueries({ queryKey: ['langganan'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <div className="muncul">
      <KepalaHalaman judul="Pembayaran" isi="Permintaan bayar paket lewat Xendit. Cek ulang bila pembayaran belum terdeteksi lunas." />
      <div className="mb-4">
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
        >
          <option value="">Semua status</option>
          {Object.entries(label).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      {isLoading && <Kerangka className="h-48" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && data.length === 0 && <Kosong judul="Belum ada pembayaran" isi="Permintaan bayar paket dari usaha akan muncul di sini." />}
      {data && data.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-navy-50 text-xs text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Usaha</th>
                <th className="px-4 py-3 font-semibold">Paket</th>
                <th className="px-4 py-3 text-right font-semibold">Jumlah</th>
                <th className="px-4 py-3 font-semibold">Metode</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Dibuat</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className="border-t border-line hover:bg-navy-50">
                  <td className="px-4 py-3">
                    <Link to={`/usaha/${p.toko_id}`} className="font-semibold text-navy-900 hover:underline">
                      {p.toko_nama}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    {p.paket_nama} <span className="text-muted">({p.periode})</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{fRupiah(p.jumlah_bayar)}</td>
                  <td className="px-4 py-3 text-muted">{p.metode_bayar?.replace(/_/g, ' ') ?? '-'}</td>
                  <td className="px-4 py-3">
                    <Lencana nada={nada(p.status)}>{label[p.status] ?? p.status}</Lencana>
                  </td>
                  <td className="px-4 py-3 text-muted">{fTanggalJam(p.dibuat)}</td>
                  <td className="px-4 py-3 text-right">
                    {boleh('langganan.kelola') && p.status === 'baru' && (
                      <Tombol varian="senyap" className="px-3 py-1.5" disabled={cek.isPending} onClick={() => cek.mutate(p.id)}>
                        Cek status
                      </Tombol>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
