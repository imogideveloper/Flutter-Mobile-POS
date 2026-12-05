const tanggal = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const tanggalPendek = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' })
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const angka = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 })

export const num = (v: string | number | null | undefined) => (v === null || v === undefined ? 0 : Number(v))
export const fRupiah = (v?: string | number | null) => rupiah.format(num(v))
export const fAngka = (v?: string | number | null) => angka.format(num(v))
export const fTanggal = (iso?: string | null) => (iso ? tanggal.format(new Date(iso)) : '-')
export const fTanggalPendek = (iso: string) => tanggalPendek.format(new Date(iso))
export const fPersen = (v?: string | number | null) => `${angka.format(num(v))}%`

export type Rentang = 'hari-ini' | '7-hari' | '30-hari' | 'bulan-ini' | 'bulan-lalu'

export const daftarRentang: { kode: Rentang; label: string }[] = [
  { kode: 'hari-ini', label: 'Hari ini' },
  { kode: '7-hari', label: '7 hari' },
  { kode: '30-hari', label: '30 hari' },
  { kode: 'bulan-ini', label: 'Bulan ini' },
  { kode: 'bulan-lalu', label: 'Bulan lalu' },
]

const awalHari = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** Batas [dari, sampai) menurut jam komputer pengguna, dalam ISO dengan zona waktu. */
export function batasRentang(kode: Rentang, sekarang = new Date()): { dari: Date; sampai: Date } {
  const hari = awalHari(sekarang)
  const besok = new Date(hari.getFullYear(), hari.getMonth(), hari.getDate() + 1)
  switch (kode) {
    case 'hari-ini':
      return { dari: hari, sampai: besok }
    case '7-hari':
      return { dari: new Date(hari.getFullYear(), hari.getMonth(), hari.getDate() - 6), sampai: besok }
    case '30-hari':
      return { dari: new Date(hari.getFullYear(), hari.getMonth(), hari.getDate() - 29), sampai: besok }
    case 'bulan-ini':
      return { dari: new Date(hari.getFullYear(), hari.getMonth(), 1), sampai: besok }
    case 'bulan-lalu':
      return { dari: new Date(hari.getFullYear(), hari.getMonth() - 1, 1), sampai: new Date(hari.getFullYear(), hari.getMonth(), 1) }
  }
}

/** Selisih zona waktu pengguna dalam menit ke timur UTC (WIB = 420), sesuai parameter `tz_menit` server. */
export const tzMenit = () => -new Date().getTimezoneOffset()

export function unduhCsv(nama: string, baris: (string | number)[][]) {
  const isi = baris.map((b) => b.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob(['﻿' + isi], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  a.click()
  URL.revokeObjectURL(url)
}

const tanggalJam = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const fTanggalJam = (iso?: string | null) => (iso ? tanggalJam.format(new Date(iso)) : '-')
