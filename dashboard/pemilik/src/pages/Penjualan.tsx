import { Download } from 'lucide-react'
import { Galat, KepalaHalaman, Kartu, Kerangka, Tombol } from '../components/ui'
import { fAngka, fPersen, fRupiah, fTanggalPendek, num, unduhCsv } from '../lib/format'
import { useFilter, usePenjualan } from '../lib/filter'
import type { RingkasanPenjualan } from '../types'

function Baris({ label, nilai, tebal, kurang }: { label: string; nilai: number; tebal?: boolean; kurang?: boolean }) {
  return (
    <div className={`flex justify-between py-2 text-sm ${tebal ? 'border-t border-line font-bold text-navy-900' : ''}`}>
      <span className={tebal ? '' : 'text-muted'}>{label}</span>
      <span className="tabular-nums">
        {kurang ? '- ' : ''}
        {fRupiah(nilai)}
      </span>
    </div>
  )
}

function ekspor(p: RingkasanPenjualan, rentang: string) {
  unduhCsv(`penjualan-${rentang}.csv`, [
    ['Ringkasan'],
    ['Penjualan kotor', num(p.penjualan_kotor)],
    ['Diskon', num(p.diskon)],
    ['Penjualan bersih', num(p.penjualan_bersih)],
    ['Service charge', num(p.service_charge)],
    ['Pajak', num(p.pajak)],
    ['Total penerimaan', num(p.total_penerimaan)],
    ['Laba kotor', num(p.laba_kotor)],
    ['Jumlah transaksi', p.jumlah_transaksi],
    [],
    ['Penjualan harian'],
    ['Tanggal', 'Total'],
    ...p.penjualan_harian.map((h) => [h.tanggal, num(h.total)]),
    [],
    ['Metode pembayaran'],
    ['Metode', 'Total', 'Persen'],
    ...p.metode_bayar.map((m) => [m.nama, num(m.total), num(m.persen)]),
    [],
    ['Untung per produk'],
    ['Produk', 'Jumlah', 'Omzet', 'HPP', 'Untung'],
    ...p.margin_produk.map((m) => [m.nama_produk, num(m.qty), num(m.omzet), num(m.hpp), num(m.omzet) - num(m.hpp)]),
  ])
}

export function Penjualan() {
  const { rentang } = useFilter()
  const { data: p, error, isLoading, refetch } = usePenjualan()
  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Penjualan"
        isi="Rincian penjualan sesuai periode dan outlet yang dipilih."
        aksi={
          p && (
            <Tombol varian="garis" onClick={() => ekspor(p, rentang)}>
              <Download size={16} /> Unduh CSV
            </Tombol>
          )
        }
      />
      {isLoading && <Kerangka className="h-64" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {p && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            <Kartu>
              <h2 className="mb-2 font-bold text-navy-900">Rincian penerimaan</h2>
              <Baris label="Penjualan kotor" nilai={num(p.penjualan_kotor)} />
              <Baris label="Diskon" nilai={num(p.diskon)} kurang />
              <Baris label="Penjualan bersih" nilai={num(p.penjualan_bersih)} tebal />
              <Baris label="Service charge" nilai={num(p.service_charge)} />
              <Baris label="Pajak" nilai={num(p.pajak)} />
              <Baris label="Total penerimaan" nilai={num(p.total_penerimaan)} tebal />
            </Kartu>
            <Kartu>
              <h2 className="mb-2 font-bold text-navy-900">Ringkasan</h2>
              <Baris label="Jumlah transaksi" nilai={0} />
              <p className="-mt-9 mb-2 text-right text-sm font-semibold tabular-nums">{p.jumlah_transaksi}</p>
              <Baris label="Rata-rata per transaksi" nilai={num(p.rata_rata)} />
              <Baris label="Laba kotor" nilai={num(p.laba_kotor)} />
              <Baris label="Uang masuk (kas diterima)" nilai={num(p.kas_diterima)} />
            </Kartu>
          </div>

          <Kartu>
            <h2 className="mb-3 font-bold text-navy-900">Penjualan per hari</h2>
            {p.penjualan_harian.length === 0 ? (
              <p className="text-sm text-muted">Belum ada penjualan pada periode ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="text-xs text-muted uppercase">
                    <tr>
                      <th className="py-2 font-semibold">Tanggal</th>
                      <th className="py-2 text-right font-semibold">Penjualan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.penjualan_harian.map((h) => (
                      <tr key={h.tanggal} className="border-t border-line">
                        <td className="py-2">{fTanggalPendek(h.tanggal)}</td>
                        <td className="py-2 text-right tabular-nums">{fRupiah(h.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Kartu>

          <Kartu>
            <h2 className="mb-3 font-bold text-navy-900">Untung per produk</h2>
            {p.margin_produk.length === 0 ? (
              <p className="text-sm text-muted">Belum ada data.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs text-muted uppercase">
                    <tr>
                      <th className="py-2 font-semibold">Produk</th>
                      <th className="py-2 text-right font-semibold">Terjual</th>
                      <th className="py-2 text-right font-semibold">Omzet</th>
                      <th className="py-2 text-right font-semibold">HPP</th>
                      <th className="py-2 text-right font-semibold">Untung</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.margin_produk.map((m) => {
                      const untung = num(m.omzet) - num(m.hpp)
                      return (
                        <tr key={m.nama_produk} className="border-t border-line">
                          <td className="py-2">{m.nama_produk}</td>
                          <td className="py-2 text-right tabular-nums">{fAngka(m.qty)}</td>
                          <td className="py-2 text-right tabular-nums">{fRupiah(m.omzet)}</td>
                          <td className="py-2 text-right tabular-nums text-muted">{fRupiah(m.hpp)}</td>
                          <td className={`py-2 text-right font-semibold tabular-nums ${untung < 0 ? 'text-bad-fg' : 'text-ok-fg'}`}>
                            {fRupiah(untung)}
                            <span className="ml-1 text-xs font-normal text-muted">
                              {num(m.omzet) > 0 ? fPersen((untung / num(m.omzet)) * 100) : ''}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Kartu>
        </div>
      )}
    </div>
  )
}
