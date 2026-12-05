"""Masuk untuk dashboard web pemilik: nomor HP + kode OTP, tanpa memasangkan perangkat.

Beda dari /auth/otp/verify (memasangkan HP kasir ke usaha), jalur ini hanya mengeluarkan token. Hanya
pengguna dengan izin `laporan.lihat` (Owner dan Manajer, atau peran kustom yang diberi izin itu) yang
boleh masuk; kasir dan karyawan lain memakai aplikasi di HP dengan PIN. Permintaan kode memakai
/auth/otp/request (mode "masuk"); token dibaharui lewat /auth/refresh."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.otp_store import OtpStore, get_otp_store
from app.core.security import create_access_token, create_refresh_token
from app.models.akun import Izin, Role, RoleIzin
from app.models.outlet import Outlet, Toko
from app.routers.auth import _BATAS_KODE_SALAH, _JENDELA_DETIK, cari_pengguna_by_hp
from app.schemas.auth import OtpRequestIn
from app.services.audit_service import catat_audit
from app.services.status_usaha import pastikan_toko_aktif

router = APIRouter(prefix="/auth/web", tags=["auth"])

IZIN_MASUK_WEB = "laporan.lihat"


class WebMasukIn(BaseModel):
    no_hp: str = Field(min_length=8, max_length=20)
    kode: str = Field(min_length=6, max_length=6)

    @field_validator("no_hp")
    @classmethod
    def _baku(cls, nilai: str) -> str:
        return OtpRequestIn(no_hp=nilai).no_hp


class WebTokoOut(BaseModel):
    id: uuid.UUID
    nama: str
    jenis_usaha: str | None


class WebPenggunaOut(BaseModel):
    id: uuid.UUID
    nama: str
    peran: str | None


class WebOutletOut(BaseModel):
    id: uuid.UUID
    kode: str
    nama: str


class WebMasukOut(BaseModel):
    access_token: str
    refresh_token: str
    toko: WebTokoOut
    pengguna: WebPenggunaOut
    izin: list[str]
    outlet: list[WebOutletOut]


@router.post("/masuk", response_model=WebMasukOut)
async def masuk_web(
    body: WebMasukIn,
    store: OtpStore = Depends(get_otp_store),
    db: AsyncSession = Depends(get_db),
) -> WebMasukOut:
    tersimpan = await store.ambil(body.no_hp)
    if tersimpan is None or tersimpan != body.kode:
        if tersimpan is not None and await store.hitung(f"salah:{body.no_hp}", _JENDELA_DETIK) >= _BATAS_KODE_SALAH:
            await store.hapus(body.no_hp)  # terlalu banyak tebakan: kode hangus
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Kode OTP salah atau sudah kedaluwarsa")
    await store.hapus(body.no_hp)

    pengguna = await cari_pengguna_by_hp(db, body.no_hp)
    if pengguna is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Nomor ini belum terdaftar")
    await pastikan_toko_aktif(db, pengguna.toko_id)
    if not pengguna.aktif:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Akun ini tidak aktif")

    izin = sorted(
        (
            await db.execute(
                select(Izin.kode).join(RoleIzin, RoleIzin.izin_id == Izin.id).where(RoleIzin.role_id == pengguna.role_id)
            )
        ).scalars().all()
    )
    if IZIN_MASUK_WEB not in izin:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Akun ini tidak punya izin melihat laporan. Gunakan aplikasi kasir di HP."
        )

    toko = await db.get(Toko, pengguna.toko_id)
    peran = await db.scalar(select(Role.nama).where(Role.id == pengguna.role_id))
    outlet = (
        await db.execute(
            select(Outlet).where(Outlet.toko_id == toko.id, Outlet.deleted_at.is_(None), Outlet.aktif.is_(True)).order_by(Outlet.created_at)
        )
    ).scalars().all()
    await catat_audit(
        db, toko_id=toko.id, pengguna_id=pengguna.id, aksi="web_masuk", tabel="pengguna", record_id=pengguna.id
    )
    await db.commit()

    return WebMasukOut(
        access_token=create_access_token(pengguna_id=pengguna.id, toko_id=toko.id, role_id=pengguna.role_id),
        refresh_token=create_refresh_token(pengguna_id=pengguna.id, toko_id=toko.id, role_id=pengguna.role_id),
        toko=WebTokoOut(id=toko.id, nama=toko.nama, jenis_usaha=toko.jenis_usaha),
        pengguna=WebPenggunaOut(id=pengguna.id, nama=pengguna.nama, peran=peran),
        izin=izin,
        outlet=[WebOutletOut(id=o.id, kode=o.kode, nama=o.nama) for o in outlet],
    )
