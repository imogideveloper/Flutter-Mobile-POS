"""Satu harga langganan (keputusan lead lewat pengguna 2026-12-01): berlangganan = paket
tertinggi (semua fitur, outlet tanpa batas); langganan yang dibayar berlaku 1 bulan lalu
toko kembali ke Gratis."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.outlet import Langganan, Paket, PermintaanUpgrade
from app.services.fitur_service import has_fitur, paket_efektif, tambah_bulan
from app.services.outlet_service import pastikan_kuota_outlet
from app.services.xendit_service import _aktivasi_dari_permintaan


async def _paket(db: AsyncSession, nama: str) -> Paket:
    return (await db.execute(select(Paket).where(Paket.nama == nama))).scalar_one()


async def _langganan(db: AsyncSession, toko_id) -> Langganan:
    return (await db.execute(select(Langganan).where(Langganan.toko_id == toko_id))).scalar_one()


async def test_langganan_tingkat_yang_dinonaktifkan_mendapat_paket_tertinggi(db_session: AsyncSession, toko_a) -> None:
    pro = await _paket(db_session, "Pro")
    pro.aktif = False  # seperti migrasi 0036: tingkat tengah tidak dijual lagi
    lg = await _langganan(db_session, toko_a.toko.id)
    lg.paket_id = pro.id
    await db_session.commit()

    assert (await paket_efektif(db_session, toko_a.toko.id)).nama == "Bisnis"
    # Fitur tingkat tertinggi (tingkat 2) terbuka walau langganannya tercatat Pro.
    assert await has_fitur(db_session, toko_a.toko.id, "harga_grosir")


async def test_langganan_habis_kembali_ke_gratis(db_session: AsyncSession, toko_a) -> None:
    lg = await _langganan(db_session, toko_a.toko.id)
    lg.paket_id = (await _paket(db_session, "Bisnis")).id
    lg.berakhir = datetime.now(UTC) - timedelta(days=1)
    await db_session.commit()

    assert (await paket_efektif(db_session, toko_a.toko.id)).nama == "Gratis"
    assert not await has_fitur(db_session, toko_a.toko.id, "harga_grosir")


async def test_langganan_berbayar_outlet_tidak_dibatasi_jumlah_yang_dibayar(db_session: AsyncSession, toko_a) -> None:
    lg = await _langganan(db_session, toko_a.toko.id)
    lg.paket_id = (await _paket(db_session, "Bisnis")).id
    lg.jumlah_outlet = 1
    await db_session.commit()

    # Paket tertinggi tanpa maks_outlet: outlet ke-5 tetap boleh (satu harga untuk banyak outlet).
    await pastikan_kuota_outlet(db_session, toko_id=toko_a.toko.id, jumlah_sekarang=4)


async def _bayar(db: AsyncSession, toko_id, paket: Paket) -> Langganan:
    permintaan = PermintaanUpgrade(
        toko_id=toko_id, paket_tujuan_id=paket.id, jumlah_outlet=1, periode="bulanan", jumlah_bayar=50000
    )
    db.add(permintaan)
    await db.flush()
    await _aktivasi_dari_permintaan(db, permintaan)
    return (
        await db.execute(
            select(Langganan).where(Langganan.toko_id == toko_id, Langganan.status == "aktif")
        )
    ).scalar_one()


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


async def test_pembayaran_berlaku_satu_bulan_lalu_bisa_diperpanjang(db_session: AsyncSession, toko_a) -> None:
    bisnis = await _paket(db_session, "Bisnis")
    sebelum = datetime.now(UTC)
    pertama = await _bayar(db_session, toko_a.toko.id, bisnis)
    assert pertama.berakhir is not None, "dulu berakhir=None: sekali bayar berlaku selamanya"
    akhir1 = _utc(pertama.berakhir)
    assert tambah_bulan(sebelum, 1) - timedelta(minutes=1) <= akhir1 <= tambah_bulan(datetime.now(UTC), 1)

    # Perpanjang sebelum habis: disambung dari tanggal berakhir, sisa hari tidak hangus.
    kedua = await _bayar(db_session, toko_a.toko.id, bisnis)
    assert _utc(kedua.berakhir) == tambah_bulan(akhir1, 1)


async def test_label_paket_untuk_hp_tidak_menyebut_nama_tingkat(db_session: AsyncSession, toko_a) -> None:
    from app.services.fitur_service import label_paket_toko
    from app.services.platform_service import KUNCI_USIA_AKUN_BULAN, simpan_int

    assert await label_paket_toko(db_session, toko_a.toko.id) == "Gratis"

    # Trial saja (belum bayar) - trial yang menentukan label.
    await simpan_int(db_session, KUNCI_USIA_AKUN_BULAN, 4)
    assert await label_paket_toko(db_session, toko_a.toko.id) == "Free trial"

    # Bayar SAAT trial masih jalan - langganan berbayar menang (toko yang sudah
    # bayar tidak boleh kelihatan masih "Free trial" cuma karena trial belum habis).
    lg = await _langganan(db_session, toko_a.toko.id)
    lg.paket_id = (await _paket(db_session, "Bisnis")).id
    await db_session.commit()
    assert await label_paket_toko(db_session, toko_a.toko.id) == "Langganan"
