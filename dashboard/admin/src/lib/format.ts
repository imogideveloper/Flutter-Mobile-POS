const tanggal = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const tanggalJam = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export const fTanggal = (iso?: string | null) => (iso ? tanggal.format(new Date(iso)) : '-')
export const fTanggalJam = (iso?: string | null) => (iso ? tanggalJam.format(new Date(iso)) : '-')

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
export const fRupiah = (n?: number | null) => (n === null || n === undefined ? '-' : rupiah.format(n))

const bulanPendek = new Intl.DateTimeFormat('id-ID', { month: 'short' })
/** "2026-12" menjadi "Des". */
export const fBulan = (kunci: string) => {
  const [t, b] = kunci.split('-').map(Number)
  return bulanPendek.format(new Date(t, b - 1, 1))
}

/** Kalimat singkat untuk kode aksi di jejak audit. */
const labelAksi: Record<string, string> = {
  admin_buat_akun: 'Membuat akun admin',
  admin_ubah_akun: 'Mengubah akun admin',
  admin_hapus_akun: 'Menghapus akun admin',
  admin_ganti_password: 'Mengganti password',
  admin_buat_usaha: 'Membuat usaha',
  admin_ubah_usaha: 'Mengubah data usaha',
  admin_blokir_usaha: 'Memblokir usaha',
  admin_buka_blokir: 'Membuka blokir usaha',
  admin_hapus_usaha: 'Menghapus usaha',
  admin_tambah_pengguna: 'Menambah pengguna',
  admin_ubah_pengguna: 'Mengubah pengguna',
  admin_hapus_pengguna: 'Menghapus pengguna',
  admin_reset_pin: 'Reset PIN',
  admin_aktifkan_pengguna: 'Mengaktifkan pengguna',
  admin_keluarkan_perangkat: 'Mengeluarkan perangkat',
  admin_tambah_outlet: 'Menambah outlet',
  admin_ubah_outlet: 'Mengubah outlet',
  admin_buat_paket: 'Membuat paket',
  admin_ubah_paket: 'Mengubah paket',
  admin_hapus_paket: 'Menghapus paket',
  admin_atur_fitur_paket: 'Mengatur fitur paket',
  admin_aktivasi_langganan: 'Mengaktifkan langganan',
  admin_ubah_langganan: 'Mengubah langganan',
  admin_cek_pembayaran: 'Mengecek pembayaran',
  xendit_pembayaran_lunas: 'Pembayaran lunas',
}
export const fAksi = (kode: string) => labelAksi[kode] ?? kode.replace(/^admin_/, '').replace(/_/g, ' ')
export const daftarAksiAdmin = Object.entries(labelAksi).map(([kode, label]) => ({ kode, label }))
