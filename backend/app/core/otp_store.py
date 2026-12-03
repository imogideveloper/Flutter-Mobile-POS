"""Penyimpanan kode OTP sementara (TTL) - Redis di produksi (sesuai tech
stack #3.2), in-memory di test/dev lewat dependency override (lihat
tests/conftest.py) supaya test tidak butuh Redis sungguhan."""

import time
from abc import ABC, abstractmethod

from app.core.no_hp import normalisasi_no_hp


class OtpStore(ABC):
    @abstractmethod
    async def hitung(self, kunci: str, jendela_detik: int) -> int:
        """Tambah satu ke penghitung `kunci` (kedaluwarsa setelah `jendela_detik`
        dari hitungan pertama) lalu kembalikan jumlahnya - untuk membatasi permintaan
        dan percobaan kode salah."""

    @abstractmethod
    async def lihat(self, kunci: str) -> int:
        """Jumlah hitungan `kunci` saat ini tanpa menambahnya (0 bila belum ada/kedaluwarsa)."""

    @abstractmethod
    async def simpan(self, no_hp: str, kode: str, ttl_detik: int) -> None: ...

    @abstractmethod
    async def ambil(self, no_hp: str) -> str | None: ...

    @abstractmethod
    async def hapus(self, no_hp: str) -> None: ...


class InMemoryOtpStore(OtpStore):
    """Dipakai dev lokal tanpa Redis & semua test. TIDAK untuk produksi
    multi-proses (state tidak dibagi antar worker)."""

    def __init__(self) -> None:
        self._data: dict[str, tuple[str, float]] = {}
        self._hitungan: dict[str, tuple[int, float]] = {}

    async def hitung(self, kunci: str, jendela_detik: int) -> int:
        sekarang = time.time()
        jumlah, habis = self._hitungan.get(kunci, (0, 0.0))
        if sekarang > habis:
            jumlah, habis = 0, sekarang + jendela_detik
        jumlah += 1
        self._hitungan[kunci] = (jumlah, habis)
        return jumlah

    async def lihat(self, kunci: str) -> int:
        jumlah, habis = self._hitungan.get(kunci, (0, 0.0))
        return jumlah if time.time() <= habis else 0

    async def simpan(self, no_hp: str, kode: str, ttl_detik: int) -> None:
        self._data[normalisasi_no_hp(no_hp)] = (kode, time.time() + ttl_detik)

    async def ambil(self, no_hp: str) -> str | None:
        kunci = normalisasi_no_hp(no_hp)
        entry = self._data.get(kunci)
        if entry is None:
            return None
        kode, kedaluwarsa = entry
        if time.time() > kedaluwarsa:
            del self._data[kunci]
            return None
        return kode

    async def hapus(self, no_hp: str) -> None:
        self._data.pop(normalisasi_no_hp(no_hp), None)


class RedisOtpStore(OtpStore):
    def __init__(self, redis_url: str) -> None:
        import redis.asyncio as redis

        self._client = redis.from_url(redis_url)

    def _key(self, no_hp: str) -> str:
        return f"otp:{normalisasi_no_hp(no_hp)}"

    async def hitung(self, kunci: str, jendela_detik: int) -> int:
        kunci_redis = f"otp-hitung:{kunci}"
        jumlah = await self._client.incr(kunci_redis)
        if jumlah == 1:
            await self._client.expire(kunci_redis, jendela_detik)
        return int(jumlah)

    async def lihat(self, kunci: str) -> int:
        nilai = await self._client.get(f"otp-hitung:{kunci}")
        return int(nilai) if nilai else 0

    async def simpan(self, no_hp: str, kode: str, ttl_detik: int) -> None:
        await self._client.set(self._key(no_hp), kode, ex=ttl_detik)

    async def ambil(self, no_hp: str) -> str | None:
        value = await self._client.get(self._key(no_hp))
        return value.decode() if value else None

    async def hapus(self, no_hp: str) -> None:
        await self._client.delete(self._key(no_hp))


_singleton: OtpStore | None = None


def get_otp_store() -> OtpStore:
    global _singleton
    if _singleton is None:
        from app.core.config import get_settings

        settings = get_settings()
        _singleton = RedisOtpStore(settings.redis_url) if settings.environment == "production" else InMemoryOtpStore()
    return _singleton
