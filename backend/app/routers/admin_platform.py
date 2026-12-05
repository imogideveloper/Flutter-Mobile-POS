"""Pengaturan tingkat platform untuk ADMIN Imogi (bukan owner toko) -
dilindungi API key statis seperti admin_langganan.py. Ini pintu belakang
sementara; dashboard admin Imogi nanti memakai endpoint yang sama."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import butuh_izin_admin
from app.core.izin_admin import IZIN_PLATFORM_UBAH, IZIN_USAHA_LIHAT
from app.core.db import get_db
from app.services.platform_service import (
    DEFAULT_TRIAL_NOTIFIKASI_HARI,
    KUNCI_TRIAL_NOTIFIKASI_HARI,
    KUNCI_USIA_AKUN_BULAN,
    KUNCI_VERSI_MINIMUM,
    ambil_int,
    ambil_teks,
    simpan_int,
    simpan_teks,
)

router = APIRouter(prefix="/admin/pengaturan-platform", tags=["admin"])


class PengaturanPlatformOut(BaseModel):
    usia_akun_bulan: int
    trial_notifikasi_hari: int
    versi_minimum_app: str | None = None


class PengaturanPlatformIn(BaseModel):
    # Lama masa trial dari tanggal toko mendaftar, dalam bulan. 0 = trial dimatikan.
    usia_akun_bulan: int | None = Field(default=None, ge=0, le=120)
    # Berapa hari sebelum trial berakhir notifikasi dikirim.
    trial_notifikasi_hari: int | None = Field(default=None, ge=1, le=365)
    # Versi aplikasi kasir terendah yang boleh dipakai, mis. "1.2.0". Teks kosong = tanpa batas.
    versi_minimum_app: str | None = Field(default=None, max_length=20, pattern=r"^(\d+(\.\d+){0,3})?$")


async def _baca(db: AsyncSession) -> PengaturanPlatformOut:
    return PengaturanPlatformOut(
        usia_akun_bulan=await ambil_int(db, KUNCI_USIA_AKUN_BULAN, 0),
        trial_notifikasi_hari=await ambil_int(db, KUNCI_TRIAL_NOTIFIKASI_HARI, DEFAULT_TRIAL_NOTIFIKASI_HARI),
        versi_minimum_app=await ambil_teks(db, KUNCI_VERSI_MINIMUM),
    )


@router.get(
    "", response_model=PengaturanPlatformOut, dependencies=[Depends(butuh_izin_admin(IZIN_USAHA_LIHAT))]
)
async def ambil(db: AsyncSession = Depends(get_db)) -> PengaturanPlatformOut:
    return await _baca(db)


@router.put(
    "", response_model=PengaturanPlatformOut, dependencies=[Depends(butuh_izin_admin(IZIN_PLATFORM_UBAH))]
)
async def ubah(body: PengaturanPlatformIn, db: AsyncSession = Depends(get_db)) -> PengaturanPlatformOut:
    if body.usia_akun_bulan is None and body.trial_notifikasi_hari is None and body.versi_minimum_app is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Isi minimal satu pengaturan")
    if body.usia_akun_bulan is not None:
        await simpan_int(db, KUNCI_USIA_AKUN_BULAN, body.usia_akun_bulan)
    if body.trial_notifikasi_hari is not None:
        await simpan_int(db, KUNCI_TRIAL_NOTIFIKASI_HARI, body.trial_notifikasi_hari)
    if body.versi_minimum_app is not None:
        await simpan_teks(db, KUNCI_VERSI_MINIMUM, body.versi_minimum_app)
    return await _baca(db)
