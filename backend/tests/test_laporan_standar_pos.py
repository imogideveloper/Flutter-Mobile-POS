"""Keputusan 2026-12-01 (standar POS):
- AT6b: diskon per item ikut baris Diskon; penjualan kotor = harga sebelum diskon apa pun.
- AT1: service charge terpisah dari penjualan bersih dan dari pajak; di neraca menjadi titipan karyawan
  sampai dibagikan lewat pengeluaran kategori bagi_service (bukan biaya)."""

from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.pengeluaran import Pengeluaran
from app.models.produk import Produk
from app.models.transaksi import ItemTransaksi, Transaksi, TransaksiPajak
from app.services.laba_rugi_service import laba_rugi
from app.services.laporan_service import ringkasan_penjualan
from tests.conftest import buat_toko_siap_pakai


async def _transaksi_uji(db: AsyncSession, toko) -> None:
    """2 x Rp18.000 = 36.000, diskon item 10% (3.600) -> 32.400; diskon transaksi 2.400 -> 30.000;
    service 5% 1.500; PB1 10% 3.150; total 34.650."""
    produk = Produk(toko_id=toko.toko.id, nama="Kopi Susu", harga_jual=Decimal("18000"), hpp=Decimal("7000"))
    db.add(produk)
    await db.flush()
    t = Transaksi(
        toko_id=toko.toko.id,
        outlet_id=toko.outlet.id,
        pengguna_id=toko.pengguna.id,
        nomor_struk="STD-1",
        tanggal=datetime.now(UTC),
        subtotal=Decimal("32400"),
        total_diskon=Decimal("2400"),
        total_pajak=Decimal("4650"),
        pembulatan=Decimal("0"),
        total=Decimal("34650"),
        total_bayar=Decimal("34650"),
    )
    db.add(t)
    await db.flush()
    db.add(
        ItemTransaksi(
            transaksi_id=t.id,
            produk_id=produk.id,
            nama_produk="Kopi Susu",
            qty=Decimal("2"),
            harga_satuan=Decimal("18000"),
            hpp_satuan=Decimal("7000"),
            diskon=Decimal("3600"),
            subtotal=Decimal("32400"),
        )
    )
    db.add(TransaksiPajak(transaksi_id=t.id, nama="Service", persen=Decimal("5"), jumlah=Decimal("1500")))
    db.add(TransaksiPajak(transaksi_id=t.id, nama="PB1", persen=Decimal("10"), jumlah=Decimal("3150")))
    await db.commit()


def _rentang() -> tuple[datetime, datetime]:
    sekarang = datetime.now(UTC)
    return sekarang - timedelta(days=1), sekarang + timedelta(days=1)


async def test_laba_rugi_dan_laporan_penjualan_memakai_rincian_standar(db_session: AsyncSession) -> None:
    toko = await buat_toko_siap_pakai(db_session, nama_paket="Bisnis")
    await _transaksi_uji(db_session, toko)
    dari, sampai = _rentang()

    lr = await laba_rugi(db_session, toko_id=toko.toko.id, outlet_id=None, dari=dari, sampai=sampai)
    assert lr.penjualan_kotor == Decimal("36000.00"), "sebelum diskon item (dulu 32.400)"
    assert lr.diskon == Decimal("6000.00"), "diskon item 3.600 + diskon transaksi 2.400 (dulu 2.400)"
    assert lr.penjualan_bersih == Decimal("30000.00")
    assert lr.service_charge == Decimal("1500")
    assert lr.pajak_dipungut == Decimal("3150"), "hanya PB1/PPN (dulu termasuk service)"

    r = await ringkasan_penjualan(db_session, toko_id=toko.toko.id, outlet_id=None, dari=dari, sampai=sampai)
    assert r.penjualan_kotor == lr.penjualan_kotor and r.diskon == lr.diskon, "laporan sinkron dengan Laba rugi"
    assert r.penjualan_bersih == Decimal("30000.00")
    assert r.service_charge == Decimal("1500.00")
    assert r.pajak == Decimal("3150.00")
    assert r.penjualan_bersih + r.service_charge + r.pajak == r.total_penerimaan


async def test_bagi_service_bukan_biaya_dan_neraca_mencatat_titipan(client, db_session: AsyncSession) -> None:
    toko = await buat_toko_siap_pakai(db_session, nama_paket="Bisnis")
    await _transaksi_uji(db_session, toko)
    db_session.add(
        Pengeluaran(
            toko_id=toko.toko.id, tanggal=date.today(), kategori="bagi_service", jumlah=Decimal("1000"), catatan="uji"
        )
    )
    await db_session.commit()
    dari, sampai = _rentang()

    lr = await laba_rugi(db_session, toko_id=toko.toko.id, outlet_id=None, dari=dari, sampai=sampai)
    assert lr.total_biaya_operasional == Decimal("0"), "pembagian service ke karyawan bukan biaya"
    assert lr.service_charge_dibagikan == Decimal("1000")

    hari = date.today().isoformat()
    resp = await client.get(f"/laporan-keuangan?dari={hari}&sampai={hari}", headers=toko.headers)
    assert resp.status_code == 200, resp.text
    kewajiban = {b["kode_akun"]: Decimal(b["jumlah"]) for b in resp.json()["posisi"]["kewajiban"]}
    assert kewajiban["2-1500"] == Decimal("500"), "service 1.500 dipungut - 1.000 dibagikan"
