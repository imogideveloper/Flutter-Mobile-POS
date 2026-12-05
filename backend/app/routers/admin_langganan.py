"""F3.F.3 - endpoint ADMIN PLATFORM (bukan owner toko). Hanya peran dengan izin
`langganan.kelola` (superadmin) - lihat app/core/izin_admin.py. Setiap aktivasi
tercatat di audit_log bersama id admin pelakunya (F3.F.3)."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import AdminKonteks, butuh_izin_admin
from app.core.db import get_db
from app.core.izin_admin import IZIN_LANGGANAN_KELOLA
from app.schemas.langganan import AdminAktivasiLangganan
from app.services.audit_service import catat_audit
from app.services.langganan_service import admin_aktivasi_langganan

router = APIRouter(prefix="/admin/langganan", tags=["admin"])


@router.post("/aktivasi", status_code=201)
async def aktivasi(
    body: AdminAktivasiLangganan,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_LANGGANAN_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    langganan = await admin_aktivasi_langganan(db, body)
    await catat_audit(
        db,
        toko_id=body.toko_id,
        pengguna_id=None,
        admin_id=konteks.admin_id,
        aksi="admin_aktivasi_langganan",
        tabel="langganan",
        record_id=langganan.id,
        data_baru={
            "paket_id": str(body.paket_id),
            "jumlah_outlet": body.jumlah_outlet,
            "periode": body.periode,
        },
    )
    await db.commit()
    return {"id": str(langganan.id), "status": langganan.status}


# ---- Daftar dan ubah langganan (lihat = usaha.lihat; ubah = langganan.kelola) ----

import uuid  # noqa: E402
from datetime import datetime  # noqa: E402
from typing import Literal  # noqa: E402

from fastapi import HTTPException, Query, status  # noqa: E402
from pydantic import BaseModel  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app.core.izin_admin import IZIN_USAHA_LIHAT  # noqa: E402
from app.models.outlet import Langganan, Paket, Toko  # noqa: E402


class LanggananAdminOut(BaseModel):
    id: uuid.UUID
    toko_id: uuid.UUID
    toko_nama: str
    paket_nama: str
    status: str
    periode: str
    mulai: datetime
    berakhir: datetime | None
    jumlah_outlet: int
    jumlah_bayar: float


class LanggananUbahIn(BaseModel):
    status: Literal["trial", "aktif", "kedaluwarsa", "batal"] | None = None
    berakhir: datetime | None = None
    jumlah_outlet: int | None = None


def _ke_out(l: Langganan, toko_nama: str, paket_nama: str) -> LanggananAdminOut:
    return LanggananAdminOut(
        id=l.id, toko_id=l.toko_id, toko_nama=toko_nama, paket_nama=paket_nama, status=l.status, periode=l.periode,
        mulai=l.mulai, berakhir=l.berakhir, jumlah_outlet=l.jumlah_outlet, jumlah_bayar=float(l.jumlah_bayar or 0),
    )


@router.get("", response_model=list[LanggananAdminOut])
async def daftar_langganan(
    toko_id: uuid.UUID | None = None,
    status_langganan: str | None = Query(default=None, alias="status"),
    batas: int = Query(default=100, ge=1, le=500),
    mulai: int = Query(default=0, ge=0),
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_LIHAT)),
    db: AsyncSession = Depends(get_db),
) -> list[LanggananAdminOut]:
    kueri = (
        select(Langganan, Toko.nama, Paket.nama)
        .join(Toko, Toko.id == Langganan.toko_id)
        .join(Paket, Paket.id == Langganan.paket_id)
        .order_by(Langganan.mulai.desc())
        .limit(batas)
        .offset(mulai)
    )
    if toko_id is not None:
        kueri = kueri.where(Langganan.toko_id == toko_id)
    if status_langganan:
        kueri = kueri.where(Langganan.status == status_langganan)
    return [_ke_out(l, tn, pn) for l, tn, pn in (await db.execute(kueri)).all()]


@router.patch("/{langganan_id}", response_model=LanggananAdminOut)
async def ubah_langganan(
    langganan_id: uuid.UUID,
    body: LanggananUbahIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_LANGGANAN_KELOLA)),
    db: AsyncSession = Depends(get_db),
) -> LanggananAdminOut:
    """Ubah status, tanggal berakhir, atau jumlah outlet satu langganan (mis. perpanjang, batalkan, kompensasi)."""
    langganan = await db.get(Langganan, langganan_id)
    if langganan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Langganan tidak ditemukan")
    perubahan = body.model_dump(exclude_unset=True)
    if not perubahan:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Isi minimal satu data yang diubah")
    if perubahan.get("jumlah_outlet") is not None and perubahan["jumlah_outlet"] < 1:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Jumlah outlet minimal 1")
    lama = {k: (v.isoformat() if isinstance(v, datetime) else v) for k, v in ((k, getattr(langganan, k)) for k in perubahan)}
    for kunci, nilai in perubahan.items():
        setattr(langganan, kunci, nilai)
    await catat_audit(
        db, toko_id=langganan.toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_ubah_langganan",
        tabel="langganan", record_id=langganan.id, data_lama=lama,
        data_baru={k: (v.isoformat() if isinstance(v, datetime) else v) for k, v in perubahan.items()},
    )
    await db.commit()
    toko = await db.get(Toko, langganan.toko_id)
    paket = await db.get(Paket, langganan.paket_id)
    return _ke_out(langganan, toko.nama if toko else "-", paket.nama if paket else "-")
