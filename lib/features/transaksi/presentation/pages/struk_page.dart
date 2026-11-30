import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../../core/theme/gaya_tombol.dart';
import '../../../../core/widgets/logo_aplikasi.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/providers/toko_profile_provider.dart';
import '../../../../core/printer/pengaturan_printer_providers.dart';
import '../../../../core/struk/cetak_label_helper.dart';
import '../../../../core/struk/cetak_struk_helper.dart';
import '../../../../core/struk/gaya_logo.dart';
import '../../../../core/struk/kirim_whatsapp_helper.dart';
import '../../../../core/struk/penyusun_struk.dart' as struk;
import '../../../../core/network/auto_sync.dart';
import '../../../../core/struk/penyusun_tiket_dapur.dart';
import '../../../../core/struk/struk_snapshot.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_toast.dart';
import '../../../dapur/presentation/tiket_dapur_helper.dart';
import '../../../fitur/presentation/providers/feature_gate_provider.dart';
import '../../../pelanggan/presentation/providers/pelanggan_providers.dart';
import '../../domain/hasil_transaksi.dart';
import '../providers/harga_keranjang_provider.dart';
import '../providers/transaksi_providers.dart';

final _formatRupiah = NumberFormat.currency(locale: 'id_ID', symbol: 'Rp', decimalDigits: 0);
final _formatWaktu = DateFormat('dd/MM/yyyy HH:mm');
final _formatTanggal = DateFormat('dd/MM/yyyy');

/// Layar sukses setelah bayar, sesuai mockup "Pembayaran berhasil" - gaya
/// struk monospace meniru hasil cetak thermal. Cetak struk & Kirim WhatsApp
/// SENGAJA distub (belum ada integrasi printer Bluetooth/WhatsApp API).
/// Void transaksi TIDAK ada di sini (per mockup) - itu ada di layar Riwayat
/// > detail transaksi, karena void dilakukan belakangan, bukan tepat
/// setelah transaksi dibuat.
class StrukPage extends ConsumerStatefulWidget {
  const StrukPage({required this.hasil, super.key});

  final HasilTransaksi hasil;

  @override
  ConsumerState<StrukPage> createState() => _StrukPageState();
}

class _StrukPageState extends ConsumerState<StrukPage> {
  bool _mencetak = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _simpanSnapshotStruk());
    WidgetsBinding.instance.addPostFrameCallback((_) => _cetakOtomatisJikaAktif());
    WidgetsBinding.instance.addPostFrameCallback((_) => _ingatkanStokMenipis());
  }

  /// Temuan A.2 (tahap 5) - simpan snapshot struk SEKALI di sini, TERLEPAS
  /// dari apakah kasir benar2 mencetak atau tidak - data+pengaturan yang
  /// membentuk struk SAAT transaksi dibuat harus terekam skr juga, bukan
  /// cuma saat tombol cetak ditekan (kasir mungkin tidak pernah cetak,
  /// tapi "cetak ulang" nanti tetap harus identik dgn apa yg SEHARUSNYA
  /// tercetak saat itu).
  Future<void> _simpanSnapshotStruk() async {
    final (data, pengaturan) = await _bangunStrukData();
    final json = strukSnapshotKeJson(data, pengaturan);
    await ref.read(transaksiRepositoryProvider).simpanSnapshotStruk(widget.hasil.id, jsonEncode(json));
    // Snapshot ikut payload sync, jadi sync otomatis baru dipicu SESUDAH snapshot tersimpan.
    if (mounted) picuSyncSetelahTransaksi(ref);
  }

  /// Toast proaktif tepat setelah checkout utk produk yang saldonya jadi
  /// <= batas minimum GARA-GARA transaksi ini (lihat
  /// TransaksiRepository.checkout) - sebelumnya cuma ada badge pasif di
  /// halaman Stok/Lainnya/Produk yang baru kelihatan kalau kasir sempat
  /// buka halaman itu, jadi gampang kelewat.
  void _ingatkanStokMenipis() {
    final produk = widget.hasil.produkStokMenipis;
    if (produk.isEmpty || !mounted) return;
    final daftar = produk.length <= 3
        ? produk.join(', ')
        : '${produk.take(3).join(', ')}, +${produk.length - 3} lainnya';
    showAppToast(
      context,
      title: 'Stok menipis',
      message: daftar,
      variant: ToastVariant.warning,
    );
  }

  Future<(struk.StrukData, struk.PengaturanStrukData)> _bangunStrukData() async {
    final hasil = widget.hasil;
    final outletId = ref.read(currentOutletIdProvider);
    final pengaturanOutlet = await ref.read(pengaturanOutletProvider(outletId).future);
    final tokoProfile = await ref.read(tokoProfileProvider.future);

    final pengaturan = struk.PengaturanStrukData(
      headerStruk: pengaturanOutlet?.headerStruk,
      footerStruk: pengaturanOutlet?.footerStruk,
      lebarKertasMm: pengaturanOutlet?.lebarKertasMm ?? 58,
      tampilLogo: pengaturanOutlet?.tampilLogo ?? false,
      strukRingkas: pengaturanOutlet?.strukRingkas ?? false,
      pakaiNomorAntrean: pengaturanOutlet?.pakaiNomorAntrean ?? false,
    );
    final data = struk.StrukData(
      namaOutlet: tokoProfile?.namaToko ?? 'Toko',
      nomorStruk: hasil.nomorStruk,
      nomorAntrean: hasil.nomorAntrean,
      tanggalEpochMs: hasil.tanggal,
      items: [
        for (final item in hasil.items)
          struk.ItemStruk(
            namaProduk: item.namaProduk,
            qty: item.qty,
            hargaSatuan: item.hargaSatuanFinal,
            subtotal: item.subtotal,
            diskon: item.diskonManual,
            modifiers: [for (final m in item.modifiers) m.nama],
          ),
      ],
      subtotal: hasil.subtotal,
      diskonPromo: hasil.totalDiskon,
      namaPromo: hasil.namaPromo,
      rincianPajak: hasil.rincianPajak,
      total: hasil.total,
      pembayaran: hasil.totalBayar > 0
          ? [struk.PembayaranStruk(labelMetode: 'Dibayar', jumlah: hasil.totalBayar)]
          : [],
      kembalian: hasil.kembalian,
      statusBayar: hasil.statusBayar,
      sisaTagihan: hasil.sisaTagihan,
      jatuhTempoEpochMs: hasil.jatuhTempo,
    );
    return (data, pengaturan);
  }

  Future<List<struk.BarisStruk>> _bangunBarisStruk() async {
    final (data, pengaturan) = await _bangunStrukData();
    return struk.susunStrukTransaksi(data: data, pengaturan: pengaturan);
  }

  Future<void> _cetakOtomatisJikaAktif() async {
    if (await perluCetakOtomatis(ref)) {
      await _cetak(diam: true);
      // Tiket dapur ikut tercetak otomatis setelah pembayaran (bawaan IMOGI: nyala untuk kafe, restoran,
      // minuman, food court) bila fiturnya terbuka.
      if (await _tiketDapurTersedia()) await _cetakTiketDapur(diam: true);
    }
    // Label kemasan berdiri sendiri: printer labelnya bisa diatur tanpa printer struk.
    if (await _tiketDapurTersedia() && await perluCetakLabelOtomatis(ref)) await _cetakLabel(diam: true);
  }

  Future<bool> _tiketDapurTersedia() async {
    final gate = await ref.read(featureGateProvider.future);
    return gate.has('tiket_dapur');
  }

  /// Tiket untuk dapur/bar: hanya menu dan jumlahnya (tanpa harga), satu tiket per stasiun dapur
  /// (IMOGI no. 35). Kategori yang dimatikan dari tiket tidak ikut.
  Future<List<List<struk.BarisStruk>>> _bangunBarisTiket() async {
    final hasil = widget.hasil;
    final outletId = ref.read(currentOutletIdProvider);
    final pengaturanOutlet = await ref.read(pengaturanOutletProvider(outletId).future);
    final lebar = (pengaturanOutlet?.lebarKertasMm ?? 58) == 80 ? 48 : 32;
    final tiket = await tiketUntukDicetak(ref, hasil.items);
    return [
      for (final t in tiket)
        susunTiketDapur(
          lebar: lebar,
          data: TiketDapurData(
            nomorStruk: hasil.nomorStruk,
            nomorAntrean: hasil.nomorAntrean,
            tanggalEpochMs: hasil.tanggal,
            namaStasiun: t.stasiun,
            items: t.items,
          ),
        ),
    ];
  }

  /// Label kemasan: satu stiker per porsi ke printer label (terpisah dari printer struk).
  Future<void> _cetakLabel({bool diam = false}) async {
    if (_mencetak) return;
    setState(() => _mencetak = true);
    try {
      final hasil = widget.hasil;
      final labels = await labelUntukDicetak(
        ref,
        hasil.items,
        tanggalEpochMs: hasil.tanggal,
        nomorAntrean: hasil.nomorAntrean,
        nomorStruk: hasil.nomorStruk,
      );
      if (labels.isEmpty) {
        if (mounted && !diam) {
          showAppToast(context, message: 'Tidak ada item yang perlu label', variant: ToastVariant.info);
        }
        return;
      }
      final status = await cetakLabelProduk(ref, labels);
      if (!mounted) return;
      if (diam && status == StatusCetak.printerBelumDiatur) return;
      showAppToast(
        context,
        message: pesanStatusLabel(status, labels.length),
        variant: variantStatusCetak(status),
      );
    } finally {
      if (mounted) setState(() => _mencetak = false);
    }
  }

  Future<void> _cetakTiketDapur({bool diam = false}) async {
    if (_mencetak) return;
    setState(() => _mencetak = true);
    try {
      final semua = await _bangunBarisTiket();
      if (semua.isEmpty) {
        if (mounted && !diam) {
          showAppToast(context, message: 'Tidak ada item yang masuk tiket dapur', variant: ToastVariant.info);
        }
        return;
      }
      var status = StatusCetak.berhasil;
      for (final baris in semua) {
        status = await cetakStruk(ref, baris);
        if (status != StatusCetak.berhasil) break;
      }
      if (!mounted) return;
      if (diam && status == StatusCetak.printerBelumDiatur) return;
      showAppToast(
        context,
        message: status == StatusCetak.berhasil
            ? (semua.length > 1 ? '${semua.length} tiket dapur tercetak' : 'Tiket dapur tercetak')
            : labelStatusCetak(status),
        variant: variantStatusCetak(status),
      );
    } finally {
      if (mounted) setState(() => _mencetak = false);
    }
  }

  Future<void> _cetak({bool diam = false}) async {
    if (_mencetak) return;
    setState(() => _mencetak = true);
    try {
      final outletId = ref.read(currentOutletIdProvider);
      final pengaturanOutlet = await ref.read(pengaturanOutletProvider(outletId).future);
      final baris = await _bangunBarisStruk();
      final status = await cetakStruk(
        ref,
        baris,
        tampilkanLogo: pengaturanOutlet?.tampilLogo ?? false,
        gayaLogo: GayaLogo.dari(pengaturanOutlet?.gayaLogo),
      );
      if (!mounted) return;
      if (diam && status == StatusCetak.printerBelumDiatur) return; // auto-print diam2 - tidak perlu ganggu kalau memang belum diatur
      showAppToast(context, message: labelStatusCetak(status), variant: variantStatusCetak(status));
    } finally {
      if (mounted) setState(() => _mencetak = false);
    }
  }

  Future<void> _kirimWhatsApp() async {
    final outletId = ref.read(currentOutletIdProvider);
    final pengaturanOutlet = await ref.read(pengaturanOutletProvider(outletId).future);
    final baris = await _bangunBarisStruk();
    final lebar = (pengaturanOutlet?.lebarKertasMm ?? 58) == 80 ? 48 : 32;
    final teks = struk.renderTeksStruk(baris, lebar).join('\n');
    // Pelanggan transaksi punya nomor -> langsung ke chat-nya; bila tidak, menu bagikan biasa.
    final pelangganId = widget.hasil.pelangganId;
    final pelanggan = pelangganId == null ? null : await ref.read(pelangganDaoProvider).pelangganById(pelangganId);
    final noHp = pelanggan?.noHp?.trim();
    await kirimStrukWhatsApp(teks: teks, noHpPelanggan: (noHp == null || noHp.isEmpty) ? null : noHp);
  }

  @override
  Widget build(BuildContext context) {
    final hasil = widget.hasil;
    final tanggal = DateTime.fromMillisecondsSinceEpoch(hasil.tanggal, isUtc: true).toLocal();
    final kasbon = hasil.statusBayar != 'lunas';
    // Footer yang sama dengan struk cetak (susunStrukTransaksi): isian pengaturan outlet, bila kosong 'Terima kasih!'.
    final footerPengaturan = ref.watch(pengaturanOutletProvider(ref.watch(currentOutletIdProvider))).value?.footerStruk;
    final footerStruk = (footerPengaturan != null && footerPengaturan.trim().isNotEmpty) ? footerPengaturan : 'Terima kasih!';

    final judul = hasil.bayarBelakangan
        ? 'Order diterima, bayar nanti'
        : (kasbon ? 'Transaksi tercatat (kasbon)' : 'Pembayaran berhasil');
    final adaTiketDapur = ref.watch(featureGateProvider).value?.has('tiket_dapur') ?? false;
    final adaLabel = adaTiketDapur && ref.watch(pengaturanPrinterProvider).value?.labelMacAddress != null;

    return Scaffold(
      backgroundColor: AppColors.bg,
      body: Column(
        children: [
          // Pita dongker: centang, judul, nomor antrian, dan kembalian emas yang langsung terbaca kasir (tema 2026-11-30).
          Container(
            width: double.infinity,
            color: AppColors.primary,
            padding: EdgeInsets.fromLTRB(
              AppSpacing.xl,
              MediaQuery.paddingOf(context).top + AppSpacing.xl,
              AppSpacing.xl,
              AppSpacing.xl,
            ),
            child: Column(
              children: [
                Container(
                  width: 56,
                  height: 56,
                  decoration: const BoxDecoration(color: AppColors.primaryLight, shape: BoxShape.circle),
                  child: Icon(
                    kasbon ? Icons.schedule : Icons.check,
                    color: kasbon ? AppColors.accentGold : const Color(0xFF9FE1CB),
                    size: 30,
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(judul, style: AppTypography.cardTitle.copyWith(fontSize: 18, color: AppColors.surface)),
                if (hasil.nomorAntrean != null) ...[
                  const SizedBox(height: AppSpacing.sm),
                  Container(
                    key: const Key('strukPage.nomorAntrean'),
                    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 6),
                    decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(999)),
                    child: Text(
                      'Antrian ${hasil.nomorAntrean}',
                      style: AppTypography.headerTitle.copyWith(fontSize: 22, color: AppColors.primary),
                    ),
                  ),
                ],
                const SizedBox(height: AppSpacing.sm),
                Text(
                  kasbon ? 'Sisa tagihan' : 'Kembalian',
                  style: AppTypography.secondary.copyWith(color: AppColors.onPrimaryMuted),
                ),
                Text(
                  _formatRupiah.format(kasbon ? hasil.sisaTagihan : hasil.kembalian),
                  key: const Key('strukPage.kembalian'),
                  style: AppTypography.headerTitle.copyWith(fontSize: 30, color: AppColors.accentGold),
                ),
              ],
            ),
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.xl, AppSpacing.lg, AppSpacing.xl, 0),
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    border: Border.all(color: AppColors.borderDefault),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: SingleChildScrollView(
                    child: DefaultTextStyle(
                      style: const TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 12,
                        height: 1.55,
                        color: AppColors.textPrimary,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          // Logo di kepala struk layar (tema 2026-11-30).
                          const Center(child: LogoAplikasi(ukuran: 28)),
                          const SizedBox(height: AppSpacing.xs),
                          Text(hasil.nomorStruk, textAlign: TextAlign.center),
                          const SizedBox(height: AppSpacing.sm),
                          _garisPutus(),
                          const SizedBox(height: AppSpacing.sm),
                          Text(_formatWaktu.format(tanggal)),
                          const SizedBox(height: AppSpacing.sm),
                          _garisPutus(),
                          const SizedBox(height: AppSpacing.sm),
                          for (final item in hasil.items) ...[
                            Text(item.namaProduk),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text('  ${item.qty.toStringAsFixed(0)} x ${_formatRupiah.format(item.hargaSatuan)}'),
                                Text(_formatRupiah.format(item.subtotal)),
                              ],
                            ),
                            // Sama dengan struk cetak: subtotal baris di atas SEBELUM diskon.
                            if (item.diskonManual > 0) _baris('  Diskon', -item.diskonManual),
                          ],
                          const SizedBox(height: AppSpacing.sm),
                          _garisPutus(),
                          const SizedBox(height: AppSpacing.sm),
                          _baris('Subtotal', hasil.subtotal),
                          if (hasil.totalDiskon > 0)
                            _baris(hasil.namaPromo ?? 'Promo', -hasil.totalDiskon),
                          for (final rincian in hasil.rincianPajak) _baris(rincian.nama, rincian.jumlah),
                          _baris('TOTAL', hasil.total, tebal: true),
                          _baris('Dibayar', hasil.totalBayar),
                          if (kasbon) ...[
                            _baris('Sisa tagihan', hasil.sisaTagihan),
                            if (hasil.jatuhTempo != null)
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  const Text('Jatuh tempo'),
                                  Text(
                                    _formatTanggal.format(
                                      DateTime.fromMillisecondsSinceEpoch(
                                        hasil.jatuhTempo!,
                                        isUtc: true,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                          ] else
                            _baris('Kembali', hasil.kembalian),
                          const SizedBox(height: AppSpacing.sm),
                          _garisPutus(),
                          const SizedBox(height: AppSpacing.sm),
                          Text(footerStruk, textAlign: TextAlign.center),
                        ],
                      ),
                    ),
                  ),
                ),
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(AppSpacing.xl, AppSpacing.md, AppSpacing.xl, AppSpacing.lg),
              child: Column(
                children: [
                  // Aksi bulat (tema 2026-11-30): cetak, kirim WA, dan tiket dapur bila fiturnya ada.
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _AksiBulat(
                        kunci: const Key('strukPage.cetakStruk'),
                        ikon: Icons.print_outlined,
                        label: _mencetak ? 'Mencetak...' : 'Cetak struk',
                        onTap: _mencetak ? null : () => _cetak(),
                      ),
                      _AksiBulat(
                        kunci: const Key('strukPage.kirimWhatsApp'),
                        ikon: Icons.chat_outlined,
                        label: 'Kirim WhatsApp',
                        onTap: _kirimWhatsApp,
                      ),
                      if (adaTiketDapur)
                        _AksiBulat(
                          kunci: const Key('strukPage.cetakTiketDapur'),
                          ikon: Icons.restaurant_outlined,
                          label: 'Cetak tiket dapur',
                          onTap: _mencetak ? null : () => _cetakTiketDapur(),
                        ),
                      if (adaLabel)
                        _AksiBulat(
                          kunci: const Key('strukPage.cetakLabel'),
                          ikon: Icons.label_outline,
                          label: 'Cetak label kemasan',
                          onTap: _mencetak ? null : () => _cetakLabel(),
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),
                  SizedBox(
                    width: double.infinity,
                    height: 54,
                    child: FilledButton(
                      style: tombolEmas,
                      onPressed: () => context.go('/kasir'),
                      child: const Text('Transaksi baru'),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _garisPutus() => const SizedBox(
        height: 1,
        child: DecoratedBox(
          decoration: BoxDecoration(
            border: Border(top: BorderSide(color: AppColors.textTertiary, width: 1)),
          ),
        ),
      );

  Widget _baris(String label, int jumlah, {bool tebal = false}) {
    final style = tebal ? const TextStyle(fontWeight: FontWeight.w600, fontSize: 13) : null;
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: style),
        Text(_formatRupiah.format(jumlah), style: style),
      ],
    );
  }
}

/// Tombol aksi bulat di layar struk: lingkaran biru lembut berikon dengan label di bawahnya.
class _AksiBulat extends StatelessWidget {
  const _AksiBulat({required this.kunci, required this.ikon, required this.label, required this.onTap});

  final Key kunci;
  final IconData ikon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        key: kunci,
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
          child: Column(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: const BoxDecoration(color: AppColors.primaryTint, shape: BoxShape.circle),
                child: Icon(ikon, color: onTap == null ? AppColors.textTertiary : AppColors.primary, size: 22),
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                label,
                textAlign: TextAlign.center,
                maxLines: 2,
                style: AppTypography.secondary.copyWith(fontSize: 11, color: AppColors.primaryLight),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
