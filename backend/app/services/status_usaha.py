"""Usaha yang diblokir superadmin tidak boleh masuk, memperbarui sesi, atau sinkron."""

import uuid

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.outlet import Toko

STATUS_AKTIF = "aktif"
STATUS_DIBLOKIR = "diblokir"

PESAN_DIBLOKIR = "Usaha ini sedang diblokir. Hubungi tim dukungan."


async def pastikan_toko_aktif(db: AsyncSession, toko_id: uuid.UUID) -> None:
    toko = await db.get(Toko, toko_id)
    if toko is None or toko.deleted_at is not None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Usaha tidak ditemukan atau sudah dihapus.")
    if toko.status == STATUS_DIBLOKIR:
        raise HTTPException(status.HTTP_403_FORBIDDEN, PESAN_DIBLOKIR)
