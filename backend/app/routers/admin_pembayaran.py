"""Pembayaran paket langganan (permintaan upgrade via Xendit) untuk admin Imogi.

Lihat = izin `usaha.lihat`; cek ulang status ke Xendit = izin `langganan.kelola`."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import AdminKonteks, butuh_izin_admin
from app.core.db import get_db
from app.core.izin_admin import IZIN_LANGGANAN_KELOLA, IZIN_USAHA_LIHAT
from app.models.outlet import Paket, PermintaanUpgrade, Toko
from app.services.audit_service import catat_audit
from app.services.xendit_service import cek_status_dan_aktivasi

router = APIRouter(prefix="/admin/pembayaran", tags=["admin"])


class PembayaranOut(BaseModel):
    id: uuid.UUID
    toko_id: uuid.UUID
    toko_nama: str
    paket_nama: str
    periode: str
    status: str
    metode_bayar: str | None
    jumlah_bayar: float | None
    dibuat: datetime
    diperbarui: datetime


def _ke_out(p: PermintaanUpgrade, toko_nama: str, paket_nama: str) -> PembayaranOut:
    return PembayaranOut(
        id=p.id, toko_id=p.toko_id, toko_nama=toko_nama, paket_nama=paket_nama, periode=p.periode, status=p.status,
        metode_bayar=p.metode_bayar, jumlah_bayar=None if p.jumlah_bayar is None else float(p.jumlah_bayar),
        dibuat=p.created_at, diperbarui=p.updated_at,
    )


@router.get("", response_model=list[PembayaranOut])
async def daftar_pembayaran(
    status_bayar: str | None = Query(default=None, alias="status"),
    toko_id: uuid.UUID | None = None,
    batas: int = Query(default=100, ge=1, le=500),
    mulai: int = Query(default=0, ge=0),
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_LIHAT)),
    db: AsyncSession = Depends(get_db),
) -> list[PembayaranOut]:
    kueri = (
        select(PermintaanUpgrade, Toko.nama, Paket.nama)
        .join(Toko, Toko.id == PermintaanUpgrade.toko_id)
        .join(Paket, Paket.id == PermintaanUpgrade.paket_tujuan_id)
        .order_by(PermintaanUpgrade.created_at.desc())
        .limit(batas)
        .offset(mulai)
    )
    if status_bayar:
        kueri = kueri.where(PermintaanUpgrade.status == status_bayar)
    if toko_id is not None:
        kueri = kueri.where(PermintaanUpgrade.toko_id == toko_id)
    return [_ke_out(p, tn, pn) for p, tn, pn in (await db.execute(kueri)).all()]


@router.post("/{permintaan_id}/cek-status", response_model=PembayaranOut)
async def cek_status(
    permintaan_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_LANGGANAN_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> PembayaranOut:
    """Tanya Xendit status pembayaran ini; bila sudah lunas, paket usaha langsung diaktifkan."""
    permintaan = await db.get(PermintaanUpgrade, permintaan_id)
    if permintaan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pembayaran tidak ditemukan")
    sebelum = permintaan.status
    await cek_status_dan_aktivasi(db, permintaan)
    await catat_audit(
        db, toko_id=permintaan.toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_cek_pembayaran",
        tabel="permintaan_upgrade", record_id=permintaan.id, data_baru={"sebelum": sebelum, "sesudah": permintaan.status},
    )
    await db.commit()
    await db.refresh(permintaan)
    toko = await db.get(Toko, permintaan.toko_id)
    paket = await db.get(Paket, permintaan.paket_tujuan_id)
    return _ke_out(permintaan, toko.nama if toko else "-", paket.nama if paket else "-")
