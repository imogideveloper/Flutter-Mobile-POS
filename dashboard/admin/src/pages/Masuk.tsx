import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Isian, Tombol } from '../components/ui'
import { useAuth } from '../lib/auth'

export function Masuk() {
  const { sesi, masuk } = useAuth()
  const navigate = useNavigate()
  const lokasi = useLocation()
  const [email, setEmail] = useState('')
  const [sandi, setSandi] = useState('')
  const [galat, setGalat] = useState('')
  const [proses, setProses] = useState(false)

  if (sesi) return <Navigate to={(lokasi.state as { dari?: string } | null)?.dari ?? '/'} replace />

  async function kirim(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !sandi) {
      setGalat('Isi email dan kata sandi.')
      return
    }
    setGalat('')
    setProses(true)
    try {
      await masuk(email, sandi)
      navigate((lokasi.state as { dari?: string } | null)?.dari ?? '/', { replace: true })
    } catch (err) {
      setGalat(err instanceof Error ? err.message : 'Gagal masuk.')
    } finally {
      setProses(false)
    }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-navy-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-gold-500/15" />
        <div className="absolute -bottom-32 -left-16 size-96 rounded-full bg-navy-700/40" />
        <div className="relative flex items-center gap-3">
          <img src="/logo.png" alt="" className="size-11 rounded-xl bg-white p-1" />
          <span className="text-lg font-bold">imogi POS</span>
        </div>
        <div className="relative">
          <h1 className="max-w-md text-4xl leading-tight font-bold">
            Satu tempat untuk mengelola semua usaha di imogi POS.
          </h1>
          <p className="mt-4 max-w-md text-[#b5c6e6]">
            Pantau usaha, atur langganan, dan bantu pengguna tanpa harus membuka aplikasi kasir.
          </p>
        </div>
        <p className="relative text-xs text-[#b5c6e6]">Khusus tim imogi</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={kirim} className="muncul w-full max-w-sm space-y-5" noValidate>
          <div>
            <h2 className="text-2xl font-bold text-navy-900">Masuk admin</h2>
            <p className="mt-1 text-sm text-muted">Gunakan akun administrator Anda.</p>
          </div>
          <Isian
            label="Email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
          <Isian
            label="Kata sandi"
            type="password"
            autoComplete="current-password"
            value={sandi}
            onChange={(e) => setSandi(e.target.value)}
          />
          {galat && (
            <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad-fg">
              {galat}
            </p>
          )}
          <Tombol type="submit" disabled={proses} className="w-full">
            {proses ? 'Memeriksa...' : 'Masuk'}
          </Tombol>
        </form>
      </div>
    </div>
  )
}
