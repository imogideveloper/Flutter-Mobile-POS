import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/lainnya/presentation/pages/lainnya_page.dart';
import '../providers/izin_provider.dart';
import '../providers/session_provider.dart';
import '../widgets/app_bottom_nav_bar.dart';
import '../utils/platform_perangkat.dart';

/// Indeks tab bawah (urutan sama dengan branch di app_router.dart).
const tabKasir = 0;
const tabRiwayat = 1;
const tabProduk = 2;
const tabLaporan = 3;
const tabLainnya = 4;

/// Tab yang tidak boleh dilihat role ini. Izin belum termuat/belum login = tersembunyi (aman).
Set<int> tabTersembunyi(Set<String> izin) => {
  if (!izin.contains('produk.kelola')) tabProduk,
  if (!izin.contains('laporan.lihat')) tabLaporan,
  // Peran tanpa izin jualan (mis. Gudang) tidak melihat tab Kasir dan Riwayat (temuan AT29).
  if (!izin.contains('transaksi.buat')) ...{tabKasir, tabRiwayat},
};

/// Shell bottom-nav 5 tab (Kasir/Riwayat/Produk/Laporan/Lainnya). Dipakai
/// sebagai `builder` StatefulShellRoute di app_router.dart. Tab Produk dan Laporan
/// hanya tampil bila role punya izinnya.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final izin = ref.watch(izinSayaProvider).value ?? const <String>{};
    final tersembunyi = tabTersembunyi(izin);
    // Tab yang sedang terbuka disembunyikan untuk peran ini (mis. Gudang mendarat di Kasir): pindah ke tab terlihat
    // pertama. Hanya setelah izin termuat, supaya tidak berkedip saat aplikasi dibuka.
    // Tidak saat belum/baru keluar: izin kosong menyembunyikan semua tab, dan lompatan pascaframe itu dulu
    // menimpa context.go('/') dari "Keluar / ganti kasir" sehingga aplikasi tertahan di Lainnya tanpa akun.
    final sudahMasuk = ref.watch(currentPenggunaIdProvider) != null;
    if (sudahMasuk &&
        ref.watch(izinSayaProvider).hasValue &&
        tersembunyi.contains(navigationShell.currentIndex)) {
      final tujuan = [for (var i = 0; i < 5; i++) i].firstWhere((i) => !tersembunyi.contains(i), orElse: () => 4);
      WidgetsBinding.instance.addPostFrameCallback((_) => navigationShell.goBranch(tujuan));
    }
    void pindahTab(int index) =>
        navigationShell.goBranch(index, initialLocation: index == navigationShell.currentIndex);

    // Layar lebar (Windows/tablet): navigasi samping + isi dibatasi lebarnya.
    // Ponsel tetap memakai navigasi bawah seperti sebelumnya.
    if (MediaQuery.sizeOf(context).width >= lebarMinimalDesktop) {
      return Scaffold(
        body: Row(
          children: [
            AppNavRail(
              currentIndex: navigationShell.currentIndex,
              tersembunyi: tersembunyi,
              onTap: pindahTab,
            ),
            const VerticalDivider(width: 1),
            Expanded(
              child: Align(
                alignment: Alignment.topCenter,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: lebarMaksimalIsi),
                  child: navigationShell,
                ),
              ),
            ),
          ],
        ),
      );
    }

    // Ponsel: menu Lainnya pindah dari bar bawah ke laci samping (ikon ☰ di kiri atas atau geser dari tepi kiri),
    // permintaan pengguna 2026-11-29. Peran yang tidak punya tab lain (mis. Gudang) tetap melihat Lainnya sebagai
    // halaman utama tanpa bar bawah.
    final adaTabLain = [tabKasir, tabRiwayat, tabProduk, tabLaporan].any((t) => !tersembunyi.contains(t));
    if (!adaTabLain) return Scaffold(body: navigationShell);

    return Scaffold(
      key: shellScaffoldKey,
      drawer: Drawer(
        key: const Key('shell.laciLainnya'),
        width: math.min(360, MediaQuery.sizeOf(context).width * 0.88),
        child: const _TutupSaatPindah(child: LainnyaPage()),
      ),
      body: navigationShell,
      bottomNavigationBar: AppBottomNavBar(
        currentIndex: navigationShell.currentIndex,
        tersembunyi: {...tersembunyi, tabLainnya},
        onTap: pindahTab,
      ),
    );
  }
}

/// Kunci Scaffold shell ponsel, dipakai [TombolMenuShell] untuk membuka laci Lainnya dari AppBar halaman tab.
final shellScaffoldKey = GlobalKey<ScaffoldState>();

/// Ikon ☰ di AppBar halaman tab (Kasir, Riwayat, Produk, Laporan) untuk membuka laci menu Lainnya. Tidak tampil di
/// layar lebar (menu samping sudah ada) maupun bila shell tidak memakai laci.
class TombolMenuShell extends StatelessWidget {
  const TombolMenuShell({super.key});

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.sizeOf(context).width >= lebarMinimalDesktop) return const SizedBox.shrink();
    return IconButton(
      key: const Key('shell.bukaMenu'),
      tooltip: 'Menu',
      icon: const Icon(Icons.menu),
      onPressed: () => shellScaffoldKey.currentState?.openDrawer(),
    );
  }
}

/// Menutup laci begitu salah satu menu membuka halaman lain, supaya saat kembali laci tidak masih terbuka.
class _TutupSaatPindah extends StatefulWidget {
  const _TutupSaatPindah({required this.child});

  final Widget child;

  @override
  State<_TutupSaatPindah> createState() => _TutupSaatPindahState();
}

class _TutupSaatPindahState extends State<_TutupSaatPindah> {
  GoRouterDelegate? _delegate;

  void _pindah() {
    final scaffold = shellScaffoldKey.currentState;
    if (scaffold != null && scaffold.isDrawerOpen) scaffold.closeDrawer();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final delegate = GoRouter.maybeOf(context)?.routerDelegate;
    if (delegate != _delegate) {
      _delegate?.removeListener(_pindah);
      _delegate = delegate?..addListener(_pindah);
    }
  }

  @override
  void dispose() {
    _delegate?.removeListener(_pindah);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

/// Untuk `AppBar.leading` di halaman tab: ikon ☰ di ponsel, null di layar lebar (tidak menyisakan ruang kosong).
Widget? tombolMenuShell(BuildContext context) =>
    MediaQuery.sizeOf(context).width >= lebarMinimalDesktop ? null : const TombolMenuShell();
