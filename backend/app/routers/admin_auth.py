"""Akun Administrator Imogi: login, peran, dan kelola akun admin + daftar audit.

POST   /admin/auth/login           email+password -> JWT admin (tipe 'admin')
GET    /admin/auth/saya            identitas, peran, dan izin admin yang login
POST   /admin/auth/ganti-password  ganti password sendiri
GET    /admin/akun                 daftar akun admin           (izin admin.kelola)
POST   /admin/akun                 tambah akun admin           (izin admin.kelola)
PATCH  /admin/akun/{id}            ubah nama/peran/aktif/reset password
DELETE /admin/akun/{id}            hapus akun yang belum pernah login
GET    /admin/audit                daftar jejak audit          (izin audit.lihat)

API key statis tetap berlaku sebagai jalur darurat setara superadmin, dan satu-
satunya cara membuat akun pertama saat belum ada admin."""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import AdminKonteks, butuh_izin_admin, konteks_admin
from app.core.db import get_db
from app.core.izin_admin import (
    IZIN_ADMIN_KELOLA,
    IZIN_AUDIT_LIHAT,
    IZIN_PER_PERAN,
    PERAN_SUPERADMIN,
    SEMUA_PERAN,
)
from app.core.otp_store import OtpStore, get_otp_store
from app.core.security import create_admin_token, hash_password, verify_password
from app.models.audit import AuditLog
from app.models.outlet import Toko
from app.models.platform import AkunAdmin
from app.services.audit_service import catat_audit

router = APIRouter(tags=["admin"])

_BATAS_GAGAL_LOGIN = 5  # per email per 10 menit
_JENDELA_DETIK = 600


class AdminLoginIn(BaseModel):
    email: str
    password: str


class AdminTokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class AdminOut(BaseModel):
    id: uuid.UUID
    email: str
    nama: str
    peran: str
    aktif: bool
    terakhir_login: datetime | None = None

    model_config = {"from_attributes": True}


class AdminSayaOut(AdminOut):
    izin: list[str]


def _peran_valid(nilai: str) -> str:
    if nilai not in SEMUA_PERAN:
        raise ValueError(f"Peran harus salah satu dari: {', '.join(SEMUA_PERAN)}")
    return nilai


class AdminBaruIn(BaseModel):
    email: str = Field(min_length=5, max_length=150)
    nama: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=10, max_length=100)
    peran: str = PERAN_SUPERADMIN

    @field_validator("peran")
    @classmethod
    def _cek_peran(cls, nilai: str) -> str:
        return _peran_valid(nilai)


class AdminUbahIn(BaseModel):
    nama: str | None = Field(default=None, min_length=1, max_length=100)
    peran: str | None = None
    aktif: bool | None = None
    password_baru: str | None = Field(default=None, min_length=10, max_length=100)

    @field_validator("peran")
    @classmethod
    def _cek_peran(cls, nilai: str | None) -> str | None:
        return None if nilai is None else _peran_valid(nilai)


class GantiPasswordIn(BaseModel):
    password_lama: str
    password_baru: str = Field(min_length=10, max_length=100)


class AuditOut(BaseModel):
    id: uuid.UUID
    created_at: datetime
    admin_id: uuid.UUID | None
    admin_nama: str | None = None
    toko_nama: str | None = None
    toko_id: uuid.UUID | None
    pengguna_id: uuid.UUID | None
    aksi: str
    tabel: str | None
    record_id: uuid.UUID | None
    data_lama: dict | None
    data_baru: dict | None

    model_config = {"from_attributes": True}


@router.post("/admin/auth/login", response_model=AdminTokenOut)
async def login_admin(
    body: AdminLoginIn,
    db: AsyncSession = Depends(get_db),
    store: OtpStore = Depends(get_otp_store),
) -> AdminTokenOut:
    email = body.email.strip().lower()
    kunci = f"login-admin:{email}"
    if await store.lihat(kunci) >= _BATAS_GAGAL_LOGIN:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi."
        )
    akun = (await db.execute(select(AkunAdmin).where(func.lower(AkunAdmin.email) == email))).scalar_one_or_none()
    # Pesan sama utk email salah/password salah/akun nonaktif (tidak bocorkan mana yang benar).
    if akun is None or not akun.aktif or not verify_password(body.password, akun.password_hash):
        await store.hitung(kunci, _JENDELA_DETIK)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email atau password salah")
    akun.terakhir_login = datetime.now(UTC)
    await db.commit()
    return AdminTokenOut(access_token=create_admin_token(admin_id=akun.id))


@router.get("/admin/auth/saya", response_model=AdminSayaOut)
async def admin_saya(konteks: AdminKonteks = Depends(konteks_admin), db: AsyncSession = Depends(get_db)) -> AdminSayaOut:
    if konteks.admin_id is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Endpoint ini butuh login administrator")
    akun = await db.get(AkunAdmin, konteks.admin_id)
    return AdminSayaOut(
        **AdminOut.model_validate(akun).model_dump(), izin=sorted(IZIN_PER_PERAN.get(akun.peran, frozenset()))
    )


@router.post("/admin/auth/ganti-password", status_code=status.HTTP_204_NO_CONTENT)
async def ganti_password(
    body: GantiPasswordIn, konteks: AdminKonteks = Depends(konteks_admin), db: AsyncSession = Depends(get_db)
) -> None:
    if konteks.admin_id is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Endpoint ini butuh login administrator")
    akun = await db.get(AkunAdmin, konteks.admin_id)
    if not verify_password(body.password_lama, akun.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password lama salah")
    akun.password_hash = hash_password(body.password_baru)
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=akun.id, aksi="admin_ganti_password",
        tabel="akun_admin", record_id=akun.id,
    )
    await db.commit()


async def _jumlah_superadmin_aktif(db: AsyncSession, kecuali: uuid.UUID | None = None) -> int:
    kueri = select(func.count()).select_from(AkunAdmin).where(
        AkunAdmin.peran == PERAN_SUPERADMIN, AkunAdmin.aktif.is_(True)
    )
    if kecuali is not None:
        kueri = kueri.where(AkunAdmin.id != kecuali)
    return int((await db.execute(kueri)).scalar_one())


async def _ambil_akun(db: AsyncSession, admin_id: uuid.UUID) -> AkunAdmin:
    akun = await db.get(AkunAdmin, admin_id)
    if akun is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Akun admin tidak ditemukan")
    return akun


@router.get("/admin/akun", response_model=list[AdminOut])
async def daftar_akun_admin(
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_ADMIN_KELOLA)), db: AsyncSession = Depends(get_db)
) -> list[AkunAdmin]:
    return list((await db.execute(select(AkunAdmin).order_by(AkunAdmin.created_at))).scalars().all())


@router.post("/admin/akun", response_model=AdminOut, status_code=status.HTTP_201_CREATED)
async def buat_akun_admin(
    body: AdminBaruIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_ADMIN_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> AkunAdmin:
    email = body.email.strip().lower()
    ada = (await db.execute(select(AkunAdmin).where(func.lower(AkunAdmin.email) == email))).scalar_one_or_none()
    if ada is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email admin sudah terdaftar")
    akun = AkunAdmin(
        email=email,
        nama=body.nama.strip(),
        password_hash=hash_password(body.password),
        peran=body.peran,
        dibuat_oleh=konteks.admin_id,
    )
    db.add(akun)
    await db.flush()
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_buat_akun",
        tabel="akun_admin", record_id=akun.id, data_baru={"email": email, "peran": body.peran},
    )
    await db.commit()
    await db.refresh(akun)
    return akun


@router.patch("/admin/akun/{admin_id}", response_model=AdminOut)
async def ubah_akun_admin(
    admin_id: uuid.UUID,
    body: AdminUbahIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_ADMIN_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> AkunAdmin:
    akun = await _ambil_akun(db, admin_id)
    sendiri = konteks.admin_id == akun.id
    peran_baru = body.peran if body.peran is not None else akun.peran
    aktif_baru = body.aktif if body.aktif is not None else akun.aktif

    if sendiri and (aktif_baru is False or peran_baru != akun.peran):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tidak bisa menonaktifkan atau mengubah peran akun sendiri")
    # Akun superadmin aktif yang terakhir tidak boleh hilang (mengunci semua orang keluar).
    if akun.peran == PERAN_SUPERADMIN and akun.aktif and (peran_baru != PERAN_SUPERADMIN or not aktif_baru):
        if await _jumlah_superadmin_aktif(db, kecuali=akun.id) == 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Harus ada minimal satu superadmin aktif")

    lama = {"nama": akun.nama, "peran": akun.peran, "aktif": akun.aktif}
    if body.nama is not None:
        akun.nama = body.nama.strip()
    akun.peran = peran_baru
    akun.aktif = aktif_baru
    if body.password_baru is not None:
        akun.password_hash = hash_password(body.password_baru)
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_ubah_akun",
        tabel="akun_admin", record_id=akun.id, data_lama=lama,
        data_baru={
            "nama": akun.nama, "peran": akun.peran, "aktif": akun.aktif,
            "password_diganti": body.password_baru is not None,
        },
    )
    await db.commit()
    await db.refresh(akun)
    return akun


@router.delete("/admin/akun/{admin_id}", status_code=status.HTTP_204_NO_CONTENT)
async def hapus_akun_admin(
    admin_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_ADMIN_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> None:
    akun = await _ambil_akun(db, admin_id)
    if konteks.admin_id == akun.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tidak bisa menghapus akun sendiri")
    if akun.terakhir_login is not None:
        # Akun yang pernah dipakai meninggalkan jejak audit: cukup dinonaktifkan.
        raise HTTPException(status.HTTP_409_CONFLICT, "Akun ini pernah dipakai. Nonaktifkan saja, jangan dihapus.")
    if akun.peran == PERAN_SUPERADMIN and akun.aktif and await _jumlah_superadmin_aktif(db, kecuali=akun.id) == 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Harus ada minimal satu superadmin aktif")
    await catat_audit(
        db, toko_id=None, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_hapus_akun",
        tabel="akun_admin", record_id=akun.id, data_lama={"email": akun.email, "peran": akun.peran},
    )
    await db.delete(akun)
    await db.commit()


@router.get("/admin/audit", response_model=list[AuditOut])
async def daftar_audit(
    toko_id: uuid.UUID | None = None,
    admin_id: uuid.UUID | None = None,
    aksi: str | None = None,
    batas: int = Query(default=50, ge=1, le=200),
    mulai: int = Query(default=0, ge=0),
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_AUDIT_LIHAT)),
    db: AsyncSession = Depends(get_db),
) -> list[AuditOut]:
    kueri = (
        select(AuditLog, AkunAdmin.nama, Toko.nama)
        .join(AkunAdmin, AkunAdmin.id == AuditLog.admin_id, isouter=True)
        .join(Toko, Toko.id == AuditLog.toko_id, isouter=True)
        .order_by(AuditLog.created_at.desc())
        .limit(batas)
        .offset(mulai)
    )
    if toko_id is not None:
        kueri = kueri.where(AuditLog.toko_id == toko_id)
    if admin_id is not None:
        kueri = kueri.where(AuditLog.admin_id == admin_id)
    if aksi:
        kueri = kueri.where(AuditLog.aksi == aksi)
    hasil = []
    for log, admin_nama, toko_nama in (await db.execute(kueri)).all():
        item = AuditOut.model_validate(log)
        item.admin_nama = admin_nama
        item.toko_nama = toko_nama
        hasil.append(item)
    return hasil
