import clsx from 'clsx'
import { BarChart3, CreditCard, Home, Landmark, LogOut, Menu, Package, Receipt, Trophy, Users, X, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { daftarRentang } from '../lib/format'
import { useFilter } from '../lib/filter'

const menu: { ke: string; label: string; ikon: LucideIcon; ujung?: boolean; izin?: string }[] = [
  { ke: '/', label: 'Beranda', ikon: Home, ujung: true },
  { ke: '/penjualan', label: 'Penjualan', ikon: BarChart3 },
  { ke: '/riwayat', label: 'Riwayat transaksi', ikon: Receipt },
  { ke: '/terlaris', label: 'Produk terlaris', ikon: Trophy },
  { ke: '/produk', label: 'Produk', ikon: Package, izin: 'produk.kelola' },
  { ke: '/keuangan', label: 'Keuangan', ikon: Landmark, izin: 'laporan.keuangan' },
  { ke: '/karyawan', label: 'Karyawan', ikon: Users },
  { ke: '/langganan', label: 'Paket langganan', ikon: CreditCard },
]

export function Layout() {
  const { sesi, keluar, boleh } = useAuth()
  const { rentang, setRentang, outletId, setOutletId } = useFilter()
  const [terbuka, setTerbuka] = useState(false)
  // Periode dan outlet hanya berlaku untuk laporan, bukan untuk daftar karyawan atau paket.
  const { pathname } = useLocation()
  const tampilFilter = ['/', '/penjualan', '/riwayat', '/terlaris', '/keuangan'].includes(pathname)

  return (
    <div className="min-h-full lg:flex">
      <div className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5 font-bold">
          <img src="/logo.png" alt="" className="size-8 rounded-lg bg-white p-0.5" />
          {sesi?.toko.nama}
        </div>
        <button aria-label={terbuka ? 'Tutup menu' : 'Buka menu'} onClick={() => setTerbuka(!terbuka)}>
          {terbuka ? <X /> : <Menu />}
        </button>
      </div>

      <aside
        className={clsx(
          'flex-col bg-navy-900 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0',
          terbuka ? 'flex' : 'hidden',
        )}
      >
        <div className="hidden items-center gap-3 px-6 py-6 lg:flex">
          <img src="/logo.png" alt="" className="size-10 rounded-xl bg-white p-1" />
          <div className="min-w-0">
            <p className="truncate leading-tight font-bold">{sesi?.toko.nama}</p>
            <p className="text-xs text-[#b5c6e6]">imogi POS</p>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-2">
          {menu.filter((m) => !m.izin || boleh(m.izin)).map(({ ke, label, ikon: Ikon, ujung }) => (
            <NavLink
              key={ke}
              to={ke}
              end={ujung}
              onClick={() => setTerbuka(false)}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
                  isActive ? 'bg-gold-500 text-[#412402]' : 'text-[#b5c6e6] hover:bg-white/10 hover:text-white',
                )
              }
            >
              <Ikon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <p className="truncate text-sm font-semibold">{sesi?.pengguna.nama}</p>
          <p className="truncate text-xs text-[#b5c6e6]">{sesi?.pengguna.peran}</p>
          <button
            onClick={keluar}
            className="mt-2 flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-[#b5c6e6] hover:bg-white/10 hover:text-white"
          >
            <LogOut size={14} /> Keluar
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          {tampilFilter && (
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <div role="group" aria-label="Periode" className="flex flex-wrap gap-1.5 rounded-full border border-line bg-white p-1 shadow-card">
              {daftarRentang.map((r) => (
                <button
                  key={r.kode}
                  onClick={() => setRentang(r.kode)}
                  aria-pressed={rentang === r.kode}
                  className={clsx(
                    'rounded-full px-3.5 py-1.5 text-sm font-medium transition',
                    rentang === r.kode ? 'bg-navy-900 text-white' : 'text-muted hover:bg-navy-100',
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
            {(sesi?.outlet.length ?? 0) > 1 && (
              <select
                aria-label="Outlet"
                value={outletId}
                onChange={(e) => setOutletId(e.target.value)}
                className="rounded-full border border-line bg-white px-4 py-2 text-sm shadow-card"
              >
                <option value="">Semua outlet</option>
                {sesi?.outlet.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nama}
                  </option>
                ))}
              </select>
            )}
          </div>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  )
}
