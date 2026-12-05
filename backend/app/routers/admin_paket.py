"""Kelola paket langganan oleh Administrator Imogi: harga, batas, dan fitur per paket.

Lihat = izin `usaha.lihat`; tambah, ubah, hapus, dan atur fitur = izin `paket.kelola` (superadmin).
Fitur yang terbuka untuk satu paket ditentukan baris `paket_fitur` (bukan nama paket), jadi mengubahnya
langsung memengaruhi usaha yang memakai paket itu pada sinkron berikutnya."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import AdminKonteks, butuh_izin_admin
from app.core.db import get_db
from app.core.izin_admin import IZIN_PAKET_KELOLA, IZIN_USAHA_LIHAT
from app.models.fitur import Fitur, PaketFitur
from app.models.outlet import Langganan, Paket, PermintaanUpgrade
from app.services.audit_service import catat_audit

router = APIRouter(prefix="/admin/paket", tags=["admin"])


class PaketOut(BaseModel):
    id: uuid.UUID
    nama: str
    urutan: int
    harga_bulanan: float
    harga_tahunan: float | None
    maks_outlet: int | None
    maks_pengguna: int | None
    maks_produk: int | None
    aktif: bool
    jumlah_fitur: int
    jumlah_langganan: int


class FiturPaketOut(BaseModel):
    kode: str
    nama: str
    modul: str
    tingkat: int
    terbuka: bool
    batas: int | None


class PaketDetailOut(PaketOut):
    fitur: list[FiturPaketOut]


class PaketIn(BaseModel):
    nama: str = Field(min_length=1, max_length=50)
    urutan: int = Field(default=0, ge=0, le=99)
    harga_bulanan: float = Field(default=0, ge=0)
    harga_tahunan: float | None = Field(default=None, ge=0)
    maks_outlet: int | None = Field(default=None, ge=1)
    maks_pengguna: int | None = Field(default=None, ge=1)
    maks_produk: int | None = Field(default=None, ge=1)
    aktif: bool = True


class PaketUbahIn(BaseModel):
    nama: str | None = Field(default=None, min_length=1, max_length=50)
    urutan: int | None = Field(default=None, ge=0, le=99)
    harga_bulanan: float | None = Field(default=None, ge=0)
    harga_tahunan: float | None = Field(default=None, ge=0)
    maks_outlet: int | None = Field(default=None, ge=1)
    maks_pengguna: int | None = Field(default=None, ge=1)
    maks_produk: int | None = Field(default=None, ge=1)
    aktif: bool | None = None


class FiturPaketIn(BaseModel):
    kode: str
    batas: int | None = Field(default=None, ge=0)


class FiturPaketSetIn(BaseModel):
    fitur: list[FiturPaketIn]


async def _ringkas(db: AsyncSession, p: Paket) -> PaketOut:
    jumlah_fitur = await db.scalar(select(func.count()).select_from(PaketFitur).where(PaketFitur.paket_id == p.id))
    jumlah_langganan = await db.scalar(
        select(func.count()).select_from(Langganan).where(Langganan.paket_id == p.id, Langganan.status == "aktif")
    )
    return PaketOut(
        id=p.id, nama=p.nama, urutan=p.urutan, harga_bulanan=float(p.harga_bulanan or 0),
        harga_tahunan=None if p.harga_tahunan is None else float(p.harga_tahunan),
        maks_outlet=p.maks_outlet, maks_pengguna=p.maks_pengguna, maks_produk=p.maks_produk, aktif=p.aktif,
        jumlah_fitur=jumlah_fitur or 0, jumlah_langganan=jumlah_langganan or 0,
    )


async def _ambil(db: AsyncSession, paket_id: uuid.UUID) -> Paket:
    paket = await db.get(Paket, paket_id)
    if paket is None or paket.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Paket tidak ditemukan")
    return paket


async def _detail(db: AsyncSession, p: Paket) -> PaketDetailOut:
    terbuka = {
        fid: batas
        for fid, batas in (
            await db.execute(select(PaketFitur.fitur_id, PaketFitur.batas).where(PaketFitur.paket_id == p.id))
        ).all()
    }
    semua = (await db.execute(select(Fitur).order_by(Fitur.modul, Fitur.nama))).scalars().all()
    return PaketDetailOut(
        **(await _ringkas(db, p)).model_dump(),
        fitur=[
            FiturPaketOut(
                kode=f.kode, nama=f.nama, modul=f.modul, tingkat=f.tingkat, terbuka=f.id in terbuka, batas=terbuka.get(f.id)
            )
            for f in semua
        ],
    )


@router.get("", response_model=list[PaketOut])
async def daftar_paket(
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_LIHAT)), db: AsyncSession = Depends(get_db)
) -> list[PaketOut]:
    pakets = (
        await db.execute(select(Paket).where(Paket.deleted_at.is_(None)).order_by(Paket.urutan, Paket.nama))
    ).scalars().all()
    return [await _ringkas(db, p) for p in pakets]


@router.get("/{paket_id}", response_model=PaketDetailOut)
async def detail_paket(
    paket_id: uuid.UUID,
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_LIHAT)),
    db: AsyncSession = Depends(get_db),
) -> PaketDetailOut:
    return await _detail(db, await _ambil(db, paket_id))


@router.post("", response_model=PaketDetailOut, status_code=status.HTTP_201_CREATED)
async def buat_paket(
    body: PaketIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_PAKET_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> PaketDetailOut:
    nama = body.nama.strip()
    if await db.scalar(select(func.count()).select_from(Paket).where(func.lower(Paket.nama) == nama.lower(), Paket.deleted_at.is_(None))):
        raise HTTPException(status.HTTP_409_CONFLICT, "Nama paket ini sudah dipakai")
    paket = Paket(**{**body.model_dump(), "nama": nama})
    db.add(paket)
    await db.flush()
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_buat_paket",
        tabel="paket", record_id=paket.id, data_baru=body.model_dump(),
    )
    await db.commit()
    await db.refresh(paket)
    return await _detail(db, paket)


@router.patch("/{paket_id}", response_model=PaketDetailOut)
async def ubah_paket(
    paket_id: uuid.UUID,
    body: PaketUbahIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_PAKET_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> PaketDetailOut:
    paket = await _ambil(db, paket_id)
    perubahan = body.model_dump(exclude_unset=True)
    if not perubahan:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Isi minimal satu data yang diubah")
    if perubahan.get("aktif") is False and paket.aktif:
        aktif_lain = await db.scalar(
            select(func.count()).select_from(Paket).where(Paket.aktif.is_(True), Paket.deleted_at.is_(None), Paket.id != paket.id)
        )
        if not aktif_lain:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Harus ada minimal satu paket aktif")
    if "nama" in perubahan:
        perubahan["nama"] = perubahan["nama"].strip()
        bentrok = await db.scalar(
            select(func.count()).select_from(Paket).where(
                func.lower(Paket.nama) == perubahan["nama"].lower(), Paket.deleted_at.is_(None), Paket.id != paket.id
            )
        )
        if bentrok:
            raise HTTPException(status.HTTP_409_CONFLICT, "Nama paket ini sudah dipakai")
    lama = {k: (float(getattr(paket, k)) if k.startswith("harga") and getattr(paket, k) is not None else getattr(paket, k)) for k in perubahan}
    for kunci, nilai in perubahan.items():
        setattr(paket, kunci, nilai)
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_ubah_paket",
        tabel="paket", record_id=paket.id, data_lama=lama, data_baru=perubahan,
    )
    await db.commit()
    await db.refresh(paket)
    return await _detail(db, paket)


@router.put("/{paket_id}/fitur", response_model=PaketDetailOut)
async def atur_fitur_paket(
    paket_id: uuid.UUID,
    body: FiturPaketSetIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_PAKET_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> PaketDetailOut:
    """Ganti seluruh daftar fitur yang terbuka di paket ini (beserta batas bila ada)."""
    paket = await _ambil(db, paket_id)
    kode_semua = {f.kode: f for f in (await db.execute(select(Fitur))).scalars().all()}
    tidak_dikenal = sorted({i.kode for i in body.fitur} - set(kode_semua))
    if tidak_dikenal:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Kode fitur tidak dikenal: {', '.join(tidak_dikenal)}")
    sebelum = {
        k for (k,) in (
            await db.execute(select(Fitur.kode).join(PaketFitur, PaketFitur.fitur_id == Fitur.id).where(PaketFitur.paket_id == paket.id))
        ).all()
    }
    await db.execute(delete(PaketFitur).where(PaketFitur.paket_id == paket.id))
    for item in {i.kode: i for i in body.fitur}.values():
        db.add(PaketFitur(paket_id=paket.id, fitur_id=kode_semua[item.kode].id, batas=item.batas))
    sesudah = {i.kode for i in body.fitur}
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_atur_fitur_paket",
        tabel="paket", record_id=paket.id,
        data_baru={"ditambah": sorted(sesudah - sebelum), "dicabut": sorted(sebelum - sesudah), "jumlah": len(sesudah)},
    )
    await db.commit()
    return await _detail(db, paket)


@router.delete("/{paket_id}", status_code=status.HTTP_204_NO_CONTENT)
async def hapus_paket(
    paket_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_PAKET_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Hanya paket yang belum pernah dipakai langganan atau permintaan bayar. Selain itu nonaktifkan saja."""
    paket = await _ambil(db, paket_id)
    dipakai = await db.scalar(select(func.count()).select_from(Langganan).where(Langganan.paket_id == paket.id))
    dipakai += await db.scalar(
        select(func.count()).select_from(PermintaanUpgrade).where(PermintaanUpgrade.paket_tujuan_id == paket.id)
    )
    if dipakai:
        raise HTTPException(status.HTTP_409_CONFLICT, "Paket ini pernah dipakai. Nonaktifkan saja, jangan dihapus.")
    aktif_lain = await db.scalar(
        select(func.count()).select_from(Paket).where(Paket.aktif.is_(True), Paket.deleted_at.is_(None), Paket.id != paket.id)
    )
    if paket.aktif and not aktif_lain:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Harus ada minimal satu paket aktif")
    await db.execute(delete(PaketFitur).where(PaketFitur.paket_id == paket.id))
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_hapus_paket",
        tabel="paket", record_id=paket.id, data_lama={"nama": paket.nama},
    )
    await db.delete(paket)
    await db.commit()
