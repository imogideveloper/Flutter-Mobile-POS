# Rencana dashboard web (admin Imogi dan pemilik) dengan React

Dibuat 2026-12-05. Arahan: dashboard admin dan owner berbasis web memakai React; tema selaras dengan aplikasi
(dongker `#061A40`, emas `#F2A93B`) dengan tampilan lebih menarik; admin harus bisa **konfigurasi dan CRUD**
usaha, pengguna, dan data lain. Keputusan sebelumnya (AT67): admin dan pemilik memakai web.

## Susunan teknis

| Bagian | Pilihan |
|---|---|
| Alat | Vite + React + TypeScript |
| Data | TanStack Query (cache, muat ulang), tipe API dibuat otomatis dari `/openapi.json` |
| Halaman | React Router |
| Komponen | shadcn/ui (Radix + Tailwind), mudah disesuaikan tema; Recharts untuk grafik |
| Tes | Vitest + Testing Library; Playwright untuk alur penting |
| Folder | `dashboard/admin` lebih dulu; `dashboard/pemilik` menyusul; komponen bersama dipisah bila dua aplikasi sudah berjalan |
| Catatan | Folder `web/` di akar repo adalah perancah Flutter Web (AT68) dan akan dihapus setelah React menggantikannya |

Dua aplikasi terpisah (admin, pemilik) supaya web admin bisa dibatasi ke jaringan tertentu dan dirilis sendiri.
Token disimpan di memori halaman (hilang saat ditutup), bukan di penyimpanan browser, kecuali diputuskan lain.

## Tema dan tampilan

- Warna: dongker `#061A40` untuk sidebar dan judul, emas `#F2A93B` untuk tombol utama dan penanda aktif, latar abu terang,
  kartu putih dengan bayangan tipis. Status memakai hijau, jingga, dan merah yang sama dengan aplikasi.
- Tampilan lebih hidup dari aplikasi HP: sidebar yang bisa dilipat, kartu angka besar dengan tren, grafik kecil di
  ringkasan, tabel dengan filter dan urutan, kerangka muat (skeleton) bukan roda putar, transisi halus, keadaan kosong
  yang jelas, dan mode gelap sebagai tambahan.
- Teks mengikuti aturan UI rilis: singkat, untuk pengguna, tanpa istilah pengembangan.

## Cakupan CRUD admin: kondisi backend sekarang

| Data | Lihat | Tambah | Ubah | Hapus / nonaktifkan | Kondisi backend |
|---|---|---|---|---|---|
| Akun admin dan peran | ya | ya | ya | ya (hanya yang belum pernah login) | **siap** (AT65) |
| Usaha | ya | belum | ya | blokir, hapus lunak | tambah usaha oleh admin **belum ada** |
| Pengguna di tiap usaha | ya | **belum** | **belum** | **belum** | hanya reset PIN dan aktifkan; tambah, ubah, ganti peran, nonaktifkan, hapus perlu endpoint admin |
| Peran dan izin per usaha | belum | belum | belum | belum | **belum ada** endpoint admin |
| Outlet per usaha | ya | **belum** | **belum** | **belum** | perlu endpoint admin |
| Perangkat | ya | n/a | n/a | keluarkan | siap |
| Paket, harga, fitur per paket | ya | **belum** | **belum** | **belum** | perlu CRUD paket |
| Langganan usaha | status saja | aktivasi | **belum** | **belum** | perlu daftar riwayat, ubah masa berlaku, batalkan |
| Permintaan upgrade dan pembayaran (Xendit) | **belum** | n/a | n/a | n/a | perlu daftar dan status |
| Pengaturan platform (trial, notifikasi) | ya | n/a | ya | n/a | siap |
| Status fitur pengembangan | ya | n/a | **belum** | n/a | hanya baca |
| Jejak audit | ya | n/a | n/a | n/a | siap |
| Data master usaha (produk, pelanggan, pajak, dll.) | belum | belum | belum | belum | wilayah pemilik; admin cukup tampilan baca untuk dukungan, diputuskan kemudian |

Hal yang **belum** ada di backend dikerjakan lebih dulu atau bersamaan dengan layarnya. Tiap aksi admin tercatat di
audit dan dibatasi izin peran (superadmin, dukungan, pembaca).

## Tahapan

0. **Prasyarat:** Node.js terpasang, proyek Vite dibuat, tema dan klien API otomatis disiapkan.
1. **Admin dasar:** login, kerangka (sidebar dan atas), ringkasan, daftar dan detail usaha dengan blokir, hapus, reset
   PIN, keluarkan perangkat, aktifkan pengguna (setara yang sudah ada di Flutter).
2. **CRUD usaha lengkap:** backend dan layar untuk tambah usaha, pengguna, peran, dan outlet per usaha.
3. **Paket dan langganan:** CRUD paket, harga, dan fitur per paket; riwayat langganan, ubah dan batalkan; daftar
   pembayaran dan permintaan upgrade.
4. **Administrasi:** kelola akun admin, jejak audit, pengaturan platform.
5. **Web pemilik:** masuk dengan OTP, laporan penjualan, laba rugi, produk terlaris, pantauan, dan paket langganan.
6. **Rilis:** alamat server tetap dengan HTTPS, pembatasan jaringan admin, dan penghapusan perancah Flutter Web.

## Keputusan dan hambatan

- **Node.js belum terpasang** di komputer pengembangan; pemasangan perlu izin pengguna.
- Alamat server tetap dan HTTPS untuk produksi menunggu lead (sementara ngrok).
- Penyimpanan token di browser dan pembatasan jaringan admin perlu dibahas sebelum web pemilik dibuat.
