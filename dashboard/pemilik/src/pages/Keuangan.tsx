import { Download } from 'lucide-react'
import { Galat, KepalaHalaman, Kartu, Kerangka, Tombol } from '../components/ui'
import { fPersen, fRupiah, num, unduhCsv } from '../lib/format'
import { useFilter, useLabaRugi, useRekapPajak } from '../lib/filter'
import type { LabaRugi } from '../types'

const namaKategori: Record<string, string> = {
  belanja_bahan: 'Belanja bahan',
  gas_lpg: 'Gas dan LPG',
  kemasan: 'Kemasan',
  gaji: 'Gaji',
  sewa: 'Sewa',
  listrik_air: 'Listrik dan air',
  pemasaran: 'Pemasaran',
  perawatan: 'Perawatan',
  lainnya: 'Lainnya',
  bagi_service: 'Bagi service ke karyawan',
}

function Baris({ label, nilai, tebal, kurang, sorot }: { label: string; nilai: number; tebal?: boolean; kurang?: boolean; sorot?: boolean }) {
  return (
    <div
      className={`flex justify-between py-2 text-sm ${tebal ? 'border-t border-line font-bold text-navy-900' : ''} ${sorot ? 'rounded-xl bg-navy-50 px-3' : ''}`}
    >
      <span className={tebal ? '' : 'text-muted'}>{label}</span>
      <span className={`tabular-nums ${tebal && nilai < 0 ? 'text-bad-fg' : ''}`}>
        {kurang ? '- ' : ''}
        {fRupiah(nilai)}
      </span>
    </div>
  )
}

function unduhLabaRugi(l: LabaRugi, rentang: string) {
  unduhCsv(`laba-rugi-${rentang}.csv`, [
    ['Laba rugi'],
    ['Penjualan kotor', num(l.penjualan_kotor)],
    ['Diskon', num(l.diskon)],
    ['Penjualan bersih', num(l.penjualan_bersih)],
    ['HPP', num(l.hpp)],
    ['Laba kotor', num(l.laba_kotor)],
    ...l.biaya_operasional.map((b) => [namaKategori[b.kategori] ?? b.kategori, num(b.total)]),
    ['Total biaya operasional', num(l.total_biaya_operasional)],
    ['Laba bersih', num(l.laba_bersih)],
  ])
}

export function Keuangan() {
  const { rentang } = useFilter()
  const laba = useLabaRugi()
  const pajak = useRekapPajak()
  const l = laba.data

  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Keuangan"
        isi="Laba rugi dan rekap pajak untuk periode dan outlet yang dipilih."
        aksi={
          l && (
            <Tombol varian="garis" onClick={() => unduhLabaRugi(l, rentang)}>
              <Download size={16} /> Unduh CSV
            </Tombol>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Kartu>
          <h2 className="mb-2 font-bold text-navy-900">Laba rugi</h2>
          {laba.isLoading && <Kerangka className="h-64" />}
          {laba.error && <Galat pesan={laba.error.message} ulangi={() => laba.refetch()} />}
          {l && (
            <>
              <Baris label="Penjualan kotor" nilai={num(l.penjualan_kotor)} />
              <Baris label="Diskon" nilai={num(l.diskon)} kurang />
              <Baris label="Penjualan bersih" nilai={num(l.penjualan_bersih)} tebal />
              <Baris label="Harga pokok penjualan (HPP)" nilai={num(l.hpp)} kurang />
              <Baris label="Laba kotor" nilai={num(l.laba_kotor)} tebal />
              {l.biaya_operasional.length > 0 && <p className="mt-2 text-xs font-semibold tracking-wide text-muted uppercase">Biaya operasional</p>}
              {l.biaya_operasional.map((b) => (
                <Baris key={b.kategori} label={namaKategori[b.kategori] ?? b.kategori} nilai={num(b.total)} kurang />
              ))}
              <Baris label="Laba bersih" nilai={num(l.laba_bersih)} tebal sorot />
              <p className="mt-3 text-xs text-muted">
                Pajak dan service yang dipungut tidak dihitung sebagai pendapatan. Belanja bahan {fRupiah(l.belanja_bahan)} sudah termasuk di HPP.
              </p>
            </>
          )}
        </Kartu>

        <Kartu>
          <h2 className="mb-2 font-bold text-navy-900">Rekap pajak dan service</h2>
          {pajak.isLoading && <Kerangka className="h-48" />}
          {pajak.error && <Galat pesan={pajak.error.message} ulangi={() => pajak.refetch()} />}
          {pajak.data &&
            (pajak.data.baris.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted">Tidak ada pajak atau service pada periode ini.</p>
            ) : (
              <>
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-muted uppercase">
                    <tr>
                      <th className="py-2 font-semibold">Nama</th>
                      <th className="py-2 text-right font-semibold">Tarif</th>
                      <th className="py-2 text-right font-semibold">Transaksi</th>
                      <th className="py-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pajak.data.baris.map((b) => (
                      <tr key={`${b.tipe}-${b.nama}`} className="border-t border-line">
                        <td className="py-2">
                          {b.nama} <span className="text-xs text-muted">({b.tipe === 'pajak' ? 'pajak' : 'service'})</span>
                        </td>
                        <td className="py-2 text-right tabular-nums">{fPersen(b.persen)}</td>
                        <td className="py-2 text-right tabular-nums">{b.jumlah_transaksi}</td>
                        <td className="py-2 text-right tabular-nums">{fRupiah(b.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3 space-y-0.5 border-t border-line pt-3">
                  <Baris label="Total pajak dipungut" nilai={num(pajak.data.total_pajak)} />
                  <Baris label="Total service charge" nilai={num(pajak.data.total_service)} />
                </div>
                <p className="mt-2 text-xs text-muted">Ini rekap saja, bukan laporan SPT atau PPN.</p>
              </>
            ))}
        </Kartu>
      </div>
    </div>
  )
}
