import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/auth_session_store.dart';
import '../../../../core/network/backend_exception.dart';
import '../../../../core/network/dio_backend_api.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/pita_header.dart';
import '../../../../core/utils/rupiah_input_formatter.dart';
import '../../../../core/widgets/app_card.dart';
import '../../domain/laba_rugi.dart' show isoDenganOffset;
import '../../domain/pengeluaran.dart';
import '../../domain/rekap_pajak.dart';

enum _Tab { pajak, pph }

/// Rekap pajak (IMOGI no. 73 PPN/PB1 dan no. 70 PPh Final UMKM). Dihitung server dari transaksi
/// selesai; hanya rekap/estimasi untuk pencatatan, BUKAN pelaporan SPT. Butuh internet.
class RekapPajakPage extends ConsumerStatefulWidget {
  const RekapPajakPage({super.key});

  @override
  ConsumerState<RekapPajakPage> createState() => _RekapPajakPageState();
}

class _RekapPajakPageState extends ConsumerState<RekapPajakPage> {
  _Tab _tab = _Tab.pajak;
  RentangPengeluaran _rentang = RentangPengeluaran.bulanIni;
  RekapPajak? _rekap;
  PphFinal? _pph;
  String? _error;
  bool _memuat = true;

  @override
  void initState() {
    super.initState();
    _muat();
  }

  Future<void> _muat() async {
    setState(() {
      _memuat = true;
      _error = null;
    });
    try {
      final sesi = await ref.read(authSessionStoreProvider).muat();
      if (sesi == null) throw const BackendException(message: 'Perangkat belum terhubung ke server');
      final (dari, sampai) = _rentang.tanggal(DateTime.now());
      final api = ref.read(backendApiProvider);
      final awal = isoDenganOffset(dari);
      // [sampai] eksklusif: awal hari berikutnya.
      final akhir = isoDenganOffset(DateTime(sampai.year, sampai.month, sampai.day + 1));
      if (_tab == _Tab.pajak) {
        _rekap = RekapPajak.dariJson(
            await api.laporanRekapPajak(accessToken: sesi.accessToken, dari: awal, sampai: akhir));
      } else {
        _pph = PphFinal.dariJson(await api.laporanPphFinal(accessToken: sesi.accessToken, dari: awal, sampai: akhir));
      }
    } on BackendException catch (e) {
      _error = e.tidakAdaKoneksi
          ? 'Butuh internet untuk melihat laporan.'
          : (e.statusCode == 403 ? 'Fitur ini belum tersedia di paket Anda atau peran Anda tidak berizin.' : e.message);
    } catch (e) {
      _error = 'Gagal memuat: $e';
    } finally {
      if (mounted) setState(() => _memuat = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Rekap pajak')),
      body: Column(
        children: [
          // Pilihan jenis rekap dan rentang berupa pil di pita dongker (rancangan ulang 2026-12-02): dua baris pil
          // dengan bentuk yang sama, lalu angka utama di pita yang menyambung.
          PilihanPita(
            label: const ['PPN / PB1', 'PPh Final'],
            keys: const [Key('rekapPajak.tab.pajak'), Key('rekapPajak.tab.pph')],
            terpilih: _tab.index,
            onPilih: (i) {
              setState(() => _tab = _Tab.values[i]);
              _muat();
            },
          ),
          PilihanPita(
            label: [for (final r in RentangPengeluaran.values) r.label],
            keys: [for (final r in RentangPengeluaran.values) Key('rekapPajak.rentang.${r.name}')],
            terpilih: RentangPengeluaran.values.indexOf(_rentang),
            onPilih: (i) {
              setState(() => _rentang = RentangPengeluaran.values[i]);
              _muat();
            },
          ),
          Expanded(child: _isi()),
        ],
      ),
    );
  }

  Widget _isi() {
    if (_memuat) return const Center(child: CircularProgressIndicator());
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(_error!, key: const Key('rekapPajak.error'), textAlign: TextAlign.center),
              const SizedBox(height: AppSpacing.md),
              OutlinedButton(onPressed: _muat, child: const Text('Coba lagi')),
            ],
          ),
        ),
      );
    }
    return _tab == _Tab.pajak ? _tampilPajak(_rekap) : _tampilPph(_pph);
  }

  String _rp(int n) => 'Rp ${formatRupiahDigits(n)}';

  Widget _tampilPajak(RekapPajak? r) {
    if (r == null) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PitaHeader(
          label: 'Pajak dipungut',
          nilai: _rp(r.totalPajak),
          nilaiKey: const Key('rekapPajak.totalPajak'),
          keterangan: '${r.jumlahTransaksi} transaksi',
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.xl),
            children: [
              // Service charge = titipan untuk karyawan, bukan pajak (AT1, 2026-12-01): ditampilkan terpisah.
              AppCard(
                child: Row(
                  children: [
                    Expanded(child: Text('Service dipungut (titipan karyawan)', style: AppTypography.secondary)),
                    Text(
                      _rp(r.totalService),
                      key: const Key('rekapPajak.totalService'),
                      style: AppTypography.bodyEmphasis,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.lg),
              if (r.baris.isEmpty)
                Text('Belum ada pajak atau service dipungut pada rentang ini.', style: AppTypography.secondary)
              else
                for (final b in r.baris) ...[
                  AppCard(
                    key: Key('rekapPajak.baris.${b.nama}'),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${b.nama} ${b.persen % 1 == 0 ? b.persen.toInt() : b.persen}%',
                                style: AppTypography.bodyEmphasis,
                              ),
                              Text(
                                '${b.jumlahTransaksi} transaksi${b.service ? ' · service' : ''}',
                                style: AppTypography.secondary,
                              ),
                            ],
                          ),
                        ),
                        Text(_rp(b.total), style: AppTypography.bodyEmphasis),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                ],
              const SizedBox(height: AppSpacing.md),
              Text('Hanya rekap untuk pencatatan, bukan pelaporan pajak resmi.', style: AppTypography.secondary),
            ],
          ),
        ),
      ],
    );
  }

  Widget _tampilPph(PphFinal? p) {
    if (p == null) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        PitaHeader(
          label: 'Estimasi PPh Final (${p.tarifPersen}%)',
          nilai: _rp(p.pphTerutang),
          nilaiKey: const Key('rekapPajak.pph'),
          keterangan: 'Peredaran bruto: ${_rp(p.omzet)}',
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.xl),
            children: [
              for (final b in p.perBulan) ...[
                AppCard(
                  key: Key('rekapPajak.bulan.${b.bulan}'),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(b.bulan, style: AppTypography.bodyEmphasis),
                            Text('Omzet ${_rp(b.omzet)}', style: AppTypography.secondary),
                          ],
                        ),
                      ),
                      Text(_rp(b.pph), style: AppTypography.bodyEmphasis),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
              ],
              const SizedBox(height: AppSpacing.md),
              Text(
                'Perkiraan sederhana: tarif x peredaran bruto (penjualan sebelum pajak). Ambang peredaran yang '
                'dibebaskan dan status wajib pajak belum dihitung. Konsultasikan dengan konsultan pajak.',
                key: const Key('rekapPajak.catatan'),
                style: AppTypography.secondary,
              ),
            ],
          ),
        ),
      ],
    );
  }
}
