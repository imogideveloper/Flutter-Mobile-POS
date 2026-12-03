import uuid

from pydantic import BaseModel, field_validator

from app.core.no_hp import normalisasi_no_hp


def _no_hp_opsional(nilai: str | None) -> str | None:
    """Kosong = tidak diisi; selain itu disimpan dalam bentuk baku (62812...)."""
    if nilai is None or not nilai.strip():
        return None
    baku = normalisasi_no_hp(nilai)
    if len(baku) < 10 or len(baku) > 16:
        raise ValueError("Nomor HP tidak valid")
    return baku


class PenggunaIn(BaseModel):
    role_id: uuid.UUID
    nama: str
    email: str | None = None
    no_hp: str | None = None
    pin: str | None = None
    outlet_ids: list[uuid.UUID] = []

    @field_validator("no_hp")
    @classmethod
    def _baku(cls, nilai: str | None) -> str | None:
        return _no_hp_opsional(nilai)


class PenggunaUpdateIn(BaseModel):
    role_id: uuid.UUID | None = None
    nama: str | None = None
    email: str | None = None
    no_hp: str | None = None
    aktif: bool | None = None

    @field_validator("no_hp")
    @classmethod
    def _baku(cls, nilai: str | None) -> str | None:
        return _no_hp_opsional(nilai)

    # Tahap 5 B.2 - None = tidak diubah; list (termasuk kosong) = replace-all
    # akses outlet pengguna ini, sama pola dgn PUT .../grup-modifier.
    outlet_ids: list[uuid.UUID] | None = None


class ResetPinIn(BaseModel):
    pin: str


class PenggunaOut(BaseModel):
    id: uuid.UUID
    toko_id: uuid.UUID
    role_id: uuid.UUID
    nama: str
    email: str | None
    no_hp: str | None
    aktif: bool
    outlet_ids: list[uuid.UUID] = []

    model_config = {"from_attributes": True}


class RoleOut(BaseModel):
    id: uuid.UUID
    nama: str
    is_system: bool

    model_config = {"from_attributes": True}
