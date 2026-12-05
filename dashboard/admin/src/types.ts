// Bentuk data dari API admin. Nanti diganti tipe yang dibuat otomatis dari /openapi.json.

export type Sesi = {
  token: string
  nama: string
  email: string
  peran: string
  izin: string[]
}

export type ItemJumlah = { kode: string; nama: string; jumlah: number }

export type Ringkasan = {
  total_usaha: number
  usaha_baru_30_hari: number
  total_pengguna: number
  per_paket: ItemJumlah[]
  per_jenis_usaha: ItemJumlah[]
  trial: {
    aktif_diatur: boolean
    durasi_bulan: number
    usaha_dalam_trial: number
    usaha_trial_berakhir: number
    usaha_hampir_berakhir: number
    batas_notifikasi_hari: number
  }
}

export type Usaha = {
  id: string
  nama: string
  jenis_usaha_nama: string | null
  pemilik_nama: string | null
  email: string | null
  no_hp: string | null
  terdaftar: string
  usia_hari: number
  paket: string
  paket_langganan: string
  status_langganan: string
  jumlah_pengguna: number
  jumlah_outlet: number
  terakhir_sync: string | null
  status: 'aktif' | 'diblokir'
}

export type PenggunaUsaha = {
  id: string
  nama: string
  peran: string | null
  no_hp: string | null
  aktif: boolean
  punya_pin: boolean
  role_id: string | null
  email: string | null
  outlet_ids: string[]
}

export type Peran = { id: string; nama: string; is_system: boolean }

export type OutletUsaha = { id: string; kode: string; nama: string; aktif: boolean }

export type DetailUsaha = {
  id: string
  nama: string
  jenis_usaha: string | null
  pemilik_nama: string | null
  email: string | null
  no_hp: string | null
  alamat: string | null
  status: 'aktif' | 'diblokir'
  catatan_status: string | null
  diblokir_pada: string | null
  terdaftar: string
  pengguna: PenggunaUsaha[]
  outlet: OutletUsaha[]
  perangkat: {
    id: string
    nama: string
    platform: string | null
    versi_app: string | null
    aktif: boolean
    terakhir_sync: string | null
  }[]
  langganan_status: string | null
  langganan_berakhir: string | null
}

export type BulanJumlah = { bulan: string; jumlah: number }

export type Perhatian = {
  id: string
  nama: string
  alasan: 'trial_berakhir' | 'belum_sinkron' | 'lama_tidak_sinkron' | 'bayar_menunggu' | 'diblokir'
  keterangan: string
}

export type Aktivitas = {
  waktu: string
  admin_nama: string | null
  aksi: string
  toko_id: string | null
  toko_nama: string | null
}

export type Statistik = {
  usaha_per_bulan: BulanJumlah[]
  pendapatan_per_bulan: BulanJumlah[]
  pendapatan_total: number
  pembayaran_menunggu: number
  usaha_diblokir: number
  perhatian: Perhatian[]
  aktivitas: Aktivitas[]
}

export type Paket = {
  id: string
  nama: string
  urutan: number
  harga_bulanan: number
  harga_tahunan: number | null
  maks_outlet: number | null
  maks_pengguna: number | null
  maks_produk: number | null
  aktif: boolean
  jumlah_fitur: number
  jumlah_langganan: number
}

export type FiturPaket = { kode: string; nama: string; modul: string; tingkat: number; terbuka: boolean; batas: number | null }
export type PaketDetail = Paket & { fitur: FiturPaket[] }

export type Langganan = {
  id: string
  toko_id: string
  toko_nama: string
  paket_nama: string
  status: string
  periode: string
  mulai: string
  berakhir: string | null
  jumlah_outlet: number
  jumlah_bayar: number
}

export type Pembayaran = {
  id: string
  toko_id: string
  toko_nama: string
  paket_nama: string
  periode: string
  status: string
  metode_bayar: string | null
  jumlah_bayar: number | null
  dibuat: string
  diperbarui: string
}

export type Audit = {
  id: string
  created_at: string
  admin_id: string | null
  admin_nama: string | null
  toko_id: string | null
  toko_nama: string | null
  aksi: string
  tabel: string | null
  data_lama: Record<string, unknown> | null
  data_baru: Record<string, unknown> | null
}

export type AkunAdmin = {
  id: string
  email: string
  nama: string
  peran: 'superadmin' | 'dukungan' | 'pembaca'
  aktif: boolean
  terakhir_login: string | null
}

export type PengaturanPlatform = { usia_akun_bulan: number; trial_notifikasi_hari: number; versi_minimum_app: string | null }

export type SinkronPerangkat = {
  toko_id: string
  toko_nama: string
  perangkat_id: string
  nama: string
  platform: string | null
  versi_app: string | null
  terakhir_sync: string | null
  hari_sejak_sync: number | null
  status: 'normal' | 'lama' | 'sangat_lama' | 'belum'
}

export type Sinkron = { normal: number; lama: number; sangat_lama: number; belum: number; perangkat: SinkronPerangkat[] }

export type Pengumuman = {
  id: string
  judul: string
  isi: string
  tingkat: 'info' | 'penting'
  berlaku_dari: string
  berlaku_sampai: string | null
  aktif: boolean
}
