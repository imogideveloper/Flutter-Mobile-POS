"""Masuk dashboard web pemilik: OTP tanpa memasangkan perangkat, hanya peran dengan izin laporan.lihat."""

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.otp_store import InMemoryOtpStore
from app.models.audit import AuditLog
from app.models.outlet import Perangkat
from tests.conftest import buat_toko_siap_pakai


async def _siapkan(db: AsyncSession, nama_role: str, no_hp: str):
    data = await buat_toko_siap_pakai(db, nama_role=nama_role)
    data.pengguna.no_hp = no_hp
    await db.commit()
    return data


async def test_owner_masuk_dengan_otp_dan_dapat_izin_serta_outlet(
    client: AsyncClient, db_session: AsyncSession, otp_store: InMemoryOtpStore
) -> None:
    data = await _siapkan(db_session, "Owner", "081322220001")
    await otp_store.simpan("081322220001", "123456", 300)
    resp = await client.post("/auth/web/masuk", json={"no_hp": "+62 813-2222-0001", "kode": "123456"})
    assert resp.status_code == 200, resp.text
    hasil = resp.json()
    assert hasil["toko"]["id"] == str(data.toko.id) and hasil["pengguna"]["peran"] == "Owner"
    assert "laporan.lihat" in hasil["izin"] and len(hasil["outlet"]) == 1
    assert hasil["access_token"] and hasil["refresh_token"]

    # Tidak memasangkan perangkat, dan kode hanya sekali pakai.
    assert (await db_session.execute(select(Perangkat))).scalars().all() == []
    ulang = await client.post("/auth/web/masuk", json={"no_hp": "081322220001", "kode": "123456"})
    assert ulang.status_code == 400
    log = (await db_session.execute(select(AuditLog).where(AuditLog.aksi == "web_masuk"))).scalars().one()
    assert log.pengguna_id == data.pengguna.id

    # Token dipakai untuk data usaha sendiri dan bisa diperbarui.
    h = {"Authorization": f"Bearer {hasil['access_token']}"}
    assert (await client.get("/outlets", headers=h)).status_code == 200
    segar = await client.post("/auth/refresh", json={"refresh_token": hasil["refresh_token"]})
    assert segar.status_code == 200 and segar.json()["access_token"]


async def test_kasir_tanpa_izin_laporan_ditolak(client: AsyncClient, db_session: AsyncSession, otp_store: InMemoryOtpStore) -> None:
    await _siapkan(db_session, "Kasir", "081322220002")
    await otp_store.simpan("081322220002", "123456", 300)
    resp = await client.post("/auth/web/masuk", json={"no_hp": "081322220002", "kode": "123456"})
    assert resp.status_code == 403 and "aplikasi kasir" in resp.json()["detail"]


async def test_kode_salah_nomor_tak_dikenal_dan_usaha_diblokir(
    client: AsyncClient, db_session: AsyncSession, otp_store: InMemoryOtpStore
) -> None:
    data = await _siapkan(db_session, "Owner", "081322220003")
    await otp_store.simpan("081322220003", "123456", 300)
    assert (await client.post("/auth/web/masuk", json={"no_hp": "081322220003", "kode": "000000"})).status_code == 400

    await otp_store.simpan("081399998888", "111111", 300)
    tak_dikenal = await client.post("/auth/web/masuk", json={"no_hp": "081399998888", "kode": "111111"})
    assert tak_dikenal.status_code == 404

    data.toko.status = "diblokir"
    await db_session.commit()
    diblokir = await client.post("/auth/web/masuk", json={"no_hp": "081322220003", "kode": "123456"})
    assert diblokir.status_code == 403 and "diblokir" in diblokir.json()["detail"]


async def test_lima_kode_salah_menghanguskan_kode(client: AsyncClient, db_session: AsyncSession, otp_store: InMemoryOtpStore) -> None:
    await _siapkan(db_session, "Owner", "081322220004")
    await otp_store.simpan("081322220004", "123456", 300)
    for _ in range(5):
        assert (await client.post("/auth/web/masuk", json={"no_hp": "081322220004", "kode": "000000"})).status_code == 400
    assert (await client.post("/auth/web/masuk", json={"no_hp": "081322220004", "kode": "123456"})).status_code == 400
