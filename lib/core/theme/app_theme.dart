import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show SystemUiOverlayStyle;

import 'app_colors.dart';
import 'app_spacing.dart';
import 'app_typography.dart';

abstract final class AppTheme {
  static ThemeData get light {
    final colorScheme = ColorScheme.fromSeed(
      seedColor: AppColors.primary,
      brightness: Brightness.light,
      primary: AppColors.primary,
      onPrimary: AppColors.surface,
      surface: AppColors.surface,
      onSurface: AppColors.textPrimary,
      error: AppColors.dangerText,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: AppColors.bg,
      fontFamily: AppTypography.body.fontFamily,
      textTheme: TextTheme(
        titleLarge: AppTypography.headerTitle,
        titleMedium: AppTypography.cardTitle,
        bodyMedium: AppTypography.body,
        bodySmall: AppTypography.secondary,
      ),
      // Header dongker logo dengan teks dan ikon putih (tema 2026-11-30).
      appBarTheme: AppBarTheme(
        backgroundColor: AppColors.primary,
        foregroundColor: AppColors.surface,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: AppTypography.headerTitle.copyWith(color: AppColors.surface),
        iconTheme: const IconThemeData(color: AppColors.surface),
        actionsIconTheme: const IconThemeData(color: AppColors.surface),
        systemOverlayStyle: SystemUiOverlayStyle.light,
      ),
      cardTheme: CardThemeData(
        color: AppColors.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
          side: const BorderSide(color: AppColors.borderDefault),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: AppColors.borderDefault,
        thickness: 1,
        space: 1,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: AppColors.surface,
        contentPadding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: AppSpacing.md),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          borderSide: const BorderSide(color: AppColors.borderStrong),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          borderSide: const BorderSide(color: AppColors.borderStrong),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppRadius.md),
          borderSide: const BorderSide(color: AppColors.primary, width: 1.5),
        ),
        labelStyle: AppTypography.secondary,
      ),
      filledButtonTheme: FilledButtonThemeData(
        // minimumSize SENGAJA dibatasi lebar (bukan Size.fromHeight yang
        // berarti lebar tak terbatas) - FilledButton dipakai juga sebagai
        // tombol kecil inline (mis. "Bayar" di footer Kasir yang anak
        // langsung Row tanpa Expanded). Untuk tombol CTA penuh-lebar ala
        // mockup, bungkus dengan SizedBox(width: double.infinity) di
        // pemanggil (lihat AppPrimaryButton), jangan lewat theme global.
        // Tombol aksi utama berwarna emas di semua layar (rancangan ulang 2026-12-02): satu aturan, bukan per
        // layar. Sebelumnya banyak tombol (Tutup buku, Ekspor, Absen masuk, Simpan) masih dongker.
        style: FilledButton.styleFrom(
          backgroundColor: AppColors.accentGold,
          foregroundColor: AppColors.onAccentGold,
          disabledBackgroundColor: AppColors.borderStrong,
          minimumSize: const Size(64, 52),
          textStyle: AppTypography.bodyEmphasis.copyWith(color: AppColors.onAccentGold, fontSize: 16),
          shape: const StadiumBorder(),
        ),
      ),
      // Tab di app bar dongker: label putih, tab aktif bergaris emas (dulu hampir tak terbaca di Jadwal & cuti).
      tabBarTheme: TabBarThemeData(
        labelColor: AppColors.surface,
        unselectedLabelColor: AppColors.onPrimaryMuted,
        indicatorColor: AppColors.accentGold,
        dividerColor: Colors.transparent,
        labelStyle: AppTypography.bodyEmphasis,
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: AppColors.textPrimary,
          minimumSize: const Size(64, 48),
          side: const BorderSide(color: AppColors.borderStrong),
          textStyle: AppTypography.bodyEmphasis,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md)),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: AppColors.primary,
          textStyle: AppTypography.bodyEmphasis,
        ),
      ),
      // Komponen berikut dulu jatuh ke gaya bawaan Material (mint, sudut berbeda) sehingga tidak serasi
      // dengan tombol utama. Disamakan di sini supaya seluruh aplikasi satu bahasa visual.
      // Tombol tambah berwarna emas di semua layar daftar (rancangan ulang 2026-12-02), sama dengan Produk,
      // Pelanggan, Stok, dan Pengeluaran; bentuk pil mengikuti motif bulat logo.
      floatingActionButtonTheme: FloatingActionButtonThemeData(
        backgroundColor: AppColors.accentGold,
        foregroundColor: AppColors.onAccentGold,
        elevation: 2,
        highlightElevation: 4,
        extendedTextStyle: AppTypography.bodyEmphasis.copyWith(color: AppColors.onAccentGold),
        shape: const StadiumBorder(),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: AppColors.surface,
        selectedColor: AppColors.primary, // tema 2026-11-30: pil dongker penuh saat dipilih
        checkmarkColor: AppColors.surface,
        side: const BorderSide(color: AppColors.borderStrong),
        labelStyle: AppTypography.bodyEmphasis.copyWith(fontSize: 13),
        secondaryLabelStyle: AppTypography.bodyEmphasis.copyWith(fontSize: 13, color: AppColors.surface),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.pill)),
        showCheckmark: false,
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: AppColors.surface,
        surfaceTintColor: Colors.transparent,
        elevation: 3,
        titleTextStyle: AppTypography.cardTitle,
        contentTextStyle: AppTypography.body,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.xl)),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: AppColors.surface,
        surfaceTintColor: Colors.transparent,
        showDragHandle: true,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.xl)),
        ),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? AppColors.surface : AppColors.textTertiary,
        ),
        trackColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? AppColors.primary : AppColors.borderStrong,
        ),
        trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: ButtonStyle(
          backgroundColor: WidgetStateProperty.resolveWith(
            (s) => s.contains(WidgetState.selected) ? AppColors.primaryTint : AppColors.surface,
          ),
          foregroundColor: WidgetStateProperty.resolveWith(
            (s) => s.contains(WidgetState.selected) ? AppColors.primaryDark : AppColors.textPrimary,
          ),
          side: const WidgetStatePropertyAll(BorderSide(color: AppColors.borderStrong)),
          textStyle: WidgetStatePropertyAll(AppTypography.bodyEmphasis),
        ),
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: AppColors.primary),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? AppColors.primary : null,
        ),
      ),
      listTileTheme: const ListTileThemeData(
        iconColor: AppColors.textSecondary,
        textColor: AppColors.textPrimary,
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: AppColors.textPrimary,
        contentTextStyle: AppTypography.body.copyWith(color: AppColors.surface),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppRadius.md)),
      ),
    );
  }
}
