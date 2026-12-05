"""Paket, fitur paket, langganan, pembayaran, statistik, dan audit untuk admin Imogi."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import create_admin_token, hash_password
from app.models.audit import AuditLog
from app.models.fitur import Fitur, PaketFitur
from app.models.outlet import Langganan, Paket, PermintaanUpgrade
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
    akun = AkunAdmin(email=f"{peran}@x.test", nama=peran.title(), password_hash=hash_password(SANDI), peran=peran)
    db.add(akun)
    await db.commit()
    await db.refresh(akun)
    return akun, {"Authorization": f"Bearer {create_admin_token(admin_id=akun.id)}"}


async def _paket_dan_fitur(db: AsyncSession) -> tuple[Paket, Paket]:
    ada = (await db.execute(select(Paket).where(Paket.deleted_at.is_(None)).order_by(Paket.urutan))).scalars().all()
    if len(ada) < 2:
        for i, nama in enumerate(["Gratis Uji", "Penuh Uji"][len(ada):], start=len(ada)):
            db.add(Paket(nama=nama, urutan=i, harga_bulanan=0 if i == 0 else 50000))
        await db.commit()
        ada = (await db.execute(select(Paket).where(Paket.deleted_at.is_(None)).order_by(Paket.urutan))).scalars().all()
    for kode in ("uji_a", "uji_b"):
        if not (await db.execute(select(Fitur).where(Fitur.kode == kode))).scalar_one_or_none():
            db.add(Fitur(kode=kode, nama=f"Fitur {kode}", modul="uji", tingkat=0))
    await db.commit()
    return ada[0], ada[-1]


async def test_paket_hanya_superadmin_yang_boleh_mengubah(client: AsyncClient, db_session: AsyncSession) -> None:
    paket, _ = await _paket_dan_fitur(db_session)
    _, h_dukung = await _admin(db_session, "dukungan")
    _, h_super = await _admin(db_session, "superadmin")

    assert (await client.get("/admin/paket", headers=h_dukung)).status_code == 200
    assert (await client.get(f"/admin/paket/{paket.id}", headers=h_dukung)).status_code == 200
    assert (await client.post("/admin/paket", headers=h_dukung, json={"nama": "X"})).status_code == 403
    assert (await client.patch(f"/admin/paket/{paket.id}", headers=h_dukung, json={"harga_bulanan": 1})).status_code == 403
    assert (await client.put(f"/admin/paket/{paket.id}/fitur", headers=h_dukung, json={"fitur": []})).status_code == 403
    assert (await client.delete(f"/admin/paket/{paket.id}", headers=h_dukung)).status_code == 403
    assert (await client.get("/admin/paket", headers=h_super)).status_code == 200


async def test_crud_paket_dan_perlindungan(client: AsyncClient, db_session: AsyncSession) -> None:
    await _paket_dan_fitur(db_session)
    sa, h = await _admin(db_session, "superadmin")

    buat = await client.post(
        "/admin/paket", headers=h, json={"nama": "Khusus Uji", "urutan": 5, "harga_bulanan": 75000, "maks_outlet": 3}
    )
    assert buat.status_code == 201, buat.text
    baru = buat.json()
    assert baru["harga_bulanan"] == 75000 and baru["maks_outlet"] == 3 and baru["jumlah_fitur"] == 0
    assert (await client.post("/admin/paket", headers=h, json={"nama": "khusus uji"})).status_code == 409

    ubah = await client.patch(f"/admin/paket/{baru['id']}", headers=h, json={"harga_bulanan": 60000, "maks_pengguna": 10})
    assert ubah.status_code == 200 and ubah.json()["harga_bulanan"] == 60000 and ubah.json()["maks_pengguna"] == 10
    assert (await client.patch(f"/admin/paket/{baru['id']}", headers=h, json={})).status_code == 422
    assert (await client.patch(f"/admin/paket/{baru['id']}", headers=h, json={"harga_bulanan": -1})).status_code == 422

    log = (await db_session.execute(select(AuditLog).where(AuditLog.aksi == "admin_ubah_paket"))).scalars().one()
    assert log.admin_id == sa.id and log.data_baru["harga_bulanan"] == 60000

    assert (await client.delete(f"/admin/paket/{baru['id']}", headers=h)).status_code == 204
    assert (await client.get(f"/admin/paket/{baru['id']}", headers=h)).status_code == 404


async def test_paket_terpakai_tidak_bisa_dihapus_dan_minimal_satu_aktif(client: AsyncClient, db_session: AsyncSession) -> None:
    gratis, penuh = await _paket_dan_fitur(db_session)
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    db_session.add(Langganan(toko_id=data.toko.id, paket_id=penuh.id, mulai=datetime.now(UTC), status="aktif"))
    await db_session.commit()
    _, h = await _admin(db_session, "superadmin")

    tolak = await client.delete(f"/admin/paket/{penuh.id}", headers=h)
    assert tolak.status_code == 409 and "Nonaktifkan" in tolak.json()["detail"]

    semua = (await client.get("/admin/paket", headers=h)).json()
    for p in semua[:-1]:
        assert (await client.patch(f"/admin/paket/{p['id']}", headers=h, json={"aktif": False})).status_code == 200
    terakhir = semua[-1]
    akhir = await client.patch(f"/admin/paket/{terakhir['id']}", headers=h, json={"aktif": False})
    assert akhir.status_code == 400 and "minimal satu paket aktif" in akhir.json()["detail"]


async def test_atur_fitur_paket_mengganti_seluruh_daftar(client: AsyncClient, db_session: AsyncSession) -> None:
    paket, _ = await _paket_dan_fitur(db_session)
    _, h = await _admin(db_session, "superadmin")
    u = f"/admin/paket/{paket.id}/fitur"

    hasil = await client.put(u, headers=h, json={"fitur": [{"kode": "uji_a"}, {"kode": "uji_b", "batas": 5}]})
    assert hasil.status_code == 200, hasil.text
    terbuka = {f["kode"]: f["batas"] for f in hasil.json()["fitur"] if f["terbuka"]}
    assert terbuka == {"uji_a": None, "uji_b": 5}

    hasil = await client.put(u, headers=h, json={"fitur": [{"kode": "uji_a"}]})
    assert {f["kode"] for f in hasil.json()["fitur"] if f["terbuka"]} == {"uji_a"}
    tersimpan = (await db_session.execute(select(PaketFitur).where(PaketFitur.paket_id == paket.id))).scalars().all()
    assert len(tersimpan) == 1

    asing = await client.put(u, headers=h, json={"fitur": [{"kode": "tidak_ada"}]})
    assert asing.status_code == 422
    log = (await db_session.execute(select(AuditLog).where(AuditLog.aksi == "admin_atur_fitur_paket"))).scalars().all()
    assert len(log) == 2 and log[-1].data_baru["dicabut"] == ["uji_b"]


async def test_daftar_dan_ubah_langganan(client: AsyncClient, db_session: AsyncSession) -> None:
    _, penuh = await _paket_dan_fitur(db_session)
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    langganan = Langganan(toko_id=data.toko.id, paket_id=penuh.id, mulai=datetime.now(UTC), status="aktif", jumlah_bayar=50000)
    db_session.add(langganan)
    await db_session.commit()
    _, h_baca = await _admin(db_session, "pembaca")
    _, h = await _admin(db_session, "superadmin")

    daftar = (await client.get("/admin/langganan", headers=h_baca, params={"status": "aktif"})).json()
    assert str(langganan.id) in [d["id"] for d in daftar if d["toko_id"] == str(data.toko.id)]
    per_toko = (await client.get("/admin/langganan", headers=h_baca, params={"toko_id": str(data.toko.id)})).json()
    assert {d["paket_nama"] for d in per_toko} >= {penuh.nama}

    baru = (datetime.now(UTC) + timedelta(days=45)).isoformat()
    assert (await client.patch(f"/admin/langganan/{langganan.id}", headers=h_baca, json={"berakhir": baru})).status_code == 403
    ubah = await client.patch(f"/admin/langganan/{langganan.id}", headers=h, json={"berakhir": baru})
    assert ubah.status_code == 200 and ubah.json()["berakhir"] is not None
    batal = await client.patch(f"/admin/langganan/{langganan.id}", headers=h, json={"status": "batal"})
    assert batal.json()["status"] == "batal"
    assert (await client.patch(f"/admin/langganan/{langganan.id}", headers=h, json={"status": "ngawur"})).status_code == 422
    assert (await client.patch(f"/admin/langganan/{langganan.id}", headers=h, json={})).status_code == 422
    assert (await client.patch(f"/admin/langganan/{uuid.uuid4()}", headers=h, json={"status": "batal"})).status_code == 404


async def test_daftar_pembayaran_dan_cek_status(client: AsyncClient, db_session: AsyncSession, monkeypatch) -> None:
    _, penuh = await _paket_dan_fitur(db_session)
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    p = PermintaanUpgrade(toko_id=data.toko.id, paket_tujuan_id=penuh.id, status="baru", jumlah_bayar=50000, metode_bayar="qris")
    db_session.add(p)
    await db_session.commit()
    _, h_dukung = await _admin(db_session, "dukungan")
    _, h = await _admin(db_session, "superadmin")

    daftar = (await client.get("/admin/pembayaran", headers=h_dukung, params={"status": "baru"})).json()
    assert daftar[0]["id"] == str(p.id) and daftar[0]["toko_nama"] == data.toko.nama and daftar[0]["metode_bayar"] == "qris"

    async def lunas(db, permintaan):
        permintaan.status = "selesai"
        return "selesai"

    monkeypatch.setattr("app.routers.admin_pembayaran.cek_status_dan_aktivasi", lunas)
    assert (await client.post(f"/admin/pembayaran/{p.id}/cek-status", headers=h_dukung)).status_code == 403
    hasil = await client.post(f"/admin/pembayaran/{p.id}/cek-status", headers=h)
    assert hasil.status_code == 200 and hasil.json()["status"] == "selesai"
    log = (await db_session.execute(select(AuditLog).where(AuditLog.aksi == "admin_cek_pembayaran"))).scalars().one()
    assert log.data_baru == {"sebelum": "baru", "sesudah": "selesai"}
    assert (await client.post(f"/admin/pembayaran/{uuid.uuid4()}/cek-status", headers=h)).status_code == 404


async def test_statistik_ringkasan_memuat_tren_pendapatan_dan_perhatian(client: AsyncClient, db_session: AsyncSession) -> None:
    _, penuh = await _paket_dan_fitur(db_session)
    a = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    b = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    a.toko.created_at = datetime.now(UTC) - timedelta(days=10)
    b.toko.status = "diblokir"
    b.toko.catatan_status = "Tunggakan"
    db_session.add_all(
        [
            PermintaanUpgrade(toko_id=a.toko.id, paket_tujuan_id=penuh.id, status="selesai", jumlah_bayar=50000),
            PermintaanUpgrade(toko_id=a.toko.id, paket_tujuan_id=penuh.id, status="baru", jumlah_bayar=50000),
        ]
    )
    await db_session.commit()
    _, h = await _admin(db_session, "pembaca")

    s = (await client.get("/admin/dashboard/statistik", headers=h)).json()
    assert len(s["usaha_per_bulan"]) == 12 and len(s["pendapatan_per_bulan"]) == 6
    assert sum(x["jumlah"] for x in s["usaha_per_bulan"]) >= 2
    assert s["pendapatan_total"] == 50000 and s["pendapatan_per_bulan"][-1]["jumlah"] == 50000
    assert s["pembayaran_menunggu"] == 1 and s["usaha_diblokir"] == 1
    alasan = {(x["alasan"], x["nama"]) for x in s["perhatian"]}
    assert ("diblokir", b.toko.nama) in alasan and ("bayar_menunggu", a.toko.nama) in alasan


async def test_audit_memuat_nama_admin_dan_usaha(client: AsyncClient, db_session: AsyncSession) -> None:
    data = await buat_toko_siap_pakai(db_session, nama_role="Owner")
    sa, h = await _admin(db_session, "superadmin")
    await client.post(f"/admin/usaha/{data.toko.id}/blokir", headers=h, json={"catatan": "Tunggakan"})

    audit = (await client.get("/admin/audit", headers=h, params={"aksi": "admin_blokir_usaha"})).json()
    assert audit[0]["admin_nama"] == "Superadmin" and audit[0]["toko_nama"] == data.toko.nama

    s = (await client.get("/admin/dashboard/statistik", headers=h)).json()
    assert s["aktivitas"][0]["aksi"] == "admin_blokir_usaha" and s["aktivitas"][0]["admin_nama"] == "Superadmin"
