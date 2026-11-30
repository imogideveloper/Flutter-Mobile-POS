import 'package:flutter/material.dart';

import 'app_colors.dart';

/// Tombol aksi utama berwarna emas (tema 2026-11-30): satu per layar alur transaksi, misalnya "Bayar",
/// "Selesaikan pembayaran", "Transaksi baru". Bentuk pil mengikuti motif bulat logo.
final ButtonStyle tombolEmas = FilledButton.styleFrom(
  backgroundColor: AppColors.accentGold,
  foregroundColor: AppColors.onAccentGold,
  disabledBackgroundColor: AppColors.borderStrong,
  shape: const StadiumBorder(),
  textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
);
