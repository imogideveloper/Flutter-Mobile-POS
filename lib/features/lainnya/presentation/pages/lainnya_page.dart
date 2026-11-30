import 'package:collection/collection.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/legacy.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../widgets/dialog_logout_usaha.dart';
import '../../../../core/auth/kunci_layar.dart';
import '../../../../core/network/backend_exception.dart';
import '../../../../core/network/sync_repository.dart';
import '../../../../core/providers/izin_provider.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/providers/toko_profile_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/app_toast.dart';
import '../../../../core/widgets/fitur_terkunci.dart';
import '../../../../core/widgets/logo_aplikasi.dart';
import '../../../../core/widgets/section_header.dart';
import '../../../../core/widgets/settings_menu_row.dart';
import '../../../auth/presentation/providers/auth_providers.dart';
import '../../../fitur/presentation/providers/feature_gate_provider.dart';
import '../../../../core/printer/pengaturan_printer_providers.dart';
import '../../../pelanggan/presentation/providers/pelanggan_providers.dart';
import '../../../shift/presentation/providers/shift_providers.dart';
import '../../../stok/presentation/providers/stok_providers.dart';
import '../../../transaksi/presentation/providers/transaksi_providers.dart';

final _formatWaktu = DateFormat('HH.mm');

/// Sesuai mockup "Lainnya": kartu profil toko, kartu status sync, 3 grup
/// menu (Operasional/Toko/Akun) - SEMUA baris sudah tersambung ke halaman
/// nyata (termasuk F3.F Paket langganan, item terakhir yang masih stub).
/// Tombol "Sync" sudah memanggil SyncRepository sungguhan (push transaksi
/// + pull data master) - lihat core/network/sync_repository.dart.
class LainnyaPage extends ConsumerWidget {
  const LainnyaPage({super.key});

  Future<void> _pilihKunciLayar(BuildContext context, WidgetRef ref) async {
    final sekarang = ref.read(kunciLayarMenitProvider).value ?? 0;
    final pilihan = await showModalBottomSheet<int>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(
              padding: EdgeInsets.all(16),
              child: Text(
                'Kunci layar otomatis: HP kembali ke layar PIN bila tidak disentuh selama waktu ini.',
                textAlign: TextAlign.center,
              ),
            ),
            for (final m in pilihanKunciLayarMenit)
              ListTile(
                key: Key('kunciLayar.pilih.$m'),
                title: Text(labelKunciLayar(m)),
                trailing: m == sekarang ? const Icon(Icons.check) : null,
                onTap: () => Navigator.pop(ctx, m),
              ),
          ],
        ),
      ),
    );
    if (pilihan != null) await ref.read(kunciLayarMenitProvider.notifier).atur(pilihan);
  }

  Future<void> _sinkronManual(BuildContext context, WidgetRef ref) async {
    showAppToast(
      context,
      message: 'Sinkronisasi dimulai...',
      variant: ToastVariant.info,
    );
    try {
      final hasil = await ref.read(syncRepositoryProvider).jalankan();
      // Status gating paket (FeatureGate) baru diperbarui lewat pull -
      // invalidate manual krn providernya FutureProvider satu-shot (bukan
      // reaktif otomatis, lihat catatan di feature_gate_provider.dart).
      ref.invalidate(featureGateProvider);
      if (!context.mounted) return;
      showAppToast(
        context,
        message:
            '${hasil.transaksiTerkirim} transaksi terkirim, '
            '${hasil.jumlahDiterimaPull} data master diperbarui'
            '${hasil.transaksiDitolak > 0 ? ' (${hasil.transaksiDitolak} ditolak)' : ''}',
        variant: hasil.transaksiDitolak > 0
            ? ToastVariant.warning
            : ToastVariant.success,
      );
    } on BackendException catch (e) {
      if (context.mounted) {
        showAppToast(
          context,
          message: 'Sync gagal: ${e.message}',
          variant: ToastVariant.danger,
        );
      }
    } finally {
      // Penghitung "menunggu sync" adalah FutureProvider satu-shot: tanpa ini angkanya
      // tertinggal di nilai lama walau server sudah menerima transaksinya.
      ref.invalidate(transaksiBelumSyncCountProvider);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokoId = ref.watch(currentTokoIdProvider);
    final outletId = ref.watch(currentOutletIdProvider);
    final profilAsync = ref.watch(tokoProfileProvider);
    final penggunaId = ref.watch(currentPenggunaIdProvider);
    final penggunaListAsync = ref.watch(penggunaAktifProvider(tokoId));
    final roleListAsync = ref.watch(roleBawaanProvider);
    final belumSyncAsync = ref.watch(transaksiBelumSyncCountProvider);
    final shiftAsync = ref.watch(shiftTerbukaProvider(outletId));
    final pelangganAsync = ref.watch(pelangganAktifProvider);
    final stokAsync = ref.watch(stokOutletProvider(outletId));

    final namaToko = profilAsync.value?.namaToko ?? 'Toko saya';
    final penggunaSaatIni = penggunaListAsync.value
        ?.where((p) => p.id == penggunaId)
        .firstOrNull;
    final roleSaatIni = roleListAsync.value
        ?.where((r) => r.id == penggunaSaatIni?.roleId)
        .firstOrNull;
    final subtitlProfil = [
      if (penggunaSaatIni != null) penggunaSaatIni.nama,
      if (roleSaatIni != null) roleSaatIni.nama,
      'Outlet Pusat',
    ].join(' · ');

    final jumlahBelumSync = belumSyncAsync.value ?? 0;
    final jumlahPelanggan = pelangganAsync.value?.length ?? 0;
    final jumlahMenipis =
        stokAsync.value?.where((s) => s.stokMenipis).length ?? 0;
    final jumlahKaryawan = penggunaListAsync.value?.length ?? 0;
    final shift = shiftAsync.value;

    // Menu yang bukan hak role disembunyikan (kasir tidak melihat Pengguna/Pengaturan/Stok).
    // Selama izin belum termuat, semua menu terbatas disembunyikan (aman secara bawaan).
    final izinSaya = ref.watch(izinSayaProvider).value ?? const <String>{};
    final kataCari = ref.watch(_kataCariMenuProvider);
    Widget bila(String kodeIzin, Widget row) =>
        izinSaya.contains(kodeIzin) ? row : const SizedBox.shrink();

    // Satu grup menu (judul + kartu). Grup yang semua barisnya disembunyikan izin tidak digambar sama sekali,
    // supaya peran terbatas tidak melihat judul dengan kartu kosong.
    List<Widget> grup(String judul, List<Widget> baris) {
      // Kolom "Cari menu" (tema 2026-11-30): baris yang labelnya tidak cocok disembunyikan.
      if (kataCari.isNotEmpty) {
        baris = [for (final w in baris) _cocokCari(w, kataCari) ? w : const SizedBox.shrink()];
      }
      final tampak = baris.where((w) => !(w is SizedBox && w.width == 0 && w.height == 0));
      if (tampak.isEmpty) return const [];
      return [
        SectionHeader(label: judul),
        AppCard(padding: EdgeInsets.zero, child: Column(children: baris)),
        const SizedBox(height: AppSpacing.lg),
      ];
    }

    final paket = ref.watch(featureGateProvider).value?.paket;
    final pintasan = <_Pintasan>[
      if (izinSaya.contains('shift.buka_tutup')) const _Pintasan('Tutup shift', Icons.lock_clock_outlined, '/shift'),
      if (izinSaya.contains('laporan.lihat'))
        const _Pintasan('Laporan keuangan', Icons.account_balance_outlined, '/laporan-keuangan'),
      if (izinSaya.contains('pelanggan.kelola')) const _Pintasan('Pelanggan', Icons.people_alt_outlined, '/pelanggan'),
      if (izinSaya.contains('stok.kelola')) const _Pintasan('Stok', Icons.inventory_2_outlined, '/stok'),
    ];

    return Scaffold(
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Kepala dongker berlogo (tema 2026-11-30): logo, usaha, peran, paket, dan status sinkron.
            Container(
              key: const Key('lainnya.kepala'),
              color: AppColors.primary,
              padding: EdgeInsets.fromLTRB(
                AppSpacing.xl,
                MediaQuery.paddingOf(context).top + AppSpacing.lg,
                AppSpacing.xl,
                AppSpacing.lg,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      const LogoAplikasi(ukuran: 44, warna: AppColors.surface),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              namaToko,
                              style: AppTypography.cardTitle.copyWith(color: AppColors.surface),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            Text(
                              subtitlProfil,
                              style: AppTypography.secondary.copyWith(color: AppColors.onPrimaryMuted),
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      // Nama paket sungguhan dari cache sync (bukan tulisan tetap); disembunyikan bila belum pernah sync.
                      if (paket != null && paket.trim().isNotEmpty)
                        Container(
                          key: const Key('lainnya.lencanaPaket'),
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                          decoration: BoxDecoration(
                            color: AppColors.accentGold,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            paket,
                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.onAccentGold),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Container(
                    padding: const EdgeInsets.fromLTRB(AppSpacing.md, AppSpacing.xs, AppSpacing.xs, AppSpacing.xs),
                    decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(12)),
                    child: Row(
                      children: [
                        Container(
                          width: 8,
                          height: 8,
                          decoration: BoxDecoration(
                            color: jumlahBelumSync == 0 ? AppColors.accentGreenSoft : AppColors.accentGold,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: AppSpacing.sm),
                        Expanded(
                          child: Text(
                            jumlahBelumSync == 0
                                ? 'Semua transaksi tersinkron'
                                : '$jumlahBelumSync transaksi menunggu sync',
                            style: AppTypography.secondary.copyWith(color: AppColors.surface),
                          ),
                        ),
                        TextButton(
                          onPressed: () => _sinkronManual(context, ref),
                          style: TextButton.styleFrom(foregroundColor: AppColors.surface),
                          child: const Text('Sync'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(AppSpacing.xl),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Kolom cari menu (tema 2026-11-30): menyaring baris menu menurut label.
                  TextField(
                    key: const Key('lainnya.cariMenu'),
                    decoration: InputDecoration(
                      prefixIcon: const Icon(Icons.search, size: 20),
                      hintText: 'Cari menu',
                      isDense: true,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(999)),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(999),
                        borderSide: const BorderSide(color: AppColors.borderDefault),
                      ),
                    ),
                    onChanged: (v) => ref.read(_kataCariMenuProvider.notifier).state = v.trim().toLowerCase(),
                  ),
                  if (kataCari.isEmpty && pintasan.isNotEmpty) ...[
                    const SizedBox(height: AppSpacing.lg),
                    const SectionHeader(label: 'Sering dipakai'),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start, // label dua baris tidak menggeser ikon
                      children: [
                        for (final p in pintasan)
                          Expanded(
                            child: InkWell(
                              key: Key('lainnya.pintasan.${p.rute}'),
                              borderRadius: BorderRadius.circular(12),
                              onTap: () => context.push(p.rute),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
                                child: Column(
                                  children: [
                                    Container(
                                      width: 44,
                                      height: 44,
                                      decoration:
                                          const BoxDecoration(color: AppColors.primaryTint, shape: BoxShape.circle),
                                      child: Icon(p.ikon, color: AppColors.primary, size: 22),
                                    ),
                                    const SizedBox(height: AppSpacing.xs),
                                    Text(
                                      p.label,
                                      textAlign: TextAlign.center,
                                      maxLines: 2,
                                      style: AppTypography.secondary.copyWith(fontSize: 11, color: AppColors.primaryLight),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                  const SizedBox(height: AppSpacing.lg),
            ...grup('Penjualan', [
                  bila(
                    'shift.buka_tutup',
                    SettingsMenuRow(
                      label: 'Tutup shift',
                      ikon: Icons.lock_clock_outlined,
                      value: shift == null
                          ? 'Shift tutup'
                          : 'sejak ${_formatWaktu.format(DateTime.fromMillisecondsSinceEpoch(shift.dibukaPada, isUtc: true).toLocal())}',
                      onTap: () => context.push('/shift'),
                    ),
                  ),
                  bila(
                    'shift.buka_tutup',
                    SettingsMenuRow(
                      label: 'Kas keluar / masuk',
                      ikon: Icons.payments_outlined,
                      value: 'Lihat shift',
                      onTap: () => context.push('/shift'),
                    ),
                  ),
                  bila(
                    'transaksi.buat',
                    FiturTerkunci(
                      kode: 'pay_later',
                      child: SettingsMenuRow(
                        label: 'Order belum dibayar',
                        ikon: Icons.pending_actions_outlined,
                        value: 'Terima order, bayar nanti',
                        onTap: () => context.push('/order-belum-dibayar'),
                      ),
                    ),
                  ),
                  Consumer(
                    builder: (context, ref, _) {
                      final punya =
                          ref
                              .watch(featureGateProvider)
                              .value
                              ?.has('status_pesanan') ??
                          false;
                      if (!punya || !izinSaya.contains('pesanan.status')) return const SizedBox.shrink();
                      return SettingsMenuRow(
                        label: 'Status pesanan',
                        ikon: Icons.soup_kitchen_outlined,
                        value: 'Pantau',
                        onTap: () => context.push('/status-pesanan'),
                      );
                    },
                  ),
            ]),
            ...grup('Pelanggan', [
                  bila(
                    'pelanggan.kelola',
                    FiturTerkunci(
                      kode: 'prepaid_revenue',
                      child: SettingsMenuRow(
                        label: 'Deposit pelanggan',
                        ikon: Icons.account_balance_wallet_outlined,
                        value: 'Saldo di muka',
                        onTap: () => context.push('/deposit'),
                      ),
                    ),
                  ),
                  bila(
                    'pelanggan.kelola',
                    FiturTerkunci(
                      kode: 'survei',
                      child: SettingsMenuRow(
                        label: 'Survei pelanggan',
                        ikon: Icons.rate_review_outlined,
                        value: 'Kepuasan & saran',
                        onTap: () => context.push('/survei'),
                      ),
                    ),
                  ),
                  bila(
                    'pelanggan.kelola',
                    FiturTerkunci(
                      kode: 'customer_broadcast',
                      child: SettingsMenuRow(
                        label: 'Kirim WA ke pelanggan',
                        ikon: Icons.campaign_outlined,
                        value: 'Banyak penerima',
                        onTap: () => context.push('/kirim-massal'),
                      ),
                    ),
                  ),
                  bila(
                    'pelanggan.kelola',
                    FiturTerkunci(
                      kode: 'customer_import',
                      child: SettingsMenuRow(
                        label: 'Impor pelanggan',
                        ikon: Icons.upload_file_outlined,
                        value: 'CSV',
                        onTap: () => context.push('/impor-pelanggan'),
                      ),
                    ),
                  ),
                  bila(
                    'pelanggan.kelola',
                    SettingsMenuRow(
                      label: 'Pelanggan',
                      ikon: Icons.people_alt_outlined,
                      value: '$jumlahPelanggan',
                      onTap: () => context.push('/pelanggan'),
                    ),
                  ),
            ]),
            ...grup('Tim', [
                  FiturTerkunci(
                    kode: 'absensi',
                    child: SettingsMenuRow(
                      label: 'Absensi',
                      ikon: Icons.how_to_reg_outlined,
                      value: 'Masuk / keluar',
                      onTap: () => context.push('/absensi'),
                    ),
                  ),
                  FiturTerkunci(
                    kode: 'staff_schedule',
                    child: SettingsMenuRow(
                      label: 'Jadwal & cuti',
                      ikon: Icons.event_available_outlined,
                      value: 'Shift / cuti',
                      onTap: () => context.push('/jadwal-cuti'),
                    ),
                  ),
            ]),
            ...grup('Keuangan', [
                  bila(
                    'laporan.keuangan',
                    FiturTerkunci(
                      kode: 'tax_recap',
                      child: SettingsMenuRow(
                        label: 'Rekap pajak',
                        ikon: Icons.receipt_long_outlined,
                        value: 'PPN / PPh',
                        onTap: () => context.push('/rekap-pajak'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.keuangan',
                    FiturTerkunci(
                      kode: 'profit_loss',
                      child: SettingsMenuRow(
                        label: 'Laba rugi',
                        ikon: Icons.trending_up,
                        value: 'Lihat',
                        onTap: () => context.push('/laba-rugi'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.keuangan',
                    FiturTerkunci(
                      kode: 'consolidation',
                      child: SettingsMenuRow(
                        label: 'Laba rugi konsolidasi',
                        ikon: Icons.account_tree_outlined,
                        value: 'Semua outlet',
                        onTap: () => context.push('/laba-rugi-konsolidasi'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.lihat',
                    FiturTerkunci(
                      kode: 'year_end_closing',
                      child: SettingsMenuRow(
                        label: 'Tutup buku',
                        ikon: Icons.event_busy_outlined,
                        value: 'Kunci periode',
                        onTap: () => context.push('/tutup-buku'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.lihat',
                    FiturTerkunci(
                      kode: 'ledger',
                      child: SettingsMenuRow(
                        label: 'Laporan keuangan',
                        ikon: Icons.account_balance_outlined,
                        value: 'Neraca & arus kas',
                        onTap: () => context.push('/laporan-keuangan'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.lihat',
                    FiturTerkunci(
                      kode: 'journal',
                      child: SettingsMenuRow(
                        label: 'Bagan akun (CoA)',
                        ikon: Icons.account_tree_outlined,
                        value: 'Akun standar',
                        onTap: () => context.push('/bagan-akun'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.lihat',
                    FiturTerkunci(
                      kode: 'accounting_export',
                      child: SettingsMenuRow(
                        label: 'Ekspor ke software akuntansi',
                        ikon: Icons.ios_share_outlined,
                        value: 'CSV harian',
                        onTap: () => context.push('/ekspor-akuntansi'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.lihat',
                    FiturTerkunci(
                      kode: 'budget',
                      child: SettingsMenuRow(
                        label: 'Anggaran & proyeksi',
                        ikon: Icons.savings_outlined,
                        value: 'Biaya per kategori',
                        onTap: () => context.push('/anggaran'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.lihat',
                    FiturTerkunci(
                      kode: 'fixed_assets',
                      child: SettingsMenuRow(
                        label: 'Aset tetap & penyusutan',
                        ikon: Icons.precision_manufacturing_outlined,
                        value: 'Nilai buku',
                        onTap: () => context.push('/aset-tetap'),
                      ),
                    ),
                  ),
                  bila(
                    'laporan.lihat',
                    FiturTerkunci(
                      kode: 'settlement',
                      child: SettingsMenuRow(
                        label: 'Settlement QRIS & e-wallet',
                        ikon: Icons.qr_code_2,
                        value: 'Rekonsiliasi',
                        onTap: () => context.push('/settlement'),
                      ),
                    ),
                  ),
                  bila(
                    'pengeluaran.catat',
                    FiturTerkunci(
                      kode: 'expenses',
                      child: SettingsMenuRow(
                        label: 'Pengeluaran',
                        ikon: Icons.money_off_outlined,
                        value: 'Catat biaya',
                        onTap: () => context.push('/pengeluaran'),
                      ),
                    ),
                  ),
            ]),
            ...grup('Stok', [
                  bila(
                    'stok.kelola',
                    SettingsMenuRow(
                      label: 'Stok',
                      ikon: Icons.inventory_2_outlined,
                      value: jumlahMenipis == 0
                          ? 'Aman'
                          : '$jumlahMenipis menipis',
                      onTap: () => context.push('/stok'),
                    ),
                  ),
                  // Pembelian ke pemasok dan utangnya (IMOGI no. 71); izin pembelian.kelola (Owner, Manajer, Gudang).
                  bila(
                    'pembelian.kelola',
                    SettingsMenuRow(
                      label: 'Pembelian & pemasok',
                      ikon: Icons.local_shipping_outlined,
                      value: 'Utang pemasok',
                      onTap: () => context.push('/pembelian'),
                      showDivider: false,
                    ),
                  ),
            ]),
            ...grup('Toko', [
                  bila(
                    'pengaturan.kelola',
                    SettingsMenuRow(
                      label: 'Outlet dan struk',
                      ikon: Icons.storefront_outlined,
                      value: 'Atur',
                      onTap: () => context.push('/lainnya/outlet-struk'),
                    ),
                  ),
                  Consumer(
                    builder: (context, ref, _) {
                      final pengaturanPrinter = ref.watch(
                        pengaturanPrinterProvider,
                      );
                      // Struk dan label dipilih terpisah; tampilkan yang sudah diatur (keduanya bila ada).
                      final namaPrinter = pengaturanPrinter.maybeWhen(
                        data: (p) {
                          final struk = p?.namaPrinter ?? p?.macAddress;
                          final label = p?.labelNamaPrinter ?? p?.labelMacAddress;
                          if (struk != null && label != null) return 'Struk: $struk · Label: $label';
                          if (label != null) return 'Label: $label';
                          return struk;
                        },
                        orElse: () => null,
                      );
                      return SettingsMenuRow(
                        label: 'Printer struk',
                        ikon: Icons.print_outlined,
                        value: namaPrinter ?? 'Belum diatur',
                        onTap: () => context.push('/lainnya/printer'),
                      );
                    },
                  ),
                  bila(
                    'pengaturan.kelola',
                    SettingsMenuRow(
                      label: 'Metode pembayaran',
                      ikon: Icons.credit_card_outlined,
                      value: 'Atur',
                      onTap: () => context.push('/lainnya/metode-bayar'),
                    ),
                  ),
                  bila(
                    'produk.kelola',
                    SettingsMenuRow(
                      label: 'Kategori produk',
                      ikon: Icons.category_outlined,
                      value: 'Atur',
                      onTap: () => context.push('/kategori'),
                    ),
                  ),
                  bila(
                    'produk.kelola',
                    FiturTerkunci(
                      kode: 'ekspor_impor',
                      child: SettingsMenuRow(
                        label: 'Impor & ekspor produk',
                        ikon: Icons.import_export,
                        value: 'CSV',
                        onTap: () => context.push('/impor-produk'),
                      ),
                    ),
                  ),
                  bila(
                    'produk.kelola',
                    FiturTerkunci(
                      kode: 'product_options',
                      child: SettingsMenuRow(
                        label: 'Varian & tambahan',
                        ikon: Icons.tune,
                        value: 'Atur',
                        onTap: () => context.push('/grup-tambahan'),
                      ),
                    ),
                  ),
                  FiturTerkunci(
                    kode: 'multi_outlet',
                    child: SettingsMenuRow(
                      label: 'Ganti outlet',
                      ikon: Icons.swap_horiz,
                      value: 'Pilih outlet aktif',
                      onTap: () => context.push('/ganti-outlet'),
                    ),
                  ),
                  bila(
                    'pengaturan.kelola',
                    FiturTerkunci(
                      kode: 'tiket_dapur',
                      child: SettingsMenuRow(
                        label: 'Stasiun dapur',
                        ikon: Icons.restaurant_outlined,
                        value: 'Bar, Dapur',
                        onTap: () => context.push('/stasiun-dapur'),
                      ),
                    ),
                  ),
                  bila(
                    'pengaturan.kelola',
                    SettingsMenuRow(
                      label: 'Tipe pesanan & meja',
                      ikon: Icons.table_restaurant_outlined,
                      value: 'Atur',
                      onTap: () => context.push('/tipe-order-meja'),
                    ),
                  ),
                  bila(
                    'pengaturan.kelola',
                    SettingsMenuRow(
                      label: 'Level member & poin',
                      ikon: Icons.military_tech_outlined,
                      value: 'Atur',
                      onTap: () => context.push('/level-member-poin'),
                    ),
                  ),
                  bila(
                    'promo.kelola',
                    SettingsMenuRow(
                      label: 'Pajak dan service',
                      ikon: Icons.percent,
                      value: 'Atur',
                      onTap: () => context.push('/pajak'),
                    ),
                  ),
                  bila(
                    'promo.kelola',
                    FiturTerkunci(
                      kode: 'diskon',
                      child: SettingsMenuRow(
                        label: 'Promo',
                        ikon: Icons.local_offer_outlined,
                        value: 'Atur',
                        onTap: () => context.push('/promo'),
                        showDivider: false,
                      ),
                    ),
                  ),
            ]),
            ...grup('Akun', [
                  bila(
                    'pengaturan.kelola',
                    SettingsMenuRow(
                      label: 'Kunci layar otomatis',
                      ikon: Icons.lock_clock_outlined,
                      value: labelKunciLayar(ref.watch(kunciLayarMenitProvider).value ?? 0),
                      onTap: () => _pilihKunciLayar(context, ref),
                    ),
                  ),
                  bila(
                    'pengguna.kelola',
                    SettingsMenuRow(
                      label: 'Karyawan dan hak akses',
                      ikon: Icons.badge_outlined,
                      value: '$jumlahKaryawan orang',
                      onTap: () => context.push('/pengguna'),
                    ),
                  ),
                  bila(
                    'pengguna.kelola',
                    FiturTerkunci(
                      kode: 'kelola_karyawan',
                      child: SettingsMenuRow(
                        label: 'Peran dan hak akses',
                        ikon: Icons.admin_panel_settings_outlined,
                        value: 'Atur',
                        onTap: () => context.push('/peran'),
                      ),
                    ),
                  ),
                  bila(
                    'pengaturan.kelola',
                    SettingsMenuRow(
                      label: 'Paket langganan',
                      ikon: Icons.workspace_premium_outlined,
                      value: 'Atur',
                      onTap: () => context.push('/lainnya/paket-langganan'),
                      showDivider: true,
                    ),
                  ),
                  SettingsMenuRow(
                    label: 'Keluar / ganti kasir',
                    ikon: Icons.switch_account_outlined,
                    value: penggunaSaatIni?.nama ?? '',
                    onTap: () {
                      ref.read(currentPenggunaIdProvider.notifier).logout();
                      context.go('/');
                    },
                    showDivider: roleSaatIni?.nama == 'Owner',
                  ),
                  if (roleSaatIni?.nama == 'Owner')
                    SettingsMenuRow(
                      label: 'Keluar dari usaha',
                      ikon: Icons.logout,
                      value: namaToko,
                      onTap: () => tampilkanLogoutUsaha(context, ref),
                      showDivider: false,
                    ),
            ]),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Teks pencarian menu di laci Lainnya; dikosongkan setiap laci/halaman dibuka ulang.
final _kataCariMenuProvider = StateProvider.autoDispose<String>((ref) => '');

/// Pintasan "Sering dipakai" di kepala menu Lainnya.
class _Pintasan {
  const _Pintasan(this.label, this.ikon, this.rute);
  final String label;
  final IconData ikon;
  final String rute;
}

/// Baris menu cocok dengan kata cari bila labelnya memuat kata itu (tidak peka huruf besar/kecil).
bool _cocokCari(Widget w, String kataCari) {
  String? label(Widget w) => switch (w) {
        SettingsMenuRow(:final label) => label,
        FiturTerkunci(:final child) => label(child),
        _ => null,
      };
  return label(w)?.toLowerCase().contains(kataCari) ?? false;
}
