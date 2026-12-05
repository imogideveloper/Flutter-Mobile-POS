// Bentuk data dari API usaha (token pemilik). Angka uang dikirim server sebagai teks desimal.

export type Sesi = {
  toko: { id: string; nama: string; jenis_usaha: string | null }
  pengguna: { id: string; nama: string; peran: string | null }
  izin: string[]
  outlet: { id: string; kode: string; nama: string }[]
}

export type Desimal = string | number

export type MetodeBayarPersen = { metode_bayar_id: string; nama: string; total: Desimal; persen: Desimal }

export type RingkasanPenjualan = {
  penjualan_bersih: Desimal
  penjualan_kotor: Desimal
  diskon: Desimal
  service_charge: Desimal
  pajak: Desimal
  total_penerimaan: Desimal
  kas_diterima: Desimal
  laba_kotor: Desimal
  jumlah_transaksi: number
  rata_rata: Desimal
  jam_ramai: { jam: number; total: Desimal }[]
  metode_bayar: MetodeBayarPersen[]
  penjualan_harian: { tanggal: string; total: Desimal }[]
  omzet_produk: { nama: string; omzet: Desimal }[]
  omzet_kategori: { nama: string; omzet: Desimal }[]
  margin_produk: { nama_produk: string; qty: Desimal; omzet: Desimal; hpp: Desimal }[]
}

export type ProdukTerlaris = { produk_id: string; nama_produk: string; qty: Desimal; total: Desimal }

export type Piutang = {
  total_piutang: Desimal
  jumlah_pelanggan: number
  jumlah_lewat_jatuh_tempo: number
}

export type Karyawan = {
  id: string
  nama: string
  email: string | null
  no_hp: string | null
  aktif: boolean
  role_id: string
  outlet_ids: string[]
}

export type Peran = { id: string; nama: string; is_system: boolean }
