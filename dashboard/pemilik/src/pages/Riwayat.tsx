import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Galat, KepalaHalaman, Kerangka, Kosong, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { batasRentang, fRupiah, fTanggalJam, num } from '../lib/format'
import { useFilter } from '../lib/filter'
import type { Transaksi } from '../types'

const BATCH = 50

const labelStatus: Record<string, { teks: string; nada: 'ok' | 'bahaya' | 'peringatan' | 'netral' }> = {
  selesai: { teks: 'Selesai', nada: 'ok' },
  void: { teks: 'Dibatalkan', nada: 'bahaya' },
  refund: { teks: 'Refund', nada: 'peringatan' },
}

export function Riwayat() {
  const { rentang, outletId } = useFilter()
  const [batas, setBatas] = useState(BATCH)
  const [cari, setCari] = useState('')
  // Ganti periode atau outlet: mulai lagi dari 50 transaksi terbaru.
  useEffect(() => setBatas(BATCH), [rentang, outletId])

  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['riwayat', rentang, outletId, batas],
    queryFn: () => {
      const { dari, sampai } = batasRentang(rentang)
      return api<{ items: Transaksi[]; has_more: boolean }>('/transaksi', {
        query: { outlet_id: outletId, dari_tanggal: dari.toISOString(), sampai_tanggal: sampai.toISOString(), limit: Math.min(batas, 200) },
      })
    },
  })

  const kunci = cari.trim().toLowerCase()
  const tampil = (data?.items ?? []).filter((t) => !kunci || t.nomor_struk.toLowerCase().includes(kunci))

  return (
    <div className="muncul">
      <KepalaHalaman judul="Riwayat transaksi" isi="Transaksi terbaru sesuai periode dan outlet yang dipilih." />
      <div className="mb-4">
        <input
          aria-label="Cari nomor struk"
          placeholder="Cari nomor struk"
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          className="w-full max-w-sm rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm focus:border-navy-700 focus:outline-2 focus:outline-gold-500/60"
        />
      </div>
      {isLoading && <Kerangka className="h-48" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && tampil.length === 0 && <Kosong judul="Tidak ada transaksi" isi="Coba pilih periode yang lebih panjang." />}
      {tampil.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-navy-50 text-xs text-muted uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Struk</th>
                  <th className="px-4 py-3 font-semibold">Waktu</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Pembayaran</th>
                </tr>
              </thead>
              <tbody>
                {tampil.map((t) => {
                  const st = labelStatus[t.status] ?? { teks: t.status, nada: 'netral' as const }
                  return (
                    <tr key={t.id} className="border-t border-line align-top hover:bg-navy-50">
                      <td className="px-4 py-3 font-semibold text-navy-900">{t.nomor_struk}</td>
                      <td className="px-4 py-3 text-muted">{fTanggalJam(t.tanggal)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {fRupiah(t.total)}
                        {num(t.total_refund) > 0 && <p className="text-xs text-warn-fg">Refund {fRupiah(t.total_refund)}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <Lencana nada={st.nada}>{st.teks}</Lencana>
                        {t.alasan_void && <p className="mt-1 text-xs text-muted">{t.alasan_void}</p>}
                      </td>
                      <td className="px-4 py-3">
                        {t.status_bayar === 'lunas' ? (
                          <Lencana nada="ok">Lunas</Lencana>
                        ) : (
                          <>
                            <Lencana nada="peringatan">Belum lunas</Lencana>
                            <p className="mt-1 text-xs text-muted">Sisa {fRupiah(t.sisa_tagihan)}</p>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {data?.has_more && batas < 200 && (
            <div className="mt-4 text-center">
              <Tombol varian="garis" disabled={isFetching} onClick={() => setBatas(batas + BATCH)}>
                Muat lebih banyak
              </Tombol>
            </div>
          )}
          {data?.has_more && batas >= 200 && <p className="mt-4 text-center text-sm text-muted">Menampilkan 200 transaksi terbaru. Persempit periode untuk melihat yang lain.</p>}
        </>
      )}
    </div>
  )
}
