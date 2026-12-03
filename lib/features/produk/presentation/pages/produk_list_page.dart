import 'package:collection/collection.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../../core/router/app_shell.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../auth/presentation/providers/auth_providers.dart';
import '../../../fitur/presentation/providers/feature_gate_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/empty_state.dart';
import '../../../stok/domain/stok_item.dart';
import '../../../stok/presentation/providers/stok_providers.dart';
import '../../data/local/tables/produk_table.dart' show ProdukTipe;
import '../../domain/produk.dart';
import '../../domain/margin_produk.dart';
import '../providers/produk_providers.dart';
import '../../../transaksi/presentation/pages/kasir_page.dart' show inisialProduk;
import '../../../transaksi/presentation/providers/harga_keranjang_provider.dart' show pengaturanOutletProvider;

import 'package:apps_pos/core/utils/pesan_gagal.dart';
final _formatRupiah = NumberFormat.currency(locale: 'id_ID', symbol: 'Rp', decimalDigits: 0);

enum _FilterChip { semua, stokMenipis, marginRendah, nonaktif }

(Color bg, Color fg) _tintUntukTipe(ProdukTipe tipe) => switch (tipe) {
  ProdukTipe.barang => (AppColors.brownBg, AppColors.brownText),
  ProdukTipe.jasa => (AppColors.indigoBg, AppColors.indigoText),
  ProdukTipe.bahanBaku => (AppColors.borderDefault, AppColors.textSecondary),
  ProdukTipe.bundling => (AppColors.primaryTint, AppColors.primaryDark),
};

String _labelTipe(ProdukTipe tipe) => switch (tipe) {
  ProdukTipe.barang => 'Barang',
  ProdukTipe.jasa => 'Jasa',
  ProdukTipe.bahanBaku => 'Bahan baku · tidak dijual',
  ProdukTipe.bundling => 'Bundling',
};

class ProdukListPage extends ConsumerStatefulWidget {
  const ProdukListPage({super.key});

  @override
  ConsumerState<ProdukListPage> createState() => _ProdukListPageState();
}

class _ProdukListPageState extends ConsumerState<ProdukListPage> {
  _FilterChip _filter = _FilterChip.semua;
  String _kataCari = '';

  @override
  Widget build(BuildContext context) {
    final tokoId = ref.watch(currentTokoIdProvider);
    final outletId = ref.watch(currentOutletIdProvider);
    final penggunaId = ref.watch(currentPenggunaIdProvider);
    final penggunaAktif = ref.watch(penggunaAktifProvider(tokoId));
    final namaPengguna = penggunaAktif.maybeWhen(
      data: (items) => items.where((p) => p.id == penggunaId).firstOrNull?.nama,
      orElse: () => null,
    );
    final stokOutlet = ref.watch(stokOutletProvider(outletId));
    // Batas margin diatur per outlet (Pengaturan struk); HPP hanya tampil di halaman ini yang dijaga izin produk.kelola.
    final batasMargin = ref.watch(pengaturanOutletProvider(outletId)).value?.batasMargin ?? batasMarginBawaan;
    final produkAsync = _filter == _FilterChip.nonaktif
        ? ref.watch(produkSemuaProvider)
        : ref.watch(produkAktifProvider);

    final stokByProdukId = <String, StokItem>{
      for (final item in stokOutlet.maybeWhen(data: (v) => v, orElse: () => const <StokItem>[]))
        item.produkId: item,
    };
    final jumlahMenipis = stokByProdukId.values.where((s) => s.stokMenipis).length;
    final jumlahMarginRendah = produkAsync.maybeWhen(
      data: (items) => items
          .where((p) => p.aktif && statusMargin(hargaJual: p.hargaJual, hpp: p.hpp, batasPersen: batasMargin) == StatusMargin.rendah)
          .length,
      orElse: () => 0,
    );

    return Scaffold(
      appBar: AppBar(
        leading: tombolMenuShell(context),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('Produk'),
            if (namaPengguna != null)
              Text(namaPengguna, style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => context.push('/stok'),
            style: TextButton.styleFrom(foregroundColor: AppColors.surface), // di atas header dongker
            child: const Text('Kelola stok'),
          ),
          // Pintasan yang berhubungan dengan produk. Shift, pajak, pengguna, dan keluar ada di tab Lainnya.
          PopupMenuButton<String>(
            key: const Key('produk.menuLainnya'),
            tooltip: 'Menu produk',
            onSelected: (value) => context.push(value),
            itemBuilder: (context) {
              final gate = ref.read(featureGateProvider).value;
              bool tampil(String kode) => gate == null || (gate.relevan(kode) && gate.has(kode));
              return [
                const PopupMenuItem(value: '/kategori', child: Text('Kategori produk')),
                if (tampil('product_options'))
                  const PopupMenuItem(value: '/grup-tambahan', child: Text('Varian & tambahan')),
                if (tampil('ekspor_impor'))
                  const PopupMenuItem(value: '/impor-produk', child: Text('Impor & ekspor produk')),
              ];
            },
          ),
        ],
      ),
      body: Column(
        children: [
          // Kolom cari di pita dongker, saringan di bawahnya (tema 2026-11-30).
          Container(
            color: AppColors.primary,
            padding: const EdgeInsets.fromLTRB(AppSpacing.xl, 0, AppSpacing.xl, AppSpacing.md),
            child: TextField(
                  decoration: InputDecoration(
                    prefixIcon: const Icon(Icons.search, size: 20),
                    hintText: 'Cari produk',
                    isDense: true,
                    filled: true,
                    fillColor: AppColors.surface,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(999), borderSide: BorderSide.none),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(999), borderSide: BorderSide.none),
                  ),
                  onChanged: (value) => setState(() => _kataCari = value.trim().toLowerCase()),
                ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(AppSpacing.xl, AppSpacing.md, AppSpacing.xl, 0),
            child: Column(
              children: [
                SizedBox(
                  height: 34,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    children: [
                      _FilterChipButton(
                        label: 'Semua',
                        selected: _filter == _FilterChip.semua,
                        onTap: () => setState(() => _filter = _FilterChip.semua),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      _FilterChipButton(
                        label: 'Stok menipis · $jumlahMenipis',
                        variant: _ChipVariant.warning,
                        selected: _filter == _FilterChip.stokMenipis,
                        onTap: () => setState(() => _filter = _FilterChip.stokMenipis),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      _FilterChipButton(
                        key: const Key('produkList.filterMarginRendah'),
                        label: 'Margin rendah · $jumlahMarginRendah',
                        variant: _ChipVariant.warning,
                        selected: _filter == _FilterChip.marginRendah,
                        onTap: () => setState(() => _filter = _FilterChip.marginRendah),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      _FilterChipButton(
                        label: 'Nonaktif',
                        selected: _filter == _FilterChip.nonaktif,
                        onTap: () => setState(() => _filter = _FilterChip.nonaktif),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: produkAsync.when(
              data: (items) {
                var tampil = items.where((p) {
                  if (_filter == _FilterChip.nonaktif) return !p.aktif;
                  if (_filter == _FilterChip.stokMenipis) {
                    return stokByProdukId[p.id]?.stokMenipis ?? false;
                  }
                  if (_filter == _FilterChip.marginRendah) {
                    return statusMargin(hargaJual: p.hargaJual, hpp: p.hpp, batasPersen: batasMargin) == StatusMargin.rendah;
                  }
                  return true;
                });
                if (_kataCari.isNotEmpty) {
                  tampil = tampil.where((p) => p.nama.toLowerCase().contains(_kataCari));
                }
                final list = tampil.toList();

                if (list.isEmpty) {
                  return const EmptyState(
                    icon: Icons.inventory_2_outlined,
                    message: 'Belum ada produk',
                  );
                }
                return ListView.separated(
                  padding: const EdgeInsets.all(AppSpacing.xl),
                  itemCount: list.length,
                  separatorBuilder: (context, index) => const SizedBox(height: AppSpacing.sm),
                  itemBuilder: (context, index) {
                    final produk = list[index];
                    final stok = stokByProdukId[produk.id];
                    return _ProdukRow(produk: produk, stok: stok, batasMargin: batasMargin);
                  },
                );
              },
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, stackTrace) => Center(child: Text(pesanGagal(error, 'Gagal memuat produk'))),
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push('/produk/tambah'),
        backgroundColor: AppColors.accentGold, // tombol emas (tema 2026-11-30)
        foregroundColor: AppColors.onAccentGold,
        shape: const StadiumBorder(),
        icon: const Icon(Icons.add),
        label: const Text('Produk'),
      ),
    );
  }
}

class _FilterChipButton extends StatelessWidget {
  const _FilterChipButton({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.variant,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final _ChipVariant? variant;

  @override
  Widget build(BuildContext context) {
    final (bg, fg, border) = selected
        ? (AppColors.primary, AppColors.surface, AppColors.primary)
        : variant == _ChipVariant.warning
        ? (AppColors.warningBg, AppColors.warningTextStrong, AppColors.warningBg)
        : (AppColors.surface, AppColors.textPrimary, AppColors.borderDefault);

    return Material(
      color: bg,
      shape: StadiumBorder(side: BorderSide(color: border)),
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
          alignment: Alignment.center,
          child: Text(
            label,
            style: AppTypography.secondary.copyWith(fontWeight: FontWeight.w600, color: fg, fontSize: 13),
          ),
        ),
      ),
    );
  }
}

enum _ChipVariant { warning }

class _ProdukRow extends StatelessWidget {
  const _ProdukRow({required this.produk, required this.stok, required this.batasMargin});

  final Produk produk;
  final StokItem? stok;
  final int batasMargin;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = _tintUntukTipe(produk.tipe);
    // Kotak inisial seperti kartu Kasir (tema 2026-11-30).
    final initial = Container(
      width: 46,
      height: 46,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
      child: Text(inisialProduk(produk.nama), style: TextStyle(color: fg, fontWeight: FontWeight.w700, fontSize: 15)),
    );

    String stokLabel;
    Color stokColor;
    if (!produk.lacakStok) {
      stokLabel = '';
      stokColor = AppColors.textSecondary;
    } else if (stok == null || stok!.jumlah <= 0) {
      stokLabel = 'Habis';
      stokColor = AppColors.dangerText;
    } else if (stok!.stokMenipis) {
      stokLabel = 'Sisa ${stok!.jumlah.toStringAsFixed(0)}';
      stokColor = AppColors.warningTextStrong;
    } else {
      stokLabel = 'Stok ${stok!.jumlah.toStringAsFixed(0)}';
      stokColor = AppColors.textSecondary;
    }

    final statusMargin_ = statusMargin(hargaJual: produk.hargaJual, hpp: produk.hpp, batasPersen: batasMargin);
    final persen = marginPersen(hargaJual: produk.hargaJual, hpp: produk.hpp);
    final marginLabel = switch (statusMargin_) {
      StatusMargin.rendah => 'Margin rendah $persen% (batas $batasMargin%)',
      StatusMargin.hppKosong => 'HPP belum diisi',
      _ => null,
    };

    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => context.push('/produk/tambah', extra: produk),
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.borderDefault),
          ),
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: [
              initial,
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(produk.nama, style: AppTypography.bodyEmphasis),
                    Text(_labelTipe(produk.tipe), style: AppTypography.secondary),
                    if (marginLabel != null)
                      Text(
                        marginLabel,
                        key: Key('produkList.margin.${produk.id}'),
                        style: AppTypography.secondary.copyWith(
                          fontWeight: FontWeight.w600,
                          color: statusMargin_ == StatusMargin.rendah ? AppColors.warningTextStrong : AppColors.textTertiary,
                        ),
                      ),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    produk.dijual ? _formatRupiah.format(produk.hargaJual) : '—',
                    style: AppTypography.moneyAmount.copyWith(color: AppColors.primary),
                  ),
                  if (stokLabel.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: AppSpacing.xs),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          // Hanya stok habis/menipis yang diberi latar; stok normal cukup teks biasa supaya
                          // daftar tidak dipenuhi warna.
                          color: stokColor == AppColors.dangerText
                              ? AppColors.dangerBg
                              : stokColor == AppColors.warningTextStrong
                                  ? AppColors.warningBg
                                  : Colors.transparent,
                          borderRadius: BorderRadius.circular(AppRadius.pill),
                        ),
                        child: Text(
                          stokLabel,
                          style: AppTypography.secondary.copyWith(
                            fontWeight: FontWeight.w600,
                            fontSize: 12,
                            color: stokColor,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
