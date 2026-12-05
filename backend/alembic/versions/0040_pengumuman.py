"""Pengumuman dari admin Imogi untuk semua usaha.

Revision ID: 0040
Revises: 0039
Create Date: 2026-12-05
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0040"
down_revision: Union[str, None] = "0039"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE pengumuman (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            judul varchar(150) NOT NULL,
            isi text NOT NULL,
            tingkat varchar(10) NOT NULL DEFAULT 'info' CHECK (tingkat IN ('info','penting')),
            berlaku_dari timestamptz NOT NULL DEFAULT now(),
            berlaku_sampai timestamptz NULL,
            aktif boolean NOT NULL DEFAULT true,
            dibuat_oleh uuid NULL REFERENCES akun_admin(id),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now(),
            deleted_at timestamptz NULL
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS pengumuman")
