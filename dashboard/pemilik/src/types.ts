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

export type LabaRugi = {
  penjualan_kotor: Desimal
  diskon: Desimal
  penjualan_bersih: Desimal
  hpp: Desimal
  laba_kotor: Desimal
  biaya_operasional: { kategori: string; total: Desimal }[]
  total_biaya_operasional: Desimal
  laba_bersih: Desimal
  belanja_bahan: Desimal
  pajak_dipungut: Desimal
  service_charge: Desimal
  service_charge_dibagikan: Desimal
  jumlah_transaksi: number
}

export type RekapPajak = {
  baris: { nama: string; tipe: 'pajak' | 'service'; persen: Desimal; jumlah_transaksi: number; total: Desimal }[]
  total_pajak: Desimal
  total_service: Desimal
  jumlah_transaksi: number
}

export type LanggananSaya = {
  paket_id: string
  paket_nama: string
  status: string
  periode: string
  jumlah_outlet: number
  mulai: string
  berakhir: string | null
  pemakaian: { outlet: number; pengguna: number; produk: number }
  paket_efektif_nama: string | null
  trial_aktif: boolean
  trial_berakhir: string | null
  trial_hari_tersisa: number | null
}

export type PaketLangganan = {
  id: string
  nama: string
  urutan: number
  harga_bulanan: Desimal
  harga_tahunan: Desimal | null
  maks_outlet: number | null
  maks_pengguna: number | null
  maks_produk: number | null
  kode_fitur: string[]
  nama_fitur: Record<string, string>
}

export type CheckoutQris = { id: string; qr_string: string; jumlah_bayar: Desimal; status: string }

export type Kategori = { id: string; nama: string; warna: string | null; urutan: number }

export type Produk = {
  id: string
  kategori_id: string | null
  sku: string | null
  barcode: string | null
  nama: string
  deskripsi: string | null
  tipe: string
  hpp: Desimal
  harga_jual: Desimal
  aktif: boolean
}

export type Transaksi = {
  id: string
  outlet_id: string
  nomor_struk: string
  tanggal: string
  status: string
  subtotal: Desimal
  total_diskon: Desimal
  total_pajak: Desimal
  total: Desimal
  total_bayar: Desimal
  total_refund: Desimal
  status_bayar: string
  sisa_tagihan: Desimal
  alasan_void: string | null
}

export type Pengumuman = { id: string; judul: string; isi: string; tingkat: 'info' | 'penting' }
