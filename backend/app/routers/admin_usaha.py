"""Kelola usaha oleh Administrator Imogi: detail, ubah data, blokir/buka blokir,
hapus, dan aksi dukungan (reset PIN, aktifkan pengguna, keluarkan perangkat).

Izin (lihat app/core/izin_admin.py): lihat = usaha.lihat; ubah/blokir/hapus =
usaha.ubah (superadmin); reset PIN/aktifkan/keluarkan = dukungan.aksi.
Setiap perubahan tercatat di audit_log dengan id admin; PIN baru tidak pernah
masuk audit."""

import secrets
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.admin_auth import AdminKonteks, butuh_izin_admin
from app.core.db import get_db
from app.core.izin_admin import IZIN_DUKUNGAN_AKSI, IZIN_USAHA_LIHAT, IZIN_USAHA_UBAH
from app.core.jenis_usaha import JENIS_USAHA_FNB, normalisasi_jenis_usaha
from app.core.no_hp import normalisasi_no_hp
from app.core.security import hash_password
from app.models.akun import AksesOutlet, Pengguna, Role
from app.models.outlet import Langganan, Outlet, Perangkat, Toko
from app.services.audit_service import catat_audit
from app.services.status_usaha import STATUS_AKTIF, STATUS_DIBLOKIR

router = APIRouter(prefix="/admin/usaha", tags=["admin"])


class PenggunaRingkas(BaseModel):
    id: uuid.UUID
    nama: str
    peran: str | None
    no_hp: str | None
    aktif: bool
    punya_pin: bool
    role_id: uuid.UUID | None = None
    email: str | None = None
    outlet_ids: list[uuid.UUID] = []


class OutletRingkas(BaseModel):
    id: uuid.UUID
    kode: str
    nama: str
    aktif: bool


class PerangkatRingkas(BaseModel):
    id: uuid.UUID
    nama: str
    platform: str | None
    versi_app: str | None
    aktif: bool
    terakhir_sync: datetime | None


class UsahaDetailOut(BaseModel):
    id: uuid.UUID
    nama: str
    jenis_usaha: str | None
    pemilik_nama: str | None
    email: str | None
    no_hp: str | None
    alamat: str | None
    status: str
    catatan_status: str | None
    diblokir_pada: datetime | None
    terdaftar: datetime
    pengguna: list[PenggunaRingkas]
    outlet: list[OutletRingkas]
    perangkat: list[PerangkatRingkas]
    langganan_status: str | None
    langganan_berakhir: datetime | None


class UsahaUbahIn(BaseModel):
    nama: str | None = Field(default=None, min_length=1, max_length=150)
    jenis_usaha: str | None = None
    pemilik_nama: str | None = Field(default=None, max_length=150)
    email: str | None = Field(default=None, max_length=150)
    no_hp: str | None = Field(default=None, max_length=20)
    alamat: str | None = None

    @field_validator("jenis_usaha")
    @classmethod
    def _jenis(cls, nilai: str | None) -> str | None:
        if nilai is None:
            return None
        kode = normalisasi_jenis_usaha(nilai)
        if kode not in JENIS_USAHA_FNB:
            raise ValueError(f"jenis_usaha harus salah satu dari: {', '.join(JENIS_USAHA_FNB)}")
        return kode


class BlokirIn(BaseModel):
    catatan: str = Field(min_length=3, max_length=300)


class ResetPinOut(BaseModel):
    pin_baru: str


async def _ambil_toko(db: AsyncSession, toko_id: uuid.UUID) -> Toko:
    toko = await db.get(Toko, toko_id)
    if toko is None or toko.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usaha tidak ditemukan")
    return toko


async def _ambil_pengguna_toko(db: AsyncSession, toko_id: uuid.UUID, pengguna_id: uuid.UUID) -> Pengguna:
    pengguna = await db.get(Pengguna, pengguna_id)
    if pengguna is None or pengguna.toko_id != toko_id or pengguna.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pengguna tidak ditemukan di usaha ini")
    return pengguna


@router.get("/{toko_id}", response_model=UsahaDetailOut)
async def detail_usaha(
    toko_id: uuid.UUID,
    _: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_LIHAT)),
    db: AsyncSession = Depends(get_db),
) -> UsahaDetailOut:
    toko = await _ambil_toko(db, toko_id)
    pengguna = (
        await db.execute(
            select(Pengguna, Role.nama)
            .join(Role, Role.id == Pengguna.role_id, isouter=True)
            .where(Pengguna.toko_id == toko.id, Pengguna.deleted_at.is_(None))
            .order_by(Pengguna.created_at)
        )
    ).all()
    outlet = (
        await db.execute(select(Outlet).where(Outlet.toko_id == toko.id).order_by(Outlet.created_at))
    ).scalars().all()
    akses: dict[uuid.UUID, list[uuid.UUID]] = {}
    for pid, oid in (
        await db.execute(
            select(AksesOutlet.pengguna_id, AksesOutlet.outlet_id)
            .join(Pengguna, Pengguna.id == AksesOutlet.pengguna_id)
            .where(Pengguna.toko_id == toko.id)
        )
    ).all():
        akses.setdefault(pid, []).append(oid)
    perangkat = (
        await db.execute(select(Perangkat).where(Perangkat.toko_id == toko.id).order_by(Perangkat.created_at))
    ).scalars().all()
    langganan = (
        await db.execute(
            select(Langganan).where(Langganan.toko_id == toko.id).order_by(Langganan.created_at.desc())
        )
    ).scalars().first()
    return UsahaDetailOut(
        id=toko.id,
        nama=toko.nama,
        jenis_usaha=toko.jenis_usaha,
        pemilik_nama=toko.pemilik_nama,
        email=toko.email,
        no_hp=toko.no_hp,
        alamat=toko.alamat,
        status=toko.status,
        catatan_status=toko.catatan_status,
        diblokir_pada=toko.diblokir_pada,
        terdaftar=toko.created_at,
        pengguna=[
            PenggunaRingkas(
                id=p.id, nama=p.nama, peran=peran, no_hp=p.no_hp, aktif=p.aktif, punya_pin=p.pin_hash is not None,
                role_id=p.role_id, email=p.email, outlet_ids=akses.get(p.id, []),
            )
            for p, peran in pengguna
        ],
        outlet=[OutletRingkas(id=o.id, kode=o.kode, nama=o.nama, aktif=o.aktif) for o in outlet],
        perangkat=[
            PerangkatRingkas(
                id=d.id, nama=d.nama, platform=d.platform, versi_app=d.versi_app, aktif=d.aktif,
                terakhir_sync=d.terakhir_sync,
            )
            for d in perangkat
        ],
        langganan_status=langganan.status if langganan else None,
        langganan_berakhir=langganan.berakhir if langganan else None,
    )


@router.patch("/{toko_id}", response_model=UsahaDetailOut)
async def ubah_usaha(
    toko_id: uuid.UUID,
    body: UsahaUbahIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> UsahaDetailOut:
    toko = await _ambil_toko(db, toko_id)
    perubahan = body.model_dump(exclude_unset=True)
    if not perubahan:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Isi minimal satu data yang diubah")
    if "no_hp" in perubahan and perubahan["no_hp"]:
        perubahan["no_hp"] = normalisasi_no_hp(perubahan["no_hp"])
    lama = {k: getattr(toko, k) for k in perubahan}
    for kunci, nilai in perubahan.items():
        setattr(toko, kunci, nilai)
    await catat_audit(
        db, toko_id=toko.id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_ubah_usaha",
        tabel="toko", record_id=toko.id, data_lama=lama, data_baru=perubahan,
    )
    await db.commit()
    return await detail_usaha(toko_id, konteks, db)


@router.post("/{toko_id}/blokir", response_model=UsahaDetailOut)
async def blokir_usaha(
    toko_id: uuid.UUID,
    body: BlokirIn,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> UsahaDetailOut:
    toko = await _ambil_toko(db, toko_id)
    toko.status = STATUS_DIBLOKIR
    toko.catatan_status = body.catatan.strip()
    toko.diblokir_pada = datetime.now(UTC)
    await catat_audit(
        db, toko_id=toko.id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_blokir_usaha",
        tabel="toko", record_id=toko.id, data_baru={"catatan": toko.catatan_status},
    )
    await db.commit()
    return await detail_usaha(toko_id, konteks, db)


@router.post("/{toko_id}/buka-blokir", response_model=UsahaDetailOut)
async def buka_blokir_usaha(
    toko_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> UsahaDetailOut:
    toko = await _ambil_toko(db, toko_id)
    toko.status = STATUS_AKTIF
    toko.catatan_status = None
    toko.diblokir_pada = None
    await catat_audit(
        db, toko_id=toko.id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_buka_blokir",
        tabel="toko", record_id=toko.id,
    )
    await db.commit()
    return await detail_usaha(toko_id, konteks, db)


@router.delete("/{toko_id}", status_code=status.HTTP_204_NO_CONTENT)
async def hapus_usaha(
    toko_id: uuid.UUID,
    konfirmasi_nama: str = Query(description="Ketik ulang nama usaha persis untuk mengonfirmasi"),
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_USAHA_UBAH)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Hapus lunak: usaha, semua penggunanya, dan perangkatnya dinonaktifkan. Data transaksi
    tetap tersimpan. Nomor HP pengguna bebas dipakai mendaftar lagi."""
    toko = await _ambil_toko(db, toko_id)
    if konfirmasi_nama.strip() != toko.nama.strip():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nama usaha yang diketik tidak sama")
    sekarang = datetime.now(UTC)
    pengguna = (
        await db.execute(select(Pengguna).where(Pengguna.toko_id == toko.id, Pengguna.deleted_at.is_(None)))
    ).scalars().all()
    for p in pengguna:
        p.deleted_at = sekarang
        p.aktif = False
    for d in (await db.execute(select(Perangkat).where(Perangkat.toko_id == toko.id))).scalars().all():
        d.aktif = False
    toko.deleted_at = sekarang
    await catat_audit(
        db, toko_id=toko.id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_hapus_usaha",
        tabel="toko", record_id=toko.id, data_lama={"nama": toko.nama, "jumlah_pengguna": len(pengguna)},
    )
    await db.commit()


@router.post("/{toko_id}/pengguna/{pengguna_id}/reset-pin", response_model=ResetPinOut)
async def reset_pin_pengguna(
    toko_id: uuid.UUID,
    pengguna_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_DUKUNGAN_AKSI)),
    db: AsyncSession = Depends(get_db),
) -> ResetPinOut:
    """Buat PIN 6 angka baru untuk pengguna (mis. pemilik yang lupa PIN dan nomornya tidak
    bisa menerima OTP). PIN hanya tampil sekali di jawaban ini; sampaikan ke pengguna."""
    await _ambil_toko(db, toko_id)
    pengguna = await _ambil_pengguna_toko(db, toko_id, pengguna_id)
    pin = f"{secrets.randbelow(1_000_000):06d}"
    pengguna.pin_hash = hash_password(pin)
    await catat_audit(
        db, toko_id=toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_reset_pin",
        tabel="pengguna", record_id=pengguna.id, data_baru={"nama": pengguna.nama},
    )
    await db.commit()
    return ResetPinOut(pin_baru=pin)


@router.post("/{toko_id}/pengguna/{pengguna_id}/aktifkan", response_model=PenggunaRingkas)
async def aktifkan_pengguna(
    toko_id: uuid.UUID,
    pengguna_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_DUKUNGAN_AKSI)),
    db: AsyncSession = Depends(get_db),
) -> PenggunaRingkas:
    await _ambil_toko(db, toko_id)
    pengguna = await _ambil_pengguna_toko(db, toko_id, pengguna_id)
    pengguna.aktif = True
    await catat_audit(
        db, toko_id=toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_aktifkan_pengguna",
        tabel="pengguna", record_id=pengguna.id, data_baru={"nama": pengguna.nama},
    )
    await db.commit()
    peran = await db.scalar(select(Role.nama).where(Role.id == pengguna.role_id))
    return PenggunaRingkas(
        id=pengguna.id, nama=pengguna.nama, peran=peran, no_hp=pengguna.no_hp, aktif=pengguna.aktif,
        punya_pin=pengguna.pin_hash is not None,
    )


@router.post("/{toko_id}/perangkat/{perangkat_id}/keluarkan", status_code=status.HTTP_204_NO_CONTENT)
async def keluarkan_perangkat(
    toko_id: uuid.UUID,
    perangkat_id: uuid.UUID,
    konteks: AdminKonteks = Depends(butuh_izin_admin(IZIN_DUKUNGAN_AKSI)),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Paksa perangkat keluar dari usaha (mis. HP hilang): tidak bisa memperbarui sesi lagi."""
    await _ambil_toko(db, toko_id)
    perangkat = await db.get(Perangkat, perangkat_id)
    if perangkat is None or perangkat.toko_id != toko_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Perangkat tidak ditemukan di usaha ini")
    perangkat.aktif = False
    await catat_audit(
        db, toko_id=toko_id, pengguna_id=None, admin_id=konteks.admin_id, aksi="admin_keluarkan_perangkat",
        tabel="perangkat", record_id=perangkat.id, data_baru={"nama": perangkat.nama},
    )
    await db.commit()
