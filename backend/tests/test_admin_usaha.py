"""Kelola usaha oleh admin Imogi: detail, ubah, blokir, hapus, dan aksi dukungan."""

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import create_admin_token, create_refresh_token, hash_password, verify_password
from app.models.akun import Pengguna
from app.models.audit import AuditLog
from app.models.outlet import Perangkat, Toko
from app.models.platform import AkunAdmin
from tests.conftest import buat_toko_siap_pakai

SANDI = "sandi-uji-panjang"


@pytest.fixture(autouse=True)
def _api_key(monkeypatch):
    monkeypatch.setenv("ADMIN_API_KEY", "kunci-rahasia-tes")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


async def _admin(db: AsyncSession, peran: str) -> tuple[AkunAdmin, dict]:
    akun = AkunAdmin(email=f"{peran}@x.test", nama=peran, password_hash=hash_password(SANDI), peran=peran)
    db.add(akun)
    await db.commit()
    await db.refresh(akun)
    return akun, {"Authorization": f"Bearer {create_admin_token(admin_id=akun.id)}"}


async def _usaha(db: AsyncSession):
    data = await buat_toko_siap_pakai(db, nama_role="Owner")
    perangkat = Perangkat(
        toko_id=data.toko.id, outlet_id=data.outlet.id, nama="HP Uji", device_uid="uid-admin", platform="android"
    )
    db.add(perangkat)
    await db.commit()
    await db.refresh(perangkat)
    return data, perangkat


async def test_detail_usaha_dan_izin_per_peran(client: AsyncClient, db_session: AsyncSession) -> None:
    data, perangkat = await _usaha(db_session)
    _, h_baca = await _admin(db_session, "pembaca")
    detail = await client.get(f"/admin/usaha/{data.toko.id}", headers=h_baca)
    assert detail.status_code == 200
    isi = detail.json()
    assert isi["status"] == "aktif"
    assert len(isi["pengguna"]) == 1 and isi["pengguna"][0]["aktif"] is True
    assert [p["id"] for p in isi["perangkat"]] == [str(perangkat.id)]

    # Pembaca tidak boleh mengubah/blokir/hapus/aksi dukungan.
    assert (await client.patch(f"/admin/usaha/{data.toko.id}", headers=h_baca, json={"nama": "X"})).status_code == 403
    assert (
        await client.post(f"/admin/usaha/{data.toko.id}/blokir", headers=h_baca, json={"catatan": "uji"})
    ).status_code == 403
    assert (
        await client.delete(f"/admin/usaha/{data.toko.id}", headers=h_baca, params={"konfirmasi_nama": data.toko.nama})
    ).status_code == 403
    assert (
        await client.post(f"/admin/usaha/{data.toko.id}/pengguna/{data.pengguna.id}/reset-pin", headers=h_baca)
    ).status_code == 403
    assert (await client.get("/admin/usaha/00000000-0000-0000-0000-000000000000", headers=h_baca)).status_code == 404


async def test_ubah_data_usaha_tercatat_audit(client: AsyncClient, db_session: AsyncSession) -> None:
    data, _ = await _usaha(db_session)
    sa, h = await _admin(db_session, "superadmin")
    resp = await client.patch(
        f"/admin/usaha/{data.toko.id}",
        headers=h,
        json={"nama": "Kedai Baru", "no_hp": "0813-7777-0000", "jenis_usaha": "RES"},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["nama"] == "Kedai Baru" and resp.json()["no_hp"] == "6281377770000"

    kosong = await client.patch(f"/admin/usaha/{data.toko.id}", headers=h, json={})
    assert kosong.status_code == 422
    salah = await client.patch(f"/admin/usaha/{data.toko.id}", headers=h, json={"jenis_usaha": "tidak-ada"})
    assert salah.status_code == 422

    log = (
        await db_session.execute(select(AuditLog).where(AuditLog.admin_id == sa.id, AuditLog.aksi == "admin_ubah_usaha"))
    ).scalars().one()
    assert log.toko_id == data.toko.id and log.data_baru["nama"] == "Kedai Baru"


async def test_blokir_menolak_refresh_dan_sync_lalu_buka_blokir(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    data, perangkat = await _usaha(db_session)
    _, h = await _admin(db_session, "superadmin")
    refresh = create_refresh_token(
        pengguna_id=data.pengguna.id, toko_id=data.toko.id, role_id=data.role.id, perangkat_id=perangkat.id
    )
    assert (await client.post("/auth/refresh", json={"refresh_token": refresh})).status_code == 200

    pendek = await client.post(f"/admin/usaha/{data.toko.id}/blokir", headers=h, json={"catatan": "x"})
    assert pendek.status_code == 422
    blokir = await client.post(
        f"/admin/usaha/{data.toko.id}/blokir", headers=h, json={"catatan": "Tunggakan pembayaran"}
    )
    assert blokir.status_code == 200 and blokir.json()["status"] == "diblokir"

    ditolak = await client.post("/auth/refresh", json={"refresh_token": refresh})
    assert ditolak.status_code == 403
    assert "diblokir" in ditolak.json()["detail"]
    sync = await client.get(
        "/sync/pull",
        headers=data.headers,
        params={"perangkat_id": str(perangkat.id), "since": "1970-01-01T00:00:00Z"},
    )
    assert sync.status_code == 403

    daftar = (await client.get("/admin/dashboard/usaha", headers=h)).json()
    assert [u["status"] for u in daftar if u["id"] == str(data.toko.id)] == ["diblokir"]

    buka = await client.post(f"/admin/usaha/{data.toko.id}/buka-blokir", headers=h)
    assert buka.status_code == 200 and buka.json()["status"] == "aktif" and buka.json()["catatan_status"] is None
    assert (await client.post("/auth/refresh", json={"refresh_token": refresh})).status_code == 200


async def test_hapus_usaha_perlu_konfirmasi_nama_dan_membebaskan_nomor(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    data, perangkat = await _usaha(db_session)
    nomor = "081399990000"
    data.pengguna.no_hp = nomor
    await db_session.commit()
    _, h = await _admin(db_session, "superadmin")

    salah = await client.delete(f"/admin/usaha/{data.toko.id}", headers=h, params={"konfirmasi_nama": "salah"})
    assert salah.status_code == 400
    ok = await client.delete(f"/admin/usaha/{data.toko.id}", headers=h, params={"konfirmasi_nama": data.toko.nama})
    assert ok.status_code == 204

    await db_session.refresh(data.toko)
    await db_session.refresh(perangkat)
    await db_session.refresh(data.pengguna)
    assert data.toko.deleted_at is not None and perangkat.aktif is False
    assert data.pengguna.deleted_at is not None and data.pengguna.aktif is False
    assert (await client.get(f"/admin/usaha/{data.toko.id}", headers=h)).status_code == 404
    daftar = (await client.get("/admin/dashboard/usaha", headers=h)).json()
    assert all(u["id"] != str(data.toko.id) for u in daftar)
    # Nomor bisa dipakai mendaftar lagi.
    daftar_ulang = await client.post("/auth/otp/request", json={"no_hp": nomor, "mode": "daftar"})
    assert daftar_ulang.status_code == 202


async def test_aksi_dukungan_reset_pin_aktifkan_dan_keluarkan_perangkat(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    data, perangkat = await _usaha(db_session)
    dk, h = await _admin(db_session, "dukungan")
    url = f"/admin/usaha/{data.toko.id}"

    reset = await client.post(f"{url}/pengguna/{data.pengguna.id}/reset-pin", headers=h)
    assert reset.status_code == 200
    pin = reset.json()["pin_baru"]
    assert len(pin) == 6 and pin.isdigit()
    await db_session.refresh(data.pengguna)
    assert verify_password(pin, data.pengguna.pin_hash)
    # PIN tidak pernah masuk jejak audit.
    log = (await db_session.execute(select(AuditLog).where(AuditLog.aksi == "admin_reset_pin"))).scalars().one()
    assert log.admin_id == dk.id and pin not in str(log.data_baru) and pin not in str(log.data_lama)

    data.pengguna.aktif = False
    await db_session.commit()
    aktif = await client.post(f"{url}/pengguna/{data.pengguna.id}/aktifkan", headers=h)
    assert aktif.status_code == 200 and aktif.json()["aktif"] is True

    keluar = await client.post(f"{url}/perangkat/{perangkat.id}/keluarkan", headers=h)
    assert keluar.status_code == 204
    await db_session.refresh(perangkat)
    assert perangkat.aktif is False

    # Pengguna/perangkat milik usaha lain tidak bisa disentuh lewat id usaha ini.
    lain = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    asing = await client.post(f"{url}/pengguna/{lain.pengguna.id}/reset-pin", headers=h)
    assert asing.status_code == 404

    # Dukungan tidak boleh memblokir atau menghapus usaha.
    assert (await client.post(f"{url}/blokir", headers=h, json={"catatan": "uji"})).status_code == 403
