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
