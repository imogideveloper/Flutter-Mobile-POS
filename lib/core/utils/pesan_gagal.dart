import 'package:flutter/foundation.dart' show kDebugMode;

import '../network/backend_exception.dart';

/// Kalimat pesan gagal untuk pengguna. Pesan dari server (yang sudah berbahasa Indonesia) ditampilkan apa
/// adanya; kesalahan lain (database, jaringan mentah, dan sebagainya) tidak boleh bocor ke layar, jadi hanya
/// "[awal]. Coba lagi." Saat pengembangan (debug) detail asli tetap ditampilkan untuk membantu mencari sebab.
String pesanGagal(Object error, String awal) {
  if (error is BackendException) return '$awal: ${error.message}';
  if (kDebugMode) return '$awal: $error';
  return '$awal. Coba lagi.';
}

/// Pengganti teks bernuansa teknis ("Device belum pairing ke backend", "Perangkat belum terhubung ke server").
const kBelumMasuk = 'Belum masuk ke usaha. Silakan masuk dulu.';

/// Pengganti "Tidak bisa menghubungi server".
const kTanpaInternet = 'Tidak ada koneksi internet.';
