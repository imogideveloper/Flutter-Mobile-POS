"""Laporan penjualan dari server membawa bagian yang dulu hanya ada di laporan lokal HP: penjualan per hari
(menurut jam HP, tz_menit), omzet per produk dan per kategori (bahan tren), serta omzet dan HPP per produk
(bahan "Untung per produk"). Permintaan pengguna 2026-12-01: laporan 30 hari harus selengkap 7 hari."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.produk import Kategori
from tests.conftest import buat_metode_bayar, buat_produk


async def _jual(client: AsyncClient, toko_a, produk, metode, *, qty: str, hpp: str, nomor: str, tanggal: datetime):
    total = Decimal(qty) * produk.harga_jual
    resp = await client.post(
        "/transaksi",
        headers=toko_a.headers,
        json={
            "outlet_id": str(toko_a.outlet.id),
            "nomor_struk": nomor,
            "tanggal": tanggal.isoformat(),
            "items": [
                {
                    "produk_id": str(produk.id),
                    "nama_produk": produk.nama,
                    "qty": qty,
                    "harga_satuan": str(produk.harga_jual),
                    "hpp_satuan": hpp,
                }
            ],
            "metode_bayar_id": str(metode.id),
            "total_bayar": str(total),
        },
    )
    assert resp.status_code == 201, resp.text


async def test_penjualan_harian_tren_dan_margin_ikut_dikirim(
    client: AsyncClient, db_session: AsyncSession, toko_a
) -> None:
    minuman = Kategori(toko_id=toko_a.toko.id, nama="Minuman")
    db_session.add(minuman)
    await db_session.commit()
    kopi = await buat_produk(db_session, toko_a.toko.id, nama="Kopi Susu", harga_jual=Decimal("18000"))
    kopi.kategori_id = minuman.id
    roti = await buat_produk(db_session, toko_a.toko.id, nama="Roti Bakar", harga_jual=Decimal("15000"))
    await db_session.commit()
    metode = await buat_metode_bayar(db_session, toko_a.toko.id)

    # 2026-11-29 18:30 UTC = 2026-11-30 01:30 WIB: menurut jam HP (UTC+7) ini hari 30, bukan 29.
    malam = datetime(2026, 11, 29, 18, 30, tzinfo=UTC)
    siang = datetime(2026, 11, 30, 5, 0, tzinfo=UTC)  # 30 Nov 12.00 WIB
    lusa = datetime(2026, 12, 1, 3, 0, tzinfo=UTC)  # 1 Des 10.00 WIB
    await _jual(client, toko_a, kopi, metode, qty="2", hpp="6000", nomor="OUT1-LL1", tanggal=malam)
    await _jual(client, toko_a, roti, metode, qty="1", hpp="5000", nomor="OUT1-LL2", tanggal=siang)
    await _jual(client, toko_a, kopi, metode, qty="1", hpp="6000", nomor="OUT1-LL3", tanggal=lusa)

    resp = await client.get(
        "/laporan/penjualan",
        headers=toko_a.headers,
        params={
            "dari": datetime(2026, 11, 28, tzinfo=UTC).isoformat(),
            "sampai": datetime(2026, 12, 2, tzinfo=UTC).isoformat(),
            "tz_menit": 420,
        },
    )
    assert resp.status_code == 200
    body = resp.json()

    harian = {h["tanggal"]: Decimal(h["total"]) for h in body["penjualan_harian"]}
    assert harian == {"2026-11-30": Decimal("51000"), "2026-12-01": Decimal("18000")}

    produk = {o["nama"]: Decimal(o["omzet"]) for o in body["omzet_produk"]}
    assert produk == {"Kopi Susu": Decimal("54000"), "Roti Bakar": Decimal("15000")}
    kategori = {o["nama"]: Decimal(o["omzet"]) for o in body["omzet_kategori"]}
    assert kategori == {"Minuman": Decimal("54000"), "Tanpa kategori": Decimal("15000")}

    margin = {m["nama_produk"]: m for m in body["margin_produk"]}
    assert Decimal(margin["Kopi Susu"]["qty"]) == 3
    assert Decimal(margin["Kopi Susu"]["omzet"]) == Decimal("54000")
    assert Decimal(margin["Kopi Susu"]["hpp"]) == Decimal("18000")
    assert Decimal(margin["Roti Bakar"]["hpp"]) == Decimal("5000")


async def test_tanpa_tz_menit_hari_menurut_utc(client: AsyncClient, db_session: AsyncSession, toko_a) -> None:
    """Klien lama yang tidak mengirim tz_menit tetap mendapat jawaban (hari menurut UTC)."""
    kopi = await buat_produk(db_session, toko_a.toko.id, nama="Kopi Susu", harga_jual=Decimal("18000"))
    metode = await buat_metode_bayar(db_session, toko_a.toko.id)
    malam = datetime(2026, 11, 29, 18, 30, tzinfo=UTC)
    await _jual(client, toko_a, kopi, metode, qty="1", hpp="0", nomor="OUT1-LL9", tanggal=malam)

    resp = await client.get(
        "/laporan/penjualan",
        headers=toko_a.headers,
        params={"dari": (malam - timedelta(days=1)).isoformat(), "sampai": (malam + timedelta(days=1)).isoformat()},
    )
    assert [h["tanggal"] for h in resp.json()["penjualan_harian"]] == ["2026-11-29"]


async def test_produk_ganti_nama_tetap_satu_baris_dengan_nama_terkini(
    client: AsyncClient, db_session: AsyncSession, toko_a
) -> None:
    """Keputusan pengguna 2026-12-01: laporan mengelompokkan per produk, memakai nama yang berlaku sekarang."""
    kopi = await buat_produk(db_session, toko_a.toko.id, nama="Kopi Susu", harga_jual=Decimal("18000"))
    metode = await buat_metode_bayar(db_session, toko_a.toko.id)
    sekarang = datetime.now(UTC)
    await _jual(client, toko_a, kopi, metode, qty="2", hpp="6000", nomor="OUT1-GN1", tanggal=sekarang)
    kopi.nama = "Kopi Susu Gula Aren"
    await db_session.commit()
    await _jual(client, toko_a, kopi, metode, qty="1", hpp="6000", nomor="OUT1-GN2", tanggal=sekarang)

    rentang = {"dari": (sekarang - timedelta(hours=1)).isoformat(), "sampai": (sekarang + timedelta(hours=1)).isoformat()}
    body = (await client.get("/laporan/penjualan", headers=toko_a.headers, params=rentang)).json()
    assert [o["nama"] for o in body["omzet_produk"]] == ["Kopi Susu Gula Aren"]
    assert Decimal(body["omzet_produk"][0]["omzet"]) == Decimal("54000")
    assert [m["nama_produk"] for m in body["margin_produk"]] == ["Kopi Susu Gula Aren"]
    assert Decimal(body["margin_produk"][0]["qty"]) == 3

    terlaris = (await client.get("/laporan/produk-terlaris", headers=toko_a.headers, params=rentang)).json()
    assert [t["nama_produk"] for t in terlaris] == ["Kopi Susu Gula Aren"]
    assert Decimal(terlaris[0]["qty"]) == 3
