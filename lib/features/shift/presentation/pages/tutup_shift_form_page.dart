import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../../core/auth/pin_approval.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/utils/rupiah_input_formatter.dart';
import '../../../../core/widgets/app_button.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/app_toast.dart';
import '../../../../core/widgets/status_badge.dart';
import '../../../auth/presentation/providers/auth_providers.dart';
import '../../../transaksi/presentation/providers/transaksi_providers.dart';
import '../providers/shift_providers.dart';

final _formatRupiah = NumberFormat.currency(locale: 'id_ID', symbol: 'Rp', decimalDigits: 0);

class TutupShiftFormPage extends ConsumerStatefulWidget {
  const TutupShiftFormPage({required this.shiftId, super.key});

  final String shiftId;

  @override
  ConsumerState<TutupShiftFormPage> createState() => _TutupShiftFormPageState();
}

class _TutupShiftFormPageState extends ConsumerState<TutupShiftFormPage> {
  final _formKey = GlobalKey<FormState>();
  final _kasSeharusnyaController = TextEditingController();
  final _kasAktualController = TextEditingController();
  bool _menyimpan = false;

  /// Kas seharusnya hasil hitungan otomatis (AT4, keputusan pengguna 2026-12-01). Null selama dihitung;
  /// bila gagal dihitung, [_hitungGagal] = true dan kasir mengetik sendiri seperti dulu.
  int? _kasOtomatis;
  bool _hitungGagal = false;

  /// AT28 (standar POS, keputusan 2026-12-01): kasir menutup shift miliknya sendiri. Shift yang dibuka
  /// orang lain hanya boleh ditutup Owner/Manajer, atau kasir dengan persetujuan PIN Owner/Manajer.
  String? _pembukaId;
  String? _namaPembuka;

  bool get _shiftOrangLain {
    final saya = ref.read(currentPenggunaIdProvider);
    return _pembukaId != null && saya != null && _pembukaId != saya;
  }

  @override
  void initState() {
    super.initState();
    _kasSeharusnyaController.addListener(_onChanged);
    _kasAktualController.addListener(_onChanged);
    _hitungKasSeharusnya();
    _muatPembuka();
  }

  Future<void> _muatPembuka() async {
    try {
      final s = await ref.read(shiftRepositoryProvider).cariShift(widget.shiftId);
      if (s == null) return;
      final pembuka = await ref.read(penggunaDaoProvider).cariById(s.penggunaId);
      if (mounted) {
        setState(() {
          _pembukaId = s.penggunaId;
          _namaPembuka = pembuka?.nama;
        });
      }
    } catch (_) {
      // Tanpa data pembuka, alur lama (tanpa pemeriksaan pembuka) tetap jalan.
    }
  }

  Future<void> _hitungKasSeharusnya() async {
    try {
      final kas = await ref.read(shiftRepositoryProvider).hitungKasSeharusnya(widget.shiftId);
      if (mounted) setState(() => _kasOtomatis = kas);
    } catch (_) {
      if (mounted) setState(() => _hitungGagal = true);
    }
  }

  void _onChanged() => setState(() {});

  @override
  void dispose() {
    _kasSeharusnyaController.dispose();
    _kasAktualController.dispose();
    super.dispose();
  }

  int? get _kasSeharusnya => _hitungGagal ? parseRupiahInput(_kasSeharusnyaController.text) : _kasOtomatis;

  int? get _selisih {
    final seharusnya = _kasSeharusnya;
    final aktual = parseRupiahInput(_kasAktualController.text);
    if (seharusnya == null || aktual == null) return null;
    return aktual - seharusnya;
  }

  /// F3.E.5 - pesanan tersimpan (open bill) TIDAK terikat shift_id (baru
  /// dapat shift begitu benar2 dibayar), jadi tidak ada "pindahkan ke
  /// shift berikutnya" yang perlu dilakukan sungguhan - murni peringatan
  /// supaya kasir tidak lupa masih ada draft yang menggantung.
  Future<bool> _konfirmasiJikaAdaPesananTersimpan() async {
    final jumlah = ref.read(pesananTersimpanProvider).value?.length ?? 0;
    if (jumlah == 0) return true;
    final lanjut = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Masih ada pesanan tersimpan'),
        content: Text(
          'Ada $jumlah pesanan tersimpan (open bill) yang belum dibayar/dibatalkan. '
          'Pesanan itu tetap tersimpan dan bisa dilanjutkan di shift berikutnya - tetap tutup shift sekarang?',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Batal')),
          FilledButton(onPressed: () => Navigator.of(context).pop(true), child: const Text('Tetap tutup shift')),
        ],
      ),
    );
    return lanjut ?? false;
  }

  Future<void> _simpan() async {
    if (!_formKey.currentState!.validate()) return;
    if (_kasSeharusnya == null) return; // kas seharusnya masih dihitung
    if (!await _konfirmasiJikaAdaPesananTersimpan()) return;
    if (!mounted) return;

    final saya = ref.read(currentPenggunaIdProvider);
    String? penyetuju;
    if (_shiftOrangLain) {
      // Owner/Manajer (punya persetujuan.pin) lolos langsung; kasir lain diminta PIN Owner/Manajer.
      final id = await mintaOtorisasi(
        context: context,
        ref: ref,
        kodeIzin: 'persetujuan.pin',
        aksiLabel: 'tutup shift milik ${_namaPembuka ?? 'kasir lain'}',
      );
      if (!mounted) return;
      if (id == null) {
        showAppToast(
          context,
          message: 'Shift milik kasir lain hanya bisa ditutup dengan persetujuan Owner/Manajer',
          variant: ToastVariant.danger,
        );
        return;
      }
      if (id != saya) penyetuju = id;
    }

    setState(() => _menyimpan = true);
    final outletId = ref.read(currentOutletIdProvider);

    try {
      await ref.read(shiftRepositoryProvider).tutupShift(
            shiftId: widget.shiftId,
            kasSeharusnya: _kasSeharusnya ?? 0,
            kasAktual: parseRupiahInput(_kasAktualController.text) ?? 0,
            ditutupOleh: saya,
            disetujuiOleh: penyetuju,
          );
      ref.invalidate(shiftTerbukaProvider(outletId));
      if (mounted) context.pop();
    } finally {
      if (mounted) setState(() => _menyimpan = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final selisih = _selisih;
    // Dijaga tetap aktif (watch, bukan cuma read di _simpan) supaya
    // pesananTersimpanProvider sudah punya data terbaru begitu kasir
    // menekan tombol Tutup shift, bukan AsyncLoading kosong.
    ref.watch(pesananTersimpanProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Tutup shift')),
      body: Form(
        key: _formKey,
        child: SingleChildScrollView(
          key: const Key('tutupShiftForm.scrollView'),
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (_shiftOrangLain) ...[
                Container(
                  key: const Key('tutupShiftForm.peringatanPembuka'),
                  width: double.infinity,
                  padding: const EdgeInsets.all(AppSpacing.md),
                  decoration: BoxDecoration(
                    color: AppColors.warningBg,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    'Shift ini dibuka oleh ${_namaPembuka ?? 'kasir lain'}. Menutupnya perlu persetujuan '
                    'Owner/Manajer, dan nama Anda dicatat sebagai penutup.',
                    style: AppTypography.secondary.copyWith(color: AppColors.warningTextStrong),
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),
              ],
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Dihitung otomatis dari data shift di HP (AT4). Hanya bila hitungan gagal, kasir
                    // mengetik sendiri seperti dulu supaya shift tetap bisa ditutup.
                    if (_hitungGagal)
                      TextFormField(
                        key: const Key('tutupShiftForm.kasSeharusnya'),
                        controller: _kasSeharusnyaController,
                        decoration: const InputDecoration(labelText: 'Kas seharusnya (Rp)'),
                        keyboardType: TextInputType.number,
                        inputFormatters: [RupiahInputFormatter()],
                        validator: (value) {
                          if (parseRupiahInput(value ?? '') == null) return 'Wajib diisi';
                          return null;
                        },
                      )
                    else ...[
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text('Kas seharusnya', style: AppTypography.bodyEmphasis),
                          _kasOtomatis == null
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                )
                              : Text(
                                  _formatRupiah.format(_kasOtomatis),
                                  key: const Key('tutupShiftForm.kasSeharusnyaOtomatis'),
                                  style: AppTypography.bodyEmphasis.copyWith(color: AppColors.primary),
                                ),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Modal awal + tunai masuk + kas masuk - kas keluar - refund tunai',
                        style: AppTypography.secondary,
                      ),
                    ],
                    const SizedBox(height: AppSpacing.lg),
                    TextFormField(
                      key: const Key('tutupShiftForm.kasAktual'),
                      controller: _kasAktualController,
                      decoration: const InputDecoration(labelText: 'Kas aktual di laci (Rp)'),
                      keyboardType: TextInputType.number,
                      inputFormatters: [RupiahInputFormatter()],
                      validator: (value) {
                        if (parseRupiahInput(value ?? '') == null) return 'Wajib diisi';
                        return null;
                      },
                    ),
                  ],
                ),
              ),
              if (selisih != null && selisih != 0) ...[
                const SizedBox(height: AppSpacing.lg),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.lg,
                    vertical: AppSpacing.md,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.warningBg,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        selisih > 0 ? 'Selisih lebih' : 'Selisih kurang',
                        style: AppTypography.bodyEmphasis.copyWith(color: AppColors.warningTextStrong),
                      ),
                      Text(
                        _formatRupiah.format(selisih),
                        style: AppTypography.bodyEmphasis.copyWith(color: AppColors.warningTextStrong),
                      ),
                    ],
                  ),
                ),
              ] else if (selisih == 0) ...[
                const SizedBox(height: AppSpacing.lg),
                const Align(
                  alignment: Alignment.centerLeft,
                  child: AppBadge(label: 'Kas sesuai', variant: BadgeVariant.success),
                ),
              ],
              const SizedBox(height: AppSpacing.xxxl),
              AppPrimaryButton(
                key: const Key('tutupShiftForm.submit'),
                label: _menyimpan ? 'Menyimpan...' : 'Tutup shift',
                onPressed: _menyimpan ? null : _simpan,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
