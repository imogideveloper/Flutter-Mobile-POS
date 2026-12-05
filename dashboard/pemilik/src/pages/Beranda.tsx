import { useQuery } from '@tanstack/react-query'
import { AlertCircle, Clock, CreditCard, Megaphone, TrendingUp, X } from 'lucide-react'
import { useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Galat, Kartu, KartuAngka, Kerangka } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fPersen, fRupiah, fTanggalPendek, num } from '../lib/format'
import { usePenjualan, usePiutang, useProdukTerlaris } from '../lib/filter'
import type { Pengumuman } from '../types'

const warna = ['#061a40', '#f2a93b', '#1e3a7b', '#d98f20', '#5ab89a', '#9aa3b5']

/** Pengumuman dari tim imogi POS (perawatan, fitur baru). Bisa ditutup untuk sesi ini. */
function PengumumanDariImogi() {
  const [tutup, setTutup] = useState<string[]>([])
  const { data } = useQuery({ queryKey: ['pengumuman'], queryFn: () => api<Pengumuman[]>('/pengumuman') })
  const tampil = (data ?? []).filter((p) => !tutup.includes(p.id))
  if (tampil.length === 0) return null
  return (
    <div className="space-y-2" aria-label="Pengumuman">
      {tampil.map((p) => (
        <div
          key={p.id}
          role="status"
          className={`flex items-start gap-3 rounded-2xl border px-4 py-3 ${p.tingkat === 'penting' ? 'border-warn-fg/30 bg-warn-bg text-warn-fg' : 'border-navy-100 bg-navy-50 text-navy-800'}`}
        >
          <Megaphone size={18} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">{p.judul}</p>
            <p className="whitespace-pre-line">{p.isi}</p>
          </div>
          <button aria-label={`Tutup pengumuman ${p.judul}`} className="shrink-0 rounded-full p-1 hover:bg-black/5" onClick={() => setTutup([...tutup, p.id])}>
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  )
}

function sapaan() {
  const jam = new Date().getHours()
  return jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 19 ? 'Selamat sore' : 'Selamat malam'
}

export function Beranda() {
  const { sesi } = useAuth()
  const penjualan = usePenjualan()
  const terlaris = useProdukTerlaris(5)
  const piutang = usePiutang()
  const p = penjualan.data
  const tanggal = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

  return (
    <div className="muncul space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-navy-900 px-7 py-7 text-white shadow-card">
        <div className="absolute -top-16 -right-10 size-56 rounded-full bg-gold-500/20" />
        <div className="absolute -bottom-20 right-40 size-48 rounded-full bg-navy-700/50" />
        <p className="relative text-sm text-[#b5c6e6]">{tanggal}</p>
        <h1 className="relative mt-1 text-2xl font-bold">
          {sapaan()}, {sesi?.pengguna.nama}
        </h1>
        <p className="relative mt-1 text-sm text-[#b5c6e6]">
          {p
            ? p.jumlah_transaksi === 0
              ? 'Belum ada transaksi pada periode ini.'
              : `${p.jumlah_transaksi} transaksi dengan penjualan bersih ${fRupiah(p.penjualan_bersih)}.`
            : 'Memuat penjualan...'}
        </p>
      </div>

      <PengumumanDariImogi />

      {penjualan.error && <Galat pesan={penjualan.error.message} ulangi={() => penjualan.refetch()} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!p ? (
          [0, 1, 2, 3].map((i) => <Kerangka key={i} className="h-28" />)
        ) : (
          <>
            <KartuAngka label="Penjualan bersih" nilai={fRupiah(p.penjualan_bersih)} catatan="Setelah diskon, tanpa pajak dan service" />
            <KartuAngka label="Transaksi" nilai={p.jumlah_transaksi} catatan={`Rata-rata ${fRupiah(p.rata_rata)}`} />
            <KartuAngka label="Laba kotor" nilai={fRupiah(p.laba_kotor)} />
            <KartuAngka label="Uang masuk" nilai={fRupiah(p.kas_diterima)} catatan="Pembayaran yang benar-benar diterima" />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Kartu className="lg:col-span-3">
          <div className="mb-3 flex items-center gap-2 font-bold text-navy-900">
            <TrendingUp size={18} className="text-gold-600" /> Penjualan harian
          </div>
          {!p ? (
            <Kerangka className="h-56" />
          ) : p.penjualan_harian.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted">Belum ada penjualan pada periode ini.</p>
          ) : (
            <ResponsiveContainer width="100%" height={230}>
              <AreaChart data={p.penjualan_harian.map((h) => ({ nama: fTanggalPendek(h.tanggal), total: num(h.total) }))}>
                <defs>
                  <linearGradient id="gJual" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f2a93b" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#f2a93b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e7ee" />
                <XAxis dataKey="nama" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} width={48} tickFormatter={(v) => (v >= 1_000_000 ? `${v / 1_000_000}jt` : `${v / 1000}rb`)} />
                <Tooltip formatter={(v) => fRupiah(Number(v))} />
                <Area type="monotone" dataKey="total" name="Penjualan" stroke="#d98f20" strokeWidth={2.5} fill="url(#gJual)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Kartu>

        <Kartu className="lg:col-span-2">
          <div className="mb-3 flex items-center gap-2 font-bold text-navy-900">
            <CreditCard size={18} className="text-gold-600" /> Metode pembayaran
          </div>
          {!p ? (
            <Kerangka className="h-56" />
          ) : p.metode_bayar.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted">Belum ada pembayaran.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <ResponsiveContainer width={160} height={160}>
                <PieChart>
                  <Pie data={p.metode_bayar.map((m) => ({ nama: m.nama, total: num(m.total) }))} dataKey="total" nameKey="nama" innerRadius={42} outerRadius={75}>
                    {p.metode_bayar.map((_, i) => (
                      <Cell key={i} fill={warna[i % warna.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => fRupiah(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="space-y-1.5 text-sm">
                {p.metode_bayar.map((m, i) => (
                  <li key={m.metode_bayar_id} className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ background: warna[i % warna.length] }} />
                    {m.nama} <b>{fPersen(m.persen)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Kartu>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Kartu>
          <h2 className="mb-3 font-bold text-navy-900">Produk terlaris</h2>
          {terlaris.isLoading && <Kerangka className="h-40" />}
          {terlaris.data && terlaris.data.length === 0 && <p className="py-8 text-center text-sm text-muted">Belum ada penjualan.</p>}
          {terlaris.data && terlaris.data.length > 0 && (
            <ol className="space-y-2.5">
              {terlaris.data.map((t, i) => {
                const maks = num(terlaris.data[0].total) || 1
                return (
                  <li key={t.produk_id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate">
                        <b className="mr-2 text-gold-600">{i + 1}</b>
                        {t.nama_produk}
                      </span>
                      <span className="shrink-0 text-muted">
                        {num(t.qty)} terjual · <b className="text-ink">{fRupiah(t.total)}</b>
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-navy-100">
                      <div className="h-full rounded-full bg-gold-500" style={{ width: `${(num(t.total) / maks) * 100}%` }} />
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </Kartu>

        <div className="space-y-4">
          <Kartu>
            <div className="mb-3 flex items-center gap-2 font-bold text-navy-900">
              <Clock size={18} className="text-gold-600" /> Jam ramai
            </div>
            {!p ? (
              <Kerangka className="h-32" />
            ) : p.jam_ramai.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">Belum ada data.</p>
            ) : (
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={p.jam_ramai.map((j) => ({ nama: `${String(j.jam).padStart(2, '0')}.00`, total: num(j.total) }))}>
                  <XAxis dataKey="nama" tickLine={false} axisLine={false} fontSize={11} interval="preserveStartEnd" />
                  <Tooltip formatter={(v) => fRupiah(Number(v))} cursor={{ fill: '#e8eef8' }} />
                  <Bar dataKey="total" name="Penjualan" fill="#061a40" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Kartu>

          <Kartu className="flex items-center gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gold-100 text-gold-600">
              <AlertCircle size={22} />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-muted">Piutang pelanggan (kasbon)</p>
              {piutang.isLoading ? (
                <Kerangka className="mt-1 h-6 w-32" />
              ) : piutang.data ? (
                <>
                  <p className="text-xl font-bold text-navy-900">{fRupiah(piutang.data.total_piutang)}</p>
                  <p className="text-xs text-muted">
                    {piutang.data.jumlah_pelanggan} pelanggan
                    {piutang.data.jumlah_lewat_jatuh_tempo > 0 && ` · ${piutang.data.jumlah_lewat_jatuh_tempo} lewat jatuh tempo`}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted">Tidak tersedia.</p>
              )}
            </div>
          </Kartu>
        </div>
      </div>
    </div>
  )
}
