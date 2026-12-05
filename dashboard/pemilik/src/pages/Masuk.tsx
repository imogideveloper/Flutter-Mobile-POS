import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Isian, Tombol } from '../components/ui'
import { useAuth } from '../lib/auth'

const JEDA_KIRIM_ULANG = 45

export function Masuk() {
  const { sesi, mintaKode, masuk } = useAuth()
  const navigate = useNavigate()
  const lokasi = useLocation()
  const tujuan = (lokasi.state as { dari?: string } | null)?.dari ?? '/'
  const [nomor, setNomor] = useState('')
  const [kode, setKode] = useState('')
  const [tahap, setTahap] = useState<'nomor' | 'kode'>('nomor')
  const [galat, setGalat] = useState('')
  const [proses, setProses] = useState(false)
  const [jeda, setJeda] = useState(0)

  useEffect(() => {
    if (jeda <= 0) return
    const t = setTimeout(() => setJeda(jeda - 1), 1000)
    return () => clearTimeout(t)
  }, [jeda])

  if (sesi) return <Navigate to={tujuan} replace />

  async function kirimKode(e?: FormEvent) {
    e?.preventDefault()
    const digit = nomor.replace(/\D/g, '')
    if (digit.length < 8) {
      setGalat('Masukkan nomor HP yang valid.')
      return
    }
    setGalat('')
    setProses(true)
    try {
      await mintaKode(digit)
      setTahap('kode')
      setKode('')
      setJeda(JEDA_KIRIM_ULANG)
    } catch (err) {
      setGalat(err instanceof Error ? err.message : 'Gagal mengirim kode.')
    } finally {
      setProses(false)
    }
  }

  async function verifikasi(e: FormEvent) {
    e.preventDefault()
    if (kode.length !== 6) {
      setGalat('Kode terdiri dari 6 angka.')
      return
    }
    setGalat('')
    setProses(true)
    try {
      await masuk(nomor.replace(/\D/g, ''), kode)
      navigate(tujuan, { replace: true })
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
          <h1 className="max-w-md text-4xl leading-tight font-bold">Pantau penjualan usaha Anda dari layar yang lebih lega.</h1>
          <p className="mt-4 max-w-md text-[#b5c6e6]">
            Lihat penjualan, produk terlaris, dan karyawan kapan saja, tanpa membuka aplikasi kasir.
          </p>
        </div>
        <p className="relative text-xs text-[#b5c6e6]">Untuk pemilik dan manajer</p>
      </div>

      <div className="flex items-center justify-center p-6">
        {tahap === 'nomor' ? (
          <form onSubmit={kirimKode} className="muncul w-full max-w-sm space-y-5" noValidate>
            <div>
              <h2 className="text-2xl font-bold text-navy-900">Masuk</h2>
              <p className="mt-1 text-sm text-muted">Kami kirim kode ke WhatsApp nomor yang terdaftar di usaha Anda.</p>
            </div>
            <Isian label="Nomor HP" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812..." value={nomor} onChange={(e) => setNomor(e.target.value)} autoFocus />
            {galat && (
              <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad-fg">
                {galat}
              </p>
            )}
            <Tombol type="submit" disabled={proses} className="w-full">
              {proses ? 'Mengirim...' : 'Kirim kode'}
            </Tombol>
          </form>
        ) : (
          <form onSubmit={verifikasi} className="muncul w-full max-w-sm space-y-5" noValidate>
            <div>
              <h2 className="text-2xl font-bold text-navy-900">Masukkan kode</h2>
              <p className="mt-1 text-sm text-muted">Kode 6 angka dikirim ke {nomor}. Berlaku 5 menit.</p>
            </div>
            <Isian
              label="Kode"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={kode}
              onChange={(e) => setKode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="text-center text-2xl tracking-[0.4em]"
              autoFocus
            />
            {galat && (
              <p role="alert" className="rounded-xl bg-bad-bg px-3.5 py-2.5 text-sm text-bad-fg">
                {galat}
              </p>
            )}
            <Tombol type="submit" disabled={proses || kode.length !== 6} className="w-full">
              {proses ? 'Memeriksa...' : 'Masuk'}
            </Tombol>
            <div className="flex items-center justify-between text-sm">
              <button type="button" className="text-navy-700 hover:underline" onClick={() => { setTahap('nomor'); setGalat('') }}>
                Ganti nomor
              </button>
              <button type="button" disabled={jeda > 0 || proses} className="text-navy-700 hover:underline disabled:text-faint disabled:no-underline" onClick={() => kirimKode()}>
                {jeda > 0 ? `Kirim ulang (${jeda})` : 'Kirim ulang kode'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
