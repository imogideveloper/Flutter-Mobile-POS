import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../../core/providers/session_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/theme/gaya_tombol.dart';
import '../../../../core/widgets/pita_header.dart';
import '../../../../core/widgets/app_button.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/empty_state.dart';
import '../../data/local/tables/kas_shift_table.dart' show KasShiftJenis;
import '../../domain/shift.dart';
import '../providers/shift_providers.dart';

final _formatRupiah = NumberFormat.currency(locale: 'id_ID', symbol: 'Rp', decimalDigits: 0);
final _formatWaktu = DateFormat('dd/MM/yyyy HH:mm');

class ShiftPage extends ConsumerWidget {
  const ShiftPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final outletId = ref.watch(currentOutletIdProvider);
    final shiftAktif = ref.watch(shiftTerbukaProvider(outletId));

    return Scaffold(
      appBar: AppBar(title: const Text('Shift')),
      body: shiftAktif.when(
        data: (shift) =>
            shift == null ? const _ShiftTertutup() : _ShiftTerbuka(shift: shift),
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, stackTrace) => Center(child: Text('Gagal memuat shift: $error')),
      ),
    );
  }
}

class _ShiftTertutup extends StatelessWidget {
  const _ShiftTertutup();

  @override
  Widget build(BuildContext context) {
    return EmptyState(
      icon: Icons.schedule_outlined,
      message: 'Tidak ada shift terbuka di outlet ini',
      action: FilledButton(
        key: const Key('shiftPage.bukaShift'),
        style: tombolEmas.copyWith(minimumSize: const WidgetStatePropertyAll(Size(220, 48))),
        onPressed: () => context.push('/shift/buka'),
        child: const Text('Buka Shift'),
      ),
    );
  }
}

class _ShiftTerbuka extends ConsumerWidget {
  const _ShiftTerbuka({required this.shift});

  final Shift shift;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dibukaPada = DateTime.fromMillisecondsSinceEpoch(shift.dibukaPada, isUtc: true).toLocal();
    final namaKasir = ref.watch(namaPenggunaProvider(shift.penggunaId)).value ?? '-';

    final kas = ref.watch(kasSeharusnyaSaatIniProvider(shift.id));

    // Pita dongker berisi perkiraan uang di laci (rancangan ulang 2026-12-02), lalu rincian dan aksi.
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PitaHeader(
          label: 'Uang di laci (perkiraan)',
          nilai: kas.maybeWhen(data: _formatRupiah.format, orElse: () => '...'),
          keterangan: 'Modal awal + tunai masuk + kas masuk - kas keluar - refund tunai',
          lencana: const LencanaPita('SHIFT TERBUKA'),
          nilaiKey: const Key('shiftPage.kasSeharusnya'),
        ),
        Expanded(child: Padding(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: ListView(
        children: [
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _BarisInfo(label: 'Kasir', value: namaKasir, key: const Key('shiftPage.namaKasir')),
                const SizedBox(height: AppSpacing.xs),
                _BarisInfo(label: 'Dibuka', value: _formatWaktu.format(dibukaPada)),
                const SizedBox(height: AppSpacing.xs),
                _BarisInfo(label: 'Modal awal', value: _formatRupiah.format(shift.modalAwal)),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xl),
          _DaftarKas(shiftId: shift.id),
          FilledButton(
            key: const Key('shiftPage.catatKas'),
            style: tombolEmas.copyWith(minimumSize: const WidgetStatePropertyAll(Size.fromHeight(48))),
            onPressed: () => context.push('/shift/kas', extra: shift.id),
            child: const Text('Catat Kas Masuk/Keluar'),
          ),
          const SizedBox(height: AppSpacing.sm),
          AppSecondaryButton(
            label: 'Tutup Shift',
            fullWidth: true,
            onPressed: () => context.push('/shift/tutup', extra: shift.id),
          ),
        ],
      ),
    )),
      ],
    );
  }
}

/// Kas masuk/keluar yang sudah dicatat di shift ini. Tanpa daftar ini kasir tidak bisa memeriksa apa
/// yang sudah dicatat (AT8), padahal angka ini ikut menentukan kas seharusnya saat tutup shift.
class _DaftarKas extends ConsumerWidget {
  const _DaftarKas({required this.shiftId});

  final String shiftId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final kas = ref.watch(kasShiftProvider(shiftId)).value ?? const [];
    if (kas.isEmpty) return const SizedBox.shrink();

    final masuk = kas.where((k) => k.jenis == KasShiftJenis.masuk).fold<int>(0, (a, k) => a + k.jumlah);
    final keluar = kas.where((k) => k.jenis == KasShiftJenis.keluar).fold<int>(0, (a, k) => a + k.jumlah);

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.xl),
      child: AppCard(
        key: const Key('shiftPage.daftarKas'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Kas masuk/keluar shift ini', style: AppTypography.cardTitle),
            const SizedBox(height: AppSpacing.md),
            for (final k in kas)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        '${DateFormat('HH:mm').format(DateTime.fromMillisecondsSinceEpoch(k.createdAt, isUtc: true).toLocal())} - ${k.keterangan}',
                        style: AppTypography.secondary,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Text(
                      '${k.jenis == KasShiftJenis.masuk ? '+' : '-'}${_formatRupiah.format(k.jumlah)}',
                      style: AppTypography.bodyEmphasis.copyWith(
                        color: k.jenis == KasShiftJenis.masuk ? AppColors.primary : AppColors.dangerText,
                      ),
                    ),
                  ],
                ),
              ),
            const Divider(height: AppSpacing.xl),
            _BarisInfo(label: 'Total kas masuk', value: _formatRupiah.format(masuk)),
            const SizedBox(height: AppSpacing.xs),
            _BarisInfo(label: 'Total kas keluar', value: _formatRupiah.format(keluar)),
          ],
        ),
      ),
    );
  }
}

class _BarisInfo extends StatelessWidget {
  const _BarisInfo({required this.label, required this.value, super.key});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: AppTypography.secondary),
        Text(value, style: AppTypography.bodyEmphasis),
      ],
    );
  }
}
