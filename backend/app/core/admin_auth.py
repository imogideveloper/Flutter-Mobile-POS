"""Autentikasi ADMIN platform (bukan owner toko; admin tidak punya
toko_id/role_id).

Dua jalur, keduanya sah:
1. JWT akun Administrator (`Authorization: Bearer`, dari POST /admin/auth/login)
   - jalur utama untuk dashboard admin.
2. API key statis `X-Admin-Api-Key` (Settings.admin_api_key, default KOSONG =
   selalu menolak) - jalur peralihan/darurat, juga satu-satunya cara membuat
   akun Administrator PERTAMA (lihat routers/admin_auth.py)."""

import uuid
from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession

from .config import get_settings
from .db import get_db
from .izin_admin import PERAN_SUPERADMIN, punya_izin_admin
from .security import InvalidTokenError, decode_admin_token

_admin_scheme = OAuth2PasswordBearer(tokenUrl="/admin/auth/login", auto_error=False)


def _api_key_valid(x_admin_api_key: str | None) -> bool:
    settings = get_settings()
    return bool(settings.admin_api_key) and x_admin_api_key == settings.admin_api_key


def verifikasi_admin_api_key(x_admin_api_key: str | None = Header(default=None)) -> None:
    if not _api_key_valid(x_admin_api_key):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Admin API key tidak valid")


async def verifikasi_admin(
    token: str | None = Depends(_admin_scheme),
    x_admin_api_key: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> uuid.UUID | None:
    """Mengembalikan id akun admin bila lewat JWT, None bila lewat API key."""
    from app.models.platform import AkunAdmin  # import lokal - hindari circular import

    if token is not None:
        try:
            admin_id = decode_admin_token(token)
        except InvalidTokenError as exc:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"Token admin tidak valid: {exc}") from exc
        akun = await db.get(AkunAdmin, admin_id)
        if akun is None or not akun.aktif:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Akun admin tidak aktif")
        return admin_id
    if _api_key_valid(x_admin_api_key):
        return None
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Butuh login administrator atau admin API key")


@dataclass(frozen=True)
class AdminKonteks:
    admin_id: uuid.UUID | None  # None = lewat API key darurat
    peran: str


async def konteks_admin(
    token: str | None = Depends(_admin_scheme),
    x_admin_api_key: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> AdminKonteks:
    """Siapa yang memanggil: akun admin (dengan perannya dari database, jadi
    perubahan peran langsung berlaku) atau API key darurat (setara superadmin)."""
    from app.models.platform import AkunAdmin  # import lokal - hindari circular import

    if token is not None:
        try:
            admin_id = decode_admin_token(token)
        except InvalidTokenError as exc:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"Token admin tidak valid: {exc}") from exc
        akun = await db.get(AkunAdmin, admin_id)
        if akun is None or not akun.aktif:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Akun admin tidak aktif")
        return AdminKonteks(admin_id=akun.id, peran=akun.peran)
    if _api_key_valid(x_admin_api_key):
        return AdminKonteks(admin_id=None, peran=PERAN_SUPERADMIN)
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Butuh login administrator atau admin API key")


def butuh_izin_admin(izin: str):
    """Dependency: lolos hanya bila peran pemanggil punya `izin`."""

    async def _cek(konteks: AdminKonteks = Depends(konteks_admin)) -> AdminKonteks:
        if not punya_izin_admin(konteks.peran, izin):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Peran Anda tidak punya izin untuk aksi ini")
        return konteks

    return _cek
