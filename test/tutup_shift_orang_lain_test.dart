import 'package:apps_pos/core/auth/pin_hash.dart';
import 'package:apps_pos/core/database/app_database.dart';
import 'package:apps_pos/core/database/seed.dart';
import 'package:apps_pos/core/providers/session_provider.dart';
import 'package:apps_pos/features/shift/data/local/tables/shift_table.dart';
import 'package:apps_pos/features/shift/presentation/pages/tutup_shift_form_page.dart';
import 'package:drift/drift.dart' hide isNull, isNotNull;
import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'test_helpers.dart';

/// AT28 (standar POS, keputusan 2026-12-01): kasir menutup shift miliknya sendiri; shift milik orang lain
/// hanya bisa ditutup Owner/Manajer atau dengan PIN Owner/Manajer, dan penutupnya dicatat.
class _Login extends PenggunaSessionNotifier {
  _Login(this.id);
  final String id;
  @override
  String? build() => id;
}

void main() {
  late AppDatabase db;

  setUp(() async {
    db = AppDatabase(NativeDatabase.memory());
    await seedRoleDanOwner(db);
    for (final (id, nama) in [('kasir-pagi', 'Kasir Pagi'), ('kasir-sore', 'Kasir Sore')]) {
      await db.into(db.pengguna).insert(PenggunaCompanion.insert(
            id: id,
            tokoId: 'toko-default',
            roleId: 'role-kasir',
            nama: nama,
            pinHash: Value(hashPin('111111')),
            createdAt: 0,
            updatedAt: 0,
          ));
    }
    await db.shiftDao.bukaShift(id: 's1', tokoId: 'toko-default', outletId: 'outlet-default', penggunaId: 'kasir-pagi', modalAwal: 0);
  });

  tearDown(() => db.close());

  Future<void> buka(WidgetTester tester, String penggunaId) async {
    tester.view.physicalSize = const Size(900, 1600);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(ProviderScope(
      overrides: [
        // overridesSudahLogin memasang pengguna-default di posisi 1; diganti pengguna uji di bawah.
        ...(overridesSudahLogin(db) as List)..removeAt(1),
        currentPenggunaIdProvider.overrideWith(() => _Login(penggunaId)),
      ],
      // Halaman ditutup lewat context.pop (go_router), jadi dipasang sebagai sub-rute dari beranda.
      child: MaterialApp.router(
        routerConfig: GoRouter(initialLocation: '/tutup', routes: [
          GoRoute(
            path: '/',
            builder: (_, __) => const Text('beranda'),
            routes: [GoRoute(path: 'tutup', builder: (_, __) => const TutupShiftFormPage(shiftId: 's1'))],
          ),
        ]),
      ),
    ));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('tutupShiftForm.kasAktual')), '0');
    await tester.pumpAndSettle();
  }

  Future<ShiftRow> shift() => (db.select(db.shift)..where((t) => t.id.equals('s1'))).getSingle();

  testWidgets('kasir lain tanpa PIN Owner/Manajer tidak bisa menutup shift', (tester) async {
    await buka(tester, 'kasir-sore');
    expect(find.byKey(const Key('tutupShiftForm.peringatanPembuka')), findsOneWidget);
    expect(find.textContaining('dibuka oleh Kasir Pagi'), findsOneWidget);

    await tester.tap(find.byKey(const Key('tutupShiftForm.submit')));
    await tester.pumpAndSettle();
    expect(find.text('PIN owner/manajer'), findsOneWidget);
    await tester.enterText(find.byType(TextField).last, '111111'); // PIN kasir lain: bukan penyetuju
    await tester.tap(find.text('Konfirmasi'));
    await tester.pumpAndSettle();

    expect((await shift()).status, ShiftStatus.buka);
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 4));
  });

  testWidgets('kasir lain dengan PIN Owner: shift tertutup, penutup dan penyetuju dicatat', (tester) async {
    await buka(tester, 'kasir-sore');
    await tester.tap(find.byKey(const Key('tutupShiftForm.submit')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).last, '000000'); // PIN Owner (seed)
    await tester.tap(find.text('Konfirmasi'));
    await tester.pumpAndSettle();

    final s = await shift();
    expect(s.status, ShiftStatus.tutup);
    expect(s.ditutupOleh, 'kasir-sore');
    expect(s.ditutupDisetujuiOleh, 'pengguna-default');
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 4));
  });

  testWidgets('pembuka menutup shiftnya sendiri tanpa PIN', (tester) async {
    await buka(tester, 'kasir-pagi');
    expect(find.byKey(const Key('tutupShiftForm.peringatanPembuka')), findsNothing);
    await tester.tap(find.byKey(const Key('tutupShiftForm.submit')));
    await tester.pumpAndSettle();

    expect(find.text('PIN owner/manajer'), findsNothing);
    final s = await shift();
    expect(s.status, ShiftStatus.tutup);
    expect(s.ditutupOleh, 'kasir-pagi');
    expect(s.ditutupDisetujuiOleh, isNull);
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(seconds: 4));
  });
}
