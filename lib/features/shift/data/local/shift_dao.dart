import 'package:drift/drift.dart';

import '../../../../core/database/app_database.dart';
import '../../../../core/utils/id_generator.dart';
import '../../../transaksi/data/local/tables/pembayaran_table.dart' show PembayaranStatus;
import 'tables/kas_shift_table.dart';
import 'tables/shift_table.dart';

part 'shift_dao.g.dart';

@DriftAccessor(tables: [Shift, KasShift])
class ShiftDao extends DatabaseAccessor<AppDatabase> with _$ShiftDaoMixin {
  ShiftDao(super.db);

  /// Shift yang perlu dikirim ke server: yang dirujuk transaksi belum-sync, yang masih
  /// buka, dan yang berubah sejak [sejakMs]. Server idempoten, jadi kirim ulang aman.
  Future<List<ShiftRow>> shiftUntukSync({required Set<String> idDirujuk, required int sejakMs}) =>
      (select(shift)
            ..where((t) =>
                t.deletedAt.isNull() &
                (t.id.isIn(idDirujuk) | t.status.equalsValue(ShiftStatus.buka) | t.updatedAt.isBiggerOrEqualValue(sejakMs)))
            ..orderBy([(t) => OrderingTerm.asc(t.dibukaPada)]))
          .get();

  /// Kas masuk/keluar milik [shiftIds], untuk dikirim bersama shiftnya.
  Future<List<KasShiftRow>> kasUntukShift(Iterable<String> shiftIds) {
    final ids = shiftIds.toSet();
    if (ids.isEmpty) return Future.value(const []);
    return (select(kasShift)
          ..where((t) => t.shiftId.isIn(ids) & t.deletedAt.isNull())
          ..orderBy([(t) => OrderingTerm.asc(t.createdAt)]))
        .get();
  }

  /// Kas masuk/keluar satu shift, terbaru di atas - dipantau layar Shift agar kasir bisa memeriksa yang sudah dicatat.
  Stream<List<KasShiftRow>> watchKasUntukShift(String shiftId) => (select(kasShift)
        ..where((t) => t.shiftId.equals(shiftId) & t.deletedAt.isNull())
        ..orderBy([(t) => OrderingTerm.desc(t.createdAt)]))
      .watch();

  /// Kas seharusnya di laci untuk [shiftId], dihitung dari data di HP dengan aturan yang sama dengan server
  /// (`shift_service.hitung_kas_seharusnya`): modal awal + pembayaran ke metode yang masuk laci di shift ini
  /// + kas masuk - kas keluar - refund tunai yang diproses di shift ini. Refund tanpa metode = porsi tunai
  /// pembayaran asal (bayar campur dibagi proporsional). AT4, keputusan pengguna 2026-12-01: kasir tidak lagi
  /// mengetik angka ini. Beda dengan server: refund atas kasbon yang belum lunas dihitung penuh di HP (HP tidak
  /// menyimpan bagian yang hanya mengurangi tagihan); saat sinkron server tetap menghitung ulang.
  Future<int> hitungKasSeharusnya(String shiftId) async {
    final db = attachedDatabase;
    final s = await (select(shift)..where((t) => t.id.equals(shiftId))).getSingle();
    final laci = {
      for (final m in await db.select(db.metodeBayar).get())
        if (m.masukLaci) m.id,
    };

    final bayarShift = await (db.select(db.pembayaran)
          ..where((p) => p.shiftId.equals(shiftId) & p.status.equalsValue(PembayaranStatus.berhasil)))
        .get();
    final tunaiMasuk = bayarShift.where((p) => laci.contains(p.metodeBayarId)).fold<int>(0, (a, p) => a + p.jumlah);

    var kasMasuk = 0;
    var kasKeluar = 0;
    for (final k in await (select(kasShift)..where((t) => t.shiftId.equals(shiftId) & t.deletedAt.isNull())).get()) {
      if (k.jenis == KasShiftJenis.masuk) {
        kasMasuk += k.jumlah;
      } else {
        kasKeluar += k.jumlah;
      }
    }

    final refunds =
        await (db.select(db.refund)..where((r) => r.shiftId.equals(shiftId) & r.deletedAt.isNull())).get();
    final tanpaMetode = {for (final r in refunds) if (r.metodeBayarId == null) r.transaksiId};
    final porsiTunai = <String, double>{};
    if (tanpaMetode.isNotEmpty) {
      final asal = await (db.select(db.pembayaran)
            ..where((p) => p.transaksiId.isIn(tanpaMetode) & p.status.equalsValue(PembayaranStatus.berhasil)))
          .get();
      final semua = <String, int>{};
      final tunai = <String, int>{};
      for (final p in asal) {
        semua[p.transaksiId] = (semua[p.transaksiId] ?? 0) + p.jumlah;
        if (laci.contains(p.metodeBayarId)) tunai[p.transaksiId] = (tunai[p.transaksiId] ?? 0) + p.jumlah;
      }
      for (final e in semua.entries) {
        porsiTunai[e.key] = e.value > 0 ? (tunai[e.key] ?? 0) / e.value : 0;
      }
    }
    var refundTunai = 0.0;
    for (final r in refunds) {
      if (r.metodeBayarId != null) {
        if (laci.contains(r.metodeBayarId)) refundTunai += r.total;
      } else {
        refundTunai += r.total * (porsiTunai[r.transaksiId] ?? 0);
      }
    }

    return s.modalAwal + tunaiMasuk + kasMasuk - kasKeluar - refundTunai.round();
  }

  Future<ShiftRow?> cariShift(String id) => (select(shift)..where((t) => t.id.equals(id))).getSingleOrNull();

  Future<ShiftRow?> shiftTerbukaDiOutlet(String outletId) =>
      (select(shift)
            ..where((t) =>
                t.outletId.equals(outletId) &
                t.status.equalsValue(ShiftStatus.buka) &
                t.deletedAt.isNull()))
          .getSingleOrNull();

  /// Memastikan tidak ada dua shift 'buka' sekaligus di outlet yang sama -
  /// SQLite tidak punya padanan partial unique index Postgres untuk kasus
  /// ini (WHERE status = 'buka'), jadi dicek manual sebelum insert.
  Future<ShiftRow> bukaShift({
    required String id,
    required String tokoId,
    required String outletId,
    String? perangkatId,
    required String penggunaId,
    required int modalAwal,
  }) async {
    return transaction(() async {
      final sudahAda = await shiftTerbukaDiOutlet(outletId);
      if (sudahAda != null) {
        throw StateError('Sudah ada shift yang terbuka di outlet ini');
      }

      final now = DateTime.now().toUtc().millisecondsSinceEpoch;
      await into(shift).insert(ShiftCompanion.insert(
        id: id,
        tokoId: tokoId,
        outletId: outletId,
        perangkatId: Value(perangkatId),
        penggunaId: penggunaId,
        dibukaPada: now,
        modalAwal: Value(modalAwal),
        status: ShiftStatus.buka,
        createdAt: now,
        updatedAt: now,
      ));

      return (await (select(shift)..where((t) => t.id.equals(id))).getSingle());
    });
  }

  Future<void> tutupShift({
    required String shiftId,
    required int kasSeharusnya,
    required int kasAktual,
    String? ditutupOleh,
    String? disetujuiOleh,
  }) async {
    final now = DateTime.now().toUtc().millisecondsSinceEpoch;
    await (update(shift)..where((t) => t.id.equals(shiftId))).write(ShiftCompanion(
      ditutupPada: Value(now),
      ditutupOleh: Value(ditutupOleh),
      ditutupDisetujuiOleh: Value(disetujuiOleh),
      kasSeharusnya: Value(kasSeharusnya),
      kasAktual: Value(kasAktual),
      selisih: Value(kasAktual - kasSeharusnya),
      status: const Value(ShiftStatus.tutup),
      updatedAt: Value(now),
    ));
  }

  Future<void> catatKasMasukKeluar({
    required String shiftId,
    required KasShiftJenis jenis,
    required int jumlah,
    required String keterangan,
    String? dibuatOleh,
  }) {
    final now = DateTime.now().toUtc().millisecondsSinceEpoch;
    return into(kasShift).insert(KasShiftCompanion.insert(
      id: generateId(),
      shiftId: shiftId,
      jenis: jenis,
      jumlah: jumlah,
      keterangan: keterangan,
      dibuatOleh: Value(dibuatOleh),
      createdAt: now,
      updatedAt: now,
    ));
  }
}
