"""CRUD data di dalam satu usaha oleh Administrator Imogi: buat usaha, pengguna, dan outlet.

Semua butuh izin `usaha.ubah` (superadmin; lihat app/core/izin_admin.py), tercatat di audit_log
dengan id admin. Kuota paket (pengguna dan outlet) tetap berlaku seperti di aplikasi; untuk
melampauinya, ubah paket usaha lebih dulu. Pengguna terakhir bertipe Owner tidak bisa dinonaktifkan,
dihapus, atau diganti perannya, dan outlet aktif terakhir tidak bisa dinonaktifkan."""

import secrets
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import AdminKonteks, butuh_izin_admin
from app.core.db import get_db
from app.core.izin_admin import IZIN_USAHA_UBAH
from app.core.jenis_usaha import JENIS_USAHA_FNB, normalisasi_jenis_usaha
from app.core.no_hp import normalisasi_no_hp
from app.core.security import hash_password
from app.models.akun import AksesOutlet, Pengguna, Role
from app.models.outlet import Outlet, Toko
from app.routers.admin_usaha import OutletRingkas, PenggunaRingkas, _ambil_pengguna_toko, _ambil_toko
from app.routers.auth import _daftarkan_toko_baru, cari_pengguna_by_hp
from app.routers.pengguna import (
    _apakah_role_owner,
    _jumlah_owner_aktif_lain,
    _pastikan_kuota_pengguna,
    _pastikan_no_hp_belum_dipakai,
    _pastikan_outlet_ids_milik_toko,
    _pastikan_role_milik_toko,
)
from app.schemas.auth import OtpVerifyIn
from app.services.audit_service import catat_audit
from app.services.fitur_service import has_fitur, tolak_fitur_terkunci
from app.services.outlet_service import pastikan_kuota_outlet

router = APIRouter(prefix="/admin/usaha", tags=["admin"])

_PIN = r"^\d{6}$"


def _hp_baku(nilai: str | None) -> str | None:
    if nilai is None or not nilai.strip():
        return None
    baku = normalisasi_no_hp(nilai)
    if len(baku) < 10 or len(baku) > 16:
        raise ValueError("Nomor HP tidak valid")
    return baku


class PeranOut(BaseModel):
    id: uuid.UUID
    nama: str
    is_system: bool


class UsahaBaruIn(BaseModel):
    nama_usaha: str = Field(min_length=1, max_length=150)
    jenis_usaha: str | None = None
    nama_pemilik: str = Field(min_length=1, max_length=150)
    no_hp: str = Field(min_length=8, max_length=20)
    # Kosong = server membuat PIN 6 angka acak dan mengembalikannya sekali.
    pin: str | None = Field(default=None, pattern=_PIN)

    @field_validator("no_hp")
    @classmethod
    def _hp(cls, nilai: str) -> str:
        hasil = _hp_baku(nilai)
        if hasil is None:
            raise ValueError("Nomor HP wajib diisi")
        return hasil

    @field_validator("jenis_usaha")
    @classmethod
    def _jenis(cls, nilai: str | None) -> str | None:
        if nilai is None:
            return None
        kode = normalisasi_jenis_usaha(nilai)
        if kode not in JENIS_USAHA_FNB:
            raise ValueError(f"jenis_usaha harus salah satu dari: {', '.join(JENIS_USAHA_FNB)}")
        return kode


class UsahaBaruOut(BaseModel):
    id: uuid.UUID
    nama: str
    pin_awal: str | None  # hanya diisi bila PIN dibuat server; tampil sekali


class PenggunaBaruIn(BaseModel):
    nama: str = Field(min_length=1, max_length=150)
    role_id: uuid.UUID
    no_hp: str | None = None
    email: str | None = Field(default=None, max_length=150)
    pin: str | None = Field(default=None, pattern=_PIN)
    outlet_ids: list[uuid.UUID] = []

    @field_validator("no_hp")
    @classmethod
    def _hp(cls, nilai: str | None) -> str | None:
        return _hp_baku(nilai)


class PenggunaUbahIn(BaseModel):
    nama: str | None = Field(default=None, min_length=1, max_length=150)
    role_id: uuid.UUID | None = None
    no_hp: str | None = None
    email: str | None = Field(default=None, max_length=150)
    aktif: bool | None = None
    outlet_ids: list[uuid.UUID] | None = None

    @field_validator("no_hp")
    @classmethod
    def _hp(cls, nilai: str | None) -> str | None:
        return _hp_baku(nilai)


class OutletBaruIn(BaseModel):
    kode: str = Field(min_length=1, max_length=20)
    nama: str = Field(min_length=1, max_length=150)
    alamat: str | None = None
    no_hp: str | None = Field(default=None, max_length=20)


class OutletUbahIn(BaseModel):
    nama: str | None = Field(default=None, min_length=1, max_length=150)
    alamat: str | None = None
    no_hp: str | None = Field(default=None, max_length=20)
    aktif: bool | None = None


async def _ringkas(db: AsyncSession, p: Pengguna) -> PenggunaRingkas:
    peran = await db.scalar(select(Role.nama).where(Role.id == p.role_id))
    outlet_ids = list(await db.scalars(select(AksesOutlet.outlet_id).where(AksesOutlet.pengguna_id == p.id)))
    return PenggunaRingkas(
        id=p.id, nama=p.nama, peran=peran, no_hp=p.no_hp, aktif=p.aktif, punya_pin=p.pin_hash is not None,
        role_id=p.role_id, email=p.email, outlet_ids=outlet_ids,
    )


@router.post("", response_model=UsahaBaruOut, status_code=status.HTTP_201_CREATED)
async def buat_usaha(
    body: UsahaBaruIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> UsahaBaruOut:
    """Daftarkan usaha baru atas nama pemilik (mis. pendampingan onboarding). Pemilik lalu masuk
    di HP-nya dengan OTP; PIN awal disampaikan admin."""
    if await cari_pengguna_by_hp(db, body.no_hp) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Nomor HP ini sudah terdaftar")
    pin = body.pin or f"{secrets.randbelow(1_000_000):06d}"
    isian = OtpVerifyIn(
        no_hp=body.no_hp,
        kode="000000",
        device_uid="dibuat-admin",
        nama_perangkat="Dibuat admin",
        nama_toko=body.nama_usaha.strip(),
        nama_pemilik=body.nama_pemilik.strip(),
        jenis_usaha=body.jenis_usaha,
        pin=pin,
    )
    toko, _outlet, pemilik = await _daftarkan_toko_baru(db, isian)
    await catat_audit(
        db, toko_id=toko.id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_buat_usaha",
        tabel="toko", record_id=toko.id, data_baru={"nama": toko.nama, "pemilik": pemilik.nama},
    )
    await db.commit()
    return UsahaBaruOut(id=toko.id, nama=toko.nama, pin_awal=None if body.pin else pin)


@router.get("/{toko_id}/peran", response_model=list[PeranOut])
async def daftar_peran_usaha(
    toko_id: uuid.UUID,
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> list[PeranOut]:
    await _ambil_toko(db, toko_id)
    baris = (
        await db.execute(
            select(Role)
            .where(Role.deleted_at.is_(None), (Role.is_system.is_(True)) | (Role.toko_id == toko_id))
            .order_by(Role.is_system.desc(), Role.nama)
        )
    ).scalars().all()
    return [PeranOut(id=r.id, nama=r.nama, is_system=r.is_system) for r in baris]


@router.post("/{toko_id}/pengguna", response_model=PenggunaRingkas, status_code=status.HTTP_201_CREATED)
async def tambah_pengguna_usaha(
    toko_id: uuid.UUID,
    body: PenggunaBaruIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> PenggunaRingkas:
    await _ambil_toko(db, toko_id)
    await _pastikan_kuota_pengguna(db, toko_id)
    await _pastikan_no_hp_belum_dipakai(db, body.no_hp)
    await _pastikan_role_milik_toko(db, body.role_id, toko_id)
    await _pastikan_outlet_ids_milik_toko(db, body.outlet_ids, toko_id)
    pengguna = Pengguna(
        toko_id=toko_id,
        role_id=body.role_id,
        nama=body.nama.strip(),
        email=body.email,
        no_hp=body.no_hp,
        pin_hash=hash_password(body.pin) if body.pin else None,
    )
    db.add(pengguna)
    await db.flush()
    for outlet_id in set(body.outlet_ids):
        db.add(AksesOutlet(pengguna_id=pengguna.id, outlet_id=outlet_id))
    await catat_audit(
        db, toko_id=toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_tambah_pengguna",
        tabel="pengguna", record_id=pengguna.id, data_baru={"nama": pengguna.nama, "role_id": str(body.role_id)},
    )
    await db.commit()
    return await _ringkas(db, pengguna)


@router.patch("/{toko_id}/pengguna/{pengguna_id}", response_model=PenggunaRingkas)
async def ubah_pengguna_usaha(
    toko_id: uuid.UUID,
    pengguna_id: uuid.UUID,
    body: PenggunaUbahIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> PenggunaRingkas:
    await _ambil_toko(db, toko_id)
    pengguna = await _ambil_pengguna_toko(db, toko_id, pengguna_id)
    perubahan = body.model_dump(exclude_unset=True)
    outlet_ids = perubahan.pop("outlet_ids", None)
    if not perubahan and outlet_ids is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Isi minimal satu data yang diubah")

    if perubahan.get("role_id") is not None:
        await _pastikan_role_milik_toko(db, perubahan["role_id"], toko_id)
    if "no_hp" in perubahan:
        await _pastikan_no_hp_belum_dipakai(db, perubahan["no_hp"], kecuali_id=pengguna.id)
    if outlet_ids is not None:
        await _pastikan_outlet_ids_milik_toko(db, outlet_ids, toko_id)

    # Owner terakhir yang aktif tidak boleh hilang (dinonaktifkan atau dipindah perannya).
    if await _apakah_role_owner(db, pengguna.role_id) and pengguna.aktif:
        lepas = perubahan.get("aktif") is False or (
            perubahan.get("role_id") is not None and not await _apakah_role_owner(db, perubahan["role_id"])
        )
        if lepas and await _jumlah_owner_aktif_lain(db, toko_id, pengguna.id) == 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Usaha harus punya minimal satu Owner aktif")

    lama = {"nama": pengguna.nama, "role_id": str(pengguna.role_id), "aktif": pengguna.aktif}
    for kunci, nilai in perubahan.items():
        setattr(pengguna, kunci, nilai.strip() if isinstance(nilai, str) else nilai)
    if outlet_ids is not None:
        await db.execute(delete(AksesOutlet).where(AksesOutlet.pengguna_id == pengguna.id))
        for outlet_id in set(outlet_ids):
            db.add(AksesOutlet(pengguna_id=pengguna.id, outlet_id=outlet_id))
    await catat_audit(
        db, toko_id=toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_ubah_pengguna",
        tabel="pengguna", record_id=pengguna.id, data_lama=lama,
        data_baru={**{k: str(v) for k, v in perubahan.items()}, **({"outlet": len(outlet_ids)} if outlet_ids is not None else {})},
    )
    await db.commit()
    await db.refresh(pengguna)
    return await _ringkas(db, pengguna)


@router.delete("/{toko_id}/pengguna/{pengguna_id}", status_code=status.HTTP_204_NO_CONTENT)
async def hapus_pengguna_usaha(
    toko_id: uuid.UUID,
    pengguna_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Hapus lunak: pengguna tidak bisa masuk lagi dan nomor HP-nya bebas dipakai."""
    await _ambil_toko(db, toko_id)
    pengguna = await _ambil_pengguna_toko(db, toko_id, pengguna_id)
    if await _apakah_role_owner(db, pengguna.role_id) and pengguna.aktif:
        if await _jumlah_owner_aktif_lain(db, toko_id, pengguna.id) == 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Usaha harus punya minimal satu Owner aktif")
    pengguna.deleted_at = datetime.now(UTC)
    pengguna.aktif = False
    await catat_audit(
        db, toko_id=toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_hapus_pengguna",
        tabel="pengguna", record_id=pengguna.id, data_lama={"nama": pengguna.nama},
    )
    await db.commit()


async def _ambil_outlet_toko(db: AsyncSession, toko_id: uuid.UUID, outlet_id: uuid.UUID) -> Outlet:
    outlet = await db.get(Outlet, outlet_id)
    if outlet is None or outlet.toko_id != toko_id or outlet.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Outlet tidak ditemukan di usaha ini")
    return outlet


@router.post("/{toko_id}/outlet", response_model=OutletRingkas, status_code=status.HTTP_201_CREATED)
async def tambah_outlet_usaha(
    toko_id: uuid.UUID,
    body: OutletBaruIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> OutletRingkas:
    toko: Toko = await _ambil_toko(db, toko_id)
    kode = body.kode.strip().upper()
    if await db.scalar(select(func.count()).select_from(Outlet).where(Outlet.toko_id == toko.id, Outlet.kode == kode)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Kode outlet ini sudah dipakai")
    jumlah = await db.scalar(
        select(func.count()).select_from(Outlet).where(Outlet.toko_id == toko.id, Outlet.deleted_at.is_(None))
    )
    if jumlah >= 1 and not await has_fitur(db, toko.id, "multi_outlet"):
        await tolak_fitur_terkunci(db, "multi_outlet")
    await pastikan_kuota_outlet(db, toko_id=toko.id, jumlah_sekarang=jumlah)
    outlet = Outlet(toko_id=toko.id, kode=kode, nama=body.nama.strip(), alamat=body.alamat, no_hp=body.no_hp)
    db.add(outlet)
    await db.flush()
    await catat_audit(
        db, toko_id=toko.id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_tambah_outlet",
        tabel="outlet", record_id=outlet.id, data_baru={"kode": kode, "nama": outlet.nama},
    )
    await db.commit()
    return OutletRingkas(id=outlet.id, kode=outlet.kode, nama=outlet.nama, aktif=outlet.aktif)


@router.patch("/{toko_id}/outlet/{outlet_id}", response_model=OutletRingkas)
async def ubah_outlet_usaha(
    toko_id: uuid.UUID,
    outlet_id: uuid.UUID,
    body: OutletUbahIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> OutletRingkas:
    await _ambil_toko(db, toko_id)
    outlet = await _ambil_outlet_toko(db, toko_id, outlet_id)
    perubahan = body.model_dump(exclude_unset=True)
    if not perubahan:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Isi minimal satu data yang diubah")
    if perubahan.get("aktif") is False and outlet.aktif:
        aktif_lain = await db.scalar(
            select(func.count()).select_from(Outlet).where(
                Outlet.toko_id == toko_id, Outlet.deleted_at.is_(None), Outlet.aktif.is_(True), Outlet.id != outlet.id
            )
        )
        if not aktif_lain:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Usaha harus punya minimal satu outlet aktif")
    lama = {k: getattr(outlet, k) for k in perubahan}
    for kunci, nilai in perubahan.items():
        setattr(outlet, kunci, nilai.strip() if isinstance(nilai, str) else nilai)
    await catat_audit(
        db, toko_id=toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_ubah_outlet",
        tabel="outlet", record_id=outlet.id, data_lama=lama, data_baru=perubahan,
    )
    await db.commit()
    await db.refresh(outlet)
    return OutletRingkas(id=outlet.id, kode=outlet.kode, nama=outlet.nama, aktif=outlet.aktif)
