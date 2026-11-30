import 'package:flutter/material.dart';

/// Token warna resmi. Sejak 2026-11-30 mengikuti logo aplikasi (dongker, motif lingkaran bertitik) sesuai
/// rancangan tema yang disetujui pengguna; sebelumnya teal dari mockup "Desain App Kasir POS". Jangan tambah warna baru di luar sini - semua widget harus
/// memakai token ini supaya tampilan konsisten lintas layar.
abstract final class AppColors {
  // Latar & permukaan
  static const bg = Color(0xFFF6F7F9);
  static const surface = Color(0xFFFFFFFF);

  // Teks
  static const textPrimary = Color(0xFF0F1A2E);
  static const textSecondary = Color(0xFF5B6478);
  static const textTertiary = Color(0xFF9AA3B5);

  // Border
  static const borderDefault = Color(0xFFE3E7EE);
  static const borderStrong = Color(0xFFCDD4E0);

  // Primary (dongker logo) - header, tombol utama, link, tab aktif
  static const primary = Color(0xFF061A40);
  static const primaryDark = Color(0xFF0A2152);
  static const primaryTint = Color(0xFFE8EEF8);
  static const primaryTintBorder = Color(0xFFC9D6EE);

  // Biru lebih terang di atas dongker (keadaan ditekan, kotak di header) dan teks sekunder di header dongker
  static const primaryLight = Color(0xFF1E3A7B);
  static const onPrimaryMuted = Color(0xFFB5C6E6);

  // Aksen emas - satu-satunya warna hangat: tombol Bayar, lencana paket
  static const accentGold = Color(0xFFF2A93B);
  static const onAccentGold = Color(0xFF412402);

  // Warning/amber - badge paket, stok menipis, sync pending
  static const warningBg = Color(0xFFFDF0E1);
  static const warningBgAlt = Color(0xFFF1E7DC);
  static const warningText = Color(0xFF9A4A07);
  static const warningTextStrong = Color(0xFF7A3E06);

  // Danger/merah - void, hapus, gagal
  static const dangerBg = Color(0xFFFDECEA);
  static const dangerBorder = Color(0xFFE5B8B3);
  static const dangerText = Color(0xFFB42318);
  static const dangerTextStrong = Color(0xFF8F1D13);

  // Aksen oranye - bintang rating, penanda stok, ikon sync
  static const accentOrange = Color(0xFFD97A1E);
  static const accentGreenSoft = Color(0xFF5AB89A);

  // Indigo - avatar/badge member
  static const indigoBg = Color(0xFFE9ECF7);
  static const indigoText = Color(0xFF2F3E7A);

  // Coklat - avatar inisial toko
  static const brownBg = Color(0xFFF1E7DC);
  static const brownText = Color(0xFF6B4A2B);
}
