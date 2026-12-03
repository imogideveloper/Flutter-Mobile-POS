import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_typography.dart';

/// Stepper qty bulat 36x36 sesuai mockup Keranjang: tombol kurang outline,
/// tombol tambah berlatar hijau muda.
class QtyStepper extends StatelessWidget {
  const QtyStepper({
    super.key,
    required this.qty,
    required this.onIncrement,
    required this.onDecrement,
    this.onQtyTap,
    this.kecil = false,
  });

  final num qty;
  final VoidCallback onIncrement;
  final VoidCallback? onDecrement;

  /// Bila diisi, angka jumlah bisa diketuk untuk mengisi jumlah manual.
  final VoidCallback? onQtyTap;

  /// Versi kecil (tombol 28) untuk pojok kartu produk Kasir; bawaan 36 untuk Keranjang.
  final bool kecil;

  @override
  Widget build(BuildContext context) {
    final ukuran = kecil ? 28.0 : 36.0;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _StepperButton(
          icon: Icons.remove,
          background: AppColors.surface,
          foreground: AppColors.textPrimary,
          border: AppColors.borderStrong,
          onTap: onDecrement,
          semanticLabel: 'Kurangi',
          ukuran: ukuran,
        ),
        InkWell(
          key: const Key('qty.angka'),
          onTap: onQtyTap,
          borderRadius: BorderRadius.circular(8),
          child: Container(
            constraints: BoxConstraints(minWidth: kecil ? 22 : 32),
            height: ukuran,
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: 2),
            child: Text(
              qty % 1 == 0 ? qty.toStringAsFixed(0) : qty.toString(),
              textAlign: TextAlign.center,
              style: AppTypography.moneyAmount.copyWith(fontSize: kecil ? 14 : 15),
            ),
          ),
        ),
        _StepperButton(
          icon: Icons.add,
          background: AppColors.primaryTint,
          foreground: AppColors.primaryDark,
          border: null,
          onTap: onIncrement,
          semanticLabel: 'Tambah',
          ukuran: ukuran,
        ),
      ],
    );
  }
}

class _StepperButton extends StatelessWidget {
  const _StepperButton({
    required this.icon,
    required this.background,
    required this.foreground,
    required this.border,
    required this.onTap,
    required this.semanticLabel,
    required this.ukuran,
  });

  final IconData icon;
  final Color background;
  final Color foreground;
  final Color? border;
  final VoidCallback? onTap;
  final String semanticLabel;
  final double ukuran;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: onTap == null ? background.withValues(alpha: 0.5) : background,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: border == null ? BorderSide.none : BorderSide(color: border!),
      ),
      child: InkWell(
        onTap: onTap,
        customBorder: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        child: SizedBox(
          width: ukuran,
          height: ukuran,
          child: Icon(icon, size: ukuran < 36 ? 14 : 16, color: foreground, semanticLabel: semanticLabel),
        ),
      ),
    );
  }
}
