"""Dashboard Administrator Imogi: ringkasan usaha terdaftar, paket, trial,
pengguna, dan pelacakan status pengembangan fitur - dengan filter jenis
usaha F&B (kode 3 huruf, lihat core/jenis_usaha.py). Hanya admin (login
admin atau API key)."""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import butuh_izin_admin
from app.core.izin_admin import IZIN_USAHA_LIHAT
from app.core.db import get_db
from app.core.jenis_usaha import JENIS_USAHA_FNB
from app.models.akun import Pengguna
from app.models.fitur import Fitur, FiturKebutuhan
from app.models.outlet import Outlet, Paket, Perangkat, Toko
from app.services.fitur_service import langganan_aktif_toko, paket_efektif, trial_toko
from app.services.platform_service import (
    DEFAULT_TRIAL_NOTIFIKASI_HARI,
    KUNCI_TRIAL_NOTIFIKASI_HARI,
    ambil_int,
)

router = APIRouter(prefix="/admin/dashboard", tags=["admin"], dependencies=[Depends(butuh_izin_admin(IZIN_USAHA_LIHAT))])


def _cek_jenis(jenis_usaha: str | None) -> str | None:
    if jenis_usaha is None or jenis_usaha == "":
        return None
    kode = jenis_usaha.strip().upper()
    if kode not in JENIS_USAHA_FNB:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Jenis usaha tidak dikenal: {jenis_usaha}")
    return kode


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


class ItemJumlah(BaseModel):
    kode: str
    nama: str
    jumlah: int


class RingkasanFitur(BaseModel):
    sudah: int
    sedang: int
    belum: int
    tidak_relevan: int
    uji_hp: int
    total: int


class RingkasanTrial(BaseModel):
    aktif_diatur: bool
    durasi_bulan: int
    usaha_dalam_trial: int
    usaha_trial_berakhir: int
    usaha_hampir_berakhir: int
    batas_notifikasi_hari: int


class RingkasanOut(BaseModel):
    jenis_usaha: str | None
    total_usaha: int
    usaha_baru_30_hari: int
    total_pengguna: int
    per_paket: list[ItemJumlah]
    per_jenis_usaha: list[ItemJumlah]
    trial: RingkasanTrial
    fitur: RingkasanFitur


class UsahaOut(BaseModel):
    id: str
    nama: str
    jenis_usaha: str | None
    jenis_usaha_nama: str | None
    pemilik_nama: str | None
    email: str | None
    no_hp: str | None
    terdaftar: datetime
    usia_hari: int
    paket: str
    paket_langganan: str
    status_langganan: str
    trial_aktif: bool | None
    trial_berakhir: datetime | None
    trial_hari_tersisa: int | None
    jumlah_pengguna: int
    jumlah_outlet: int
    terakhir_sync: datetime | None
    status: str = "aktif"


class FiturOut(BaseModel):
    nomor: int
    kode: str
    nama: str
    modul: str
    paket_minimal: int
    status: str  # status efektif utk filter (tidak_relevan bila 'na' di jenis usaha terpilih)
    status_dev: str
    kebutuhan: str | None  # inti|opsional|na bila ada filter jenis usaha
    uji_hp: bool
    catatan: str | None


async def _toko_terfilter(db: AsyncSession, jenis: str | None) -> list[Toko]:
    q = select(Toko).where(Toko.deleted_at.is_(None))
    if jenis is not None:
        q = q.where(Toko.jenis_usaha == jenis)
    return list((await db.execute(q.order_by(Toko.created_at.desc()))).scalars().all())


async def _jumlah_pengguna(db: AsyncSession, toko_id) -> int:
    return (
        await db.execute(
            select(func.count())
            .select_from(Pengguna)
            .where(Pengguna.toko_id == toko_id, Pengguna.deleted_at.is_(None), Pengguna.aktif.is_(True))
        )
    ).scalar_one()


async def _fitur_efektif(db: AsyncSession, jenis: str | None) -> list[FiturOut]:
    fitur_rows = (
        await db.execute(select(Fitur).where(Fitur.nomor_imogi.is_not(None)).order_by(Fitur.nomor_imogi))
    ).scalars().all()
    kebutuhan: dict = {}
    if jenis is not None:
        kebutuhan = {
            r.fitur_id: r.kebutuhan
            for r in (
                await db.execute(select(FiturKebutuhan).where(FiturKebutuhan.jenis_usaha == jenis))
            ).scalars().all()
        }
    hasil: list[FiturOut] = []
    for f in fitur_rows:
        butuh = kebutuhan.get(f.id) if jenis is not None else None
        efektif = "tidak_relevan" if butuh == "na" else f.status_dev
        hasil.append(
            FiturOut(
                nomor=f.nomor_imogi,
                kode=f.kode,
                nama=f.nama,
                modul=f.modul,
                paket_minimal=f.tingkat,
                status=efektif,
                status_dev=f.status_dev,
                kebutuhan=butuh,
                uji_hp=f.uji_hp,
                catatan=f.catatan_dev,
            )
        )
    return hasil


@router.get("/jenis-usaha", response_model=list[ItemJumlah])
async def daftar_jenis_usaha() -> list[ItemJumlah]:
    """Tujuh jenis usaha F&B untuk filter dashboard (jumlah = 0, hanya pilihan)."""
    return [ItemJumlah(kode=k, nama=n, jumlah=0) for k, n in JENIS_USAHA_FNB.items()]


@router.get("/fitur", response_model=list[FiturOut])
async def daftar_fitur(
    jenis_usaha: str | None = Query(default=None), db: AsyncSession = Depends(get_db)
) -> list[FiturOut]:
    return await _fitur_efektif(db, _cek_jenis(jenis_usaha))


@router.get("/usaha", response_model=list[UsahaOut])
async def daftar_usaha(
    jenis_usaha: str | None = Query(default=None),
    q: str | None = Query(default=None, description="cari nama usaha/pemilik/email"),
    db: AsyncSession = Depends(get_db),
) -> list[UsahaOut]:
    jenis = _cek_jenis(jenis_usaha)
    sekarang = datetime.now(UTC)
    hasil: list[UsahaOut] = []
    for toko in await _toko_terfilter(db, jenis):
        if q:
            kunci = q.strip().lower()
            if not any(kunci in (v or "").lower() for v in (toko.nama, toko.pemilik_nama, toko.email)):
                continue
        efektif = await paket_efektif(db, toko.id)
        langganan = await langganan_aktif_toko(db, toko.id)
        paket_langganan = await db.get(Paket, langganan.paket_id) if langganan else None
        trial = await trial_toko(db, toko.id)
        jumlah_outlet = (
            await db.execute(select(func.count()).select_from(Outlet).where(Outlet.toko_id == toko.id))
        ).scalar_one()
        terakhir_sync = (
            await db.execute(select(func.max(Perangkat.terakhir_sync)).where(Perangkat.toko_id == toko.id))
        ).scalar_one()
        hasil.append(
            UsahaOut(
                id=str(toko.id),
                nama=toko.nama,
                jenis_usaha=toko.jenis_usaha,
                jenis_usaha_nama=JENIS_USAHA_FNB.get(toko.jenis_usaha or ""),
                pemilik_nama=toko.pemilik_nama,
                email=toko.email,
                no_hp=toko.no_hp,
                terdaftar=toko.created_at,
                usia_hari=max(0, (sekarang - _utc(toko.created_at)).days),
                paket=efektif.nama,
                paket_langganan=paket_langganan.nama if paket_langganan else "Gratis",
                status_langganan=langganan.status if langganan else "gratis",
                trial_aktif=trial.aktif if trial else None,
                trial_berakhir=trial.berakhir if trial else None,
                trial_hari_tersisa=trial.hari_tersisa if trial else None,
                jumlah_pengguna=await _jumlah_pengguna(db, toko.id),
                jumlah_outlet=jumlah_outlet,
                terakhir_sync=terakhir_sync,
                status=toko.status,
            )
        )
    return hasil


@router.get("/ringkasan", response_model=RingkasanOut)
async def ringkasan(
    jenis_usaha: str | None = Query(default=None), db: AsyncSession = Depends(get_db)
) -> RingkasanOut:
    jenis = _cek_jenis(jenis_usaha)
    sekarang = datetime.now(UTC)
    batas_notif = await ambil_int(db, KUNCI_TRIAL_NOTIFIKASI_HARI, DEFAULT_TRIAL_NOTIFIKASI_HARI)
    toko_list = await _toko_terfilter(db, jenis)

    per_paket: dict[str, int] = {}
    per_jenis: dict[str, int] = {}
    dalam_trial = berakhir = hampir = 0
    durasi = 0
    pengguna_total = 0
    for toko in toko_list:
        efektif = await paket_efektif(db, toko.id)
        per_paket[efektif.nama] = per_paket.get(efektif.nama, 0) + 1
        kode_jenis = toko.jenis_usaha or "-"
        per_jenis[kode_jenis] = per_jenis.get(kode_jenis, 0) + 1
        trial = await trial_toko(db, toko.id)
        if trial is not None:
            durasi = trial.durasi_bulan
            if trial.aktif:
                dalam_trial += 1
                if trial.hari_tersisa <= batas_notif:
                    hampir += 1
            else:
                berakhir += 1
        pengguna_total += await _jumlah_pengguna(db, toko.id)

    baru = sum(1 for t in toko_list if _utc(t.created_at) >= sekarang - timedelta(days=30))
    fitur = await _fitur_efektif(db, jenis)
    hitung = {s: sum(1 for f in fitur if f.status == s) for s in ("sudah", "sedang", "belum", "tidak_relevan")}

    return RingkasanOut(
        jenis_usaha=jenis,
        total_usaha=len(toko_list),
        usaha_baru_30_hari=baru,
        total_pengguna=pengguna_total,
        per_paket=[ItemJumlah(kode=n, nama=n, jumlah=j) for n, j in sorted(per_paket.items())],
        per_jenis_usaha=[
            ItemJumlah(kode=k, nama=JENIS_USAHA_FNB.get(k, k), jumlah=j) for k, j in sorted(per_jenis.items())
        ],
        trial=RingkasanTrial(
            aktif_diatur=durasi > 0,
            durasi_bulan=durasi,
            usaha_dalam_trial=dalam_trial,
            usaha_trial_berakhir=berakhir,
            usaha_hampir_berakhir=hampir,
            batas_notifikasi_hari=batas_notif,
        ),
        fitur=RingkasanFitur(**hitung, uji_hp=sum(1 for f in fitur if f.uji_hp), total=len(fitur)),
    )


# ---- Statistik untuk halaman Ringkasan: tren, pendapatan, perhatian, aktivitas ----

from app.models.audit import AuditLog  # noqa: E402
from app.models.outlet import PermintaanUpgrade  # noqa: E402
from app.models.platform import AkunAdmin  # noqa: E402


class BulanJumlah(BaseModel):
    bulan: str  # "2026-12"
    jumlah: float


class UsahaPerhatian(BaseModel):
    id: str
    nama: str
    alasan: str  # trial_berakhir | belum_sinkron | lama_tidak_sinkron | bayar_menunggu | diblokir
    keterangan: str


class AktivitasAdmin(BaseModel):
    waktu: datetime
    admin_nama: str | None
    aksi: str
    toko_id: str | None
    toko_nama: str | None


class StatistikOut(BaseModel):
    usaha_per_bulan: list[BulanJumlah]
    pendapatan_per_bulan: list[BulanJumlah]
    pendapatan_total: float
    pembayaran_menunggu: int
    usaha_diblokir: int
    perhatian: list[UsahaPerhatian]
    aktivitas: list[AktivitasAdmin]


def _daftar_bulan(n: int) -> list[str]:
    sekarang = datetime.now(UTC)
    tahun, bulan = sekarang.year, sekarang.month
    hasil: list[str] = []
    for _ in range(n):
        hasil.append(f"{tahun:04d}-{bulan:02d}")
        bulan -= 1
        if bulan == 0:
            bulan, tahun = 12, tahun - 1
    return list(reversed(hasil))


def _kunci_bulan(waktu: datetime) -> str:
    return f"{waktu.year:04d}-{waktu.month:02d}"


@router.get("/statistik", response_model=StatistikOut)
async def statistik(db: AsyncSession = Depends(get_db)) -> StatistikOut:
    sekarang = datetime.now(UTC)
    bulan12 = _daftar_bulan(12)
    bulan6 = bulan12[-6:]

    toko_semua = list((await db.execute(select(Toko).where(Toko.deleted_at.is_(None)))).scalars().all())
    per_bulan = {b: 0.0 for b in bulan12}
    for t in toko_semua:
        k = _kunci_bulan(t.created_at)
        if k in per_bulan:
            per_bulan[k] += 1

    lunas = (
        await db.execute(select(PermintaanUpgrade.jumlah_bayar, PermintaanUpgrade.updated_at).where(PermintaanUpgrade.status == "selesai"))
    ).all()
    pendapatan = {b: 0.0 for b in bulan6}
    total = 0.0
    for jumlah, waktu in lunas:
        total += float(jumlah or 0)
        k = _kunci_bulan(waktu)
        if k in pendapatan:
            pendapatan[k] += float(jumlah or 0)

    menunggu = (
        await db.execute(
            select(PermintaanUpgrade, Toko.nama)
            .join(Toko, Toko.id == PermintaanUpgrade.toko_id)
            .where(PermintaanUpgrade.status == "baru")
            .order_by(PermintaanUpgrade.created_at.desc())
        )
    ).all()

    perhatian: list[UsahaPerhatian] = []
    batas_notif = await ambil_int(db, KUNCI_TRIAL_NOTIFIKASI_HARI, DEFAULT_TRIAL_NOTIFIKASI_HARI)
    sinkron_terakhir = dict(
        (await db.execute(select(Perangkat.toko_id, func.max(Perangkat.terakhir_sync)).group_by(Perangkat.toko_id))).all()
    )
    diblokir = [t for t in toko_semua if t.status == "diblokir"]
    for t in diblokir[:3]:
        perhatian.append(UsahaPerhatian(id=str(t.id), nama=t.nama, alasan="diblokir", keterangan=t.catatan_status or "Diblokir"))
    for p, nama in menunggu[:3]:
        perhatian.append(
            UsahaPerhatian(id=str(p.toko_id), nama=nama, alasan="bayar_menunggu", keterangan="Pembayaran paket belum selesai")
        )
    for t in toko_semua:
        if t.status == "diblokir":
            continue
        trial = await trial_toko(db, t.id)
        if trial is not None and trial.aktif and trial.hari_tersisa <= batas_notif:
            perhatian.append(
                UsahaPerhatian(id=str(t.id), nama=t.nama, alasan="trial_berakhir", keterangan=f"Trial berakhir {trial.hari_tersisa} hari lagi")
            )
            continue
        usia = (sekarang - (t.created_at if t.created_at.tzinfo else t.created_at.replace(tzinfo=UTC))).days
        terakhir = sinkron_terakhir.get(t.id)
        if terakhir is None and usia >= 3:
            perhatian.append(UsahaPerhatian(id=str(t.id), nama=t.nama, alasan="belum_sinkron", keterangan=f"Belum pernah sinkron ({usia} hari)"))
        elif terakhir is not None:
            tersisa = (sekarang - (terakhir if terakhir.tzinfo else terakhir.replace(tzinfo=UTC))).days
            if tersisa >= 14:
                perhatian.append(
                    UsahaPerhatian(id=str(t.id), nama=t.nama, alasan="lama_tidak_sinkron", keterangan=f"Tidak sinkron {tersisa} hari")
                )

    aktivitas = (
        await db.execute(
            select(AuditLog.created_at, AkunAdmin.nama, AuditLog.aksi, AuditLog.toko_id, Toko.nama)
            .join(AkunAdmin, AkunAdmin.id == AuditLog.admin_id, isouter=True)
            .join(Toko, Toko.id == AuditLog.toko_id, isouter=True)
            .where(AuditLog.aksi.like("admin_%"))
            .order_by(AuditLog.created_at.desc())
            .limit(8)
        )
    ).all()

    return StatistikOut(
        usaha_per_bulan=[BulanJumlah(bulan=b, jumlah=v) for b, v in per_bulan.items()],
        pendapatan_per_bulan=[BulanJumlah(bulan=b, jumlah=v) for b, v in pendapatan.items()],
        pendapatan_total=total,
        pembayaran_menunggu=len(menunggu),
        usaha_diblokir=len(diblokir),
        perhatian=perhatian[:8],
        aktivitas=[
            AktivitasAdmin(waktu=w, admin_nama=an, aksi=a, toko_id=str(tid) if tid else None, toko_nama=tn)
            for w, an, a, tid, tn in aktivitas
        ],
    )


# ---- Kesehatan sinkron: perangkat yang lama tidak mengirim data ke server ----

BATAS_SINKRON_LAMA_HARI = 3
BATAS_SINKRON_SANGAT_LAMA_HARI = 14


class SinkronPerangkat(BaseModel):
    toko_id: str
    toko_nama: str
    perangkat_id: str
    nama: str
    platform: str | None
    versi_app: str | None
    terakhir_sync: datetime | None
    hari_sejak_sync: int | None
    status: str  # normal | lama | sangat_lama | belum


class SinkronOut(BaseModel):
    normal: int
    lama: int
    sangat_lama: int
    belum: int
    perangkat: list[SinkronPerangkat]


def _utc_atau_none(waktu: datetime | None) -> datetime | None:
    if waktu is None:
        return None
    return waktu if waktu.tzinfo else waktu.replace(tzinfo=UTC)


@router.get("/sinkron", response_model=SinkronOut)
async def kesehatan_sinkron(
    hanya_masalah: bool = Query(default=False), db: AsyncSession = Depends(get_db)
) -> SinkronOut:
    """Perangkat aktif beserta kondisi sinkronnya. Perangkat baru (kurang dari sehari) yang belum
    sinkron belum dianggap masalah."""
    sekarang = datetime.now(UTC)
    baris = (
        await db.execute(
            select(Perangkat, Toko.nama)
            .join(Toko, Toko.id == Perangkat.toko_id)
            .where(Perangkat.aktif.is_(True), Toko.deleted_at.is_(None))
        )
    ).all()
    urutan = {"sangat_lama": 0, "belum": 1, "lama": 2, "normal": 3}
    hitung = {"normal": 0, "lama": 0, "sangat_lama": 0, "belum": 0}
    hasil: list[SinkronPerangkat] = []
    for d, toko_nama in baris:
        terakhir = _utc_atau_none(d.terakhir_sync)
        hari = None if terakhir is None else max(0, (sekarang - terakhir).days)
        if terakhir is None:
            umur = (sekarang - (_utc_atau_none(d.created_at) or sekarang)).days
            status_ = "belum" if umur >= 1 else "normal"
        elif hari >= BATAS_SINKRON_SANGAT_LAMA_HARI:
            status_ = "sangat_lama"
        elif hari >= BATAS_SINKRON_LAMA_HARI:
            status_ = "lama"
        else:
            status_ = "normal"
        hitung[status_] += 1
        if hanya_masalah and status_ == "normal":
            continue
        hasil.append(
            SinkronPerangkat(
                toko_id=str(d.toko_id), toko_nama=toko_nama, perangkat_id=str(d.id), nama=d.nama, platform=d.platform,
                versi_app=d.versi_app, terakhir_sync=d.terakhir_sync, hari_sejak_sync=hari, status=status_,
            )
        )
    hasil.sort(key=lambda x: (urutan[x.status], -(x.hari_sejak_sync or 0), x.toko_nama))
    return SinkronOut(**hitung, perangkat=hasil[:200])
