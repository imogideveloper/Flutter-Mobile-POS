import clsx from 'clsx'
import {
  Building2,
  CreditCard,
  History,
  Megaphone,
  Activity,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Settings,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Lencana } from './ui'

type Butir = { ke: string; label: string; ikon: LucideIcon; ujung?: boolean; izin?: string }

const kelompok: { judul: string; butir: Butir[] }[] = [
  { judul: 'Utama', butir: [{ ke: '/', label: 'Ringkasan', ikon: LayoutDashboard, ujung: true }] },
  { judul: 'Pelanggan', butir: [{ ke: '/usaha', label: 'Usaha', ikon: Building2 }] },
  {
    judul: 'Langganan',
    butir: [
      { ke: '/paket', label: 'Paket', ikon: Package },
      { ke: '/langganan', label: 'Langganan', ikon: CreditCard },
      { ke: '/pembayaran', label: 'Pembayaran', ikon: ReceiptText },
    ],
  },
  {
    judul: 'Operasional',
    butir: [
      { ke: '/sinkron', label: 'Kesehatan sinkron', ikon: Activity },
      { ke: '/pengumuman', label: 'Pengumuman', ikon: Megaphone },
    ],
  },
  {
    judul: 'Sistem',
    butir: [
      { ke: '/audit', label: 'Jejak audit', ikon: History, izin: 'audit.lihat' },
      { ke: '/akun-admin', label: 'Akun admin', ikon: ShieldCheck, izin: 'admin.kelola' },
      { ke: '/pengaturan', label: 'Pengaturan', ikon: Settings },
    ],
  },
]

const labelPeran: Record<string, string> = { superadmin: 'Superadmin', dukungan: 'Dukungan', pembaca: 'Pembaca' }

export function Layout() {
  const { sesi, keluar, boleh } = useAuth()
  const [terbuka, setTerbuka] = useState(false)

  return (
    <div className="min-h-full lg:flex">
      <div className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5 font-bold">
          <img src="/logo.png" alt="" className="size-8 rounded-lg bg-white p-0.5" />
          imogi admin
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
          <div>
            <p className="leading-tight font-bold">imogi POS</p>
            <p className="text-xs text-[#b5c6e6]">Pusat kendali admin</p>
          </div>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
          {kelompok.map((k) => {
            const butir = k.butir.filter((b) => !b.izin || boleh(b.izin))
            if (butir.length === 0) return null
            return (
              <div key={k.judul}>
                <p className="mb-1 px-3.5 text-[11px] font-semibold tracking-wider text-[#7f95bd] uppercase">{k.judul}</p>
                <div className="space-y-1">
                  {butir.map(({ ke, label, ikon: Ikon, ujung }) => (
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
                </div>
              </div>
            )
          })}
        </nav>
        <div className="border-t border-white/10 p-4">
          <p className="truncate text-sm font-semibold">{sesi?.nama}</p>
          <p className="truncate text-xs text-[#b5c6e6]">{sesi?.email}</p>
          <div className="mt-2 flex items-center justify-between">
            <Lencana nada="info">{labelPeran[sesi?.peran ?? ''] ?? sesi?.peran}</Lencana>
            <button
              onClick={keluar}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-[#b5c6e6] hover:bg-white/10 hover:text-white"
            >
              <LogOut size={14} /> Keluar
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
