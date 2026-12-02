"""Shift yang dibuat dan ditutup di HP ikut terkirim, dan transaksinya diterima walau shift sudah tutup."""

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transaksi import Shift, Transaksi
from tests.conftest import buat_metode_bayar, buat_perangkat, buat_produk


async def test_shift_tutup_dan_transaksinya_diterima_serta_kas_dihitung_ulang(
    client: AsyncClient, db_session: AsyncSession, toko_a
) -> None:
    produk = await buat_produk(db_session, toko_a.toko.id)
    metode = await buat_metode_bayar(db_session, toko_a.toko.id)
    perangkat = await buat_perangkat(db_session, toko_a.toko.id, toko_a.outlet.id)
    shift_id, transaksi_id = str(uuid.uuid4()), str(uuid.uuid4())
    sekarang = datetime.now(UTC).isoformat()

    resp = await client.post(
        "/sync/push",
        headers=toko_a.headers,
        json={
            "perangkat_id": str(perangkat.id),
            "shift": [
                {
                    "id": shift_id,
                    "outlet_id": str(toko_a.outlet.id),
                    "dibuka_pada": sekarang,
                    "ditutup_pada": sekarang,
                    "modal_awal": "100000",
                    "kas_aktual": "115000",
                    "status": "tutup",
                }
            ],
            "transaksi": [
                {
                    "id": transaksi_id,
                    "outlet_id": str(toko_a.outlet.id),
                    "shift_id": shift_id,
                    "nomor_struk": "OUT1-SHIFT-0001",
                    "tanggal": sekarang,
                    "items": [
                        {"produk_id": str(produk.id), "nama_produk": produk.nama, "qty": "1", "harga_satuan": "15000"}
                    ],
                    "metode_bayar_id": str(metode.id),
                    "total_bayar": "15000",
                }
            ],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["shift"][0]["status"] == "diterima"
    assert body["transaksi"][0]["status"] == "diterima", body["transaksi"][0]

    shift = (await db_session.execute(select(Shift).where(Shift.id == uuid.UUID(shift_id)))).scalar_one()
    await db_session.refresh(shift)
    assert shift.status == "tutup"
    assert shift.kas_seharusnya == Decimal("115000"), "modal 100.000 + penjualan tunai 15.000, dihitung SETELAH transaksi masuk"
    assert shift.selisih == Decimal("0")
    assert (await db_session.execute(select(Transaksi).where(Transaksi.id == uuid.UUID(transaksi_id)))).scalar_one()


async def test_push_offline_dengan_pelanggan_yang_tidak_ada_di_server_tetap_diterima(
    client: AsyncClient, db_session: AsyncSession, toko_a
) -> None:
    produk = await buat_produk(db_session, toko_a.toko.id)
    metode = await buat_metode_bayar(db_session, toko_a.toko.id)
    perangkat = await buat_perangkat(db_session, toko_a.toko.id, toko_a.outlet.id)
    transaksi_id = str(uuid.uuid4())

    resp = await client.post(
        "/sync/push",
        headers=toko_a.headers,
        json={
            "perangkat_id": str(perangkat.id),
            "transaksi": [
                {
                    "id": transaksi_id,
                    "outlet_id": str(toko_a.outlet.id),
                    "pelanggan_id": str(uuid.uuid4()),
                    "nomor_struk": "OUT1-PLG-0001",
                    "tanggal": datetime.now(UTC).isoformat(),
                    "items": [
                        {"produk_id": str(produk.id), "nama_produk": produk.nama, "qty": "1", "harga_satuan": "15000"}
                    ],
                    "metode_bayar_id": str(metode.id),
                    "total_bayar": "15000",
                }
            ],
        },
    )
    assert resp.json()["transaksi"][0]["status"] == "diterima"
    row = (await db_session.execute(select(Transaksi).where(Transaksi.id == uuid.UUID(transaksi_id)))).scalar_one()
    assert row.pelanggan_id is None


async def test_penutup_shift_milik_orang_lain_dicatat_beserta_penyetuju_dan_audit(
    client: AsyncClient, db_session: AsyncSession, toko_a, toko_b
) -> None:
    """AT28 (standar POS 2026-12-01): shift dibuka Kasir, ditutup kasir lain dengan PIN Owner."""
    from app.models.akun import Pengguna
    from app.models.audit import AuditLog

    kasir = Pengguna(toko_id=toko_a.toko.id, role_id=toko_a.role.id, nama="Kasir Pagi", no_hp="081200000011")
    kasir2 = Pengguna(toko_id=toko_a.toko.id, role_id=toko_a.role.id, nama="Kasir Sore", no_hp="081200000012")
    db_session.add_all([kasir, kasir2])
    await db_session.commit()
    perangkat = await buat_perangkat(db_session, toko_a.toko.id, toko_a.outlet.id)
    shift_id = str(uuid.uuid4())
    sekarang = datetime.now(UTC).isoformat()

    resp = await client.post(
        "/sync/push",
        headers=toko_a.headers,
        json={
            "perangkat_id": str(perangkat.id),
            "shift": [
                {
                    "id": shift_id,
                    "outlet_id": str(toko_a.outlet.id),
                    "dibuka_pada": sekarang,
                    "ditutup_pada": sekarang,
                    "modal_awal": "0",
                    "kas_aktual": "0",
                    "status": "tutup",
                    "pengguna_id": str(kasir.id),
                    "ditutup_oleh": str(kasir2.id),
                    "ditutup_disetujui_oleh": str(toko_a.pengguna.id),
                }
            ],
        },
    )
    assert resp.json()["shift"][0]["status"] == "diterima"
    shift = (await db_session.execute(select(Shift).where(Shift.id == uuid.UUID(shift_id)))).scalar_one()
    await db_session.refresh(shift)
    assert shift.pengguna_id == kasir.id
    assert shift.ditutup_oleh == kasir2.id
    assert shift.ditutup_disetujui_oleh == toko_a.pengguna.id
    audit = (
        await db_session.execute(select(AuditLog).where(AuditLog.aksi == "tutup_shift_orang_lain"))
    ).scalar_one()
    assert audit.record_id == shift.id

    # Id pengguna toko lain tidak disimpan.
    shift2 = str(uuid.uuid4())
    await client.post(
        "/sync/push",
        headers=toko_a.headers,
        json={
            "perangkat_id": str(perangkat.id),
            "shift": [
                {
                    "id": shift2,
                    "outlet_id": str(toko_a.outlet.id),
                    "dibuka_pada": sekarang,
                    "ditutup_pada": sekarang,
                    "status": "tutup",
                    "kas_aktual": "0",
                    "ditutup_oleh": str(toko_b.pengguna.id),
                }
            ],
        },
    )
    s2 = (await db_session.execute(select(Shift).where(Shift.id == uuid.UUID(shift2)))).scalar_one()
    await db_session.refresh(s2)
    assert s2.ditutup_oleh is None
