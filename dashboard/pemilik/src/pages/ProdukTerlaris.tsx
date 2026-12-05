import { Download } from 'lucide-react'
import { Galat, KepalaHalaman, Kerangka, Kosong, Tombol } from '../components/ui'
import { fAngka, fRupiah, num, unduhCsv } from '../lib/format'
import { useFilter, useProdukTerlaris } from '../lib/filter'

export function ProdukTerlaris() {
  const { rentang } = useFilter()
  const { data, error, isLoading, refetch } = useProdukTerlaris(50)
  return (
    <div className="muncul">
      <KepalaHalaman
        judul="Produk terlaris"
        isi="Diurutkan menurut nilai penjualan pada periode yang dipilih."
        aksi={
          data &&
          data.length > 0 && (
            <Tombol
              varian="garis"
              onClick={() =>
                unduhCsv(`produk-terlaris-${rentang}.csv`, [['Produk', 'Terjual', 'Total'], ...data.map((t) => [t.nama_produk, num(t.qty), num(t.total)])])
              }
            >
              <Download size={16} /> Unduh CSV
            </Tombol>
          )
        }
      />
      {isLoading && <Kerangka className="h-64" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && data.length === 0 && <Kosong judul="Belum ada penjualan" isi="Coba pilih periode yang lebih panjang." />}
      {data && data.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-card">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="bg-navy-50 text-xs text-muted uppercase">
              <tr>
                <th className="w-12 px-4 py-3 font-semibold">#</th>
                <th className="px-4 py-3 font-semibold">Produk</th>
                <th className="px-4 py-3 text-right font-semibold">Terjual</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.map((t, i) => (
                <tr key={t.produk_id} className="border-t border-line hover:bg-navy-50">
                  <td className="px-4 py-3 font-bold text-gold-600">{i + 1}</td>
                  <td className="px-4 py-3 font-semibold text-navy-900">{t.nama_produk}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fAngka(t.qty)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fRupiah(t.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
