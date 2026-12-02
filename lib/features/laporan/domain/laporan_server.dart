import '../../../core/network/sync_mapping.dart' show uangDariBackend;
import '../data/laporan_repository.dart' show susunPenjualanHarian;
import 'ringkasan_laporan.dart';

/// HP hanya menyimpan transaksi yang dibuat di HP itu atau yang pernah tersinkron ke sana. Setelah masuk ulang,
/// pasang ulang, atau ganti HP, transaksi lama tidak ada di database lokal. Laporan perlu data server bila awal
/// periode lebih lama dari transaksi lokal tertua (dibulatkan ke awal hari, supaya "Hari ini" tidak dianggap kurang)
/// atau bila lokal sama sekali kosong.
bool laporanPerluDataServer({required int awalMs, required int? palingAwalLokalMs}) {
  if (palingAwalLokalMs == null) return true;
  final awalLokal = DateTime.fromMillisecondsSinceEpoch(palingAwalLokalMs, isUtc: true).toLocal();
  final awalHariLokal = DateTime(awalLokal.year, awalLokal.month, awalLokal.day);
  final awalPeriode = DateTime.fromMillisecondsSinceEpoch(awalMs, isUtc: true).toLocal();
  return awalPeriode.isBefore(awalHariLokal);
}

/// Susun RingkasanLaporan dari jawaban server (`/laporan/penjualan` dan `/laporan/produk-terlaris`).
/// Penjualan per hari, tren per produk/kategori, dan untung per produk ikut dikirim server (2026-12-01); server
/// lama yang belum mengirimnya membuat bagian itu kosong. [awalMs]/[akhirMs] = rentang periode, untuk mengisi hari
/// tanpa penjualan dengan nol.
/// Jam ramai dari server dalam UTC; digeser ke zona waktu HP agar sama dengan hitungan lokal.
RingkasanLaporan ringkasanDariServer({
  required Map<String, dynamic> penjualan,
  required List<dynamic> terlaris,
  Map<String, dynamic>? sebelumnya,
  Duration zona = Duration.zero,
  int? awalMs,
  int? akhirMs,
}) {
  final geserJam = zona.inHours;
  final jam = <int, int>{};
  for (final j in (penjualan['jam_ramai'] as List? ?? const [])) {
    final m = j as Map<String, dynamic>;
    final lokal = (((m['jam'] as num).toInt() + geserJam) % 24 + 24) % 24;
    jam[lokal] = (jam[lokal] ?? 0) + uangDariBackend(m['total'].toString());
  }
  final jamRamai = [for (final e in jam.entries) JamRamai(jam: e.key, total: e.value)]..sort((a, b) => a.jam.compareTo(b.jam));

  final metode = [
    for (final m in (penjualan['metode_bayar'] as List? ?? const []))
      MetodeBayarPersen(
        metodeBayarId: (m as Map<String, dynamic>)['metode_bayar_id'] as String,
        total: uangDariBackend(m['total'].toString()),
        persen: double.parse(m['persen'].toString()),
        // Nama dari server sudah memuat jenis kartu dan label tujuan (mis. "Kartu · Debit"); tanpa ini tiap baris
        // kartu tampil sama-sama "Kartu".
        labelOverride: m['nama'] as String?,
      ),
  ];

  int? sebelumnyaBersih;
  if (sebelumnya != null && (sebelumnya['jumlah_transaksi'] as num).toInt() > 0) {
    sebelumnyaBersih = uangDariBackend(sebelumnya['penjualan_bersih'].toString());
  }

  return RingkasanLaporan(
    penjualanBersih: uangDariBackend(penjualan['penjualan_bersih'].toString()),
    pajakService: uangDariBackend((penjualan['pajak_service'] ?? '0').toString()),
    // Server lama tanpa rincian standar: kotor = bersih (tanpa baris diskon), service 0.
    penjualanKotor: uangDariBackend((penjualan['penjualan_kotor'] ?? penjualan['penjualan_bersih']).toString()),
    diskon: uangDariBackend((penjualan['diskon'] ?? '0').toString()),
    serviceCharge: uangDariBackend((penjualan['service_charge'] ?? '0').toString()),
    totalPenerimaan: uangDariBackend((penjualan['total_penerimaan'] ?? '0').toString()),
    labaKotor: uangDariBackend(penjualan['laba_kotor'].toString()),
    jumlahTransaksi: (penjualan['jumlah_transaksi'] as num).toInt(),
    jamRamai: jamRamai,
    metodeBayar: metode,
    produkTerlaris: [
      for (final t in terlaris)
        ProdukTerlaris(
          namaProduk: (t as Map<String, dynamic>)['nama_produk'] as String,
          qty: double.parse(t['qty'].toString()),
          total: uangDariBackend(t['total'].toString()),
        ),
    ],
    penjualanPeriodeSebelumnya: sebelumnyaBersih,
    penjualanHarian: awalMs == null || akhirMs == null
        ? const []
        : susunPenjualanHarian([
            for (final h in (penjualan['penjualan_harian'] as List? ?? const []))
              (
                // "2026-11-30" = tengah malam hari itu menurut jam HP, sama dengan pengelompokan di server.
                DateTime.parse((h as Map<String, dynamic>)['tanggal'] as String).millisecondsSinceEpoch,
                uangDariBackend(h['total'].toString()),
              ),
          ], awalMs, akhirMs),
    trenProduk: hitungTren(_omzet(penjualan['omzet_produk']), _omzet(sebelumnya?['omzet_produk'])),
    trenKategori: hitungTren(_omzet(penjualan['omzet_kategori']), _omzet(sebelumnya?['omzet_kategori'])),
    marginProduk: hitungMarginProduk([
      for (final m in (penjualan['margin_produk'] as List? ?? const []))
        BarisItemMargin(
          nama: (m as Map<String, dynamic>)['nama_produk'] as String,
          qty: double.parse(m['qty'].toString()),
          omzet: uangDariBackend(m['omzet'].toString()),
          hpp: uangDariBackend(m['hpp'].toString()),
        ),
    ]),
    dariServer: true,
  );
}

/// Omzet per nama dari daftar `{nama, omzet}` server; kosong bila server belum mengirimnya.
Map<String, int> _omzet(Object? daftar) => {
      for (final o in (daftar as List? ?? const []))
        (o as Map<String, dynamic>)['nama'] as String: uangDariBackend(o['omzet'].toString()),
    };
