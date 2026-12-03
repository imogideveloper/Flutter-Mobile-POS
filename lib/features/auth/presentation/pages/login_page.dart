import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../core/network/auth_session_store.dart';
import '../../../../core/network/dio_backend_api.dart';
import '../../../../core/providers/seed_provider.dart';
import '../../../../core/providers/session_provider.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/app_toast.dart';
import '../../../../core/providers/toko_profile_provider.dart';
import '../../../../core/widgets/avatar_initial.dart';
import '../../../../core/widgets/logo_aplikasi.dart';
import '../../../fitur/presentation/providers/feature_gate_provider.dart';
import '../../data/pengguna_repository.dart';
import '../../domain/pengguna.dart';
import '../providers/auth_providers.dart';
import 'otp_login_page.dart';

import 'package:apps_pos/core/utils/pesan_gagal.dart';
class LoginPage extends ConsumerWidget {
  const LoginPage({super.key});

  Future<void> _pilihPengguna(
    BuildContext context,
    WidgetRef ref,
    Pengguna pengguna,
  ) async {
    final pin = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.primaryDark,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (sheetContext) => _PinLoginSheet(pengguna: pengguna),
    );
    if (pin == null || pin.isEmpty) return;
    if (pin == _kLupaPin) {
      if (context.mounted) _bukaLupaPin(context);
      return;
    }

    final hasil = await ref
        .read(penggunaRepositoryProvider)
        .verifikasiPin(pengguna.id, pin);
    if (!context.mounted) return;

    final pesan = switch (hasil) {
      HasilVerifikasiPin.berhasil => null,
      HasilVerifikasiPin.pinSalah => 'PIN salah',
      HasilVerifikasiPin.terkunci =>
        'Terlalu banyak PIN salah - akun dikunci sementara, coba lagi beberapa menit lagi',
      HasilVerifikasiPin.nonaktif =>
        'Akun ini sudah tidak aktif - hubungi owner',
      HasilVerifikasiPin.tidakDitemukan => 'Akun tidak ditemukan',
    };
    if (pesan != null) {
      showAppToast(context, message: pesan, variant: ToastVariant.warning);
      return;
    }

    ref.read(currentPenggunaIdProvider.notifier).login(pengguna.id);
    ref.invalidate(featureGateProvider);

    // Tahap 5b (desain #6) - setelah login OFFLINE berhasil, coba upgrade
    // ke token ONLINE atas nama karyawan ybs (best-effort, bukan blocker -
    // kalau offline/gagal, login lokal di atas sudah cukup utk masuk ke
    // Kasir; panggilan online langsung spt refund/layar kelola baru butuh
    // token ini begitu benar2 dipanggil, bukan di titik ini).
    unawaited(_cobaUpgradeTokenOnline(ref, pengguna, pin));

    if (!context.mounted) return;
    context.go('/kasir');
  }

  Future<void> _cobaUpgradeTokenOnline(
    WidgetRef ref,
    Pengguna pengguna,
    String pin,
  ) async {
    try {
      final sesi = await ref.read(authSessionStoreProvider).muat();
      final serverPenggunaId = await ref
          .read(penggunaRepositoryProvider)
          .serverIdUntuk(pengguna.id);
      if (sesi == null || serverPenggunaId == null) return;

      // PIN sudah benar (sudah lolos verifikasi OFFLINE di atas), dikirim
      // lagi ke server murni utk mendapat token - server tetap
      // memverifikasi ulang sendiri, tidak pernah mempercayai klaim HP
      // (lihat routers/auth.py::pin_login).
      final hasil = await ref
          .read(backendApiProvider)
          .pinLoginOnline(
            perangkatId: sesi.perangkatId,
            penggunaId: serverPenggunaId,
            pin: pin,
          );
      await ref
          .read(authSessionStoreProvider)
          .simpan(
            SesiBackend(
              accessToken: hasil.accessToken,
              refreshToken: hasil.refreshToken,
              tokoId: sesi.tokoId,
              outletId: sesi.outletId,
              penggunaId: hasil.penggunaId,
              perangkatId: sesi.perangkatId,
            ),
          );
    } catch (_) {
      // Diam-diam - lihat docstring di atas pemanggil.
    }
  }

  /// Device SUDAH paired, jadi AuthGatePage tidak pernah lagi menampilkan
  /// OtpLoginPage sendiri (lihat auth_gate_page.dart) - satu-satunya jalan
  /// balik ke sana (khusus utk "lupa PIN kasir?", lihat catatan _lupaPin
  /// di otp_login_page.dart) adalah push manual di sini, bukan lewat
  /// go_router (halaman itu memang tidak dikasih route sendiri). onSelesai
  /// tinggal pop - providers (devicePairedProvider dkk) sudah reaktif,
  /// LoginPage di bawahnya otomatis ter-refresh dgn PIN baru begitu balik.
  void _bukaLupaPin(BuildContext context) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => OtpLoginPage(
          aturPinBaru: true,
          onSelesai: () => Navigator.of(context).pop(),
          onMasukDenganPin: () => Navigator.of(context).pop(),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final seed = ref.watch(seedProvider);
    final namaToko = ref.watch(tokoProfileProvider).value?.namaToko;

    // Layar penuh dongker dengan logo (tema 2026-11-30, AT49).
    return Scaffold(
      backgroundColor: AppColors.primary,
      // Tunggu seedProvider dulu - instalasi pertama belum punya baris
      // Pengguna sama sekali sebelum seed role/owner default jalan.
      body: SafeArea(
        child: Column(
          children: [
            const SizedBox(height: AppSpacing.xxl),
            const LogoAplikasi(ukuran: 64, warna: AppColors.accentGold),
            const SizedBox(height: AppSpacing.md),
            Text(
              namaToko == null || namaToko.isEmpty
                  ? 'imogi POS'
                  : 'imogi POS · $namaToko',
              style: const TextStyle(
                color: AppColors.onPrimaryMuted,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            const Text(
              'Siapa yang pegang kasir?',
              style: TextStyle(
                color: AppColors.surface,
                fontSize: 20,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: AppSpacing.xl),
            Expanded(
              child: seed.when(
                data: (_) => _DaftarPengguna(
                  onPilih: (p) => _pilihPengguna(context, ref, p),
                ),
                loading: () => const Center(
                  child: CircularProgressIndicator(color: AppColors.accentGold),
                ),
                error: (error, stackTrace) => Center(
                  child: Text(
                    pesanGagal(error, 'Gagal menyiapkan data'),
                    style: const TextStyle(color: AppColors.surface),
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: TextButton.icon(
                key: const Key('loginPage.lupaPin'),
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.onPrimaryMuted,
                ),
                onPressed: () => _bukaLupaPin(context),
                icon: const Icon(Icons.lock_reset_outlined, size: 18),
                label: const Text('Lupa PIN kasir?'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DaftarPengguna extends ConsumerWidget {
  const _DaftarPengguna({required this.onPilih});

  final void Function(Pengguna pengguna) onPilih;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokoId = ref.watch(currentTokoIdProvider);
    final penggunaAktif = ref.watch(penggunaAktifProvider(tokoId));

    return penggunaAktif.when(
      data: (items) => items.isEmpty
          ? const Center(
              child: Text(
                'Belum ada pengguna - hubungi owner',
                style: TextStyle(color: AppColors.onPrimaryMuted),
              ),
            )
          : ListView.separated(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xl,
                0,
                AppSpacing.xl,
                AppSpacing.xl,
              ),
              itemCount: items.length,
              separatorBuilder: (context, index) =>
                  const SizedBox(height: AppSpacing.sm),
              itemBuilder: (context, index) {
                final pengguna = items[index];
                return _PenggunaCard(
                  pengguna: pengguna,
                  onTap: () => onPilih(pengguna),
                );
              },
            ),
      loading: () => const Center(
        child: CircularProgressIndicator(color: AppColors.accentGold),
      ),
      error: (error, stackTrace) => Center(
        child: Text(
          pesanGagal(error, 'Gagal memuat pengguna'),
          style: const TextStyle(color: AppColors.surface),
        ),
      ),
    );
  }
}

/// Inisial bulat emas di atas dongker, dipakai di daftar dan lembar PIN.
class _InisialBulat extends StatelessWidget {
  const _InisialBulat({required this.nama, this.ukuran = 44});

  final String nama;
  final double ukuran;

  @override
  Widget build(BuildContext context) {
    return AvatarInitial.fromName(
      nama,
      background: AppColors.accentGold,
      foreground: AppColors.onAccentGold,
      size: ukuran,
    );
  }
}

class _PenggunaCard extends StatelessWidget {
  const _PenggunaCard({required this.pengguna, required this.onTap});

  final Pengguna pengguna;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.primaryDark,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: [
              _InisialBulat(nama: pengguna.nama),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      pengguna.nama,
                      style: const TextStyle(
                        color: AppColors.surface,
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      pengguna.roleNama,
                      style: const TextStyle(
                        color: AppColors.onPrimaryMuted,
                        fontSize: 13,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(
                Icons.chevron_right_rounded,
                color: AppColors.onPrimaryMuted,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Nilai balikan lembar PIN saat pengguna menekan "Lupa PIN" di papan angka.
const _kLupaPin = 'lupa';

/// Lembar masuk pakai PIN dengan papan angka sendiri dan 6 titik emas
/// (tema 2026-11-30, AT49). Begitu 6 digit terisi, PIN langsung dikirim -
/// tidak perlu tombol Masuk terpisah, sama seperti kunci layar ponsel.
class _PinLoginSheet extends StatefulWidget {
  const _PinLoginSheet({required this.pengguna});

  final Pengguna pengguna;

  @override
  State<_PinLoginSheet> createState() => _PinLoginSheetState();
}

class _PinLoginSheetState extends State<_PinLoginSheet> {
  static const _panjangPin = 6;
  String _pin = '';

  void _tekan(String digit) {
    if (_pin.length >= _panjangPin) return;
    setState(() => _pin += digit);
    if (_pin.length == _panjangPin) {
      Navigator.of(context).pop(_pin);
    }
  }

  void _hapus() {
    if (_pin.isEmpty) return;
    setState(() => _pin = _pin.substring(0, _pin.length - 1));
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.xl,
          AppSpacing.lg,
          AppSpacing.xl,
          AppSpacing.xl,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Pegangan seret sudah dari tema bottom sheet (showDragHandle).
            _InisialBulat(nama: widget.pengguna.nama, ukuran: 56),
            const SizedBox(height: AppSpacing.sm),
            const Text(
              'Masuk sebagai',
              style: TextStyle(color: AppColors.onPrimaryMuted, fontSize: 13),
            ),
            Text(
              widget.pengguna.nama,
              style: const TextStyle(
                color: AppColors.surface,
                fontSize: 18,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            Row(
              key: const Key('loginForm.titikPin'),
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var i = 0; i < _panjangPin; i++)
                  Container(
                    width: 14,
                    height: 14,
                    margin: const EdgeInsets.symmetric(horizontal: 7),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: i < _pin.length
                          ? AppColors.accentGold
                          : Colors.transparent,
                      border: Border.all(color: AppColors.accentGold, width: 1.5),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: AppSpacing.xl),
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 320),
              child: Column(
                children: [
                  for (final baris in const [
                    ['1', '2', '3'],
                    ['4', '5', '6'],
                    ['7', '8', '9'],
                  ])
                    Row(
                      children: [
                        for (final d in baris)
                          _TombolPad(
                            key: Key('loginForm.pad$d'),
                            onTap: () => _tekan(d),
                            child: Text(d, style: _gayaAngka),
                          ),
                      ],
                    ),
                  Row(
                    children: [
                      _TombolPad(
                        key: const Key('loginForm.lupaPin'),
                        onTap: () => Navigator.of(context).pop(_kLupaPin),
                        child: const Text(
                          'Lupa PIN',
                          style: TextStyle(
                            color: AppColors.accentGold,
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      _TombolPad(
                        key: const Key('loginForm.pad0'),
                        onTap: () => _tekan('0'),
                        child: Text('0', style: _gayaAngka),
                      ),
                      _TombolPad(
                        key: const Key('loginForm.hapus'),
                        onTap: _hapus,
                        child: const Icon(
                          Icons.backspace_outlined,
                          color: AppColors.surface,
                          semanticLabel: 'Hapus',
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

const _gayaAngka = TextStyle(
  color: AppColors.surface,
  fontSize: 24,
  fontWeight: FontWeight.w600,
);

class _TombolPad extends StatelessWidget {
  const _TombolPad({super.key, required this.onTap, required this.child});

  final VoidCallback onTap;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Padding(
        padding: const EdgeInsets.all(4),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            customBorder: const StadiumBorder(),
            onTap: onTap,
            child: SizedBox(height: 60, child: Center(child: child)),
          ),
        ),
      ),
    );
  }
}
