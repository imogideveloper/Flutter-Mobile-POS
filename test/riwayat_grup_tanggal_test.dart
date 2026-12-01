import 'package:apps_pos/features/transaksi/data/local/tables/transaksi_table.dart' show TransaksiStatus;
import 'package:apps_pos/features/transaksi/domain/ringkasan_transaksi.dart';
import 'package:apps_pos/features/transaksi/presentation/pages/riwayat_list_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

/// Riwayat dikelompokkan per tanggal jam HP dengan judul "Hari ini"/"Kemarin" (tema 2026-11-30).
void main() {
  setUpAll(() => initializeDateFormatting('id_ID'));

  RingkasanTransaksi trx(String id, DateTime w) => RingkasanTransaksi(
        id: id,
        nomorStruk: id,
        tanggal: w.toUtc().millisecondsSinceEpoch,
        status: TransaksiStatus.selesai,
        total: 1000,
        jumlahItem: 1,
      );

  test('kelompok per tanggal, urutan tetap', () {
    final grup = kelompokkanPerTanggal([
      trx('a', DateTime(2026, 11, 30, 22)),
      trx('b', DateTime(2026, 11, 30, 6, 52)),
      trx('c', DateTime(2026, 11, 29, 23)),
    ]);
    expect(grup.map((g) => g.isi.map((r) => r.id).toList()).toList(), [
      ['a', 'b'],
      ['c'],
    ]);
  });

  test('judul tanggal', () {
    final kini = DateTime(2026, 11, 30, 12);
    expect(judulTanggalRiwayat(DateTime(2026, 11, 30), sekarang: kini), startsWith('Hari ini'));
    expect(judulTanggalRiwayat(DateTime(2026, 11, 29), sekarang: kini), startsWith('Kemarin'));
    expect(judulTanggalRiwayat(DateTime(2026, 11, 27), sekarang: kini), isNot(startsWith('Kemarin')));
  });

  test('ikon metode dari nama', () {
    expect(ikonMetodeRiwayat('Tunai'), Icons.payments_outlined);
    expect(ikonMetodeRiwayat('QRIS'), Icons.qr_code_2);
    expect(ikonMetodeRiwayat('Kartu · Kredit'), Icons.credit_card);
  });
}
