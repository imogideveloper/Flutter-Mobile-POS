import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/database/app_database.dart' show KasShiftRow;
import '../../../../core/providers/database_provider.dart';
import '../../../auth/presentation/providers/auth_providers.dart';
import '../../data/local/shift_dao.dart';
import '../../data/shift_repository.dart';
import '../../domain/shift.dart';

final shiftDaoProvider = Provider<ShiftDao>((ref) {
  return ref.watch(appDatabaseProvider).shiftDao;
});

final shiftRepositoryProvider = Provider<ShiftRepository>((ref) {
  return ShiftRepository(ref.watch(shiftDaoProvider));
});

/// Kas masuk/keluar yang sudah dicatat pada satu shift (terbaru di atas).
final kasShiftProvider = StreamProvider.family<List<KasShiftRow>, String>((ref, shiftId) {
  return ref.watch(shiftDaoProvider).watchKasUntukShift(shiftId);
});

final shiftTerbukaProvider = FutureProvider.family<Shift?, String>((ref, outletId) {
  return ref.watch(shiftRepositoryProvider).shiftTerbukaDiOutlet(outletId);
});

/// Tahap 5b - rekap shift (kartu shift aktif, nanti rekap tutup shift)
/// wajib menampilkan nama kasir YANG SEBENARNYA sedang bertugas
/// (shift.penggunaId), bukan asumsi "pasti Owner" spt sebelum identitas
/// karyawan disatukan dgn server.
final namaPenggunaProvider = FutureProvider.family<String?, String>((ref, penggunaId) async {
  final pengguna = await ref.watch(penggunaDaoProvider).cariById(penggunaId);
  return pengguna?.nama;
});

/// Perkiraan uang di laci saat ini (modal + tunai masuk + kas masuk - kas keluar - refund tunai), aturan yang sama
/// dengan form Tutup shift. Dihitung ulang saat kas masuk/keluar berubah atau layar dibuka lagi.
final kasSeharusnyaSaatIniProvider = FutureProvider.autoDispose.family<int, String>((ref, shiftId) {
  ref.watch(kasShiftProvider(shiftId));
  return ref.watch(shiftRepositoryProvider).hitungKasSeharusnya(shiftId);
});
