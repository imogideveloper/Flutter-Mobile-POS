"""Peran akun Administrator Imogi (superadmin/dukungan/pembaca), kelola akun admin, dan audit."""

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import create_admin_token, hash_password
from app.models.audit import AuditLog
from app.models.platform import AkunAdmin

KUNCI = {"X-Admin-Api-Key": "kunci-rahasia-tes"}
SANDI = "sandi-uji-panjang"


@pytest.fixture(autouse=True)
def _api_key(monkeypatch):
    monkeypatch.setenv("ADMIN_API_KEY", "kunci-rahasia-tes")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


async def _buat_admin(db: AsyncSession, email: str, peran: str) -> tuple[AkunAdmin, dict]:
    akun = AkunAdmin(email=email, nama=email.split("@")[0], password_hash=hash_password(SANDI), peran=peran)
    db.add(akun)
    await db.commit()
    await db.refresh(akun)
    return akun, {"Authorization": f"Bearer {create_admin_token(admin_id=akun.id)}"}


async def test_admin_lama_tanpa_peran_menjadi_superadmin(db_session: AsyncSession) -> None:
    akun = AkunAdmin(email="lama@x.test", nama="Lama", password_hash=hash_password(SANDI))
    db_session.add(akun)
    await db_session.commit()
    await db_session.refresh(akun)
    assert akun.peran == "superadmin"


async def test_saya_menampilkan_peran_dan_izin(client: AsyncClient, db_session: AsyncSession) -> None:
    _, h = await _buat_admin(db_session, "dukung@x.test", "dukungan")
    saya = (await client.get("/admin/auth/saya", headers=h)).json()
    assert saya["peran"] == "dukungan"
    assert "dukungan.aksi" in saya["izin"] and "admin.kelola" not in saya["izin"]


async def test_dukungan_dan_pembaca_dibatasi(client: AsyncClient, db_session: AsyncSession) -> None:
    _, dukung = await _buat_admin(db_session, "dukung@x.test", "dukungan")
    _, baca = await _buat_admin(db_session, "baca@x.test", "pembaca")

    for h in (dukung, baca):
        assert (await client.get("/admin/dashboard/ringkasan", headers=h)).status_code == 200
        assert (await client.get("/admin/audit", headers=h)).status_code == 200
        assert (await client.get("/admin/akun", headers=h)).status_code == 403
        assert (await client.put("/admin/pengaturan-platform", headers=h, json={"usia_akun_bulan": 3})).status_code == 403
        assert (await client.post("/admin/langganan/aktivasi", headers=h, json={})).status_code in (403, 422)
        baru = {"email": "z@x.test", "nama": "Z", "password": SANDI}
        assert (await client.post("/admin/akun", headers=h, json=baru)).status_code == 403
    # 403 harus datang dari izin, bukan validasi body: aktivasi tanpa izin tidak boleh sampai ke body.
    assert (await client.post("/admin/langganan/aktivasi", headers=dukung, json={})).status_code == 403


async def test_superadmin_kelola_akun_dan_tercatat_audit(client: AsyncClient, db_session: AsyncSession) -> None:
    sa, h = await _buat_admin(db_session, "boss@x.test", "superadmin")

    buat = await client.post(
        "/admin/akun", headers=h, json={"email": "Tim@X.test", "nama": "Tim", "password": SANDI, "peran": "dukungan"}
    )
    assert buat.status_code == 201
    assert buat.json()["email"] == "tim@x.test" and buat.json()["peran"] == "dukungan"
    tim_id = buat.json()["id"]

    salah = await client.post(
        "/admin/akun", headers=h, json={"email": "q@x.test", "nama": "Q", "password": SANDI, "peran": "bos"}
    )
    assert salah.status_code == 422

    daftar = (await client.get("/admin/akun", headers=h)).json()
    assert {a["email"] for a in daftar} == {"boss@x.test", "tim@x.test"}

    ubah = await client.patch(f"/admin/akun/{tim_id}", headers=h, json={"peran": "pembaca", "nama": "Tim Baru"})
    assert ubah.status_code == 200 and ubah.json()["peran"] == "pembaca"

    log = (await db_session.execute(select(AuditLog).where(AuditLog.admin_id == sa.id))).scalars().all()
    assert {x.aksi for x in log} == {"admin_buat_akun", "admin_ubah_akun"}
    # Kata sandi tidak pernah masuk jejak audit.
    assert all(SANDI not in str(x.data_baru) for x in log)

    audit = (await client.get("/admin/audit", headers=h, params={"admin_id": str(sa.id)})).json()
    assert len(audit) == 2


async def test_perubahan_peran_langsung_berlaku_tanpa_login_ulang(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    _, h_boss = await _buat_admin(db_session, "boss@x.test", "superadmin")
    tim, h_tim = await _buat_admin(db_session, "tim@x.test", "superadmin")
    assert (await client.get("/admin/akun", headers=h_tim)).status_code == 200

    await client.patch(f"/admin/akun/{tim.id}", headers=h_boss, json={"peran": "pembaca"})
    assert (await client.get("/admin/akun", headers=h_tim)).status_code == 403

    await client.patch(f"/admin/akun/{tim.id}", headers=h_boss, json={"aktif": False})
    assert (await client.get("/admin/dashboard/ringkasan", headers=h_tim)).status_code == 401


async def test_tidak_bisa_ubah_diri_sendiri_dan_superadmin_terakhir_dilindungi(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    a, h_a = await _buat_admin(db_session, "a@x.test", "superadmin")
    b, h_b = await _buat_admin(db_session, "b@x.test", "superadmin")

    assert (await client.patch(f"/admin/akun/{a.id}", headers=h_a, json={"aktif": False})).status_code == 400
    assert (await client.patch(f"/admin/akun/{a.id}", headers=h_a, json={"peran": "pembaca"})).status_code == 400
    assert (await client.delete(f"/admin/akun/{a.id}", headers=h_a)).status_code == 400

    assert (await client.patch(f"/admin/akun/{b.id}", headers=h_a, json={"peran": "dukungan"})).status_code == 200
    # a kini superadmin satu-satunya: tidak boleh diturunkan, walau oleh API key darurat.
    tolak = await client.patch(f"/admin/akun/{a.id}", headers=KUNCI, json={"aktif": False})
    assert tolak.status_code == 400
    assert "minimal satu superadmin" in tolak.json()["detail"]


async def test_hapus_hanya_akun_yang_belum_pernah_login(client: AsyncClient, db_session: AsyncSession) -> None:
    _, h = await _buat_admin(db_session, "boss@x.test", "superadmin")
    baru = (
        await client.post("/admin/akun", headers=h, json={"email": "n@x.test", "nama": "N", "password": SANDI})
    ).json()
    assert (await client.delete(f"/admin/akun/{baru['id']}", headers=h)).status_code == 204

    pernah = (
        await client.post("/admin/akun", headers=h, json={"email": "p@x.test", "nama": "P", "password": SANDI})
    ).json()
    await client.post("/admin/auth/login", json={"email": "p@x.test", "password": SANDI})
    tolak = await client.delete(f"/admin/akun/{pernah['id']}", headers=h)
    assert tolak.status_code == 409


async def test_reset_dan_ganti_password(client: AsyncClient, db_session: AsyncSession) -> None:
    _, h = await _buat_admin(db_session, "boss@x.test", "superadmin")
    tim = (
        await client.post("/admin/akun", headers=h, json={"email": "t@x.test", "nama": "T", "password": SANDI})
    ).json()
    await client.patch(f"/admin/akun/{tim['id']}", headers=h, json={"password_baru": "sandi-baru-sekali"})
    assert (await client.post("/admin/auth/login", json={"email": "t@x.test", "password": SANDI})).status_code == 401
    login = await client.post("/admin/auth/login", json={"email": "t@x.test", "password": "sandi-baru-sekali"})
    assert login.status_code == 200
    h_tim = {"Authorization": f"Bearer {login.json()['access_token']}"}

    salah = await client.post(
        "/admin/auth/ganti-password", headers=h_tim, json={"password_lama": "keliru-banget", "password_baru": "yang-ketiga-aman"}
    )
    assert salah.status_code == 400
    ok = await client.post(
        "/admin/auth/ganti-password",
        headers=h_tim,
        json={"password_lama": "sandi-baru-sekali", "password_baru": "yang-ketiga-aman"},
    )
    assert ok.status_code == 204
    assert (await client.post("/admin/auth/login", json={"email": "t@x.test", "password": "yang-ketiga-aman"})).status_code == 200


async def test_login_admin_dikunci_setelah_lima_kali_gagal(client: AsyncClient, db_session: AsyncSession) -> None:
    await _buat_admin(db_session, "boss@x.test", "superadmin")
    for _ in range(5):
        r = await client.post("/admin/auth/login", json={"email": "boss@x.test", "password": "salah-terus"})
        assert r.status_code == 401
    terkunci = await client.post("/admin/auth/login", json={"email": "boss@x.test", "password": SANDI})
    assert terkunci.status_code == 429


async def test_api_key_darurat_tetap_bisa_membuat_akun_pertama(client: AsyncClient) -> None:
    buat = await client.post(
        "/admin/akun", headers=KUNCI, json={"email": "pertama@x.test", "nama": "Pertama", "password": SANDI}
    )
    assert buat.status_code == 201 and buat.json()["peran"] == "superadmin"
