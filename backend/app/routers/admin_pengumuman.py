"""Pengumuman untuk semua usaha.

Admin: lihat = `usaha.lihat`; tambah, ubah, hapus = `platform.ubah` (superadmin), tercatat di audit.
Usaha (token toko): GET /pengumuman memuat yang aktif dan sedang berlaku.
Versi aplikasi minimum: GET /info/versi-minimum (tanpa login) untuk dibaca aplikasi kasir."""

import uuid
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import AdminKonteks, butuh_izin_admin
from app.core.db import get_db
from app.core.deps import get_toko_id
from app.core.izin_admin import IZIN_PLATFORM_UBAH, IZIN_USAHA_LIHAT
from app.models.platform import Pengumuman
from app.services.audit_service import catat_audit
from app.services.platform_service import KUNCI_VERSI_MINIMUM, ambil_teks

router = APIRouter(tags=["pengumuman"])


class PengumumanOut(BaseModel):
    id: uuid.UUID
    judul: str
    isi: str
    tingkat: str
    berlaku_dari: datetime
    berlaku_sampai: datetime | None
    aktif: bool

    model_config = {"from_attributes": True}


class PengumumanIn(BaseModel):
    judul: str = Field(min_length=1, max_length=150)
    isi: str = Field(min_length=1, max_length=2000)
    tingkat: Literal["info", "penting"] = "info"
    berlaku_dari: datetime | None = None
    berlaku_sampai: datetime | None = None
    aktif: bool = True


class PengumumanUbahIn(BaseModel):
    judul: str | None = Field(default=None, min_length=1, max_length=150)
    isi: str | None = Field(default=None, min_length=1, max_length=2000)
    tingkat: Literal["info", "penting"] | None = None
    berlaku_dari: datetime | None = None
    berlaku_sampai: datetime | None = None
    aktif: bool | None = None


async def _ambil(db: AsyncSession, pid: uuid.UUID) -> Pengumuman:
    p = await db.get(Pengumuman, pid)
    if p is None or p.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pengumuman tidak ditemukan")
    return p


@router.get("/admin/pengumuman", response_model=list[PengumumanOut])
async def daftar_pengumuman_admin(
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_LIHAT)), db: AsyncSession = Depends(get_db)
) -> list[Pengumuman]:
    kueri = select(Pengumuman).where(Pengumuman.deleted_at.is_(None)).order_by(Pengumuman.created_at.desc())
    return list((await db.execute(kueri)).scalars().all())


@router.post("/admin/pengumuman", response_model=PengumumanOut, status_code=status.HTTP_201_CREATED)
async def buat_pengumuman(
    body: PengumumanIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_PLATFORM_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> Pengumuman:
    if body.berlaku_sampai and body.berlaku_dari and body.berlaku_sampai <= body.berlaku_dari:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Tanggal berakhir harus setelah tanggal mulai")
    data = body.model_dump(exclude_none=False)
    if data["berlaku_dari"] is None:
        data["berlaku_dari"] = datetime.now(UTC)
    p = Pengumuman(**data, dibuat_oleh=konteks.admin_id)
    db.add(p)
    await db.flush()
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_buat_pengumuman",
        tabel="pengumuman", record_id=p.id, data_baru={"judul": p.judul, "tingkat": p.tingkat},
    )
    await db.commit()
    await db.refresh(p)
    return p


@router.patch("/admin/pengumuman/{pengumuman_id}", response_model=PengumumanOut)
async def ubah_pengumuman(
    pengumuman_id: uuid.UUID,
    body: PengumumanUbahIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_PLATFORM_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> Pengumuman:
    p = await _ambil(db, pengumuman_id)
    perubahan = body.model_dump(exclude_unset=True)
    if not perubahan:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Isi minimal satu data yang diubah")
    for kunci, nilai in perubahan.items():
        setattr(p, kunci, nilai)
    if p.berlaku_sampai and p.berlaku_sampai <= p.berlaku_dari:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Tanggal berakhir harus setelah tanggal mulai")
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_ubah_pengumuman",
        tabel="pengumuman", record_id=p.id, data_baru={k: str(v) for k, v in perubahan.items()},
    )
    await db.commit()
    await db.refresh(p)
    return p


@router.delete("/admin/pengumuman/{pengumuman_id}", status_code=status.HTTP_204_NO_CONTENT)
async def hapus_pengumuman(
    pengumuman_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_PLATFORM_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> None:
    p = await _ambil(db, pengumuman_id)
    p.deleted_at = datetime.now(UTC)
    p.aktif = False
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_hapus_pengumuman",
        tabel="pengumuman", record_id=p.id, data_lama={"judul": p.judul},
    )
    await db.commit()


@router.get("/pengumuman", response_model=list[PengumumanOut])
async def pengumuman_untuk_usaha(
    _: uuid.UUID = Depends(get_toko_id), db: AsyncSession = Depends(get_db)
) -> list[Pengumuman]:
    """Pengumuman yang aktif dan sedang berlaku, yang penting lebih dulu."""
    sekarang = datetime.now(UTC)
    kueri = (
        select(Pengumuman)
        .where(
            Pengumuman.deleted_at.is_(None),
            Pengumuman.aktif.is_(True),
            Pengumuman.berlaku_dari <= sekarang,
            or_(Pengumuman.berlaku_sampai.is_(None), Pengumuman.berlaku_sampai > sekarang),
        )
        .order_by(Pengumuman.tingkat.desc(), Pengumuman.berlaku_dari.desc())
    )
    return list((await db.execute(kueri)).scalars().all())


@router.get("/info/versi-minimum")
async def versi_minimum(db: AsyncSession = Depends(get_db)) -> dict:
    """Tanpa login: aplikasi kasir membandingkan versinya dengan angka ini saat dibuka."""
    return {"versi_minimum": await ambil_teks(db, KUNCI_VERSI_MINIMUM)}
