import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';

/// Pita dongker di bawah app bar yang memuat angka atau judul utama sebuah layar (tema logo 2026-11-30):
/// label kecil, nilai besar putih, keterangan, dan lencana opsional. Dipakai Laporan, Detail transaksi, Shift,
/// Piutang, dan layar lain supaya angka utamanya selalu tampil dengan cara yang sama.
class PitaHeader extends StatelessWidget {
  const PitaHeader({
    required this.label,
    required this.nilai,
    this.keterangan,
    this.lencana,
    this.nilaiKey,
    super.key,
  });

  final String label;
  final String nilai;
  final String? keterangan;

  /// Lencana di sebelah kanan label (mis. status). Gunakan [LencanaPita].
  final Widget? lencana;
  final Key? nilaiKey;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      color: AppColors.primary,
      padding: const EdgeInsets.fromLTRB(AppSpacing.xl, AppSpacing.xs, AppSpacing.xl, AppSpacing.xl),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(label, style: const TextStyle(color: AppColors.onPrimaryMuted, fontSize: 13))),
              if (lencana != null) lencana!,
            ],
          ),
          Text(
            nilai,
            key: nilaiKey,
            style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w700, letterSpacing: -0.3),
          ),
          if (keterangan != null)
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Text(keterangan!, style: const TextStyle(color: AppColors.onPrimaryMuted, fontSize: 12)),
            ),
        ],
      ),
    );
  }
}

/// Lencana kecil di atas pita dongker. [emas] untuk keadaan utama (mis. Selesai/Terbuka); biasa untuk lainnya.
class LencanaPita extends StatelessWidget {
  const LencanaPita(this.teks, {this.emas = true, super.key});

  final String teks;
  final bool emas;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(
        color: emas ? AppColors.accentGold : AppColors.primaryLight,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        teks,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: emas ? AppColors.onAccentGold : Colors.white,
        ),
      ),
    );
  }
}

/// Pilihan satu dari beberapa (mis. rentang waktu) berupa pil di pita dongker yang menyambung app bar; yang
/// terpilih berwarna emas. Pola yang sama dengan pilihan periode di Laporan (tema logo 2026-11-30).
class PilihanPita extends StatelessWidget {
  const PilihanPita({
    required this.label,
    required this.terpilih,
    required this.onPilih,
    this.keys,
    super.key,
  });

  final List<String> label;
  final int terpilih;
  final ValueChanged<int> onPilih;

  /// Kunci per pil (untuk tes); boleh null.
  final List<Key>? keys;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: AppColors.primary,
      padding: const EdgeInsets.fromLTRB(AppSpacing.xl, 0, AppSpacing.xl, AppSpacing.md),
      child: Row(
        children: [
          for (var i = 0; i < label.length; i++) ...[
            if (i > 0) const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: GestureDetector(
                key: keys?[i],
                behavior: HitTestBehavior.opaque,
                onTap: () => onPilih(i),
                child: Container(
                  height: 34,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: i == terpilih ? AppColors.accentGold : Colors.transparent,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: i == terpilih ? AppColors.accentGold : const Color(0xFF4A5F8F)),
                  ),
                  child: Text(
                    label[i],
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: i == terpilih ? FontWeight.w700 : FontWeight.w500,
                      color: i == terpilih ? AppColors.onAccentGold : Colors.white,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Pemilih bulan (panah kiri/kanan) di pita dongker yang menyambung app bar. [onBerikutnya] null = panah kanan
/// nonaktif (mis. sudah di bulan berjalan). Dipakai Laporan keuangan dan Anggaran (rancangan ulang 2026-12-02).
class PemilihBulanPita extends StatelessWidget {
  const PemilihBulanPita({
    required this.teks,
    required this.onSebelumnya,
    required this.onBerikutnya,
    this.sebelumnyaKey,
    this.berikutnyaKey,
    this.teksKey,
    super.key,
  });

  final String teks;
  final VoidCallback onSebelumnya;
  final VoidCallback? onBerikutnya;
  final Key? sebelumnyaKey;
  final Key? berikutnyaKey;
  final Key? teksKey;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      color: AppColors.primary,
      padding: const EdgeInsets.fromLTRB(AppSpacing.md, 0, AppSpacing.md, AppSpacing.sm),
      child: Row(
        children: [
          IconButton(
            key: sebelumnyaKey,
            color: Colors.white,
            icon: const Icon(Icons.chevron_left),
            onPressed: onSebelumnya,
          ),
          Expanded(
            child: Text(
              teks,
              key: teksKey,
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700),
            ),
          ),
          IconButton(
            key: berikutnyaKey,
            color: Colors.white,
            disabledColor: AppColors.onPrimaryMuted,
            icon: const Icon(Icons.chevron_right),
            onPressed: onBerikutnya,
          ),
        ],
      ),
    );
  }
}
