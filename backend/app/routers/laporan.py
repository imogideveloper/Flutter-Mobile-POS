import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import get_pengguna_id, get_role_id, get_toko_id, require_outlet_access
from app.models.transaksi import Shift
from app.schemas.laporan import (
    LabaRugiKonsolidasiOut,
    LabaRugiOut,
    LaporanPiutangOut,
    LaporanShiftOut,
    PphFinalOut,
    ProdukTerlarisOut,
    RekapPajakOut,
    RingkasanPenjualanOut,
)
from app.services.fitur_service import require_fitur
from app.services.izin_service import has_izin
from app.services import laba_rugi_service, laporan_service, pajak_service
from app.services.kepemilikan import get_outlet_milik_toko

router = APIRouter(prefix="/laporan", tags=["laporan"])


@router.get("/penjualan", response_model=RingkasanPenjualanOut)
async def laporan_penjualan(
    dari: datetime = Query(...),
    sampai: datetime = Query(...),
    outlet_id: uuid.UUID | None = Query(None),
    tz_menit: int = Query(0, ge=-840, le=840),
    toko_id: uuid.UUID = Depends(get_toko_id),
    pengguna_id: uuid.UUID = Depends(get_pengguna_id),
    role_id: uuid.UUID = Depends(get_role_id),
    db: AsyncSession = Depends(get_db),
) -> RingkasanPenjualanOut:
    # outlet_id (kalau diisi) tetap WAJIB divalidasi milik toko ini -
    # tanpa ini query di laporan_service akan AND-kan toko_id+outlet_id
    # jadi tidak bocor data, tapi lebih konsisten & jelas (404, bukan
    # diam-diam kembalikan laporan kosong) kalau outlet_id itu dari toko
    # lain / tidak ada sama sekali.
    if outlet_id is not None:
        await get_outlet_milik_toko(db, outlet_id, toko_id)
        await require_outlet_access(db, pengguna_id=pengguna_id, role_id=role_id, outlet_id=outlet_id)
    await laporan_service.pastikan_rentang_diizinkan(db, toko_id=toko_id, dari=dari, sampai=sampai)
    return await laporan_service.ringkasan_penjualan(
        db, toko_id=toko_id, outlet_id=outlet_id, dari=dari, sampai=sampai, tz_menit=tz_menit
    )


@router.get("/produk-terlaris", response_model=list[ProdukTerlarisOut])
async def laporan_produk_terlaris(
    dari: datetime = Query(...),
    sampai: datetime = Query(...),
    outlet_id: uuid.UUID | None = Query(None),
    limit: int = Query(5, ge=1, le=50),
    toko_id: uuid.UUID = Depends(get_toko_id),
    pengguna_id: uuid.UUID = Depends(get_pengguna_id),
    role_id: uuid.UUID = Depends(get_role_id),
    db: AsyncSession = Depends(get_db),
) -> list[ProdukTerlarisOut]:
    if outlet_id is not None:
        await get_outlet_milik_toko(db, outlet_id, toko_id)
        await require_outlet_access(db, pengguna_id=pengguna_id, role_id=role_id, outlet_id=outlet_id)
    await laporan_service.pastikan_rentang_diizinkan(db, toko_id=toko_id, dari=dari, sampai=sampai)
    return await laporan_service.produk_terlaris(
        db, toko_id=toko_id, outlet_id=outlet_id, dari=dari, sampai=sampai, limit=limit
    )


@router.get("/piutang", response_model=LaporanPiutangOut)
async def laporan_piutang(
    outlet_id: uuid.UUID | None = Query(None),
    toko_id: uuid.UUID = Depends(get_toko_id),
    pengguna_id: uuid.UUID = Depends(get_pengguna_id),
    role_id: uuid.UUID = Depends(get_role_id),
    db: AsyncSession = Depends(get_db),
) -> LaporanPiutangOut:
    if outlet_id is not None:
        await get_outlet_milik_toko(db, outlet_id, toko_id)
        await require_outlet_access(db, pengguna_id=pengguna_id, role_id=role_id, outlet_id=outlet_id)
    return await laporan_service.piutang(db, toko_id=toko_id, outlet_id=outlet_id)


@router.get("/shift/{shift_id}", response_model=LaporanShiftOut)
async def laporan_per_shift(
    shift_id: uuid.UUID,
    toko_id: uuid.UUID = Depends(get_toko_id),
    pengguna_id: uuid.UUID = Depends(get_pengguna_id),
    role_id: uuid.UUID = Depends(get_role_id),
    db: AsyncSession = Depends(get_db),
) -> LaporanShiftOut:
    shift = await db.get(Shift, shift_id)
    if shift is None or shift.toko_id != toko_id or shift.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Shift tidak ditemukan")
    await require_outlet_access(db, pengguna_id=pengguna_id, role_id=role_id, outlet_id=shift.outlet_id)
    return await laporan_service.laporan_shift(db, toko_id=toko_id, shift=shift)


@router.get(
    "/laba-rugi", response_model=LabaRugiOut, dependencies=[Depends(require_fitur("profit_loss"))]
)
async def laporan_laba_rugi(
    dari: datetime = Query(...),
    sampai: datetime = Query(...),
    outlet_id: uuid.UUID | None = Query(None),
    toko_id: uuid.UUID = Depends(get_toko_id),
    pengguna_id: uuid.UUID = Depends(get_pengguna_id),
    role_id: uuid.UUID = Depends(get_role_id),
    db: AsyncSession = Depends(get_db),
) -> LabaRugiOut:
    # Laba rugi memuat HPP dan biaya: hanya peran dengan izin lihat laporan (Owner/Manajer).
    if not await has_izin(db, role_id, "laporan.keuangan"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tidak punya izin melihat laporan laba rugi")
    if sampai <= dari:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Rentang waktu tidak valid")
    if outlet_id is not None:
        await get_outlet_milik_toko(db, outlet_id, toko_id)
        await require_outlet_access(db, pengguna_id=pengguna_id, role_id=role_id, outlet_id=outlet_id)
    await laporan_service.pastikan_rentang_diizinkan(db, toko_id=toko_id, dari=dari, sampai=sampai)
    return await laba_rugi_service.laba_rugi(db, toko_id=toko_id, outlet_id=outlet_id, dari=dari, sampai=sampai)


async def _validasi_laporan_keuangan(
    db: AsyncSession,
    *,
    dari: datetime,
    sampai: datetime,
    outlet_id: uuid.UUID | None,
    toko_id: uuid.UUID,
    pengguna_id: uuid.UUID,
    role_id: uuid.UUID,
) -> None:
    if not await has_izin(db, role_id, "laporan.keuangan"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tidak punya izin melihat laporan ini")
    if sampai <= dari:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Rentang waktu tidak valid")
    if outlet_id is not None:
        await get_outlet_milik_toko(db, outlet_id, toko_id)
        await require_outlet_access(db, pengguna_id=pengguna_id, role_id=role_id, outlet_id=outlet_id)
    await laporan_service.pastikan_rentang_diizinkan(db, toko_id=toko_id, dari=dari, sampai=sampai)


@router.get("/rekap-pajak", response_model=RekapPajakOut, dependencies=[Depends(require_fitur("tax_recap"))])
async def laporan_rekap_pajak(
    dari: datetime = Query(...),
    sampai: datetime = Query(...),
    outlet_id: uuid.UUID | None = Query(None),
    toko_id: uuid.UUID = Depends(get_toko_id),
    pengguna_id: uuid.UUID = Depends(get_pengguna_id),
    role_id: uuid.UUID = Depends(get_role_id),
    db: AsyncSession = Depends(get_db),
) -> RekapPajakOut:
    await _validasi_laporan_keuangan(
        db, dari=dari, sampai=sampai, outlet_id=outlet_id, toko_id=toko_id, pengguna_id=pengguna_id, role_id=role_id
    )
    return await pajak_service.rekap_pajak(db, toko_id=toko_id, outlet_id=outlet_id, dari=dari, sampai=sampai)


@router.get("/pph-final", response_model=PphFinalOut, dependencies=[Depends(require_fitur("tax_pph"))])
async def laporan_pph_final(
    dari: datetime = Query(...),
    sampai: datetime = Query(...),
    outlet_id: uuid.UUID | None = Query(None),
    toko_id: uuid.UUID = Depends(get_toko_id),
    pengguna_id: uuid.UUID = Depends(get_pengguna_id),
    role_id: uuid.UUID = Depends(get_role_id),
    db: AsyncSession = Depends(get_db),
) -> PphFinalOut:
    await _validasi_laporan_keuangan(
        db, dari=dari, sampai=sampai, outlet_id=outlet_id, toko_id=toko_id, pengguna_id=pengguna_id, role_id=role_id
    )
    return await pajak_service.pph_final(db, toko_id=toko_id, outlet_id=outlet_id, dari=dari, sampai=sampai)


@router.get(
    "/laba-rugi-konsolidasi",
    response_model=LabaRugiKonsolidasiOut,
    dependencies=[Depends(require_fitur("consolidation"))],
)
async def laporan_laba_rugi_konsolidasi(
    dari: datetime = Query(...),
    sampai: datetime = Query(...),
    toko_id: uuid.UUID = Depends(get_toko_id),
    pengguna_id: uuid.UUID = Depends(get_pengguna_id),
    role_id: uuid.UUID = Depends(get_role_id),
    db: AsyncSession = Depends(get_db),
) -> LabaRugiKonsolidasiOut:
    """Laba rugi semua outlet (IMOGI no. 84). Hanya Owner/Manajer: peran yang dibatasi outlet tertentu
    tidak boleh melihat angka outlet lain."""
    from app.models.akun import Role  # import lokal - hindari circular import

    await _validasi_laporan_keuangan(
        db, dari=dari, sampai=sampai, outlet_id=None, toko_id=toko_id, pengguna_id=pengguna_id, role_id=role_id
    )
    role = await db.get(Role, role_id)
    if not (role is not None and role.is_system and role.nama in ("Owner", "Manajer")):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Laporan konsolidasi hanya untuk Owner/Manajer")
    return await laba_rugi_service.laba_rugi_konsolidasi(db, toko_id=toko_id, dari=dari, sampai=sampai)
