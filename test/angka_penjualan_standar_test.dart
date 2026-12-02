import 'package:apps_pos/core/database/app_database.dart';
import 'package:apps_pos/features/laporan/domain/angka_penjualan.dart';
import 'package:apps_pos/features/transaksi/data/local/tables/transaksi_table.dart';
import 'package:flutter_test/flutter_test.dart';

/// AT1 + AT6b (keputusan 2026-12-01): susunan standar POS. Contoh: 2 x 18.000 = 36.000, diskon item 3.600,
/// diskon transaksi 2.400, service 1.500, PB1 3.150, total 34.650.
void main() {
  TransaksiRow transaksi() => TransaksiRow(
        id: 't1',
        tokoId: 't',
        outletId: 'o',
        penggunaId: 'u',
        nomorStruk: 'S1',
        tanggal: 0,
        status: TransaksiStatus.selesai,
        subtotal: 32400,
        totalDiskon: 2400,
        poinDitukar: 0,
        diskonPoin: 0,
        totalPajak: 4650,
        pembulatan: 0,
        total: 34650,
        totalBayar: 34650,
        kembalian: 0,
        sisaTagihan: 0,
        statusBayar: StatusBayarTransaksi.lunas,
        bayarBelakangan: false,
        createdAt: 0,
        updatedAt: 0,
      );

  test('kotor - diskon = bersih; service dan pajak terpisah; jumlahnya = total penerimaan', () {
    final a = angkaPenjualanTransaksi(transaksi(), diskonItem: 3600, service: 1500);
    expect(a.penjualanKotor, 36000);
    expect(a.diskon, 6000);
    expect(a.penjualanBersih, 30000);
    expect(a.serviceCharge, 1500);
    expect(a.pajak, 3150);
    expect(a.penjualanBersih + a.serviceCharge + a.pajak, a.totalPenerimaan);
  });

  test('refund separuh mengurangi semua angka proporsional', () {
    final a = angkaPenjualanTransaksi(transaksi(), refund: 17325, diskonItem: 3600, service: 1500);
    expect(a.penjualanKotor, 18000);
    expect(a.penjualanBersih, 15000);
    expect(a.serviceCharge, 750);
    expect(a.totalPenerimaan, 17325);
  });
}
