"""CRUD pengguna, outlet, dan pembuatan usaha oleh admin Imogi."""

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import create_admin_token, hash_password, verify_password
from app.models.akun import AksesOutlet, Pengguna, Role
from app.models.audit import AuditLog
from app.models.outlet import Outlet, Toko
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


async def _peran(db: AsyncSession, nama: str) -> Role:
    return (await db.execute(select(Role).where(Role.nama == nama, Role.is_system.is_(True)))).scalar_one()


async def test_hanya_superadmin_boleh_mengubah_data_usaha(client: AsyncClient, db_session: AsyncSession) -> None:
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    kasir = await _peran(db_session, "Kasir")
    for peran in ("dukungan", "pembaca"):
        _, h = await _admin(db_session, peran)
        u = f"/admin/usaha/{data.toko.id}"
        assert (await client.get(f"{u}/peran", headers=h)).status_code == 403
        body = {"nama": "X", "role_id": str(kasir.id)}
        assert (await client.post(f"{u}/pengguna", headers=h, json=body)).status_code == 403
        assert (await client.post(f"{u}/outlet", headers=h, json={"kode": "B", "nama": "B"})).status_code == 403
        assert (await client.post("/admin/usaha", headers=h, json={})).status_code == 403


async def test_buat_usaha_baru_dengan_pin_acak_dan_nomor_kembar_ditolak(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    sa, h = await _admin(db_session, "superadmin")
    body = {"nama_usaha": "Kedai Baru", "jenis_usaha": "CAF", "nama_pemilik": "Ani", "no_hp": "0813-4444-5555"}
    resp = await client.post("/admin/usaha", headers=h, json=body)
    assert resp.status_code == 201, resp.text
    hasil = resp.json()
    assert hasil["nama"] == "Kedai Baru" and len(hasil["pin_awal"]) == 6 and hasil["pin_awal"].isdigit()

    toko = await db_session.get(Toko, uuid.UUID(hasil["id"]))
    assert toko is not None and toko.no_hp == "6281344445555"
    pemilik = (await db_session.execute(select(Pengguna).where(Pengguna.toko_id == toko.id))).scalars().one()
    assert verify_password(hasil["pin_awal"], pemilik.pin_hash)
    log = (await db_session.execute(select(AuditLog).where(AuditLog.aksi == "admin_buat_usaha"))).scalars().one()
    assert log.admin_id == sa.id and hasil["pin_awal"] not in str(log.data_baru)

    ganda = await client.post("/admin/usaha", headers=h, json={**body, "no_hp": "+62 813 4444 5555"})
    assert ganda.status_code == 409
    salah_jenis = await client.post("/admin/usaha", headers=h, json={**body, "no_hp": "081399990001", "jenis_usaha": "ngawur"})
    assert salah_jenis.status_code == 422

    dengan_pin = await client.post("/admin/usaha", headers=h, json={**body, "no_hp": "081399990002", "pin": "123456"})
    assert dengan_pin.status_code == 201 and dengan_pin.json()["pin_awal"] is None


async def test_tambah_ubah_dan_hapus_pengguna(client: AsyncClient, db_session: AsyncSession) -> None:
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    kasir = await _peran(db_session, "Kasir")
    manajer = await _peran(db_session, "Manajer")
    _, h = await _admin(db_session, "superadmin")
    u = f"/admin/usaha/{data.toko.id}"

    peran = (await client.get(f"{u}/peran", headers=h)).json()
    assert {"Owner", "Manajer", "Kasir"} <= {p["nama"] for p in peran}

    buat = await client.post(
        f"{u}/pengguna",
        headers=h,
        json={"nama": "Sari", "role_id": str(kasir.id), "no_hp": "081377770000", "pin": "654321", "outlet_ids": [str(data.outlet.id)]},
    )
    assert buat.status_code == 201, buat.text
    sari = buat.json()
    assert sari["peran"] == "Kasir" and sari["no_hp"] == "6281377770000" and sari["punya_pin"] is True
    akses = (await db_session.execute(select(AksesOutlet).where(AksesOutlet.pengguna_id == uuid.UUID(sari["id"])))).scalars().all()
    assert [a.outlet_id for a in akses] == [data.outlet.id]

    kembar = await client.post(f"{u}/pengguna", headers=h, json={"nama": "Lain", "role_id": str(kasir.id), "no_hp": "+6281377770000"})
    assert kembar.status_code == 409
    asing = await client.post(
        f"{u}/pengguna", headers=h, json={"nama": "Lain", "role_id": str(kasir.id), "outlet_ids": ["00000000-0000-0000-0000-000000000001"]}
    )
    assert asing.status_code == 404

    ubah = await client.patch(
        f"{u}/pengguna/{sari['id']}", headers=h, json={"nama": "Sari Dewi", "role_id": str(manajer.id), "outlet_ids": []}
    )
    assert ubah.status_code == 200 and ubah.json()["peran"] == "Manajer" and ubah.json()["nama"] == "Sari Dewi"
    assert (await db_session.execute(select(AksesOutlet).where(AksesOutlet.pengguna_id == uuid.UUID(sari["id"])))).scalars().all() == []
    assert (await client.patch(f"{u}/pengguna/{sari['id']}", headers=h, json={})).status_code == 422

    assert (await client.patch(f"{u}/pengguna/{sari['id']}", headers=h, json={"aktif": False})).json()["aktif"] is False
    assert (await client.delete(f"{u}/pengguna/{sari['id']}", headers=h)).status_code == 204
    baris = await db_session.get(Pengguna, uuid.UUID(sari["id"]))
    await db_session.refresh(baris)
    assert baris.deleted_at is not None and baris.aktif is False
    # Nomor yang dihapus bebas dipakai lagi.
    lagi = await client.post(f"{u}/pengguna", headers=h, json={"nama": "Baru", "role_id": str(kasir.id), "no_hp": "081377770000"})
    assert lagi.status_code == 201


async def test_owner_terakhir_dilindungi(client: AsyncClient, db_session: AsyncSession) -> None:
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    kasir = await _peran(db_session, "Kasir")
    owner_role = await _peran(db_session, "Owner")
    _, h = await _admin(db_session, "superadmin")
    u = f"/admin/usaha/{data.toko.id}"

    assert (await client.patch(f"{u}/pengguna/{data.pengguna.id}", headers=h, json={"aktif": False})).status_code == 400
    assert (await client.patch(f"{u}/pengguna/{data.pengguna.id}", headers=h, json={"role_id": str(kasir.id)})).status_code == 400
    assert (await client.delete(f"{u}/pengguna/{data.pengguna.id}", headers=h)).status_code == 400

    # Dengan Owner kedua, Owner pertama boleh diturunkan.
    kedua = (
        await client.post(f"{u}/pengguna", headers=h, json={"nama": "Owner 2", "role_id": str(owner_role.id)})
    ).json()
    turun = await client.patch(f"{u}/pengguna/{data.pengguna.id}", headers=h, json={"role_id": str(kasir.id)})
    assert turun.status_code == 200
    assert (await client.delete(f"{u}/pengguna/{kedua['id']}", headers=h)).status_code == 400


async def test_pengguna_usaha_lain_tidak_bisa_diubah_lewat_id_usaha_ini(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    a = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    b = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    _, h = await _admin(db_session, "superadmin")
    resp = await client.patch(f"/admin/usaha/{a.toko.id}/pengguna/{b.pengguna.id}", headers=h, json={"nama": "X"})
    assert resp.status_code == 404
    resp = await client.patch(f"/admin/usaha/{a.toko.id}/outlet/{b.outlet.id}", headers=h, json={"nama": "X"})
    assert resp.status_code == 404


async def test_tambah_dan_ubah_outlet_dengan_kuota_dan_perlindungan(client: AsyncClient, db_session: AsyncSession) -> None:
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    _, h = await _admin(db_session, "superadmin")
    u = f"/admin/usaha/{data.toko.id}"

    # Satu-satunya outlet aktif tidak bisa dinonaktifkan.
    assert (await client.patch(f"{u}/outlet/{data.outlet.id}", headers=h, json={"aktif": False})).status_code == 400

    ubah = await client.patch(f"{u}/outlet/{data.outlet.id}", headers=h, json={"nama": "Pusat Baru", "alamat": "Jl. A"})
    assert ubah.status_code == 200 and ubah.json()["nama"] == "Pusat Baru"
    assert (await client.patch(f"{u}/outlet/{data.outlet.id}", headers=h, json={})).status_code == 422

    kedua = await client.post(f"{u}/outlet", headers=h, json={"kode": "cab2", "nama": "Cabang 2"})
    # Outlet kedua mengikuti paket usaha: ditolak (fitur atau kuota) atau berhasil, tidak pernah galat server.
    assert kedua.status_code in (201, 403), kedua.text
    if kedua.status_code == 201:
        assert kedua.json()["kode"] == "CAB2"
        assert (await client.post(f"{u}/outlet", headers=h, json={"kode": "CAB2", "nama": "Ganda"})).status_code == 409
        nonaktif = await client.patch(f"{u}/outlet/{kedua.json()['id']}", headers=h, json={"aktif": False})
        assert nonaktif.status_code == 200 and nonaktif.json()["aktif"] is False
        jumlah = len((await db_session.execute(select(Outlet).where(Outlet.toko_id == data.toko.id))).scalars().all())
        assert jumlah == 2


async def test_detail_usaha_memuat_peran_dan_akses_outlet_tiap_pengguna(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    _, h = await _admin(db_session, "superadmin")
    detail = (await client.get(f"/admin/usaha/{data.toko.id}", headers=h)).json()
    pemilik = detail["pengguna"][0]
    assert pemilik["role_id"] == str(data.role.id)
    assert pemilik["outlet_ids"] == [str(data.outlet.id)]
