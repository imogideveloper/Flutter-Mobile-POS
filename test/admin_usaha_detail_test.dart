import 'package:apps_pos/core/network/backend_api.dart';
import 'package:apps_pos/core/network/dio_backend_api.dart';
import 'package:apps_pos/features/admin/presentation/pages/admin_usaha_detail_page.dart';
import 'package:apps_pos/features/admin/presentation/providers/admin_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/date_symbol_data_local.dart';

class _Sesi extends AdminSesiNotifier {
  _Sesi(this.izin);

  final Set<String> izin;

  @override
  AdminSesi? build() => AdminSesi(token: 't', nama: 'Admin', email: 'a@x.test', peran: 'uji', izin: izin);
}

class _ApiPalsu implements BackendApi {
  _ApiPalsu({this.diblokir = false});

  final bool diblokir;
  final panggilan = <String>[];
  Map<String, dynamic>? bodyTerakhir;

  Map<String, dynamic> _detail() => {
        'id': 'u1',
        'nama': 'Kedai Uji',
        'jenis_usaha': 'CAF',
        'pemilik_nama': 'Budi',
        'email': 'budi@x.test',
        'no_hp': '6281200001111',
        'alamat': 'Jl. Uji 1',
        'status': diblokir ? 'diblokir' : 'aktif',
        'catatan_status': diblokir ? 'Tunggakan' : null,
        'diblokir_pada': diblokir ? '2026-12-01T10:00:00Z' : null,
        'terdaftar': '2026-11-01T10:00:00Z',
        'pengguna': [
          {'id': 'p1', 'nama': 'Budi', 'peran': 'Owner', 'no_hp': '6281200001111', 'aktif': true, 'punya_pin': true},
          {'id': 'p2', 'nama': 'Sari', 'peran': 'Kasir', 'no_hp': null, 'aktif': false, 'punya_pin': true},
        ],
        'outlet': [
          {'id': 'o1', 'kode': 'OUT1', 'nama': 'Outlet Pusat', 'aktif': true},
        ],
        'perangkat': [
          {'id': 'd1', 'nama': 'HP Kasir', 'platform': 'android', 'versi_app': '1.0.0', 'aktif': true, 'terakhir_sync': null},
        ],
        'langganan_status': 'aktif',
        'langganan_berakhir': null,
      };

  @override
  Future<dynamic> getJson({required String accessToken, required String path, Map<String, dynamic>? query}) async {
    panggilan.add('GET $path');
    return _detail();
  }

  @override
  Future<dynamic> postJson({required String accessToken, required String path, Map<String, dynamic>? body}) async {
    panggilan.add('POST $path');
    bodyTerakhir = body;
    if (path.endsWith('/reset-pin')) return {'pin_baru': '482913'};
    return _detail();
  }

  @override
  Future<dynamic> patchJson({required String accessToken, required String path, required Map<String, dynamic> body}) async {
    panggilan.add('PATCH $path');
    bodyTerakhir = body;
    return _detail();
  }

  @override
  Future<void> deleteJson({required String accessToken, required String path}) async {
    panggilan.add('DELETE $path');
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<_ApiPalsu> _buka(WidgetTester tester, Set<String> izin, {bool diblokir = false}) async {
  tester.view.physicalSize = const Size(1280, 1000);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final api = _ApiPalsu(diblokir: diblokir);
  final router = GoRouter(
    initialLocation: '/admin/usaha/u1',
    routes: [
      GoRoute(path: '/admin', builder: (_, _) => const Scaffold(body: Text('Dashboard'))),
      GoRoute(path: '/admin/usaha/:id', builder: (_, s) => AdminUsahaDetailPage(idUsaha: s.pathParameters['id']!)),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        backendApiProvider.overrideWithValue(api),
        adminSesiProvider.overrideWith(() => _Sesi(izin)),
      ],
      child: MaterialApp.router(routerConfig: router),
    ),
  );
  await tester.pumpAndSettle();
  return api;
}

void main() {
  setUpAll(() => initializeDateFormatting('id_ID'));

  testWidgets('pembaca hanya melihat data, tanpa tombol aksi', (tester) async {
    await _buka(tester, {});
    expect(find.text('Kedai Uji'), findsWidgets);
    expect(find.text('Budi'), findsWidgets);
    expect(find.byKey(const Key('adminUsaha.blokir')), findsNothing);
    expect(find.byKey(const Key('adminUsaha.hapus')), findsNothing);
    expect(find.byKey(const Key('adminUsaha.resetPin.p1')), findsNothing);
    expect(find.byKey(const Key('adminUsaha.keluarkan.d1')), findsNothing);
  });

  testWidgets('dukungan boleh reset PIN dan keluarkan perangkat, tapi tidak blokir', (tester) async {
    final api = await _buka(tester, {'dukungan.aksi'});
    expect(find.byKey(const Key('adminUsaha.blokir')), findsNothing);
    expect(find.byKey(const Key('adminUsaha.aktifkan.p2')), findsOneWidget);

    await tester.tap(find.byKey(const Key('adminUsaha.resetPin.p1')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('adminUsaha.konfirmasiResetPin')));
    await tester.pumpAndSettle();
    expect(api.panggilan, contains('POST /admin/usaha/u1/pengguna/p1/reset-pin'));
    expect(find.byKey(const Key('adminUsaha.pinBaru')), findsOneWidget);
    expect(find.text('482913'), findsOneWidget);

    await tester.tap(find.text('Tutup'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('adminUsaha.keluarkan.d1')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('adminUsaha.konfirmasiKeluarkan')));
    await tester.pumpAndSettle();
    expect(api.panggilan, contains('POST /admin/usaha/u1/perangkat/d1/keluarkan'));
  });

  testWidgets('superadmin memblokir usaha dengan alasan', (tester) async {
    final api = await _buka(tester, {'usaha.ubah', 'dukungan.aksi'});
    await tester.tap(find.byKey(const Key('adminUsaha.blokir')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('adminUsaha.catatanBlokir')), 'Tunggakan pembayaran');
    await tester.tap(find.byKey(const Key('adminUsaha.konfirmasiBlokir')));
    await tester.pumpAndSettle();
    expect(api.panggilan, contains('POST /admin/usaha/u1/blokir'));
    expect(api.bodyTerakhir, {'catatan': 'Tunggakan pembayaran'});
  });

  testWidgets('usaha diblokir menampilkan catatan dan tombol buka blokir', (tester) async {
    final api = await _buka(tester, {'usaha.ubah'}, diblokir: true);
    expect(find.byKey(const Key('adminUsaha.bannerBlokir')), findsOneWidget);
    expect(find.textContaining('Tunggakan'), findsWidgets);
    expect(find.byKey(const Key('adminUsaha.blokir')), findsNothing);
    await tester.tap(find.byKey(const Key('adminUsaha.bukaBlokir')));
    await tester.pumpAndSettle();
    expect(api.panggilan, contains('POST /admin/usaha/u1/buka-blokir'));
  });

  testWidgets('hapus usaha mengirim nama konfirmasi lalu kembali ke dashboard', (tester) async {
    final api = await _buka(tester, {'usaha.ubah'});
    await tester.tap(find.byKey(const Key('adminUsaha.hapus')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('adminUsaha.namaKonfirmasi')), 'Kedai Uji');
    await tester.tap(find.byKey(const Key('adminUsaha.konfirmasiHapus')));
    await tester.pumpAndSettle();
    expect(api.panggilan.any((p) => p.startsWith('DELETE /admin/usaha/u1?konfirmasi_nama=Kedai')), isTrue);
    expect(find.text('Dashboard'), findsOneWidget);
  });

  testWidgets('ubah data hanya mengirim kolom yang berubah', (tester) async {
    final api = await _buka(tester, {'usaha.ubah'});
    await tester.tap(find.byKey(const Key('adminUsaha.ubah')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('adminUsaha.formNama')), 'Kedai Baru');
    await tester.tap(find.byKey(const Key('adminUsaha.simpanUbah')));
    await tester.pumpAndSettle();
    expect(api.panggilan, contains('PATCH /admin/usaha/u1'));
    expect(api.bodyTerakhir, {'nama': 'Kedai Baru'});
  });
}
