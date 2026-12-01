import 'package:apps_pos/core/database/app_database.dart';
import 'package:apps_pos/core/harga/kalkulator.dart' as k;
import 'package:apps_pos/features/shift/data/local/tables/kas_shift_table.dart';
import 'package:apps_pos/features/transaksi/data/local/tables/metode_bayar_table.dart';
import 'package:apps_pos/features/transaksi/data/transaksi_repository.dart';
import 'package:apps_pos/features/transaksi/domain/item_keranjang.dart';
import 'package:drift/drift.dart' hide isNull, isNotNull;
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';

/// AT4 (keputusan pengguna 2026-12-01): kas seharusnya saat tutup shift dihitung otomatis di HP dengan aturan
/// yang sama dengan server: modal + pembayaran tunai di shift ini + kas masuk - kas keluar - refund tunai.
void main() {
  late AppDatabase db;
  late TransaksiRepository repo;

  setUp(() async {
    db = AppDatabase(NativeDatabase.memory());
    repo = TransaksiRepository(db.transaksiDao, db.stokDao, db.produkDao);
    for (final (id, tipe, laci) in [
      ('m-tunai', MetodeBayarTipe.tunai, true),
      ('m-qris', MetodeBayarTipe.qris, false),
    ]) {
      await db.into(db.metodeBayar).insert(MetodeBayarCompanion.insert(
            id: id,
            tokoId: 't1',
            nama: id,
            tipe: tipe,
            masukLaci: Value(laci),
            createdAt: 0,
            updatedAt: 0,
          ));
    }
    await db.shiftDao.bukaShift(id: 's1', tokoId: 't1', outletId: 'o1', penggunaId: 'u1', modalAwal: 100000);
  });

  tearDown(() => db.close());

  Future<String> jual(int harga, String metode) async {
    final items = [ItemKeranjang(produkId: 'p$harga', namaProduk: 'Menu', hargaSatuan: harga, qty: 1, lacakStok: false)];
    final hasil = k.hitung(k.TransaksiInput(items: [
      k.ItemInput(produkId: 'p$harga', varianId: null, namaProduk: 'Menu', qty: 1, hargaJual: harga),
    ]));
    await repo.checkout(
      tokoId: 't1',
      outletId: 'o1',
      shiftId: 's1',
      penggunaId: 'u1',
      metodeBayarId: metode,
      items: items,
      hasil: hasil,
      totalBayar: harga,
    );
    return (await (db.select(db.transaksi)..orderBy([(t) => OrderingTerm.desc(t.createdAt)])).get()).first.id;
  }

  test('modal + tunai + kas masuk - kas keluar - refund tunai; QRIS tidak masuk laci', () async {
    final tunai = await jual(30000, 'm-tunai');
    await jual(20000, 'm-qris'); // tidak masuk laci
    await db.shiftDao.catatKasMasukKeluar(shiftId: 's1', jenis: KasShiftJenis.masuk, jumlah: 50000, keterangan: 'receh');
    await db.shiftDao.catatKasMasukKeluar(shiftId: 's1', jenis: KasShiftJenis.keluar, jumlah: 15000, keterangan: 'es');
    // Refund "sama seperti transaksi asal" (tanpa metode) atas transaksi tunai: seluruhnya keluar dari laci.
    await db.into(db.refund).insert(RefundCompanion.insert(
          id: 'rf1',
          transaksiId: tunai,
          shiftId: const Value('s1'),
          nomor: 'RF1',
          alasan: 'uji',
          total: 10000,
          createdAt: 0,
          updatedAt: 0,
        ));

    final kas = await db.shiftDao.hitungKasSeharusnya('s1');
    expect(kas, 100000 + 30000 + 50000 - 15000 - 10000);
  });

  test('refund di shift lain tidak mengurangi shift ini', () async {
    final tunai = await jual(30000, 'm-tunai');
    await db.into(db.refund).insert(RefundCompanion.insert(
          id: 'rf2',
          transaksiId: tunai,
          shiftId: const Value('shift-lain'),
          nomor: 'RF2',
          alasan: 'uji',
          total: 10000,
          createdAt: 0,
          updatedAt: 0,
        ));
    expect(await db.shiftDao.hitungKasSeharusnya('s1'), 130000);
  });
}
