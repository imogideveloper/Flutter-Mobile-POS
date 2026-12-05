import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import '../../../../core/network/backend_exception.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/utils/pesan_gagal.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/app_toast.dart';
import '../../../../core/widgets/status_badge.dart';
import '../../domain/admin_data.dart';
import '../providers/admin_providers.dart';

final _tanggal = DateFormat('d MMM yyyy', 'id_ID');
final _tanggalJam = DateFormat('d MMM yyyy HH.mm', 'id_ID');

const _izinUbahUsaha = 'usaha.ubah';
const _izinDukungan = 'dukungan.aksi';

/// Detail satu usaha untuk admin Imogi: data, status, pengguna, perangkat, dan aksi.
/// Tombol hanya tampil bila peran punya izinnya; server tetap memeriksa ulang.
class AdminUsahaDetailPage extends ConsumerWidget {
  const AdminUsahaDetailPage({required this.idUsaha, super.key});

  final String idUsaha;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detail = ref.watch(adminDetailUsahaProvider(idUsaha));
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          key: const Key('adminUsaha.kembali'),
          icon: const Icon(Icons.arrow_back),
          onPressed: () => context.canPop() ? context.pop() : context.go('/admin'),
        ),
        title: Text(detail.value?.nama ?? 'Detail usaha'),
      ),
      body: detail.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.xl),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(pesanGagal(e, 'Gagal memuat usaha'), textAlign: TextAlign.center),
                const SizedBox(height: AppSpacing.md),
                OutlinedButton(
                  onPressed: () => ref.invalidate(adminDetailUsahaProvider(idUsaha)),
                  child: const Text('Coba lagi'),
                ),
              ],
            ),
          ),
        ),
        data: (usaha) => LayoutBuilder(
          builder: (context, batas) {
            final kiri = _KolomKiri(usaha: usaha);
            final kanan = _KolomKanan(usaha: usaha);
            final lebar = batas.maxWidth >= 900;
            return SingleChildScrollView(
              padding: const EdgeInsets.all(AppSpacing.xl),
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1200),
                  child: lebar
                      ? Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(flex: 2, child: kiri),
                            const SizedBox(width: AppSpacing.xl),
                            Expanded(flex: 3, child: kanan),
                          ],
                        )
                      : Column(children: [kiri, const SizedBox(height: AppSpacing.lg), kanan]),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _KolomKiri extends ConsumerWidget {
  const _KolomKiri({required this.usaha});

  final DetailUsaha usaha;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final boleh = ref.watch(adminSesiProvider)?.boleh(_izinUbahUsaha) ?? false;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (usaha.diblokir) ...[
          Container(
            key: const Key('adminUsaha.bannerBlokir'),
            padding: const EdgeInsets.all(AppSpacing.md),
            decoration: BoxDecoration(
              color: AppColors.dangerBg,
              border: Border.all(color: AppColors.dangerBorder),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Text(
              'Usaha diblokir${usaha.diblokirPada == null ? '' : ' sejak ${_tanggal.format(usaha.diblokirPada!)}'}.'
              '${usaha.catatanStatus == null ? '' : '\nCatatan: ${usaha.catatanStatus}'}',
              style: AppTypography.body.copyWith(color: AppColors.dangerTextStrong),
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
        ],
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text(usaha.nama, style: AppTypography.bodyEmphasis)),
                  AppBadge(
                    key: const Key('adminUsaha.status'),
                    label: usaha.diblokir ? 'Diblokir' : 'Aktif',
                    variant: usaha.diblokir ? BadgeVariant.danger : BadgeVariant.success,
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              _Baris('Pemilik', usaha.pemilikNama),
              _Baris('Nomor HP', usaha.noHp),
              _Baris('Email', usaha.email),
              _Baris('Alamat', usaha.alamat),
              _Baris('Terdaftar', _tanggal.format(usaha.terdaftar)),
              _Baris(
                'Langganan',
                usaha.langgananStatus == null
                    ? null
                    : '${usaha.langgananStatus}${usaha.langgananBerakhir == null ? '' : ' sampai ${_tanggal.format(usaha.langgananBerakhir!)}'}',
              ),
            ],
          ),
        ),
        if (boleh) ...[
          const SizedBox(height: AppSpacing.lg),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('Kelola usaha', style: AppTypography.bodyEmphasis),
                const SizedBox(height: AppSpacing.md),
                OutlinedButton(
                  key: const Key('adminUsaha.ubah'),
                  onPressed: () => _dialogUbah(context, ref, usaha),
                  child: const Text('Ubah data'),
                ),
                const SizedBox(height: AppSpacing.sm),
                usaha.diblokir
                    ? FilledButton(
                        key: const Key('adminUsaha.bukaBlokir'),
                        onPressed: () => _bukaBlokir(context, ref, usaha),
                        child: const Text('Buka blokir'),
                      )
                    : OutlinedButton(
                        key: const Key('adminUsaha.blokir'),
                        onPressed: () => _dialogBlokir(context, ref, usaha),
                        child: const Text('Blokir usaha'),
                      ),
                const SizedBox(height: AppSpacing.sm),
                OutlinedButton(
                  key: const Key('adminUsaha.hapus'),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.dangerText,
                    side: const BorderSide(color: AppColors.dangerBorder),
                  ),
                  onPressed: () => _dialogHapus(context, ref, usaha),
                  child: const Text('Hapus usaha'),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

class _KolomKanan extends ConsumerWidget {
  const _KolomKanan({required this.usaha});

  final DetailUsaha usaha;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dukungan = ref.watch(adminSesiProvider)?.boleh(_izinDukungan) ?? false;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Pengguna (${usaha.pengguna.length})', style: AppTypography.bodyEmphasis),
              const SizedBox(height: AppSpacing.sm),
              if (usaha.pengguna.isEmpty) Text('Belum ada pengguna.', style: AppTypography.secondary),
              for (final p in usaha.pengguna)
                _BarisPengguna(
                  key: Key('adminUsaha.pengguna.${p.id}'),
                  pengguna: p,
                  dukungan: dukungan,
                  idUsaha: usaha.id,
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Perangkat (${usaha.perangkat.length})', style: AppTypography.bodyEmphasis),
              const SizedBox(height: AppSpacing.sm),
              if (usaha.perangkat.isEmpty) Text('Belum ada perangkat.', style: AppTypography.secondary),
              for (final d in usaha.perangkat)
                _BarisPerangkat(
                  key: Key('adminUsaha.perangkat.${d.id}'),
                  perangkat: d,
                  dukungan: dukungan,
                  idUsaha: usaha.id,
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Outlet (${usaha.outlet.length})', style: AppTypography.bodyEmphasis),
              const SizedBox(height: AppSpacing.sm),
              for (final o in usaha.outlet)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
                  child: Row(
                    children: [
                      Expanded(child: Text('${o.nama} (${o.kode})', style: AppTypography.body)),
                      if (!o.aktif) const AppBadge(label: 'Nonaktif'),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _Baris extends StatelessWidget {
  const _Baris(this.label, this.nilai);

  final String label;
  final String? nilai;

  @override
  Widget build(BuildContext context) {
    if (nilai == null || nilai!.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 90, child: Text(label, style: AppTypography.secondary)),
          Expanded(child: Text(nilai!, style: AppTypography.body)),
        ],
      ),
    );
  }
}

class _BarisPengguna extends ConsumerWidget {
  const _BarisPengguna({super.key, required this.pengguna, required this.dukungan, required this.idUsaha});

  final PenggunaUsaha pengguna;
  final bool dukungan;
  final String idUsaha;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(pengguna.nama, style: AppTypography.body),
                Text(
                  [if (pengguna.peran != null) pengguna.peran!, if (pengguna.noHp != null) pengguna.noHp!].join(' · '),
                  style: AppTypography.secondary,
                ),
              ],
            ),
          ),
          if (!pengguna.aktif) ...[const AppBadge(label: 'Nonaktif'), const SizedBox(width: AppSpacing.sm)],
          if (dukungan) ...[
            if (!pengguna.aktif)
              TextButton(
                key: Key('adminUsaha.aktifkan.${pengguna.id}'),
                onPressed: () => _jalankan(
                  context,
                  () => ref.read(adminAksiUsahaProvider(idUsaha)).aktifkanPengguna(pengguna.id),
                  'Pengguna diaktifkan',
                ),
                child: const Text('Aktifkan'),
              ),
            TextButton(
              key: Key('adminUsaha.resetPin.${pengguna.id}'),
              onPressed: () => _dialogResetPin(context, ref, idUsaha, pengguna),
              child: const Text('Reset PIN'),
            ),
          ],
        ],
      ),
    );
  }
}

class _BarisPerangkat extends ConsumerWidget {
  const _BarisPerangkat({super.key, required this.perangkat, required this.dukungan, required this.idUsaha});

  final PerangkatUsaha perangkat;
  final bool dukungan;
  final String idUsaha;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(perangkat.nama, style: AppTypography.body),
                Text(
                  [
                    if (perangkat.platform != null) perangkat.platform!,
                    if (perangkat.versiApp != null) 'v${perangkat.versiApp}',
                    perangkat.terakhirSync == null
                        ? 'Belum pernah sinkron'
                        : 'Sinkron ${_tanggalJam.format(perangkat.terakhirSync!)}',
                  ].join(' · '),
                  style: AppTypography.secondary,
                ),
              ],
            ),
          ),
          if (!perangkat.aktif) const AppBadge(label: 'Sudah keluar'),
          if (dukungan && perangkat.aktif)
            TextButton(
              key: Key('adminUsaha.keluarkan.${perangkat.id}'),
              onPressed: () => _dialogKeluarkan(context, ref, idUsaha, perangkat),
              child: const Text('Keluarkan'),
            ),
        ],
      ),
    );
  }
}

/// Menjalankan aksi, menampilkan pesan hasil, dan memberi tahu bila ditolak server.
Future<bool> _jalankan(BuildContext context, Future<void> Function() aksi, String pesanSukses) async {
  try {
    await aksi();
    if (context.mounted) showAppToast(context, message: pesanSukses, variant: ToastVariant.success);
    return true;
  } on BackendException catch (e) {
    if (context.mounted) showAppToast(context, message: e.message, variant: ToastVariant.danger);
  } catch (e) {
    if (context.mounted) showAppToast(context, message: pesanGagal(e, 'Aksi gagal'), variant: ToastVariant.danger);
  }
  return false;
}

Future<void> _dialogBlokir(BuildContext context, WidgetRef ref, DetailUsaha usaha) async {
  final catatan = TextEditingController();
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text('Blokir ${usaha.nama}?'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Usaha tidak bisa masuk atau sinkron sampai blokir dibuka.'),
          const SizedBox(height: AppSpacing.md),
          TextField(
            key: const Key('adminUsaha.catatanBlokir'),
            controller: catatan,
            decoration: const InputDecoration(labelText: 'Alasan (wajib)'),
            maxLength: 300,
          ),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
        FilledButton(
          key: const Key('adminUsaha.konfirmasiBlokir'),
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Blokir'),
        ),
      ],
    ),
  );
  // Controller tidak di-dispose di sini: dialog masih beranimasi menutup dan memakainya sampai selesai.
  final isi = catatan.text.trim();
  if (ok != true || !context.mounted) return;
  if (isi.length < 3) {
    showAppToast(context, message: 'Isi alasan blokir minimal 3 huruf', variant: ToastVariant.warning);
    return;
  }
  await _jalankan(context, () => ref.read(adminAksiUsahaProvider(usaha.id)).blokir(isi), 'Usaha diblokir');
}

Future<void> _bukaBlokir(BuildContext context, WidgetRef ref, DetailUsaha usaha) =>
    _jalankan(context, () => ref.read(adminAksiUsahaProvider(usaha.id)).bukaBlokir(), 'Blokir dibuka');

Future<void> _dialogHapus(BuildContext context, WidgetRef ref, DetailUsaha usaha) async {
  final nama = TextEditingController();
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text('Hapus ${usaha.nama}?'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Usaha, semua penggunanya, dan perangkatnya dinonaktifkan. Data transaksi tetap tersimpan. '
            'Nomor HP pengguna bisa dipakai mendaftar lagi.',
          ),
          const SizedBox(height: AppSpacing.md),
          TextField(
            key: const Key('adminUsaha.namaKonfirmasi'),
            controller: nama,
            decoration: InputDecoration(labelText: 'Ketik "${usaha.nama}" untuk melanjutkan'),
          ),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
        FilledButton(
          key: const Key('adminUsaha.konfirmasiHapus'),
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Hapus'),
        ),
      ],
    ),
  );
  final isi = nama.text;
  if (ok != true || !context.mounted) return;
  final berhasil = await _jalankan(context, () => ref.read(adminAksiUsahaProvider(usaha.id)).hapus(isi), 'Usaha dihapus');
  if (berhasil && context.mounted) context.go('/admin');
}

Future<void> _dialogUbah(BuildContext context, WidgetRef ref, DetailUsaha usaha) async {
  final nama = TextEditingController(text: usaha.nama);
  final pemilik = TextEditingController(text: usaha.pemilikNama ?? '');
  final email = TextEditingController(text: usaha.email ?? '');
  final hp = TextEditingController(text: usaha.noHp ?? '');
  final alamat = TextEditingController(text: usaha.alamat ?? '');
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Ubah data usaha'),
      content: SizedBox(
        width: 420,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(key: const Key('adminUsaha.formNama'), controller: nama, decoration: const InputDecoration(labelText: 'Nama usaha')),
              const SizedBox(height: AppSpacing.sm),
              TextField(controller: pemilik, decoration: const InputDecoration(labelText: 'Nama pemilik')),
              const SizedBox(height: AppSpacing.sm),
              TextField(controller: email, decoration: const InputDecoration(labelText: 'Email')),
              const SizedBox(height: AppSpacing.sm),
              TextField(
                controller: hp,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Nomor HP'),
              ),
              const SizedBox(height: AppSpacing.sm),
              TextField(controller: alamat, maxLines: 2, decoration: const InputDecoration(labelText: 'Alamat')),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
        FilledButton(
          key: const Key('adminUsaha.simpanUbah'),
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Simpan'),
        ),
      ],
    ),
  );
  final data = <String, dynamic>{
    if (nama.text.trim() != usaha.nama) 'nama': nama.text.trim(),
    if (pemilik.text.trim() != (usaha.pemilikNama ?? '')) 'pemilik_nama': pemilik.text.trim(),
    if (email.text.trim() != (usaha.email ?? '')) 'email': email.text.trim(),
    if (hp.text.trim() != (usaha.noHp ?? '')) 'no_hp': hp.text.trim(),
    if (alamat.text.trim() != (usaha.alamat ?? '')) 'alamat': alamat.text.trim(),
  };
  if (ok != true || !context.mounted) return;
  if (data.isEmpty) {
    showAppToast(context, message: 'Tidak ada yang diubah', variant: ToastVariant.info);
    return;
  }
  await _jalankan(context, () => ref.read(adminAksiUsahaProvider(usaha.id)).ubah(data), 'Data usaha disimpan');
}

Future<void> _dialogResetPin(BuildContext context, WidgetRef ref, String idUsaha, PenggunaUsaha pengguna) async {
  final yakin = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text('Reset PIN ${pengguna.nama}?'),
      content: const Text('PIN lama tidak berlaku lagi. PIN baru hanya tampil sekali setelah ini.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
        FilledButton(
          key: const Key('adminUsaha.konfirmasiResetPin'),
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Reset PIN'),
        ),
      ],
    ),
  );
  if (yakin != true || !context.mounted) return;
  String? pin;
  final berhasil = await _jalankan(context, () async {
    pin = await ref.read(adminAksiUsahaProvider(idUsaha)).resetPin(pengguna.id);
  }, 'PIN diganti');
  if (!berhasil || pin == null || !context.mounted) return;
  await showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) => AlertDialog(
      title: Text('PIN baru ${pengguna.nama}'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SelectableText(pin!, key: const Key('adminUsaha.pinBaru'), style: AppTypography.moneyAmount.copyWith(fontSize: 32)),
          const SizedBox(height: AppSpacing.sm),
          const Text('Sampaikan langsung ke pengguna. PIN ini tidak bisa dilihat lagi setelah ditutup.'),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Clipboard.setData(ClipboardData(text: pin!)), child: const Text('Salin')),
        FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('Tutup')),
      ],
    ),
  );
}

Future<void> _dialogKeluarkan(BuildContext context, WidgetRef ref, String idUsaha, PerangkatUsaha perangkat) async {
  final yakin = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text('Keluarkan ${perangkat.nama}?'),
      content: const Text('Perangkat tidak bisa memperbarui sesi lagi dan harus dipasangkan ulang.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
        FilledButton(
          key: const Key('adminUsaha.konfirmasiKeluarkan'),
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Keluarkan'),
        ),
      ],
    ),
  );
  if (yakin != true || !context.mounted) return;
  await _jalankan(
    context,
    () => ref.read(adminAksiUsahaProvider(idUsaha)).keluarkanPerangkat(perangkat.id),
    'Perangkat dikeluarkan',
  );
}
