import uuid
from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class JamRamaiOut(BaseModel):
    jam: int
    total: Decimal


class PenjualanHarianOut(BaseModel):
    # Hari menurut jam HP (query tz_menit), sama dengan batas periode laporan di HP.
    tanggal: date
    total: Decimal


class OmzetItemOut(BaseModel):
    nama: str
    omzet: Decimal


class MarginProdukOut(BaseModel):
    nama_produk: str
    qty: Decimal
    omzet: Decimal
    hpp: Decimal


class MetodeBayarPersenOut(BaseModel):
    metode_bayar_id: uuid.UUID
    nama: str
    total: Decimal
    persen: Decimal


class RingkasanPenjualanOut(BaseModel):
    # AT1: penjualan_bersih = tanpa pajak, service, dan pembulatan, setelah refund. Pajak/service dan total
    # penerimaan (semua uang dari pelanggan, setelah refund) dikirim terpisah.
    penjualan_bersih: Decimal
    pajak_service: Decimal = Decimal("0")
    # AT1 + AT6b (keputusan 2026-12-01): rincian standar POS. Penjualan kotor (sebelum diskon) - diskon =
    # penjualan bersih; service charge (titipan karyawan) dan pajak terpisah; jumlahnya + pembulatan =
    # total penerimaan. pajak_service = service_charge + pajak (tetap dikirim untuk aplikasi lama).
    penjualan_kotor: Decimal = Decimal("0")
    diskon: Decimal = Decimal("0")
    service_charge: Decimal = Decimal("0")
    pajak: Decimal = Decimal("0")
    total_penerimaan: Decimal = Decimal("0")
    # Kas diterima (tahap 3b-1) - uang yang BENAR2 masuk selama periode ini
    # (Pembayaran.dibayar_pada di rentang [dari, sampai)), BEDA dari
    # penjualan_bersih yang menghitung NILAI TRANSAKSI yang terjadi di
    # periode ini (termasuk kasbon yang belum/baru sebagian dibayar).
    # Keduanya sengaja bisa berbeda - itu intinya laporan ini.
    kas_diterima: Decimal
    laba_kotor: Decimal
    jumlah_transaksi: int
    rata_rata: Decimal
    jam_ramai: list[JamRamaiOut]
    metode_bayar: list[MetodeBayarPersenOut]
    # Bagian yang dulu hanya ada di laporan lokal HP (grafik per hari, tren per produk/kategori, untung per
    # produk), supaya laporan periode lama dari server sama lengkapnya (permintaan pengguna 2026-12-01).
    penjualan_harian: list[PenjualanHarianOut] = []
    omzet_produk: list[OmzetItemOut] = []
    omzet_kategori: list[OmzetItemOut] = []
    margin_produk: list[MarginProdukOut] = []


class ProdukTerlarisOut(BaseModel):
    produk_id: uuid.UUID
    nama_produk: str
    qty: Decimal
    total: Decimal


class PiutangPelangganOut(BaseModel):
    pelanggan_id: uuid.UUID
    nama_pelanggan: str
    total_utang: Decimal
    jumlah_transaksi: int
    jatuh_tempo_terdekat: date | None
    lewat_jatuh_tempo: bool
    # Umur piutang (hari sejak jatuh_tempo TERDEKAT, 0 kalau belum lewat) -
    # dikelompokkan sesuai aturan #6: 0-30 / 31-60 / >60 hari.
    umur_hari: int


class LaporanPiutangOut(BaseModel):
    total_piutang: Decimal
    jumlah_pelanggan: int
    jumlah_lewat_jatuh_tempo: int
    pelanggan: list[PiutangPelangganOut]


class LaporanShiftOut(BaseModel):
    shift_id: uuid.UUID
    status: str
    modal_awal: Decimal
    kas_seharusnya: Decimal | None
    kas_aktual: Decimal | None
    selisih: Decimal | None
    jumlah_transaksi: int
    penjualan_bersih: Decimal
    metode_bayar: list[MetodeBayarPersenOut]


class BiayaKategoriOut(BaseModel):
    kategori: str
    total: Decimal


class LabaRugiOut(BaseModel):
    """Laporan laba rugi sederhana (IMOGI no. 69). Pajak/service yang dipungut bukan pendapatan,
    jadi tidak masuk hitungan. `belanja_bahan` ditampilkan terpisah dan TIDAK dikurangkan lagi,
    karena nilai bahan yang terjual sudah ada di HPP (hindari hitung dua kali)."""

    penjualan_kotor: Decimal
    diskon: Decimal
    penjualan_bersih: Decimal
    hpp: Decimal
    laba_kotor: Decimal
    biaya_operasional: list[BiayaKategoriOut]
    total_biaya_operasional: Decimal
    laba_bersih: Decimal
    belanja_bahan: Decimal
    pajak_dipungut: Decimal  # PB1/PPN saja (sejak 2026-12-01; dulu termasuk service charge)
    # AT1 (keputusan 2026-12-01): service charge = titipan untuk karyawan, bukan pendapatan dan bukan pajak.
    service_charge: Decimal = Decimal("0")
    service_charge_dibagikan: Decimal = Decimal("0")
    jumlah_transaksi: int


class RekapPajakBarisOut(BaseModel):
    nama: str
    tipe: str  # "pajak" | "service"
    persen: Decimal
    jumlah_transaksi: int
    total: Decimal


class RekapPajakOut(BaseModel):
    """Rekap pajak yang dipungut dari transaksi selesai (IMOGI no. 73). Hanya rekap, bukan
    pelaporan SPT/PPN."""

    baris: list[RekapPajakBarisOut]
    total_pajak: Decimal
    total_service: Decimal
    jumlah_transaksi: int


class PphFinalBulanOut(BaseModel):
    bulan: str  # "2026-11"
    omzet: Decimal
    pph: Decimal


class PphFinalOut(BaseModel):
    """Estimasi PPh Final UMKM (IMOGI no. 70): tarif x peredaran bruto. Hanya estimasi untuk
    dasar pencatatan; ambang bebas pajak dan status wajib pajak tidak dihitung."""

    tarif_persen: Decimal
    omzet: Decimal
    pph_terutang: Decimal
    per_bulan: list[PphFinalBulanOut]


class LabaRugiOutletOut(BaseModel):
    outlet_id: uuid.UUID
    outlet_nama: str
    laporan: LabaRugiOut


class LabaRugiKonsolidasiOut(BaseModel):
    """Laba rugi seluruh outlet (IMOGI no. 84): satu laporan per outlet aktif plus total toko. Total toko
    juga memuat biaya yang dicatat tanpa outlet (`biaya_tanpa_outlet`, sudah termasuk di total biaya
    operasional total), jadi laba bersih total = jumlah laba bersih outlet dikurangi biaya itu."""

    per_outlet: list[LabaRugiOutletOut]
    total: LabaRugiOut
    biaya_tanpa_outlet: Decimal
