import 'package:apps_pos/features/laporan/presentation/pages/laporan_page.dart';
import 'package:flutter_test/flutter_test.dart';

/// Kalimat tren ramah (dulu "-100% vs paruh awal" saat beberapa hari terakhir sepi, terlihat di HP 2026-11-30).
void main() {
  test('kalimat tren penjualan', () {
    expect(kalimatTren(awal: 0, akhir: 5000, hariParuh: 3), isNull, reason: 'tanpa pembanding');
    expect(kalimatTren(awal: 120000, akhir: 0, hariParuh: 3), 'Sepi 3 hari terakhir');
    expect(kalimatTren(awal: 100000, akhir: 150000, hariParuh: 3), 'Naik 50% belakangan ini');
    expect(kalimatTren(awal: 100000, akhir: 80000, hariParuh: 3), 'Turun 20% belakangan ini');
    expect(kalimatTren(awal: 100000, akhir: 100000, hariParuh: 3), 'Stabil');
  });
}
