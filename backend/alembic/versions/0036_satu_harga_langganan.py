"""Satu harga langganan (keputusan lead lewat pengguna 2026-12-01).

Pelanggan tidak lagi memilih tingkat paket: berlangganan = mendapat paket tertinggi
(semua fitur, outlet/karyawan/produk tanpa batas) seharga Rp50.000 per bulan. Harga
tahunan belum diputuskan, jadi dikosongkan. Tingkat tengah (Starter, Professional)
dinonaktifkan agar tidak tampil di aplikasi; barisnya tetap ada untuk riwayat
langganan lama, dan toko yang masih berlangganan tingkat itu otomatis mendapat paket
tertinggi (lihat fitur_service.paket_efektif). Paket terendah tetap menjadi kondisi
Gratis setelah trial atau langganan habis.

Revision ID: 0036
Revises: 0035
Create Date: 2026-12-01
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0036"
down_revision: Union[str, None] = "0035"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE paket SET harga_bulanan = 50000, harga_tahunan = NULL,
               maks_outlet = NULL, maks_pengguna = NULL, maks_produk = NULL
        WHERE urutan = (SELECT max(urutan) FROM paket WHERE aktif)
        """
    )
    op.execute(
        """
        UPDATE paket SET aktif = false
        WHERE urutan > (SELECT min(urutan) FROM paket WHERE aktif)
          AND urutan < (SELECT max(urutan) FROM paket WHERE aktif)
        """
    )


def downgrade() -> None:
    # Harga lama katalog imogi (0010): Starter 59rb, Professional 99rb, Enterprise 149rb.
    op.execute("UPDATE paket SET aktif = true WHERE nama IN ('Starter', 'Professional')")
    op.execute("UPDATE paket SET harga_bulanan = 149000, harga_tahunan = 1490000 WHERE nama = 'Enterprise'")
