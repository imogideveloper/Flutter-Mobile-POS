# Rencana tahap Windows (aplikasi laptop untuk pemilik)

Dibuat 2026-12-02 atas pertanyaan pengguna: tanggapan lead menyebut pemilik lebih nyaman melihat laporan
penjualan di laptop yang layarnya lebar. Status: **rencana, belum dikerjakan**. Cocok masuk backlog Release 2
kecuali lead memprioritaskannya.

## Kondisi sekarang (hasil pengecekan 2026-12-02)

| Hal | Temuan |
|---|---|
| Target platform | Android, iOS, dan **Windows** sudah ada (`windows/`). Web, macOS, Linux belum ada. |
| Alat build Windows | **Visual Studio belum terpasang** di komputer pengembangan (`flutter doctor`): aplikasi Windows belum bisa dibangun di sini. |
| Layout lebar | Sudah responsif: menu samping tetap pada lebar 900 dp ke atas (AT45). Layar laporan belum memanfaatkan lebar (masih satu kolom). |
| Data laporan | Laba rugi, Rekap pajak, Laporan keuangan, Anggaran, Pengeluaran membaca dari server. Laporan penjualan dan Riwayat mengambil data lama dari server bila HP belum menyimpannya (AT34/AT50). Laptop tidak perlu menyimpan transaksi. |
| Alamat server | Terpasang tetap `http://localhost:8001` (`lib/core/network/api_config.dart`); HP memakai `adb reverse`. Laptop pemilik perlu alamat yang bisa diubah. |
| Plugin khusus ponsel | Printer Bluetooth, pemindai barcode, dan izin Android hanya dipakai di `printer_service.dart`, `barcode_scan_page.dart`, `platform_perangkat.dart`; `workmanager` ada di pubspec tetapi tidak dipakai di kode. Perlu dipastikan layar yang memakainya disembunyikan atau dinonaktifkan di Windows. |
| Penyimpanan | Drift (SQLite) dan `flutter_secure_storage` mendukung Windows. Tes Flutter sudah berjalan di Windows. |

## Tahap

### Tahap 0 - Prasyarat build (penghambat)
Pilih salah satu (keputusan pengguna):
- **A. Pasang Visual Studio 2022** dengan beban kerja "Desktop development with C++" di komputer pengembangan
  (unduhan besar, beberapa GB).
- **B. Bangun lewat CI** (runner Windows GitHub Actions) yang menghasilkan berkas hasil build. Tidak perlu memasang
  apa pun di komputer, tetapi perlu berkas alur kerja baru di repositori (perlu persetujuan sebelum didorong).

### Tahap 1 - Jalan di Windows (ukuran: kecil)
1. Alamat server bisa diatur lewat `--dart-define=BASE_URL=...` (sekaligus menjadi dasar APK demo lead, opsi A tunnel).
2. `flutter run -d windows`, uji: pairing/OTP/PIN, sinkron, buka Laporan.
3. Sembunyikan atau nonaktifkan fitur khusus ponsel di Windows (printer Bluetooth, pemindai kamera) dengan pesan jelas.
4. Tes: pengaturan alamat server, dan fitur ponsel tersembunyi di Windows.

### Tahap 2 - Tampilan lebar untuk pemilik (ukuran: sedang)
- Laporan: kartu ringkasan berdampingan (2-3 kolom), grafik tren dan jam ramai lebih lebar, daftar produk terlaris
  dan metode bayar berdampingan.
- Laba rugi, Rekap pajak, Laporan keuangan, Anggaran: lebar isi dibatasi (sekitar 1100 dp) dan dipusatkan; pada layar
  sangat lebar, dua kolom (mis. laba rugi di kiri, neraca di kanan).
- Riwayat: tampilan tabel (nomor, waktu, metode, total, status) pada layar lebar.
- Uji pada lebar 1280 dan 1920 (pola tes yang sudah ada: `logout_kasir_test.dart` mengulang lebar 900 dan 400).

### Tahap 3 - Mode pemilik (opsional, ukuran: kecil)
Pada layar lebar, peran Owner/Manajer membuka tab Laporan lebih dulu, dan tombol aksi kasir (transaksi baru) tidak
menonjol. Perlu konfirmasi lead apakah laptop hanya untuk melihat laporan atau juga dipakai berjualan.

### Tahap 4 - Distribusi (ukuran: sedang)
- Paket pemasang (MSIX atau Inno Setup) dan nomor versi.
- Tanda tangan kode (tanpa itu Windows SmartScreen memperingatkan pengguna). Sertifikat **tidak boleh** disimpan di
  repositori.
- Cara pembaruan: unduh manual dulu, pembaruan otomatis belakangan.

### Tahap 5 - Akses dari luar kantor (bergantung keputusan lain)
Pemilik yang membuka laporan dari rumah butuh server yang bisa diakses lewat internet dengan HTTPS, dan OTP sungguhan
(sekarang tiruan). Keduanya sudah masuk daftar pertanyaan ke lead (server dan OTP) dan tidak bisa dikerjakan sebelum
ada jawaban.

## Jalur web (alternatif, bukan bagian tahap ini)
Web khusus pemilik (hanya lihat laporan) perlu menambah target web, mode "hanya server" tanpa database lokal,
dan memeriksa plugin yang tidak jalan di web. Ukuran sedang. Layak dipertimbangkan bila lead ingin pemilik cukup
membuka browser tanpa memasang aplikasi; tahap 1 dan 2 di atas (alamat server dan tampilan lebar) tetap berguna
untuk jalur itu.

## Keputusan yang dibutuhkan
1. Tahap 0: pasang Visual Studio, atau bangun lewat CI?
2. Pemilik memakai Windows atau Mac? (Mac butuh target macOS, belum ada.)
3. Laptop hanya untuk melihat laporan, atau juga untuk berjualan?
4. Akses hanya di jaringan kantor, atau juga dari luar (butuh server publik dan OTP sungguhan)?
