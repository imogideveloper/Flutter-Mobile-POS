import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CircleDollarSign, Clock, CreditCard, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Galat, Kartu, KartuAngka, Kerangka, Lencana } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fAksi, fBulan, fRupiah, fTanggalJam } from '../lib/format'
import type { Perhatian, Ringkasan as TRingkasan, Statistik } from '../types'

const warna = ['#061a40', '#f2a93b', '#1e3a7b', '#d98f20', '#5ab89a', '#9aa3b5', '#b42318']

const labelPerhatian: Record<Perhatian['alasan'], { nada: 'bahaya' | 'peringatan' | 'info'; teks: string }> = {
  diblokir: { nada: 'bahaya', teks: 'Diblokir' },
  bayar_menunggu: { nada: 'peringatan', teks: 'Menunggu bayar' },
  trial_berakhir: { nada: 'peringatan', teks: 'Trial' },
  belum_sinkron: { nada: 'info', teks: 'Belum sinkron' },
  lama_tidak_sinkron: { nada: 'info', teks: 'Lama tidak sinkron' },
}

function sapaan() {
  const jam = new Date().getHours()
  return jam < 11 ? 'Selamat pagi' : jam < 15 ? 'Selamat siang' : jam < 19 ? 'Selamat sore' : 'Selamat malam'
}

export function Ringkasan() {
  const { sesi } = useAuth()
  const ringkasan = useQuery({ queryKey: ['ringkasan'], queryFn: () => api<TRingkasan>('/admin/dashboard/ringkasan') })
  const statistik = useQuery({ queryKey: ['statistik'], queryFn: () => api<Statistik>('/admin/dashboard/statistik') })
  const r = ringkasan.data
  const s = statistik.data
  const tanggal = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

  return (
    <div className="muncul space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-navy-900 px-7 py-7 text-white shadow-card">
        <div className="absolute -top-16 -right-10 size-56 rounded-full bg-gold-500/20" />
        <div className="absolute -bottom-20 right-40 size-48 rounded-full bg-navy-700/50" />
        <p className="relative text-sm text-[#b5c6e6]">{tanggal}</p>
        <h1 className="relative mt-1 text-2xl font-bold">
          {sapaan()}, {sesi?.nama}
        </h1>
        <p className="relative mt-1 max-w-xl text-sm text-[#b5c6e6]">
          {s
            ? s.perhatian.length > 0
              ? `Ada ${s.perhatian.length} hal yang perlu diperhatikan hari ini.`
              : 'Semua usaha berjalan baik. Tidak ada yang perlu ditindaklanjuti.'
            : 'Memuat ringkasan terbaru...'}
        </p>
      </div>

      {(ringkasan.error || statistik.error) && (
        <Galat
          pesan={(ringkasan.error ?? statistik.error)!.message}
          ulangi={() => {
            ringkasan.refetch()
            statistik.refetch()
          }}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {!r || !s ? (
          [0, 1, 2, 3, 4].map((i) => <Kerangka key={i} className="h-28" />)
        ) : (
          <>
            <KartuAngka label="Total usaha" nilai={r.total_usaha} catatan={`${r.usaha_baru_30_hari} baru dalam 30 hari`} />
            <KartuAngka label="Total pengguna" nilai={r.total_pengguna} />
            <KartuAngka label="Pendapatan langganan" nilai={fRupiah(s.pendapatan_total)} catatan="Semua pembayaran lunas" />
            <KartuAngka label="Menunggu bayar" nilai={s.pembayaran_menunggu} catatan="Permintaan paket belum lunas" />
            <KartuAngka
              label="Usaha dalam trial"
              nilai={r.trial.aktif_diatur ? r.trial.usaha_dalam_trial : '-'}
              catatan={r.trial.aktif_diatur ? `${r.trial.usaha_hampir_berakhir} hampir berakhir` : 'Trial belum diatur'}
            />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Kartu className="lg:col-span-3">
          <div className="mb-3 flex items-center gap-2 font-bold text-navy-900">
            <TrendingUp size={18} className="text-gold-600" /> Usaha baru per bulan
          </div>
          {!s ? (
            <Kerangka className="h-56" />
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={s.usaha_per_bulan.map((b) => ({ ...b, nama: fBulan(b.bulan) }))}>
                <defs>
                  <linearGradient id="gUsaha" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f2a93b" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#f2a93b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e7ee" />
                <XAxis dataKey="nama" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
                <Tooltip />
                <Area type="monotone" dataKey="jumlah" name="Usaha baru" stroke="#d98f20" strokeWidth={2.5} fill="url(#gUsaha)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Kartu>

        <Kartu className="lg:col-span-2">
          <div className="mb-3 flex items-center gap-2 font-bold text-navy-900">
            <CircleDollarSign size={18} className="text-gold-600" /> Pendapatan 6 bulan
          </div>
          {!s ? (
            <Kerangka className="h-56" />
          ) : s.pendapatan_total === 0 ? (
            <p className="py-16 text-center text-sm text-muted">Belum ada pembayaran lunas.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={s.pendapatan_per_bulan.map((b) => ({ ...b, nama: fBulan(b.bulan) }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e7ee" />
                <XAxis dataKey="nama" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} width={44} tickFormatter={(v) => `${v / 1000}rb`} />
                <Tooltip formatter={(v) => fRupiah(Number(v))} cursor={{ fill: '#e8eef8' }} />
                <Bar dataKey="jumlah" name="Pendapatan" fill="#061a40" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Kartu>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Kartu>
          <div className="mb-3 flex items-center gap-2 font-bold text-navy-900">
            <AlertTriangle size={18} className="text-gold-600" /> Perlu perhatian
          </div>
          {!s ? (
            <Kerangka className="h-40" />
          ) : s.perhatian.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Tidak ada. Semua aman.</p>
          ) : (
            <ul className="divide-y divide-line">
              {s.perhatian.map((p, i) => (
                <li key={`${p.id}-${i}`}>
                  <Link to={`/usaha/${p.id}`} className="flex items-center gap-3 py-2.5 hover:bg-navy-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-navy-900">{p.nama}</p>
                      <p className="truncate text-xs text-muted">{p.keterangan}</p>
                    </div>
                    <Lencana nada={labelPerhatian[p.alasan].nada}>{labelPerhatian[p.alasan].teks}</Lencana>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Kartu>

        <Kartu>
          <div className="mb-3 flex items-center gap-2 font-bold text-navy-900">
            <Clock size={18} className="text-gold-600" /> Aktivitas admin terbaru
          </div>
          {!s ? (
            <Kerangka className="h-40" />
          ) : s.aktivitas.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Belum ada aktivitas.</p>
          ) : (
            <ul className="divide-y divide-line">
              {s.aktivitas.map((a, i) => (
                <li key={i} className="py-2.5">
                  <p className="text-sm">
                    <b>{a.admin_nama ?? 'Sistem'}</b> · {fAksi(a.aksi)}
                    {a.toko_nama && <span className="text-muted"> · {a.toko_nama}</span>}
                  </p>
                  <p className="text-xs text-faint">{fTanggalJam(a.waktu)}</p>
                </li>
              ))}
            </ul>
          )}
        </Kartu>
      </div>

      {r && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Kartu>
            <div className="mb-3 flex items-center gap-2 font-bold text-navy-900">
              <CreditCard size={18} className="text-gold-600" /> Usaha per paket
            </div>
            {r.per_paket.length === 0 ? (
              <p className="text-sm text-muted">Belum ada data.</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={r.per_paket} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e3e7ee" />
                  <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis type="category" dataKey="nama" tickLine={false} axisLine={false} fontSize={12} width={90} />
                  <Tooltip cursor={{ fill: '#e8eef8' }} />
                  <Bar dataKey="jumlah" name="Usaha" fill="#f2a93b" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Kartu>
          <Kartu>
            <h2 className="mb-3 font-bold text-navy-900">Usaha per jenis</h2>
            {r.per_jenis_usaha.filter((j) => j.jumlah > 0).length === 0 ? (
              <p className="text-sm text-muted">Belum ada data.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-4">
                <ResponsiveContainer width={190} height={190}>
                  <PieChart>
                    <Pie data={r.per_jenis_usaha.filter((j) => j.jumlah > 0)} dataKey="jumlah" nameKey="nama" innerRadius={48} outerRadius={85}>
                      {r.per_jenis_usaha.filter((j) => j.jumlah > 0).map((_, i) => (
                        <Cell key={i} fill={warna[i % warna.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <ul className="space-y-1.5 text-sm">
                  {r.per_jenis_usaha.filter((j) => j.jumlah > 0).map((j, i) => (
                    <li key={j.kode} className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: warna[i % warna.length] }} />
                      {j.nama} <b>{j.jumlah}</b>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Kartu>
        </div>
      )}
    </div>
  )
}
