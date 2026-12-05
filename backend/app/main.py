import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import app.models  # noqa: F401 - registrasi semua tabel ke Base.metadata
from app.core.config import get_settings
from app.routers import (
    admin_langganan,
    admin_usaha,
    admin_usaha_kelola,
    admin_paket,
    auth_web,
    admin_pembayaran,
    admin_pengumuman,
    absensi,
    admin_auth,
    admin_dashboard,
    admin_platform,
    audit,
    auth,
    fitur,
    jadwal,
    langganan,
    laporan,
    order,
    outlet,
    payment_xendit,
    pelanggan,
    pelanggan_impor,
    pembelian,
    pengeluaran,
    peran,
    pengguna,
    penjualan_setup,
    pesanan_tersimpan,
    produk,
    produk_impor,
    produk_lanjutan,
    shift,
    batch_stok,
    produk_kemasan,
    stok_mutasi,
    stok_opname,
    survei,
    anggaran,
    aset_tetap,
    deposit,
    akuntansi,
    ekspor_akuntansi,
    laporan_keuangan,
    settlement,
    tutup_buku,
    sync,
    toko,
    transaksi,
    transfer_stok,
)

settings = get_settings()

@asynccontextmanager
async def _lifespan(_app: FastAPI):
    # Status pengembangan fitur (dashboard admin) mengikuti berkas di repo
    # setiap server menyala. Gagal di sini TIDAK boleh menjatuhkan server.
    try:
        from app.core.db import SessionLocal
        from app.services.status_fitur_service import sinkron_status_fitur

        async with SessionLocal() as db:
            await sinkron_status_fitur(db)
    except Exception:  # noqa: BLE001
        logging.getLogger(__name__).exception("Sinkron status fitur gagal; server tetap jalan")
    yield


app = FastAPI(title=settings.app_name, lifespan=_lifespan)

_asal_cors = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
if _asal_cors:
    # Token dikirim lewat header Authorization (bukan cookie), jadi kredensial browser tidak diperlukan.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_asal_cors,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

# Logo toko (tahap 4 bagian B.2) saat S3_BUCKET kosong (development) -
# disajikan dari folder lokal `storage/` (lihat storage_service.py).
# check_dir=False supaya startup tidak gagal kalau foldernya belum ada
# (baru dibuat saat upload pertama).
app.mount("/static", StaticFiles(directory="storage", check_dir=False), name="static")

app.include_router(auth.router)
app.include_router(toko.router)
app.include_router(outlet.router)
app.include_router(produk.router)
app.include_router(produk_impor.router)
app.include_router(produk_lanjutan.router)
app.include_router(pelanggan.router)
app.include_router(pelanggan_impor.router)
app.include_router(pengguna.router)
app.include_router(peran.router)
app.include_router(penjualan_setup.router)
app.include_router(shift.router)
# WAJIB sebelum transaksi.router - route transaksi.py punya
# GET/DELETE /transaksi/{transaksi_id} yang kalau didaftar lebih dulu akan
# "menelan" /transaksi/pesanan-tersimpan sbg path param (urutan registrasi
# menentukan prioritas match di FastAPI/Starlette).
app.include_router(pesanan_tersimpan.router)
app.include_router(transaksi.router)
app.include_router(sync.router)
app.include_router(laporan.router)
app.include_router(fitur.router)
app.include_router(order.router)
app.include_router(pembelian.router)
app.include_router(pengeluaran.router)
app.include_router(absensi.router)
app.include_router(jadwal.router)
app.include_router(stok_opname.router)
app.include_router(stok_mutasi.router)
app.include_router(batch_stok.router)
app.include_router(produk_kemasan.router)
app.include_router(survei.router)
app.include_router(settlement.router)
app.include_router(aset_tetap.router)
app.include_router(anggaran.router)
app.include_router(ekspor_akuntansi.router)
app.include_router(akuntansi.router)
app.include_router(laporan_keuangan.router)
app.include_router(tutup_buku.router)
app.include_router(deposit.router)
app.include_router(transfer_stok.router)
app.include_router(audit.router)
app.include_router(langganan.router)
app.include_router(admin_langganan.router)
app.include_router(admin_usaha.router)
app.include_router(admin_usaha_kelola.router)
app.include_router(admin_paket.router)
app.include_router(auth_web.router)
app.include_router(admin_pembayaran.router)
app.include_router(admin_pengumuman.router)
app.include_router(admin_auth.router)
app.include_router(admin_dashboard.router)
app.include_router(admin_platform.router)
app.include_router(payment_xendit.router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
