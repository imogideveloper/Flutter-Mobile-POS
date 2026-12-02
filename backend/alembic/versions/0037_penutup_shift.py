"""Keputusan 2026-12-01: AT28 siapa yang menutup shift dan penyetujunya; AT1 kategori pengeluaran
"bagi_service" (pembagian service charge ke karyawan, mengurangi titipan, bukan biaya).

Revision ID: 0037
Revises: 0036
Create Date: 2026-12-01
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0037"
down_revision: Union[str, None] = "0036"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE shift ADD COLUMN ditutup_oleh uuid NULL REFERENCES pengguna(id)")
    op.execute("ALTER TABLE shift ADD COLUMN ditutup_disetujui_oleh uuid NULL REFERENCES pengguna(id)")
    op.execute("ALTER TABLE pengeluaran DROP CONSTRAINT IF EXISTS pengeluaran_kategori_check")
    op.execute("ALTER TABLE pengeluaran DROP CONSTRAINT IF EXISTS ck_pengeluaran_kategori")
    op.execute(
        "ALTER TABLE pengeluaran ADD CONSTRAINT pengeluaran_kategori_check CHECK (kategori IN "
        "('belanja_bahan','gas_lpg','kemasan','gaji','sewa','listrik_air','pemasaran','perawatan','lainnya',"
        "'bagi_service'))"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE shift DROP COLUMN ditutup_disetujui_oleh")
    op.execute("ALTER TABLE shift DROP COLUMN ditutup_oleh")
