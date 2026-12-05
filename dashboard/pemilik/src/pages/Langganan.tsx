import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Dialog, Galat, KepalaHalaman, Kartu, Kerangka, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fRupiah, fTanggal, num } from '../lib/format'
import type { CheckoutQris, LanggananSaya, PaketLangganan } from '../types'

const batas = (n: number | null) => (n === null ? 'Tanpa batas' : String(n))

function Pemakaian({ label, dipakai, maks }: { label: string; dipakai: number; maks: number | null }) {
  const persen = maks ? Math.min(100, (dipakai / maks) * 100) : 0
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-muted">{label}</span>
        <span className="font-semibold">
          {dipakai} / {maks ?? '∞'}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-navy-100">
        <div className={`h-full rounded-full ${persen >= 90 ? 'bg-bad-fg' : 'bg-gold-500'}`} style={{ width: `${maks ? persen : 8}%` }} />
      </div>
    </div>
  )
}

/** Bayar paket dengan QRIS: tampilkan kode, lalu cek status tiap beberapa detik sampai lunas. */
function BayarQris({ paket, periode, tutup }: { paket: PaketLangganan; periode: 'bulanan' | 'tahunan'; tutup: () => void }) {
  const qc = useQueryClient()
  const [lunas, setLunas] = useState(false)
  const buat = useMutation({
    mutationFn: () =>
      api<CheckoutQris>('/langganan/checkout-upgrade/qris', { method: 'POST', body: { paket_tujuan_id: paket.id, jumlah_outlet: 1, periode } }),
    onError: (e: Error) => toast.error(e.message),
  })
  const mulai = buat.mutate
  useEffect(() => {
    mulai()
  }, [mulai])

  const id = buat.data?.id
  useEffect(() => {
    if (!id || lunas) return
    const t = setInterval(async () => {
      try {
        const s = await api<{ status: string }>(`/langganan/checkout-upgrade/${id}/status`)
        if (s.status === 'selesai') {
          setLunas(true)
          toast.success('Pembayaran diterima. Paket Anda sudah aktif.')
          qc.invalidateQueries({ queryKey: ['langganan-saya'] })
        } else if (s.status === 'batal') {
          toast.error('Pembayaran dibatalkan atau kedaluwarsa. Coba lagi.')
          tutup()
        }
      } catch {
        /* coba lagi pada putaran berikutnya */
      }
    }, 4000)
    return () => clearInterval(t)
  }, [id, lunas, qc, tutup])

  return (
    <Dialog buka tutup={tutup} judul={`Bayar paket ${paket.nama}`} isi={`Pindai kode QRIS dengan aplikasi bank atau e-wallet. Periode ${periode}.`}>
      {buat.isPending && <Kerangka className="mx-auto size-56" />}
      {buat.error && <Galat pesan={buat.error.message} ulangi={() => buat.mutate()} />}
      {buat.data && !lunas && (
        <div className="text-center">
          <div className="mx-auto inline-block rounded-2xl border border-line bg-white p-4">
            <QRCodeSVG value={buat.data.qr_string} size={216} />
          </div>
          <p className="mt-3 text-2xl font-bold text-navy-900">{fRupiah(buat.data.jumlah_bayar)}</p>
          <p className="mt-1 text-sm text-muted">Menunggu pembayaran. Halaman ini memeriksa otomatis.</p>
        </div>
      )}
      {lunas && (
        <div className="py-6 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-ok-bg text-ok-fg">
            <Check size={28} />
          </span>
          <p className="mt-3 font-bold text-navy-900">Pembayaran diterima</p>
          <p className="text-sm text-muted">Paket {paket.nama} sudah aktif.</p>
        </div>
      )}
      <div className="mt-5 flex justify-end">
        <Tombol varian={lunas ? 'utama' : 'garis'} onClick={tutup}>
          {lunas ? 'Selesai' : 'Tutup'}
        </Tombol>
      </div>
    </Dialog>
  )
}

export function Langganan() {
  const { boleh } = useAuth()
  const [periode, setPeriode] = useState<'bulanan' | 'tahunan'>('bulanan')
  const [bayar, setBayar] = useState<PaketLangganan | null>(null)
  const saya = useQuery({ queryKey: ['langganan-saya'], queryFn: () => api<LanggananSaya>('/langganan/saya') })
  const paket = useQuery({ queryKey: ['paket-langganan'], queryFn: () => api<PaketLangganan[]>('/paket') })
  const bolehBayar = boleh('pengaturan.kelola')
  const s = saya.data
  const adaTahunan = paket.data?.some((p) => p.harga_tahunan !== null && num(p.harga_tahunan) > 0)

  return (
    <div className="muncul space-y-6">
      <KepalaHalaman judul="Paket langganan" isi="Paket yang dipakai usaha Anda dan pilihan untuk meningkatkannya." />

      {saya.isLoading && <Kerangka className="h-40" />}
      {saya.error && <Galat pesan={saya.error.message} ulangi={() => saya.refetch()} />}
      {s && (
        <Kartu className="grid gap-6 lg:grid-cols-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-navy-900">{s.paket_efektif_nama ?? s.paket_nama}</h2>
              <Lencana nada={s.status === 'aktif' ? 'ok' : 'peringatan'}>{s.status}</Lencana>
            </div>
            {s.trial_aktif && (
              <p className="mt-1 text-sm text-warn-fg">
                Masa trial sampai {fTanggal(s.trial_berakhir)} ({s.trial_hari_tersisa} hari lagi). Semua fitur terbuka selama trial.
              </p>
            )}
            <p className="mt-1 text-sm text-muted">
              Paket tercatat: {s.paket_nama}
              {s.berakhir ? ` · berakhir ${fTanggal(s.berakhir)}` : ' · tanpa batas waktu'}
            </p>
          </div>
          <div className="space-y-3">
            <Pemakaian label="Outlet" dipakai={s.pemakaian.outlet} maks={paket.data?.find((p) => p.id === s.paket_id)?.maks_outlet ?? null} />
            <Pemakaian label="Pengguna" dipakai={s.pemakaian.pengguna} maks={paket.data?.find((p) => p.id === s.paket_id)?.maks_pengguna ?? null} />
            <Pemakaian label="Produk" dipakai={s.pemakaian.produk} maks={paket.data?.find((p) => p.id === s.paket_id)?.maks_produk ?? null} />
          </div>
        </Kartu>
      )}

      <div className="flex items-center justify-between">
        <h2 className="font-bold text-navy-900">Pilihan paket</h2>
        {adaTahunan && (
          <div role="group" aria-label="Periode" className="flex gap-1 rounded-full border border-line bg-white p-1">
            {(['bulanan', 'tahunan'] as const).map((p) => (
              <button
                key={p}
                aria-pressed={periode === p}
                onClick={() => setPeriode(p)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ${periode === p ? 'bg-navy-900 text-white' : 'text-muted hover:bg-navy-100'}`}
              >
                {p === 'bulanan' ? 'Bulanan' : 'Tahunan'}
              </button>
            ))}
          </div>
        )}
      </div>
      {paket.isLoading && <Kerangka className="h-48" />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {paket.data?.map((p) => {
          const sekarang = p.id === s?.paket_id
          const harga = periode === 'tahunan' && p.harga_tahunan !== null ? num(p.harga_tahunan) : num(p.harga_bulanan)
          const lebihTinggi = s ? p.urutan > (paket.data?.find((x) => x.id === s.paket_id)?.urutan ?? 0) : false
          return (
            <Kartu key={p.id} className={sekarang ? 'border-gold-500 ring-2 ring-gold-500/30' : ''}>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-navy-900">{p.nama}</h3>
                {sekarang && <Lencana nada="ok">Paket Anda</Lencana>}
              </div>
              <p className="mt-3 text-2xl font-bold text-navy-900">
                {harga === 0 ? 'Gratis' : fRupiah(harga)}
                {harga > 0 && <span className="text-sm font-medium text-muted"> / {periode === 'tahunan' ? 'tahun' : 'bulan'}</span>}
              </p>
              <p className="mt-2 text-xs text-muted">
                Outlet {batas(p.maks_outlet)} · Pengguna {batas(p.maks_pengguna)} · Produk {batas(p.maks_produk)}
              </p>
              <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-sm">
                {p.kode_fitur.slice(0, 40).map((k) => (
                  <li key={k} className="flex items-start gap-2">
                    <Check size={14} className="mt-0.5 shrink-0 text-ok-fg" />
                    {p.nama_fitur[k] ?? k}
                  </li>
                ))}
              </ul>
              {lebihTinggi && num(p.harga_bulanan) > 0 && (
                <Tombol className="mt-4 w-full" disabled={!bolehBayar} onClick={() => setBayar(p)}>
                  Pilih paket ini
                </Tombol>
              )}
            </Kartu>
          )
        })}
      </div>
      {!bolehBayar && <p className="text-sm text-muted">Hanya pemilik yang bisa mengganti paket.</p>}
      {bayar && <BayarQris paket={bayar} periode={periode} tutup={() => setBayar(null)} />}
    </div>
  )
}
