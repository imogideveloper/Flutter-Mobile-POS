import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Dialog, Galat, Isian, KepalaHalaman, Kerangka, Kosong, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fRupiah, fTanggal } from '../lib/format'
import type { Langganan as TLangganan } from '../types'

const nada = (s: string) => (s === 'aktif' ? 'ok' : s === 'trial' ? 'info' : s === 'batal' ? 'bahaya' : 'peringatan')
const statusList = ['aktif', 'trial', 'kedaluwarsa', 'batal']

function FormUbah({ l, tutup }: { l: TLangganan; tutup: () => void }) {
  const qc = useQueryClient()
  const [status, setStatus] = useState(l.status)
  const [berakhir, setBerakhir] = useState(l.berakhir ? l.berakhir.slice(0, 10) : '')
  const [outlet, setOutlet] = useState(String(l.jumlah_outlet))
  const simpan = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {}
      if (status !== l.status) body.status = status
      if (berakhir !== (l.berakhir ? l.berakhir.slice(0, 10) : '')) {
        body.berakhir = berakhir ? new Date(`${berakhir}T23:59:59`).toISOString() : null
      }
      if (Number(outlet) !== l.jumlah_outlet) body.jumlah_outlet = Number(outlet)
      if (Object.keys(body).length === 0) return Promise.resolve(null)
      return api(`/admin/langganan/${l.id}`, { method: 'PATCH', body })
    },
    onSuccess: (r) => {
      toast[r === null ? 'info' : 'success'](r === null ? 'Tidak ada yang diubah' : 'Langganan disimpan')
      qc.invalidateQueries({ queryKey: ['langganan'] })
      qc.invalidateQueries({ queryKey: ['paket'] })
      tutup()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Dialog buka tutup={tutup} judul={`Ubah langganan ${l.toko_nama}`} isi={`Paket ${l.paket_nama}, mulai ${fTanggal(l.mulai)}.`}>
      <div className="space-y-3.5">
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-muted">Status</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
          >
            {statusList.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <Isian label="Berakhir (kosong = tanpa batas)" type="date" value={berakhir} onChange={(e) => setBerakhir(e.target.value)} />
        <Isian label="Jumlah outlet" type="number" min={1} value={outlet} onChange={(e) => setOutlet(e.target.value)} />
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Tombol varian="garis" onClick={tutup}>
          Batal
        </Tombol>
        <Tombol disabled={simpan.isPending} onClick={() => simpan.mutate()}>
          Simpan
        </Tombol>
      </div>
    </Dialog>
  )
}

export function LanggananDaftar() {
  const { boleh } = useAuth()
  const [status, setStatus] = useState('')
  const [ubah, setUbah] = useState<TLangganan | null>(null)
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['langganan', status],
    queryFn: () => api<TLangganan[]>('/admin/langganan', { query: { status, batas: 200 } }),
  })
  return (
    <div className="muncul">
      <KepalaHalaman judul="Langganan" isi="Semua langganan usaha. Perpanjang, batalkan, atau beri kompensasi dari sini." />
      <div className="mb-4">
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm"
        >
          <option value="">Semua status</option>
          {statusList.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      {isLoading && <Kerangka className="h-48" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && data.length === 0 && <Kosong judul="Belum ada langganan" />}
      {data && data.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-navy-50 text-xs text-muted uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Usaha</th>
                <th className="px-4 py-3 font-semibold">Paket</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Periode</th>
                <th className="px-4 py-3 font-semibold">Berakhir</th>
                <th className="px-4 py-3 text-right font-semibold">Dibayar</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {data.map((l) => (
                <tr key={l.id} className="border-t border-line hover:bg-navy-50">
                  <td className="px-4 py-3">
                    <Link to={`/usaha/${l.toko_id}`} className="font-semibold text-navy-900 hover:underline">
                      {l.toko_nama}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{l.paket_nama}</td>
                  <td className="px-4 py-3">
                    <Lencana nada={nada(l.status)}>{l.status}</Lencana>
                  </td>
                  <td className="px-4 py-3 text-muted">{l.periode}</td>
                  <td className="px-4 py-3 text-muted">{l.berakhir ? fTanggal(l.berakhir) : 'Tanpa batas'}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fRupiah(l.jumlah_bayar)}</td>
                  <td className="px-4 py-3 text-right">
                    {boleh('langganan.kelola') && (
                      <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setUbah(l)}>
                        Ubah
                      </Tombol>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ubah && <FormUbah l={ubah} tutup={() => setUbah(null)} />}
    </div>
  )
}
