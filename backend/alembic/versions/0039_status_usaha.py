"""Status usaha (aktif/diblokir) untuk dashboard superadmin.

Revision ID: 0039
Revises: 0038
Create Date: 2026-12-03
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0039"
down_revision: Union[str, None] = "0038"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE toko ADD COLUMN status varchar(10) NOT NULL DEFAULT 'aktif'")
    op.execute("ALTER TABLE toko ADD CONSTRAINT toko_status_check CHECK (status IN ('aktif','diblokir'))")
    op.execute("ALTER TABLE toko ADD COLUMN catatan_status text NULL")
    op.execute("ALTER TABLE toko ADD COLUMN diblokir_pada timestamptz NULL")


def downgrade() -> None:
    op.execute("ALTER TABLE toko DROP COLUMN IF EXISTS diblokir_pada")
    op.execute("ALTER TABLE toko DROP COLUMN IF EXISTS catatan_status")
    op.execute("ALTER TABLE toko DROP CONSTRAINT IF EXISTS toko_status_check")
    op.execute("ALTER TABLE toko DROP COLUMN IF EXISTS status")
