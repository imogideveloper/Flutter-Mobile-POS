import 'package:flutter/material.dart';

import '../theme/app_colors.dart';

/// Logo aplikasi (lingkaran dengan tiga titik dan satu tangkai ke dalam), digambar sebagai vektor supaya tajam di
/// semua ukuran tanpa berkas gambar. Bentuk mengikuti logo resmi yang diberikan pengguna 2026-11-30.
class LogoAplikasi extends StatelessWidget {
  const LogoAplikasi({super.key, this.ukuran = 40, this.warna = AppColors.primary});

  final double ukuran;
  final Color warna;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: ukuran,
      height: ukuran,
      child: CustomPaint(painter: _LogoPainter(warna)),
    );
  }
}

class _LogoPainter extends CustomPainter {
  _LogoPainter(this.warna);

  final Color warna;

  @override
  void paint(Canvas canvas, Size size) {
    // Koordinat dirancang pada kotak 100 x 100 lalu diskalakan.
    final s = size.shortestSide / 100;
    canvas.scale(s);
    final isi = Paint()..color = warna;
    final garis = Paint()
      ..color = warna
      ..style = PaintingStyle.stroke
      ..strokeWidth = 9;

    canvas.drawCircle(const Offset(52, 50), 30, garis); // cincin utama
    canvas.drawCircle(const Offset(22, 44), 9, isi); // titik kiri
    canvas.drawCircle(const Offset(52, 82), 10, isi); // titik bawah
    canvas.drawCircle(const Offset(64, 50), 7, isi); // titik dalam
    canvas.drawRect(const Rect.fromLTWH(64, 46.5, 18, 7), isi); // tangkai ke cincin
  }

  @override
  bool shouldRepaint(_LogoPainter oldDelegate) => oldDelegate.warna != warna;
}
