import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'core/theme/app_theme.dart';
import 'features/admin/presentation/pages/admin_dashboard_page.dart';
import 'features/admin/presentation/pages/admin_login_page.dart';
import 'features/admin/presentation/pages/admin_usaha_detail_page.dart';
import 'features/admin/presentation/providers/admin_providers.dart';

/// Titik masuk web untuk admin Imogi. Terpisah dari aplikasi kasir (lib/main.dart): tidak memuat
/// database lokal, sinkron, maupun layar kasir, dan tidak ikut APK pengguna.
///
/// Jalankan atau bangun dengan alamat server:
///   flutter run -d chrome -t lib/main_admin.dart --dart-define=API_URL=http://localhost:8400
///   flutter build web -t lib/main_admin.dart --dart-define=API_URL=https://alamat-server
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('id_ID');
  runApp(const ProviderScope(child: AdminApp()));
}

final _adminRouterProvider = Provider<GoRouter>((ref) {
  final berubah = ValueNotifier<int>(0);
  ref.listen(adminSesiProvider, (_, _) => berubah.value++);
  ref.onDispose(berubah.dispose);
  return GoRouter(
    initialLocation: '/',
    refreshListenable: berubah,
    redirect: (context, state) {
      final sudahMasuk = ref.read(adminSesiProvider) != null;
      final lokasi = state.matchedLocation;
      if (!sudahMasuk) return lokasi == '/login' ? null : '/login';
      if (lokasi == '/login' || lokasi == '/') return '/admin';
      return null;
    },
    routes: [
      GoRoute(path: '/', builder: (context, state) => const SizedBox.shrink()),
      GoRoute(path: '/login', builder: (context, state) => const AdminLoginPage()),
      GoRoute(path: '/admin', builder: (context, state) => const AdminDashboardPage()),
      GoRoute(
        path: '/admin/usaha/:id',
        builder: (context, state) => AdminUsahaDetailPage(idUsaha: state.pathParameters['id']!),
      ),
    ],
  );
});

class AdminApp extends ConsumerWidget {
  const AdminApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp.router(
      title: 'Admin imogi POS',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      routerConfig: ref.watch(_adminRouterProvider),
    );
  }
}
