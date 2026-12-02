import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../../core/network/sync_repository.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/theme/gaya_tombol.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/app_toast.dart';
import '../../../../core/widgets/empty_state.dart';
import '../../../../core/widgets/pita_header.dart';
import '../../domain/alur_status_pesanan.dart';
import '../../domain/estimasi_pesanan.dart';
import '../../domain/pesan_pesanan_siap.dart';
import '../../../../core/providers/toko_profile_provider.dart';
import '../../../../core/struk/kirim_whatsapp_helper.dart';
import '../../../pelanggan/presentation/providers/pelanggan_providers.dart';
import '../../data/local/tables/transaksi_table.dart' show StatusPesanan;
import '../../domain/pesanan_status.dart';
import '../providers/status_pesanan_providers.dart';
import '../providers/harga_keranjang_provider.dart' show pengaturanOutletProvider;
import '../providers/transaksi_providers.dart';

final _formatJam = DateFormat('HH:mm');

/// Halaman Status Pesanan (dokumen IMOGI no. 26): pesanan hari ini beserta
/// tahapnya. Pelayan/barista menekan tombol untuk memajukan satu tahap
/// (Baru, Diproses, Siap, Selesai; katering Dipesan, Dimasak, Siap kirim,
/// Dikirim, Selesai). Perubahan tersimpan lokal lebih dulu dan dikirim ke
/// server saat sync, jadi tetap jalan saat offline.
class StatusPesananPage extends ConsumerWidget {
  const StatusPesananPage({super.key});

  Future<void> _maju(WidgetRef ref, BuildContext context, PesananStatus p, TahapStatus tahap) async {
    await ref.read(transaksiRepositoryProvider).ubahStatusPesanan(p.id, tahap.kode);
    ref.invalidate(pesananHariIniProvider);
    // Best-effort: kalau offline/gagal, perubahan tetap terkirim pada sync berikutnya.
    unawaited(ref.read(syncRepositoryProvider).jalankan().then((_) {}, onError: (_) {}));
    if (context.mounted) {
      showAppToast(context, message: '${p.judul}: ${tahap.label}', variant: ToastVariant.success);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pesananAsync = ref.watch(pesananHariIniProvider);
    final alurStandar = ref.watch(alurStatusPesananProvider).value ?? AlurStatusPesanan.untuk(null);
    final alurAntar = ref.watch(alurAntarStatusPesananProvider).value ?? AlurStatusPesanan.untuk(null, termasukDiantar: true);
    AlurStatusPesanan alurUntuk(PesananStatus p) => p.antar ? alurAntar : alurStandar;
    final outletId = ref.watch(currentOutletIdProvider);
    final estimasiMenit = ref.watch(pengaturanOutletProvider(outletId)).value?.estimasiMenit ?? 0;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Status pesanan'),
        actions: [
          IconButton(
            key: const Key('statusPesanan.muatUlang'),
            tooltip: 'Muat ulang',
            icon: const Icon(Icons.refresh),
            onPressed: () => ref.invalidate(pesananHariIniProvider),
          ),
        ],
      ),
      body: pesananAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Gagal memuat pesanan: $e')),
        data: (semua) {
          if (semua.isEmpty) {
            return const EmptyState(
              icon: Icons.receipt_long_outlined,
              message: 'Belum ada pesanan hari ini',
            );
          }
          final aktif = [for (final p in semua) if (!alurUntuk(p).sudahSelesai(p.status)) p];
          final tuntas = [for (final p in semua) if (alurUntuk(p).sudahSelesai(p.status)) p];
          // Pita dongker (rancangan ulang 2026-12-02): berapa pesanan yang perlu ditangani sekarang.
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              PitaHeader(
                label: 'Perlu ditangani',
                nilai: '${aktif.length}',
                nilaiKey: const Key('statusPesanan.jumlahAktif'),
                keterangan: '${tuntas.length} pesanan sudah selesai hari ini',
              ),
              Expanded(child: ListView(
            padding: const EdgeInsets.all(AppSpacing.xl),
            children: [
              Text('Perlu ditangani (${aktif.length})', style: AppTypography.cardTitle),
              const SizedBox(height: AppSpacing.sm),
              if (aktif.isEmpty)
                Text('Semua pesanan sudah selesai', style: AppTypography.secondary)
              else
                for (final p in aktif) _kartu(context, ref, p, alurUntuk(p), estimasiMenit),
              if (tuntas.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.xl),
                Text('Selesai hari ini (${tuntas.length})', style: AppTypography.cardTitle),
                const SizedBox(height: AppSpacing.sm),
                for (final p in tuntas) _kartu(context, ref, p, alurUntuk(p), estimasiMenit),
              ],
            ],
          )),
            ],
          );
        },
      ),
    );
  }

  Widget _kartu(BuildContext context, WidgetRef ref, PesananStatus p, AlurStatusPesanan alur, int estimasiMenit) {
    final estimasi = labelEstimasiPesanan(
      tanggalMs: p.tanggal,
      menit: estimasiMenit,
      status: p.status,
      sekarang: DateTime.now(),
    );
    final berikut = alur.berikutnya(p.status);
    final waktu = _formatJam.format(DateTime.fromMillisecondsSinceEpoch(p.tanggal, isUtc: true).toLocal());
    final tuntas = alur.sudahSelesai(p.status);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: AppCard(
        key: Key('statusPesanan.kartu.${p.id}'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(p.judul, style: AppTypography.headerTitle.copyWith(fontSize: 20))),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: tuntas ? AppColors.surface : AppColors.primaryTint,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: tuntas ? AppColors.borderDefault : AppColors.primaryTintBorder),
                  ),
                  child: Text(
                    alur.label(p.status),
                    key: Key('statusPesanan.status.${p.id}'),
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: tuntas ? AppColors.textTertiary : AppColors.primaryDark,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 2),
            Text('$waktu · ${p.nomorStruk}', style: AppTypography.secondary),
            const SizedBox(height: AppSpacing.xs),
            Text(p.ringkasanItem),
            if (estimasi != null)
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Text(
                  estimasi,
                  key: Key('statusPesanan.estimasi.${p.id}'),
                  style: AppTypography.secondary.copyWith(
                    fontWeight: FontWeight.w700,
                    color: estimasiTerlambat(estimasi) ? AppColors.dangerText : AppColors.primaryDark,
                  ),
                ),
              ),
            if (p.status == StatusPesanan.siap && p.pelangganId != null)
              _TombolKabariPelanggan(pesanan: p),
            if (berikut != null) ...[
              const SizedBox(height: AppSpacing.sm),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                      style: tombolEmas,
                  key: Key('statusPesanan.maju.${p.id}'),
                  onPressed: () => _maju(ref, context, p, berikut),
                  child: Text(berikut.labelAksi ?? berikut.label),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Tombol "Kabari pelanggan" (WhatsApp) saat pesanan Siap. Hanya tampil bila pelanggan pesanan
/// ini punya nomor HP; pesan dibuka di WhatsApp dan dikirim manual oleh kasir.
class _TombolKabariPelanggan extends ConsumerWidget {
  const _TombolKabariPelanggan({required this.pesanan});

  final PesananStatus pesanan;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pelanggan = ref.watch(_pelangganPesananProvider(pesanan.pelangganId!)).value;
    final noHp = pelanggan?.noHp;
    if (noHp == null || noHp.trim().isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: AppSpacing.sm),
      child: SizedBox(
        width: double.infinity,
        child: OutlinedButton.icon(
          key: Key('statusPesanan.kabari.${pesanan.id}'),
          icon: const Icon(Icons.chat_outlined, size: 18),
          label: const Text('Kabari pelanggan (WhatsApp)'),
          onPressed: () async {
            final namaToko = (await ref.read(tokoProfileProvider.future))?.namaToko;
            await kirimStrukWhatsApp(
              noHpPelanggan: noHp,
              teks: pesanPesananSiap(
                judul: pesanan.judul,
                antar: pesanan.antar,
                namaPelanggan: pelanggan?.nama,
                namaToko: namaToko,
              ),
            );
          },
        ),
      ),
    );
  }
}

final _pelangganPesananProvider = FutureProvider.family((ref, String id) {
  return ref.watch(pelangganDaoProvider).pelangganById(id);
});
