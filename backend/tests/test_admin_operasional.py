"""Kesehatan sinkron, pengumuman, dan versi aplikasi minimum untuk admin Imogi."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import create_admin_token, hash_password
from app.models.audit import AuditLog
from app.models.outlet import Perangkat
from app.models.platform import AkunAdmin, Pengumuman
from tests.conftest import buat_toko_siap_pakai

SANDI = "sandi-uji-panjang"


@pytest.fixture(autouse=True)
def _api_key(monkeypatch):
    monkeypatch.setenv("ADMIN_API_KEY", "kunci-rahasia-tes")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


async def _admin(db: AsyncSession, peran: str) -> tuple[AkunAdmin, dict]:
    akun = AkunAdmin(email=f"{peran}@x.test", nama=peran.title(), password_hash=hash_password(SANDI), peran=peran)
    db.add(akun)
    await db.commit()
    await db.refresh(akun)
    return akun, {"Authorization": f"Bearer {create_admin_token(admin_id=akun.id)}"}


async def test_kesehatan_sinkron_mengelompokkan_perangkat(client: AsyncClient, db_session: AsyncSession) -> None:
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    sekarang = datetime.now(UTC)
    db_session.add_all(
        [
            Perangkat(toko_id=data.toko.id, nama="HP Baik", device_uid="a", terakhir_sync=sekarang - timedelta(hours=2)),
            Perangkat(toko_id=data.toko.id, nama="HP Lama", device_uid="b", terakhir_sync=sekarang - timedelta(days=5)),
            Perangkat(toko_id=data.toko.id, nama="HP Mati", device_uid="c", terakhir_sync=sekarang - timedelta(days=30)),
            Perangkat(toko_id=data.toko.id, nama="HP Belum", device_uid="d", terakhir_sync=None, created_at=sekarang - timedelta(days=4)),
            Perangkat(toko_id=data.toko.id, nama="HP Baru", device_uid="e", terakhir_sync=None),
            Perangkat(toko_id=data.toko.id, nama="HP Keluar", device_uid="f", terakhir_sync=None, aktif=False),
        ]
    )
    await db_session.commit()
    _, h = await _admin(db_session, "pembaca")

    s = (await client.get("/admin/dashboard/sinkron", headers=h)).json()
    assert (s["normal"], s["lama"], s["sangat_lama"], s["belum"]) == (2, 1, 1, 1)
    assert [p["nama"] for p in s["perangkat"][:3]] == ["HP Mati", "HP Belum", "HP Lama"]  # paling parah dulu
    assert all(p["nama"] != "HP Keluar" for p in s["perangkat"])

    masalah = (await client.get("/admin/dashboard/sinkron", headers=h, params={"hanya_masalah": True})).json()
    assert {p["nama"] for p in masalah["perangkat"]} == {"HP Mati", "HP Belum", "HP Lama"}
    assert (await client.get("/admin/dashboard/sinkron")).status_code == 401


async def test_pengumuman_crud_oleh_superadmin_dan_audit(client: AsyncClient, db_session: AsyncSession) -> None:
    sa, h = await _admin(db_session, "superadmin")
    _, h_baca = await _admin(db_session, "pembaca")
    body = {"judul": "Perawatan server", "isi": "Sabtu 22.00 sampai 23.00", "tingkat": "penting"}

    assert (await client.post("/admin/pengumuman", headers=h_baca, json=body)).status_code == 403
    buat = await client.post("/admin/pengumuman", headers=h, json=body)
    assert buat.status_code == 201, buat.text
    pid = buat.json()["id"]
    assert buat.json()["tingkat"] == "penting" and buat.json()["aktif"] is True

    assert (await client.post("/admin/pengumuman", headers=h, json={**body, "tingkat": "ngawur"})).status_code == 422
    salah = {**body, "berlaku_dari": "2026-12-10T00:00:00Z", "berlaku_sampai": "2026-12-01T00:00:00Z"}
    assert (await client.post("/admin/pengumuman", headers=h, json=salah)).status_code == 422

    assert len((await client.get("/admin/pengumuman", headers=h_baca)).json()) == 1
    ubah = await client.patch(f"/admin/pengumuman/{pid}", headers=h, json={"aktif": False})
    assert ubah.status_code == 200 and ubah.json()["aktif"] is False
    assert (await client.patch(f"/admin/pengumuman/{pid}", headers=h, json={})).status_code == 422
    assert (await client.delete(f"/admin/pengumuman/{pid}", headers=h)).status_code == 204
    assert (await client.get("/admin/pengumuman", headers=h)).json() == []
    assert (await client.delete(f"/admin/pengumuman/{uuid.uuid4()}", headers=h)).status_code == 404

    aksi = {a.aksi for a in (await db_session.execute(select(AuditLog).where(AuditLog.admin_id == sa.id))).scalars().all()}
    assert {"admin_buat_pengumuman", "admin_ubah_pengumuman", "admin_hapus_pengumuman"} <= aksi


async def test_usaha_hanya_melihat_pengumuman_aktif_dan_berlaku(client: AsyncClient, db_session: AsyncSession, toko_a) -> None:
    sekarang = datetime.now(UTC)
    db_session.add_all(
        [
            Pengumuman(judul="Aktif", isi="x", tingkat="info", berlaku_dari=sekarang - timedelta(days=1)),
            Pengumuman(judul="Penting", isi="x", tingkat="penting", berlaku_dari=sekarang - timedelta(days=1)),
            Pengumuman(judul="Nonaktif", isi="x", aktif=False, berlaku_dari=sekarang - timedelta(days=1)),
            Pengumuman(judul="Belum mulai", isi="x", berlaku_dari=sekarang + timedelta(days=2)),
            Pengumuman(judul="Sudah lewat", isi="x", berlaku_dari=sekarang - timedelta(days=9), berlaku_sampai=sekarang - timedelta(days=1)),
            Pengumuman(judul="Dihapus", isi="x", berlaku_dari=sekarang - timedelta(days=1), deleted_at=sekarang),
        ]
    )
    await db_session.commit()
    resp = await client.get("/pengumuman", headers=toko_a.headers)
    assert resp.status_code == 200
    assert [p["judul"] for p in resp.json()] == ["Penting", "Aktif"]  # yang penting lebih dulu
    assert (await client.get("/pengumuman")).status_code == 401


async def test_versi_minimum_diatur_admin_dan_terbaca_tanpa_login(client: AsyncClient, db_session: AsyncSession) -> None:
    _, h = await _admin(db_session, "superadmin")
    _, h_dukung = await _admin(db_session, "dukungan")

    assert (await client.get("/info/versi-minimum")).json() == {"versi_minimum": None}
    assert (await client.put("/admin/pengaturan-platform", headers=h_dukung, json={"versi_minimum_app": "1.2.0"})).status_code == 403
    assert (await client.put("/admin/pengaturan-platform", headers=h, json={"versi_minimum_app": "versi baru"})).status_code == 422

    ok = await client.put("/admin/pengaturan-platform", headers=h, json={"versi_minimum_app": "1.2.0"})
    assert ok.status_code == 200 and ok.json()["versi_minimum_app"] == "1.2.0"
    assert (await client.get("/info/versi-minimum")).json() == {"versi_minimum": "1.2.0"}
    assert (await client.get("/admin/pengaturan-platform", headers=h_dukung)).json()["versi_minimum_app"] == "1.2.0"

    kosong = await client.put("/admin/pengaturan-platform", headers=h, json={"versi_minimum_app": ""})
    assert kosong.status_code == 200 and kosong.json()["versi_minimum_app"] is None
    assert (await client.get("/info/versi-minimum")).json() == {"versi_minimum": None}
