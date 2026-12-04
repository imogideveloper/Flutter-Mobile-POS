# Alur sistem imogi POS per jenis pengguna

Catatan ini untuk menyusun diagram dan skenario uji menyeluruh. Dibuat dari kode (router, menu, izin, backend) pada
2026-12-04. Bagian bertanda **(perlu dicek)** belum dipastikan di perangkat.

## 1. Siapa saja penggunanya

| Pengguna | Dari mana | Masuk lewat | Dipakai di |
|---|---|---|---|
| **Pemilik usaha** (peran Owner) | mendaftar sendiri | nomor HP + kode OTP WhatsApp, lalu PIN | HP kasir (aplikasi Android) |
| **Manajer** | dibuat pemilik | pilih nama + PIN | HP kasir |
| **Kasir** | dibuat pemilik | pilih nama + PIN | HP kasir |
| **Karyawan peran kustom** (mis. Barista & Dapur, Gudang) | dibuat pemilik, peran dibuat pemilik | pilih nama + PIN | HP kasir |
| **Admin Imogi: superadmin, dukungan, pembaca** | dibuat superadmin | email + password | dashboard admin (sekarang hanya mode pengembang; web menyusul) |
| **Lead / penguji** | tidak punya akun khusus | sama dengan pemilik | mencoba aplikasi |

Hak akses karyawan ditentukan **izin** pada peran. Menu yang tidak diizinkan disembunyikan.

| Peran bawaan | Izin |
|---|---|
| Owner | semua |
| Manajer | semua kecuali kelola karyawan/peran dan pengaturan toko |
| Kasir | buat transaksi, buka/tutup shift, kas masuk/keluar, kelola pelanggan |
| Peran kustom | dipilih pemilik dari daftar izin (transaksi, void, refund, produk, stok, pembelian, promo/pajak, laporan, laporan keuangan, kasbon, pengeluaran, status pesanan, dst.) |

Fitur juga dibatasi **paket**. Rilis ini satu harga (Rp50.000 per bulan) dengan semua fitur. Paket Gratis untuk usaha
baru, dengan batas outlet, pengguna, dan produk.

## 2. Peta besar (siapa berhubungan dengan apa)

```mermaid
flowchart LR
  subgraph HP[Aplikasi di HP - bekerja tanpa internet]
    P[Pemilik]
    M[Manajer]
    K[Kasir]
    R[Peran kustom: Barista/Dapur, Gudang]
  end
  HP -- sinkron saat ada internet --> S[(Server backend)]
  S --- DB[(Database)]
  S -- kode OTP --> WA[WhatsApp / SMS]
  S -- pembayaran QRIS --> X[Xendit]
  A[Admin Imogi: superadmin, dukungan, pembaca] -- web admin --> S
```

## 3. Memasang dan masuk (semua pengguna HP)

```mermaid
flowchart TD
  A[Buka aplikasi] --> B{HP sudah terhubung ke usaha?}
  B -- Belum --> C{Pemilik baru atau lama?}
  C -- Baru --> D[Daftar: nomor HP, nama usaha, jenis usaha, nama pemilik, PIN]
  C -- Lama --> E[Masuk: nomor HP]
  D --> F{Nomor sudah terdaftar?}
  F -- Ya --> E
  F -- Tidak --> G[Kirim kode OTP]
  E --> H{Nomor terdaftar?}
  H -- Tidak --> D
  H -- Ya --> G
  G --> I[Isi kode 6 angka, berlaku 5 menit]
  I --> J[HP terhubung ke usaha, data usaha diunduh]
  J --> K[Layar: Siapa yang pegang kasir?]
  B -- Sudah --> K
  K --> L[Pilih nama dan isi PIN]
  L --> M[Masuk: tab Kasir, Riwayat, Produk, Laporan, Lainnya]
  K -. lupa PIN .-> N[Lupa PIN kasir: OTP lalu PIN baru]
  M -- tidak disentuh --> K
  M -- Keluar / ganti kasir --> K
  M -- Keluar dari usaha --> A
```

Catatan uji:
- Salah jalur ditolak sebelum OTP dikirim ("sudah terdaftar" / "belum terdaftar").
- Maksimal 5 permintaan kode per nomor per 10 menit; 5 kode salah menghanguskan kode.
- Usaha yang diblokir admin ditolak saat masuk, perbarui sesi, dan sinkron.
- Sekarang OTP **belum terkirim sungguhan**. Kode diambil dari log server dan disampaikan manual.

## 4. Kasir: satu hari kerja

```mermaid
flowchart TD
  A[Masuk dengan PIN] --> B{Shift sudah dibuka?}
  B -- Belum --> C[Buka shift: isi modal awal di laci]
  C --> D
  B -- Sudah --> D[Tab Kasir: pilih kategori atau cari produk]
  D --> E[Ketuk produk, atur jumlah dengan + dan -]
  E --> F[Keranjang]
  F --> F1[Pelanggan, diskon manual, tukar poin, tipe order dan meja, catatan]
  F1 --> G{Bayar sekarang?}
  G -- Nanti --> H[Terima order: masuk Order belum dibayar]
  H --> H2[Order belum dibayar: pilih order lalu Bayar] --> I
  G -- Sekarang --> I[Layar Bayar]
  I --> I1[Tunai: uang diterima, kembalian]
  I --> I2[Kartu atau transfer: nomor referensi]
  I --> I3[QRIS: statis atau lewat Xendit]
  I --> I4[Kasbon: utang pelanggan]
  I --> I5[Campur beberapa metode]
  I1 --> J[Struk: cetak atau bagikan]
  I2 --> J
  I3 --> J
  I4 --> J
  I5 --> J
  J --> D
  D -. simpan sementara .-> S[Pesanan tersimpan, buka lagi nanti]
  D -- akhir hari --> T[Tutup shift: hitung uang di laci, selisih, laporan shift]
```

Di luar jalur utama:
- **Riwayat:** lihat transaksi hari ini, cari nomor struk atau nominal, buka detail, **void** atau **refund** bila diizinkan.
- **Kas keluar / masuk:** catat uang keluar atau masuk laci saat shift terbuka.
- **Pelunasan kasbon:** bayar utang pelanggan; poin diberikan saat lunas.
- **Pesanan tersimpan:** pesanan yang disimpan sementara dari Kasir.
- **Status pesanan** dan **stasiun dapur** (butuh izin dan fitur terkait): tiket ke dapur dan perubahan status. **(perlu dicek di perangkat)**

## 5. Pemilik dan manajer: mengatur usaha

```mermaid
flowchart TD
  A[Setelah daftar] --> B[Atur usaha]
  B --> B1[Outlet dan struk, printer]
  B --> B2[Metode pembayaran, QRIS statis]
  B --> B3[Pajak dan service]
  B --> B4[Tipe pesanan dan meja]
  B --> B5[Kategori, produk, varian dan tambahan]
  B --> B6[Karyawan dan peran hak akses]
  B --> B7[Level member dan poin, promo]
  B1 --> C[Siap jualan]
  B2 --> C
  B3 --> C
  B4 --> C
  B5 --> C
  B6 --> C
  B7 --> C
  C --> D[Pantau]
  D --> D1[Laporan penjualan, produk terlaris]
  D --> D2[Keuangan: laba rugi, rekap pajak, laporan keuangan]
  D --> D3[Pengeluaran, anggaran, aset tetap, settlement QRIS]
  D --> D4[Absensi, jadwal dan cuti]
  D --> D5[Pelanggan, deposit, survei, kirim WA]
  D --> D6[Paket langganan]
```

Menu "Lainnya" dikelompokkan: Penjualan, Pelanggan, Tim, Keuangan, Stok, Toko, Akun.

## 6. Gudang dan stok

```mermaid
flowchart LR
  A[Pembelian ke pemasok] --> B[Stok bertambah]
  B --> C[Penjualan mengurangi stok]
  C --> D[Mutasi stok: masuk, keluar, opname, transfer]
  D --> E[Laporan stok dan pengingat]
```

Akses: izin stok dan pembelian (Owner, Manajer, peran Gudang). **(perlu dicek)** detail resep dan bahan baku.

## 7. Admin Imogi

```mermaid
flowchart TD
  A[Login email dan password] --> B{Peran}
  B -- superadmin --> C[Semua]
  B -- dukungan --> D[Lihat usaha, reset PIN, aktifkan pengguna, keluarkan perangkat, lihat audit]
  B -- pembaca --> E[Lihat usaha dan audit]
  C --> F[Kelola akun admin: tambah, ubah peran, nonaktifkan, reset password]
  C --> G[Kelola usaha: ubah data, blokir dan buka blokir, hapus lunak]
  C --> H[Langganan: aktivasi paket]
  C --> I[Pengaturan platform: lama trial, notifikasi]
  D --> J[Aksi dukungan tercatat di audit dengan nama admin]
```

Status: endpoint backend sudah ada dan teruji. **Tampilan web superadmin belum dibuat**; dashboard di aplikasi
(Ringkasan, Usaha, Fitur) hanya membaca dan hanya muncul di mode pengembang. Kelola paket dan harga belum ada.

## 8. Siklus hidup sebuah usaha

```mermaid
stateDiagram-v2
  [*] --> Terdaftar: pemilik daftar lewat OTP
  Terdaftar --> Gratis: paket awal
  Gratis --> Berlangganan: admin aktivasi atau bayar
  Berlangganan --> Gratis: langganan berakhir
  Gratis --> Diblokir: admin blokir
  Berlangganan --> Diblokir: admin blokir
  Diblokir --> Gratis: buka blokir
  Gratis --> Dihapus: admin hapus (nama dikonfirmasi)
  Diblokir --> Dihapus: admin hapus
  Dihapus --> [*]
```

## 9. Daftar skenario uji menyeluruh (urutan yang disarankan)

Tiap skenario: siapa, prasyarat, langkah inti, hasil yang diharapkan.

| No | Pengguna | Skenario | Hasil yang diharapkan |
|---|---|---|---|
| 1 | Pemilik baru | Daftar usaha dengan nomor baru, isi OTP, buat PIN | Masuk ke Kasir, data usaha ada |
| 2 | Pemilik | Daftar lagi dengan nomor yang sama (format `08…` dan `+62…`) | Ditolak sebelum OTP: sudah terdaftar |
| 3 | Pemilik | Masuk dengan nomor yang belum terdaftar | Ditolak: belum terdaftar |
| 4 | Pemilik | Atur outlet, metode bayar, pajak, tipe order, kategori, produk | Semua tersimpan dan tampil di Kasir |
| 5 | Pemilik | Tambah karyawan Kasir (nomor sama dengan karyawan lain) | Nomor kembar ditolak |
| 6 | Pemilik | Tambah karyawan Kasir dengan PIN, buat peran kustom | Muncul di layar pilih pengguna |
| 7 | Kasir | Masuk PIN, buka shift Rp100.000 | Shift terbuka |
| 8 | Kasir | Jual tunai 1 produk, uang diterima lebih, cetak struk | Kembalian benar, struk, masuk Riwayat |
| 9 | Kasir | Jual dengan diskon manual dan pelanggan | Total dan struk sesuai |
| 10 | Kasir | Terima order bayar nanti, lalu lunasi | Pindah dari Order belum dibayar ke Riwayat |
| 11 | Kasir | Bayar QRIS dan bayar campur | Status pembayaran benar |
| 12 | Kasir | Kasbon, lalu pelunasan | Piutang naik lalu lunas, poin diberikan |
| 13 | Kasir | Kas keluar dan kas masuk | Uang di laci menyesuaikan |
| 14 | Kasir | Tutup shift | Ringkasan dan selisih kas benar |
| 15 | Kasir | Coba buka menu pemilik (Karyawan, Pengaturan) | Tidak terlihat |
| 16 | Manajer | Void dan refund satu transaksi | Tercatat, stok dan laporan ikut berubah |
| 17 | Gudang | Pembelian ke pemasok dan mutasi stok | Stok naik, utang pemasok tercatat |
| 18 | Pemilik | Laporan penjualan, laba rugi, rekap pajak | Angka cocok dengan transaksi uji |
| 19 | Semua | Matikan internet, jual, nyalakan internet | Transaksi tersinkron ke server |
| 20 | Semua | Dua HP satu usaha, jual di satu HP | Muncul di HP kedua setelah sinkron |
| 21 | Semua | Tidak disentuh sesuai waktu kunci layar | Kembali ke layar PIN |
| 22 | Pemilik | Lupa PIN kasir | OTP lalu PIN baru berhasil |
| 23 | Admin superadmin | Login, tambah admin dukungan | Akun dibuat, tercatat di audit |
| 24 | Admin dukungan | Reset PIN pemilik, keluarkan perangkat | PIN baru tampil sekali; perangkat keluar |
| 25 | Admin dukungan | Coba blokir usaha | Ditolak (tidak berizin) |
| 26 | Admin superadmin | Blokir usaha, buka dari HP | HP ditolak, pesan "diblokir"; setelah dibuka kembali normal |
| 27 | Admin superadmin | Hapus usaha dengan nama salah, lalu benar | Salah ditolak; benar terhapus, nomor bebas daftar lagi |
| 28 | Pemilik | Aktivasi paket berbayar | Fitur terkunci terbuka |

## 10. Yang belum bisa diuji end-to-end (masih celah)

- Kode OTP WhatsApp/SMS sungguhan (provider belum dipilih).
- Web superadmin dan dasbor pemilik di web (belum dibuat).
- Server tetap dengan domain sendiri (sekarang lewat ngrok sementara).
- Kelola paket dan harga oleh admin.
- Pembayaran QRIS sungguhan dan refund lewat penyedia pembayaran **(perlu dicek)**.
- Pesan di aplikasi saat usaha diblokir **(perlu dicek di HP)**.
- Build rilis bertanda tangan untuk Play Store.
