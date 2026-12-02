import 'package:apps_pos/core/database/app_database.dart';
import 'package:apps_pos/main.dart';
import 'package:drift/native.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'test_helpers.dart';

void main() {
  testWidgets('buka shift -> catat kas -> tutup shift', (tester) async {
    final db = AppDatabase(NativeDatabase.memory());
    addTearDown(db.close);

    await tester.pumpWidget(ProviderScope(
      overrides: overridesSudahLogin(db),
      child: const AppsPosApp(),
    ));
    await tester.pumpAndSettle();

    // App mendarat di tab Kasir (default) - menu Shift ada di tab Lainnya (grup Penjualan).
    await bukaLainnya(tester);
    await tester.pumpAndSettle();

    await tester.tap(find.text('Tutup shift').first); // juga ada di pintasan "Sering dipakai"
    await tester.pumpAndSettle();

    expect(find.text('Tidak ada shift terbuka di outlet ini'), findsOneWidget);

    await tester.tap(find.text('Buka Shift'));
    await tester.pumpAndSettle();

    await tester.enterText(
        find.byKey(const Key('bukaShiftForm.modalAwal')), '100000');
    await tester.tap(find.text('Mulai shift'));
    await tester.pumpAndSettle();

    expect(find.text('SHIFT TERBUKA'), findsOneWidget);
    // Pita dongker (2026-12-02): perkiraan uang di laci = modal awal; modal awal juga tampil di rincian.
    expect((tester.widget(find.byKey(const Key('shiftPage.kasSeharusnya'))) as Text).data, 'Rp100.000');
    expect(find.text('Rp100.000'), findsNWidgets(2));

    await tester.tap(find.text('Catat Kas Masuk/Keluar'));
    await tester.pumpAndSettle();

    await tester.enterText(find.widgetWithText(TextFormField, 'Jumlah (Rp)'), '20000');
    await tester.enterText(
        find.widgetWithText(TextFormField, 'Keterangan'), 'Beli plastik');
    await tester.tap(find.widgetWithText(FilledButton, 'Simpan'));
    await tester.pumpAndSettle();

    expect(find.text('SHIFT TERBUKA'), findsOneWidget);
    expect((tester.widget(find.byKey(const Key('shiftPage.kasSeharusnya'))) as Text).data, 'Rp80.000',
        reason: 'modal 100.000 - kas keluar 20.000');
    // Kas yang baru dicatat tampil di layar Shift (AT8): kasir bisa memeriksanya.
    expect(find.byKey(const Key('shiftPage.daftarKas')), findsOneWidget);
    expect(find.textContaining('Beli plastik'), findsOneWidget);
    expect(find.text('-Rp20.000'), findsOneWidget);

    await tester.tap(find.text('Tutup Shift'));
    await tester.pumpAndSettle();

    // Kas seharusnya dihitung otomatis (AT4): modal 100.000 - kas keluar 20.000.
    expect(find.byKey(const Key('tutupShiftForm.kasSeharusnyaOtomatis')), findsOneWidget);
    expect(find.text('Rp80.000'), findsOneWidget);
    await tester.enterText(
        find.widgetWithText(TextFormField, 'Kas aktual di laci (Rp)'), '80000');
    await tester.tap(find.byKey(const Key('tutupShiftForm.submit')));
    await tester.pumpAndSettle();

    expect(find.text('Tidak ada shift terbuka di outlet ini'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(milliseconds: 1));
  });
}
