"""Pengaturan tingkat platform (bukan per toko) - mis. lama masa trial
berdasarkan usia akun. Dikelola admin Imogi (lewat endpoint admin, nanti
dashboard admin), dibaca backend saat menentukan paket efektif toko."""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.types import TimestampMixin, UUIDPkMixin


class PengaturanPlatform(Base):
    __tablename__ = "pengaturan_platform"

    kunci: Mapped[str] = mapped_column(String(50), primary_key=True)
    nilai: Mapped[str] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class AkunAdmin(Base, UUIDPkMixin, TimestampMixin):
    """Akun Administrator Imogi (lintas toko) - login email+password,
    terpisah dari pengguna/karyawan toko. Dipakai dashboard admin."""

    __tablename__ = "akun_admin"

    email: Mapped[str] = mapped_column(String(150), unique=True)
    nama: Mapped[str] = mapped_column(String(100))
    password_hash: Mapped[str] = mapped_column(String(100))
    aktif: Mapped[bool] = mapped_column(Boolean, default=True)
    terakhir_login: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # superadmin / dukungan / pembaca - lihat app/core/izin_admin.py
    peran: Mapped[str] = mapped_column(String(20), default="superadmin", server_default="superadmin")
    dibuat_oleh: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("akun_admin.id"), nullable=True)


class Pengumuman(Base, UUIDPkMixin, TimestampMixin):
    """Pesan dari admin Imogi untuk semua usaha (mis. jadwal perawatan, fitur baru)."""

    __tablename__ = "pengumuman"

    judul: Mapped[str] = mapped_column(String(150))
    isi: Mapped[str] = mapped_column(Text)
    tingkat: Mapped[str] = mapped_column(String(10), default="info")  # info | penting
    berlaku_dari: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    berlaku_sampai: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    aktif: Mapped[bool] = mapped_column(Boolean, default=True)
    dibuat_oleh: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("akun_admin.id"), nullable=True)
