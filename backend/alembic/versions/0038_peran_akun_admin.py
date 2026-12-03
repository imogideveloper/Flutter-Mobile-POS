"""Peran akun Administrator Imogi (superadmin/dukungan/pembaca) dan jejak audit per admin.

Admin yang sudah ada menjadi superadmin supaya tidak ada yang kehilangan akses.

Revision ID: 0038
Revises: 0037
Create Date: 2026-12-03
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0038"
down_revision: Union[str, None] = "0037"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE akun_admin ADD COLUMN peran varchar(20) NOT NULL DEFAULT 'superadmin'")
    op.execute(
        "ALTER TABLE akun_admin ADD CONSTRAINT akun_admin_peran_check "
        "CHECK (peran IN ('superadmin','dukungan','pembaca'))"
    )
    op.execute("ALTER TABLE akun_admin ADD COLUMN dibuat_oleh uuid NULL REFERENCES akun_admin(id)")
    op.execute("ALTER TABLE audit_log ADD COLUMN admin_id uuid NULL REFERENCES akun_admin(id)")
    op.execute("CREATE INDEX ix_audit_log_admin ON audit_log (admin_id) WHERE admin_id IS NOT NULL")


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_audit_log_admin")
    op.execute("ALTER TABLE audit_log DROP COLUMN IF EXISTS admin_id")
    op.execute("ALTER TABLE akun_admin DROP COLUMN IF EXISTS dibuat_oleh")
    op.execute("ALTER TABLE akun_admin DROP CONSTRAINT IF EXISTS akun_admin_peran_check")
    op.execute("ALTER TABLE akun_admin DROP COLUMN IF EXISTS peran")
